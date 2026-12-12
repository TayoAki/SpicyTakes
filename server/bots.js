// AI players. The host adds them from the lobby; they vote and guess like everyone else, from the server.
// Fair play: a bot sees only the take (and its crowd estimate), never anyone's votes. Difficulty sets how close its
// guess lands: easy ±30, medium ±18, sharp ±8 points. With OPENROUTER_API_KEY, takes without a crowd estimate
// (custom decks, room-written takes) are judged by the AI model (Jev Router); otherwise a coin-flip-ish rule.
// Bots never present in pitch rounds; in story and pitch rounds some of them can be talked round.
const ai = require("./ai");
const { OPINIONS } = require("./content");

const NAMES = ["Robo Rita", "Chip", "Pixel", "Data Dan", "Sparky", "Byte"];
const SPREAD = { easy: 30, medium: 18, sharp: 8 };
const SWAY = { easy: 0.35, medium: 0.25, sharp: 0.15 }; // chance a bot switches toward the take after a story / pitch
const MAX_BOTS = 4;
const seedById = Object.fromEntries(OPINIONS.map((o) => [o.id, o.crowd]));
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v) => Math.max(0, Math.min(100, Math.round(v / 5) * 5));
const aiCache = new Map(); // take text -> {agreePct}

function isBot(p) { return !!(p && p.bot); }
function bots(room) { return [...room.players.values()].filter(isBot); }

function add(room, difficulty = "medium") {
  if (room.phase !== "lobby") return { error: "Add AI players in the lobby." };
  if (bots(room).length >= MAX_BOTS) return { error: `Up to ${MAX_BOTS} AI players.` };
  const used = new Set([...room.players.values()].map((p) => p.name));
  const name = NAMES.find((n) => !used.has(n)) || `Bot ${bots(room).length + 1}`;
  const r = room.join(name);
  if (r.error) return r;
  Object.assign(r.player, { bot: SPREAD[difficulty] ? difficulty : "medium", skipPitch: true });
  watch(room);
  room.bump();
  return { ok: true, id: r.player.id, name };
}

function setDifficulty(room, difficulty) {
  if (!SPREAD[difficulty]) return { error: "Pick easy, medium or sharp." };
  for (const b of bots(room)) b.bot = difficulty;
  room.botLevel = difficulty;
  room.bump();
  return { ok: true };
}

// The bot's belief about a take: % of people who'd agree. Built-in takes have an editorial estimate.
async function belief(take) {
  if (!take) return 50;
  if (seedById[take.id] != null) return seedById[take.id];
  if (take.seed != null) return take.seed;
  if (aiCache.has(take.text)) return aiCache.get(take.text);
  let pct = 50;
  if (ai.enabled()) {
    try {
      const { data } = await ai.json({ maxTokens: 60, temperature: 0.2, timeoutMs: 8000,
        system: 'Estimate what percent of adults at a casual party would AGREE with an opinion. Reply only JSON: {"agree": 0-100}.',
        user: `Opinion: "${take.text}"`, check: (d) => d && Number.isFinite(Number(d.agree)) });
      pct = Math.max(2, Math.min(98, Number(data.agree)));
    } catch {}
  }
  aiCache.set(take.text, pct);
  return pct;
}

function guessFrom(bot, pct) { return clamp(pct + rand(-SPREAD[bot.bot], SPREAD[bot.bot])); }

// React to phase changes: schedule each bot's move once per phase/round.
function watch(room) {
  if (room._botsWatching) return;
  room._botsWatching = true;
  room.botTimers = [];
  let lastKey = "";
  room.listeners.add(() => {
    const pitchIdx = room.pitch && room.pitch.cur ? room.pitch.cur.i : -1;
    const key = `${room.phase}:${room.round}:${pitchIdx}`;
    if (key === lastKey) return;
    lastKey = key;
    room.botTimers.forEach(clearTimeout); room.botTimers = [];
    if (!bots(room).length) return;
    const later = (ms, fn) => room.botTimers.push(setTimeout(() => { try { fn(); } catch (e) { console.warn("[bots]", e.message); } }, ms));
    const timer = (room.settings.timer || 30) * 1000;

    if (room.phase === "question" && room.current && !room.current.storyDone) {
      const take = room.current.take;
      for (const b of bots(room)) {
        if (room.current.answers[b.id]) continue;
        later(rand(2500, Math.max(4000, timer * 0.55)), async () => {
          if (room.phase !== "question" || room.current.take !== take || room.current.answers[b.id]) return;
          const pct = await belief(take);
          if (room.phase !== "question" || room.current.take !== take) return;
          room.answer(b, Math.random() * 100 < pct ? "agree" : "disagree", guessFrom(b, pct));
        });
      }
    }
    if (room.phase === "question2") {
      const sg = require("./storygame");
      for (const b of bots(room)) {
        const first = room.current.answers[b.id];
        if (!first) continue;
        later(rand(1500, 6000), () => {
          if (room.phase !== "question2") return;
          const vote = first.vote === "disagree" && Math.random() < SWAY[b.bot] ? "agree" : first.vote;
          sg.answer2(room, b, vote);
        });
      }
    }
    if (room.write && room.phase === "write") { /* bots don't write takes */ }
    if (room.phase === "pitch-vote" && room.pitch && room.pitch.cur) {
      const pg = require("./pitchgame");
      const pr = room.pitch.presenters[room.pitch.cur.i];
      for (const b of bots(room)) {
        later(rand(2000, 9000), async () => {
          if (room.phase !== "pitch-vote") return;
          const pct = await belief({ id: pr.takeId, text: pr.take, seed: pr.start });
          b._pitchFirst = Math.random() * 100 < pct ? "agree" : "disagree";
          // A bot's guess for the after-vote leans a little toward the presenter.
          await pg.action(room, b, false, { type: "pvote", vote: b._pitchFirst, predict: guessFrom(b, pct + 8) });
        });
      }
    }
    if (room.phase === "pitch-vote2") {
      const pg = require("./pitchgame");
      for (const b of bots(room)) {
        later(rand(1500, 7000), async () => {
          if (room.phase !== "pitch-vote2") return;
          const first = b._pitchFirst || "disagree";
          await pg.action(room, b, false, { type: "pvote2", vote: first === "disagree" && Math.random() < SWAY[b.bot] ? "agree" : first });
        });
      }
    }
    if (room.phase === "closed") { room.botTimers.forEach(clearTimeout); room.botTimers = []; }
  });
}

module.exports = { add, setDifficulty, isBot, bots, belief, MAX_BOTS, SPREAD };

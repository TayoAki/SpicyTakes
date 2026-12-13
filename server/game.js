// Room + game state machine. Pure logic: no sockets, no HTTP.
// Phases: lobby -> (write) -> question -> reveal -> leaderboard -> question ... -> podium
const crypto = require("crypto");
const { OPINIONS, DECK_BY_ID, checkTake, checkName } = require("./content");
const { makeCode } = require("./store");
const pitchgame = require("./pitchgame");
const storygame = require("./storygame");

const PLAYER_COLORS = ["#FF7948", "#82E0A9", "#FFCC54", "#BB95FF", "#FF6690", "#6CC4FF", "#C8E86B", "#FFA24C",
  "#F2A0E6", "#7FE3E0", "#E8CAD7", "#FFD9A8"];
const MAX_PLAYERS = 12;
const AVATARS = ["disco", "pickle", "gamepad", "egg", "popcorn", "skate", "bolt", "planet"];
const WRITE_SECONDS = 75;
const SEED_WEIGHT = 50; // editorial seed counts as this many virtual votes

const token = () => crypto.randomBytes(12).toString("hex");
const now = () => Date.now();

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// "Predict the room" scoring.
//   accuracy: 1000 for an exact guess of the room's agree %, falling to 0 at 50 points off
//   speed:    up to +200 for answering early (only if accuracy > 0)
// Being in the minority earns titles (tracked in stats), never points, so there is no reason to lie.
function scoreAnswer(predict, actualPct, answeredAt, startedAt, endsAt) {
  const error = Math.abs(predict - actualPct);
  const accuracy = Math.round(Math.max(0, 1000 * (1 - error / 50)));
  const span = Math.max(1, endsAt - startedAt);
  const remaining = Math.min(1, Math.max(0, (endsAt - answeredAt) / span));
  const speed = accuracy > 0 ? Math.round(200 * remaining) : 0;
  return { accuracy, speed, points: accuracy + speed, error };
}

class Room {
  constructor({ hostType = "web", settings = {}, decks = {}, publicUrl = "", ownerId = null, scheduleId = null, title = "" }) {
    this.code = null;
    this.ownerId = ownerId;       // host account (null for anonymous hosts)
    this.scheduleId = scheduleId; // set when opened from a scheduled game
    this.title = title;
    this.recapVideo = null;       // {id, status: queued|rendering|ready|failed|off, page}
    this.hostToken = token();
    this.hostType = hostType;
    this.publicUrl = publicUrl;
    this.settings = {
      rounds: clampInt(settings.rounds, 3, 20, 8),
      timer: clampInt(settings.timer, 10, 90, 30),
      decks: Array.isArray(settings.decks) && settings.decks.length ? settings.decks.filter((d) => DECK_BY_ID[d]) : ["classic", "food"],
      customDecks: [],
      writeRound: !!settings.writeRound,
      writeCount: clampInt(settings.writeCount, 1, 3, 2),
      pitch: pitchgame.applySettings(pitchgame.defaultSettings(), settings.pitch),
      story: !!settings.story,
    };
    if (this.hostType === "roku") { this.settings.story = false; this.settings.pitch.on = false; }
    if (this.settings.story) { this.settings.pitch.on = false; this.settings.writeRound = false; }
    this.pitch = null;
    this.customDecks = decks; // code -> {title, takes[]}
    this.players = new Map();
    this.phase = "lobby";
    this.version = 1;
    this.queue = [];
    this.round = 0;
    this.current = null;
    this.results = null;
    this.written = new Map(); // playerId -> [text]
    this.writeEndsAt = 0;
    this.createdAt = now();
    this.touched = now();
    this.crowd = {}; // takeId -> {a,d} global counts, filled by the server before each question
    this.listeners = new Set();
    this.timers = [];
    this.pendingVotes = [];
  }

  // ---------- change notification ----------
  bump() {
    this.version++;
    this.touched = now();
    for (const fn of this.listeners) fn(this);
  }
  schedule(ms, fn) {
    const t = setTimeout(() => { this.timers = this.timers.filter((x) => x !== t); fn(); }, ms);
    this.timers.push(t);
  }
  clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; }
  close() { this.clearTimers(); this.phase = "closed"; this.bump(); this.listeners.clear(); }

  // ---------- players ----------
  join(nameInput, colorIndex, avatarInput) {
    const c = checkName(nameInput);
    if (!c.ok) return { error: c.error };
    if (this.phase === "podium" || this.phase === "closed") return { error: "This game has ended." };
    if (this.players.size >= MAX_PLAYERS) return { error: "This room is full." };
    const taken = [...this.players.values()].some((p) => p.name.toLowerCase() === c.name.toLowerCase());
    if (taken) return { error: "Someone already has that name." };
    const used = new Set([...this.players.values()].map((p) => p.colorIndex));
    let ci = Number.isInteger(colorIndex) && colorIndex >= 0 && colorIndex < PLAYER_COLORS.length && !used.has(colorIndex) ? colorIndex : -1;
    if (ci < 0) ci = PLAYER_COLORS.findIndex((_, i) => !used.has(i));
    // Avatars can repeat in big rooms (8 designs, 12 seats); unused ones are preferred.
    const usedAv = new Set([...this.players.values()].map((p) => p.avatar));
    let avatar = AVATARS.includes(avatarInput) ? avatarInput : AVATARS.find((a) => !usedAv.has(a)) || AVATARS[this.players.size % AVATARS.length];
    const p = {
      id: token().slice(0, 8), token: token(), name: c.name, colorIndex: ci, color: PLAYER_COLORS[ci], avatar,
      score: 0, lastPoints: 0, connected: true, joinedAt: now(), skipPitch: false,
      stats: { minority: 0, majority: 0, bestError: 999, exact: 0, answered: 0, speedSum: 0 },
    };
    this.players.set(p.id, p);
    this.bump();
    return { player: p };
  }
  playerByToken(t) { return [...this.players.values()].find((p) => p.token === t) || null; }
  kick(playerId) { if (this.players.delete(playerId)) this.bump(); }
  setConnected(p, on) { if (p && p.connected !== on) { p.connected = on; this.bump(); } }

  // ---------- host settings ----------
  updateSettings(s) {
    if (this.phase !== "lobby") return { error: "Settings can only change in the lobby." };
    if (this.hostType === "roku" && (s.story || (s.pitch && s.pitch.on))) return { error: "Story and Pitch rounds require a browser host." };
    if (s.rounds !== undefined) this.settings.rounds = clampInt(s.rounds, 3, 20, this.settings.rounds);
    if (s.timer !== undefined) this.settings.timer = clampInt(s.timer, 10, 90, this.settings.timer);
    if (Array.isArray(s.decks)) {
      const ok = s.decks.filter((d) => DECK_BY_ID[d]);
      if (ok.length || this.settings.customDecks.length) this.settings.decks = ok;
    }
    if (s.writeRound !== undefined) this.settings.writeRound = !!s.writeRound;
    if (s.pitch !== undefined) this.settings.pitch = pitchgame.applySettings(this.settings.pitch, s.pitch);
    // Story rounds replace pitch rounds and the writing round (one special mode at a time).
    if (s.story !== undefined) this.settings.story = !!s.story;
    if (s.story) { this.settings.pitch.on = false; this.settings.writeRound = false; }
    else if ((s.pitch && s.pitch.on) || s.writeRound) this.settings.story = false;
    this.bump();
    return { ok: true };
  }
  addCustomDeck(code, deck) {
    if (!this.settings.customDecks.includes(code)) this.settings.customDecks.push(code);
    this.customDecks[code] = deck;
    this.bump();
  }
  removeCustomDeck(code) {
    this.settings.customDecks = this.settings.customDecks.filter((c) => c !== code);
    delete this.customDecks[code];
    this.bump();
  }

  // ---------- flow ----------
  start() {
    if (this.phase !== "lobby") return { error: "Game already started." };
    if (this.players.size < 2) return { error: "Need at least 2 players to start." };
    const pool = this.buildPool();
    if (!pool.length && !this.settings.writeRound) return { error: "Pick at least one deck." };
    for (const p of this.players.values()) {
      p.score = 0; p.lastPoints = 0;
      p.stats = { minority: 0, majority: 0, bestError: 999, exact: 0, answered: 0, speedSum: 0 };
    }
    this.round = 0;
    this.history = [];
    this.deckPool = pool;
    if (this.settings.pitch.on) {
      // Pitch rounds: quick normal rounds keep the room busy while presenters prep (no write round in this mode).
      this.queue = pool.slice(0, this.settings.rounds);
      const r = pitchgame.startPitch(this);
      if (r.error) return r;
      return { ok: true };
    }
    this.pitch = null;
    if (this.settings.story) {
      // Story rounds: only built-in takes that have a story, from the chosen decks first.
      const all = shuffle(OPINIONS.filter((o) => storygame.has(o.id)).map((o) => ({ id: o.id, text: o.text, deckName: DECK_BY_ID[o.deck].name,
        deckColor: DECK_BY_ID[o.deck].color, seed: o.crowd, source: "deck", deck: o.deck })));
      const picked = [...all.filter((t) => this.settings.decks.includes(t.deck)), ...all.filter((t) => !this.settings.decks.includes(t.deck))];
      if (!picked.length) return { error: "No story takes are available yet." };
      this.queue = picked.slice(0, Math.min(this.settings.rounds, picked.length));
      this.beginQuestion();
      return { ok: true };
    }
    if (this.settings.writeRound) {
      this.phase = "write";
      this.written = new Map();
      this.writeEndsAt = now() + WRITE_SECONDS * 1000;
      this.schedule(WRITE_SECONDS * 1000 + 200, () => { if (this.phase === "write") this.finishWrite(); });
      this.bump();
    } else {
      this.queue = pool.slice(0, this.settings.rounds);
      this.beginQuestion();
    }
    return { ok: true };
  }

  buildPool() {
    const builtIn = OPINIONS.filter((o) => this.settings.decks.includes(o.deck)).map((o) => ({
      id: o.id, text: o.text, deckName: DECK_BY_ID[o.deck].name, deckColor: DECK_BY_ID[o.deck].color, seed: o.crowd, source: "deck" }));
    const custom = [];
    for (const code of this.settings.customDecks) {
      const d = this.customDecks[code];
      if (!d) continue;
      d.takes.forEach((t, i) => custom.push({ id: `c:${code}:${i}`, text: t, deckName: d.title, deckColor: "#BB95FF", seed: null, source: "custom" }));
    }
    return shuffle([...custom, ...builtIn]);
  }

  submitTake(p, text) {
    if (this.phase !== "write") return { error: "Writing time is over." };
    const mine = this.written.get(p.id) || [];
    if (mine.length >= this.settings.writeCount) return { error: "You've written your takes." };
    const c = checkTake(text);
    if (!c.ok) return { error: c.error };
    mine.push(c.text);
    this.written.set(p.id, mine);
    this.bump();
    const everyoneDone = [...this.players.values()].filter((x) => x.connected && !x.bot)
      .every((x) => (this.written.get(x.id) || []).length >= this.settings.writeCount);
    if (everyoneDone) this.finishWrite();
    return { ok: true, count: mine.length };
  }

  finishWrite() {
    this.clearTimers();
    const playerTakes = [];
    for (const [pid, list] of this.written) list.forEach((text, i) => playerTakes.push({
      id: `p:${this.code}:${pid}:${i}`, text, deckName: "Written in this room", deckColor: "#FF6690", seed: null, source: "room", author: pid }));
    shuffle(playerTakes);
    // Interleave: room-written takes first-ish, spread through the game, topped up from decks.
    const rounds = this.settings.rounds;
    const queue = [];
    const deck = (this.deckPool || []).slice();
    while (queue.length < rounds && (playerTakes.length || deck.length)) {
      if (playerTakes.length && (queue.length % 2 === 0 || !deck.length)) queue.push(playerTakes.shift());
      else if (deck.length) queue.push(deck.shift());
    }
    this.queue = queue;
    if (!queue.length) { this.phase = "lobby"; this.bump(); return; }
    this.beginQuestion();
  }

  beginQuestion() {
    this.clearTimers();
    this.current = { take: this.queue[this.round], startedAt: now(), endsAt: now() + this.settings.timer * 1000, answers: {} };
    this.results = null;
    this.phase = "question";
    this.schedule(this.settings.timer * 1000 + 300, () => { if (this.phase === "question") this.reveal(); });
    this.bump();
  }

  answer(p, vote, predict) {
    if (this.phase !== "question") return { error: "Voting is closed." };
    if (vote !== "agree" && vote !== "disagree") return { error: "Pick agree or disagree." };
    const pr = clampInt(predict, 0, 100, -1);
    if (pr < 0) return { error: "Guess a percentage from 0 to 100." };
    if (this.current.answers[p.id]) return { error: "You've already locked in." };
    this.current.answers[p.id] = { vote, predict: pr, at: now() };
    this.bump();
    const active = [...this.players.values()].filter((x) => x.connected && !pitchgame.isPrepping(this, x));
    if (active.length && active.every((x) => this.current.answers[x.id])) this.reveal();
    return { ok: true };
  }

  crowdPct(take, extraAgree = 0, extraTotal = 0) {
    const g = this.crowd[take.id] || { a: 0, d: 0 };
    const a = g.a + extraAgree, total = g.a + g.d + extraTotal;
    if (take.seed === null || take.seed === undefined) return total >= 5 ? Math.round((a * 100) / total) : null;
    return Math.round((take.seed * SEED_WEIGHT + a * 100) / (SEED_WEIGHT + total));
  }

  reveal() {
    if (this.phase !== "question") return;
    if (storygame.interceptReveal(this)) return;
    this.clearTimers();
    const { take, answers, startedAt, endsAt } = this.current;
    const ids = Object.keys(answers).filter((id) => this.players.has(id));
    const agreeIds = ids.filter((id) => answers[id].vote === "agree");
    const n = ids.length;
    const actualPct = n ? Math.round((agreeIds.length * 100) / n) : 0;
    const minoritySide = n < 2 ? null : agreeIds.length * 2 < n ? "agree" : agreeIds.length * 2 > n ? "disagree" : null;
    const per = [];
    for (const p of this.players.values()) p.prevRank = this.rankOf(p.score);
    for (const p of this.players.values()) {
      const a = answers[p.id];
      p.lastPoints = 0;
      if (!a) { per.push({ id: p.id, name: p.name, color: p.color, avatar: p.avatar, vote: null, predict: null, points: 0 }); continue; }
      const s = scoreAnswer(a.predict, actualPct, a.at, startedAt, endsAt);
      p.score += s.points; p.lastPoints = s.points;
      p.stats.answered++;
      p.stats.speedSum += (a.at - startedAt) / 1000;
      if (s.error === 0) p.stats.exact++;
      p.stats.bestError = Math.min(p.stats.bestError, s.error);
      if (minoritySide) { if (a.vote === minoritySide) p.stats.minority++; else p.stats.majority++; }
      else if (n >= 2 && (agreeIds.length === 0 || agreeIds.length === n)) p.stats.majority++; // unanimous
      per.push({ id: p.id, name: p.name, color: p.color, avatar: p.avatar, vote: a.vote, predict: a.predict, points: s.points, error: s.error,
        minority: !!minoritySide && a.vote === minoritySide });
    }
    const answered = per.filter((x) => x.vote);
    const bestErr = answered.length ? Math.min(...answered.map((x) => x.error)) : null;
    const closest = answered.filter((x) => x.error === bestErr).map((x) => x.name);
    const avgPredict = answered.length ? Math.round(answered.reduce((s, x) => s + x.predict, 0) / answered.length) : null;
    let verdict = "SPLIT DECISION";
    if (!n) verdict = "NO VOTES";
    else if (agreeIds.length === 0 || agreeIds.length === n) verdict = "HIVE MIND";
    else if (minoritySide && Math.min(agreeIds.length, n - agreeIds.length) === 1 && n >= 3) verdict = "LONE WOLF";
    else if (minoritySide) verdict = "UNPOPULAR TAKE";
    // record votes for the global crowd estimate (room-written takes are not stored)
    if (take.source !== "room" && n) this.pendingVotes.push({ takeId: take.id, agree: agreeIds.length, disagree: n - agreeIds.length });
    this.results = {
      agree: agreeIds.length, disagree: n - agreeIds.length, voters: n, actualPct, avgPredict,
      crowd: this.crowdPct(take, agreeIds.length, n), closest, closestError: bestErr, minoritySide, verdict,
      minorityNames: per.filter((x) => x.minority).map((x) => x.name), perPlayer: per,
      author: take.author ? "Written by someone in this room" : null,
      story: storygame.revealExtra(this),
    };
    // round record for the recap video
    (this.history || (this.history = [])).push({
      take: take.text, deckName: take.deckName, fromRoom: take.source === "room", actualPct, avgPredict, verdict,
      votes: per.filter((x) => x.vote).map((x) => ({ id: x.id, choice: x.vote, predict: x.predict, points: x.points, error: x.error })),
    });
    this.phase = "reveal";
    this.bump();
  }

  // Everything the Remotion recap needs, frozen at the podium. Only shared with people in the room.
  recap() {
    if (this.phase !== "podium") return null;
    return {
      mode: "live", demo: false, room: this.code, finishedAt: new Date().toISOString(),
      players: this.ranked().map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color, score: p.score, rank: this.rankOf(p.score) })),
      rounds: this.history || [], awards: this.awards(),
    };
  }

  next() {
    const handled = pitchgame.next(this) || storygame.next(this);
    if (handled) return handled;
    if (this.phase === "question") { this.reveal(); return { ok: true }; }
    if (this.phase === "write") { this.finishWrite(); return { ok: true }; }
    if (this.phase === "reveal") {
      if (this.round + 1 >= this.queue.length && pitchgame.afterLastNormal(this)) return { ok: true };
      this.phase = this.round + 1 >= this.queue.length ? "podium" : "leaderboard";
      this.bump();
      return { ok: true };
    }
    if (this.phase === "leaderboard") {
      if (pitchgame.afterLeaderboard(this)) return { ok: true };
      this.round++; this.beginQuestion(); return { ok: true };
    }
    return { error: "Nothing to advance." };
  }

  playAgain() {
    if (this.phase !== "podium") return { error: "The game isn't over yet." };
    this.clearTimers();
    this.phase = "lobby";
    this.queue = []; this.round = 0; this.current = null; this.results = null;
    this.recapVideo = null; this.pitch = null;
    for (const p of this.players.values()) { p.score = 0; p.lastPoints = 0; }
    this.bump();
    return { ok: true };
  }

  // ---------- views ----------
  ranked() {
    return [...this.players.values()].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
  }
  rankOf(score) { return 1 + this.ranked().filter((p) => p.score > score).length; } // ties share a rank

  awards() {
    const ps = [...this.players.values()].filter((p) => p.stats.answered > 0);
    const given = new Set();
    const pitchList = pitchgame.pitchAwards(this, given);
    const pick = (title, sortFn, detail, filter = () => true) => {
      const cands = ps.filter((p) => !given.has(p.id) && filter(p)).sort(sortFn);
      if (!cands.length) return null;
      given.add(cands[0].id);
      return { title, name: cands[0].name, color: cands[0].color, avatar: cands[0].avatar, detail: detail(cands[0]) };
    };
    const list = [
      pick("Most Unpopular", (a, b) => b.stats.minority - a.stats.minority, (p) => `${p.stats.minority} unpopular take${p.stats.minority === 1 ? "" : "s"}`, (p) => p.stats.minority > 0),
      pick("Mind Reader", (a, b) => b.stats.exact - a.stats.exact || a.stats.bestError - b.stats.bestError,
        (p) => (p.stats.exact ? `${p.stats.exact} perfect read${p.stats.exact === 1 ? "" : "s"}` : `best read: ${p.stats.bestError} off`)),
      pick("Quick Draw", (a, b) => a.stats.speedSum / a.stats.answered - b.stats.speedSum / b.stats.answered,
        (p) => `${(p.stats.speedSum / p.stats.answered).toFixed(1)}s per answer`),
      pick("Mainstream Machine", (a, b) => b.stats.majority - a.stats.majority, (p) => `with the crowd ${p.stats.majority}×`, (p) => p.stats.majority > 0),
    ].filter(Boolean);
    if (pitchList.length) return [...pitchList, ...list].slice(0, 6);
    return list;
  }

  baseView() {
    const t = this.current && this.current.take;
    return {
      code: this.code, phase: this.phase, version: this.version, serverNow: now(),
      round: this.round + 1, total: this.queue.length || this.settings.rounds,
      take: t ? { text: t.text, deckName: t.deckName, deckColor: t.deckColor, fromRoom: t.source === "room" } : null,
      endsAt: this.phase === "question" ? this.current.endsAt : this.phase === "write" ? this.writeEndsAt
        : this.phase === "prep-wait" && this.pitch ? this.pitch.prepEndsAt
        : ["pitch-vote", "pitch", "qa", "pitch-vote2"].includes(this.phase) && this.pitch && this.pitch.cur ? this.pitch.cur.endsAt
        : storygame.endsAt(this),
      title: this.title || undefined,
      recapVideo: this.phase === "podium" && this.recapVideo ? this.recapVideo : undefined,
    };
  }

  hostView() {
    const v = this.baseView();
    v.joinUrl = `${this.publicUrl}/?room=${this.code}`;
    v.joinHost = this.publicUrl.replace(/^https?:\/\//, "");
    v.qrUrl = `${this.publicUrl}/qr/${this.code}.png`;
    v.settings = this.settings;
    v.customDecks = this.settings.customDecks.map((c) => ({ code: c, title: this.customDecks[c] ? this.customDecks[c].title : c,
      takes: this.customDecks[c] ? this.customDecks[c].takes.length : 0 }));
    v.players = this.ranked().map((p) => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar, score: p.score, lastPoints: p.lastPoints,
      connected: p.connected, rank: this.rankOf(p.score), skipPitch: !!p.skipPitch, bot: p.bot || undefined,
      answered: this.phase === "question" ? !!this.current.answers[p.id] : undefined,
      written: this.phase === "write" ? (this.written.get(p.id) || []).length : undefined }));
    v.answeredCount = this.phase === "question" ? Object.keys(this.current.answers).length : 0;
    v.writtenCount = this.phase === "write" ? [...this.written.values()].reduce((s, l) => s + l.length, 0) : 0;
    v.writeTarget = [...this.players.values()].filter((p) => !p.bot).length * this.settings.writeCount;
    v.results = this.results;
    if (this.phase === "podium") v.awards = this.awards();
    v.pitch = pitchgame.hostExtra(this, pitchgame.baseView(this, null));
    v.story = storygame.hostExtra(this);
    return v;
  }

  playerView(p) {
    const v = this.baseView();
    v.you = { id: p.id, name: p.name, color: p.color, avatar: p.avatar, score: p.score, rank: this.rankOf(p.score), lastPoints: p.lastPoints,
      prevRank: p.prevRank || this.rankOf(p.score) };
    v.playerCount = this.players.size;
    if (this.phase === "question") {
      const a = this.current.answers[p.id];
      v.myAnswer = a ? { vote: a.vote, predict: a.predict } : null;
    }
    if (this.phase === "write") {
      v.myTakes = this.written.get(p.id) || [];
      v.writeCount = this.settings.writeCount;
    }
    if (this.results && (this.phase === "reveal" || this.phase === "leaderboard" || this.phase === "podium")) {
      const mine = this.results.perPlayer.find((x) => x.id === p.id);
      v.result = { actualPct: this.results.actualPct, verdict: this.results.verdict, mine: mine || null };
    }
    if (this.phase === "podium") v.awards = this.awards();
    v.pitch = pitchgame.playerExtra(this, p, pitchgame.baseView(this, p.id));
    v.story = storygame.playerExtra(this, p);
    if (this.results && v.result) v.result.story = this.results.story || null;
    return v;
  }
}

function clampInt(v, lo, hi, dflt) {
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, n));
}

class Rooms {
  constructor() { this.map = new Map(); }
  create(opts) {
    const r = new Room(opts);
    do r.code = makeCode(4); while (this.map.has(r.code));
    this.map.set(r.code, r);
    return r;
  }
  get(code) { return this.map.get(String(code || "").toUpperCase()) || null; }
  sweep(maxIdleMs = 2 * 60 * 60 * 1000) {
    for (const [code, r] of this.map) if (now() - r.touched > maxIdleMs || r.phase === "closed") { r.clearTimers(); this.map.delete(code); }
  }
}

module.exports = { Room, Rooms, scoreAnswer, PLAYER_COLORS, MAX_PLAYERS, AVATARS };

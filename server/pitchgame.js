// Pitch rounds (Pitch Mode, Phase 1): presenters are dealt an unpopular take, prep while everyone else plays
// quick normal rounds, then each defends their take live with slides. The room votes before and after;
// the presenter scores on the swing, the audience on predicting it.
//
// Room phases added: "deal" -> (normal rounds during prep) -> "prep-wait"? -> per presenter:
//   "pitch-vote" -> "pitch" -> "qa"? -> "pitch-vote2" -> "swing" -> "leaderboard" -> next presenter | "podium"
const crypto = require("crypto");
const { DEALABLE, prebuilt, makeItMine } = require("./pitch");
const { checkTake } = require("./content");

const DEAL_MS = 5000;          // card-dealing animation on the big screen
const SWAP_MS = 20000;         // presenters may swap their take once in this window
const VOTE_MS = 30000;         // before-vote window
const VOTE2_MS = 25000;        // after-vote window
const SMALL_ROOM = 6;          // fewer voters than this: head-count scoring
const REACTIONS = ["fire", "laugh", "eyeroll", "clap"];
const now = () => Date.now();
const qid = () => crypto.randomBytes(4).toString("hex");

function clampInt(v, lo, hi, d) {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
}

function defaultSettings() {
  return { on: false, prep: 120, length: 180, qa: 60, hotseat: false, maxPresenters: 6 };
}
function applySettings(cur, s) {
  if (!s || typeof s !== "object") return cur;
  return {
    on: s.on !== undefined ? !!s.on : cur.on,
    prep: s.prep !== undefined ? clampInt(s.prep, 60, 300, cur.prep) : cur.prep,
    length: s.length !== undefined ? clampInt(s.length, 60, 300, cur.length) : cur.length,
    qa: s.qa !== undefined ? clampInt(s.qa, 0, 180, cur.qa) : cur.qa,
    hotseat: s.hotseat !== undefined ? !!s.hotseat : cur.hotseat,
    maxPresenters: s.maxPresenters !== undefined ? clampInt(s.maxPresenters, 1, 6, cur.maxPresenters) : cur.maxPresenters,
  };
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const freshStats = () => ({ voted: 0, switches: 0, toward: 0, predErrors: [], presented: null, upvotesReceived: 0 });

// ---------- start ----------
// Called from Room.start(). Returns {error} if pitch rounds can't run.
function startPitch(room) {
  const ps = room.settings.pitch;
  if (!ps.on) { room.pitch = null; return {}; }
  if (room.players.size < 3) return { error: "Pitch rounds need at least 3 players: one presenter and two voters." };
  const pool = shuffle([...room.players.values()].filter((p) => !p.skipPitch && p.connected));
  if (!pool.length) return { error: "Everyone tapped Skip me. Someone has to pitch!" };
  const chosen = pool.slice(0, ps.maxPresenters);
  // Takes from the room's own decks that have slides go first (the host chose them), then built-in takes.
  const custom = [];
  for (const code of room.settings.customDecks || []) {
    const d = room.customDecks[code];
    if (!d || !d.pitch) continue;
    d.takes.forEach((text, i) => { const sd = d.pitch[i]; if (sd && sd.slides && sd.slides.length) custom.push({ id: `c:${code}:${i}`, text, crowd: null, slides: sd }); });
  }
  room.pitchCustom = Object.fromEntries(custom.map((t) => [t.id, t]));
  const takes = [...shuffle(custom), ...shuffle(DEALABLE.filter((o) => room.settings.decks.includes(o.deck)).slice())];
  const fallback = shuffle(DEALABLE.slice());
  const used = new Set();
  const draw = () => {
    const t = takes.find((o) => !used.has(o.id)) || fallback.find((o) => !used.has(o.id));
    if (t) used.add(t.id);
    return t;
  };
  room.pitch = {
    state: ps.hotseat ? "ready" : "prep",
    dealtAt: now(),
    prepEndsAt: ps.hotseat ? now() : now() + DEAL_MS + ps.prep * 1000,
    presenters: chosen.map((p) => {
      const t = draw();
      return { id: p.id, takeId: t.id, take: t.text, start: t.crowd, swapsLeft: ps.hotseat ? 0 : 1, deck: deckOf(room, t.id), source: t.slides ? "custom" : "prebuilt",
        ready: !!ps.hotseat, making: false, error: null };
    }),
    used, draw, idx: -1, cur: null, rounds: [],
  };
  for (const p of room.players.values()) p.pstats = freshStats();
  room.phase = "deal";
  room.schedule(DEAL_MS, () => {
    if (room.phase !== "deal") return;
    if (ps.hotseat) beginPitchRound(room, 0);
    else if (room.queue.length) room.beginQuestion();
    else enterPrepWait(room);
  });
  room.bump();
  return { ok: true };
}

// A take's slides: a room deck's own slides, or the built-in ready-made deck.
function deckOf(room, takeId) {
  const c = room.pitchCustom && room.pitchCustom[takeId];
  if (c) return { source: "custom", take: c.text, theme: c.slides.theme || "spicy", slides: JSON.parse(JSON.stringify(c.slides.slides)) };
  return prebuilt(takeId);
}

const presenterOf = (room, pid) => room.pitch && room.pitch.presenters.find((x) => x.id === pid);
const prepDone = (room) => !!room.pitch && (now() >= room.pitch.prepEndsAt || room.pitch.presenters.every((x) => x.ready || !room.players.has(x.id)));
// While presenters prep, normal rounds don't wait for them.
const isPrepping = (room, p) => !!room.pitch && room.pitch.state === "prep" && !!presenterOf(room, p.id);

function enterPrepWait(room) {
  room.clearTimers();
  room.phase = "prep-wait";
  const left = Math.max(0, room.pitch.prepEndsAt - now());
  room.schedule(left + 200, () => { if (room.phase === "prep-wait") startPitches(room); });
  room.bump();
}

function startPitches(room) {
  room.pitch.state = "pitching";
  for (const pr of room.pitch.presenters) pr.ready = true;
  beginPitchRound(room, 0);
}

// Called from Room.next() when leaving a leaderboard while pitch rounds are pending. Returns true if handled.
function afterLeaderboard(room) {
  const pt = room.pitch;
  if (!pt) return false;
  if (pt.state === "prep") {
    if (prepDone(room)) { startPitches(room); return true; }
    if (room.round + 1 >= room.queue.length) { enterPrepWait(room); return true; }
    return false; // keep playing normal rounds
  }
  if (pt.state === "pitching" || pt.state === "ready") {
    const nextIdx = pt.idx + 1;
    const nextP = pt.presenters.slice(nextIdx).findIndex((x) => room.players.has(x.id));
    if (nextP >= 0) beginPitchRound(room, nextIdx + nextP);
    else { pt.state = "done"; room.phase = "podium"; room.bump(); }
    return true;
  }
  return false;
}

// Normal question queue ran out (reveal -> would be podium). Returns true if handled.
function afterLastNormal(room) {
  const pt = room.pitch;
  if (!pt || pt.state === "done") return false;
  room.phase = "leaderboard"; // show standings, then the pitches start from afterLeaderboard
  room.bump();
  return true;
}

// ---------- a presenter's round ----------
function beginPitchRound(room, i) {
  const pt = room.pitch;
  room.clearTimers();
  pt.state = "pitching";
  pt.idx = i;
  const pr = pt.presenters[i];
  pt.cur = { i, presenterId: pr.id, before: {}, after: {}, slide: 0, questions: [], qPick: null, reactions: [], lastReact: {},
    voteOpenedAt: now(), endsAt: now() + VOTE_MS, results: null, deck: pr.deck || deckOf(room, pr.takeId) };
  room.phase = "pitch-vote";
  room.schedule(VOTE_MS + 200, () => { if (room.phase === "pitch-vote") beginPitch(room); });
  room.bump();
}

function eligibleVoters(room) {
  const pid = room.pitch.cur.presenterId;
  return [...room.players.values()].filter((p) => p.id !== pid && p.connected);
}

function beginPitch(room) {
  const pt = room.pitch, c = pt.cur;
  room.clearTimers();
  room.phase = "pitch";
  c.endsAt = now() + room.settings.pitch.length * 1000;
  room.schedule(room.settings.pitch.length * 1000 + 200, () => { if (room.phase === "pitch") endPitch(room); });
  room.bump();
}

function endPitch(room) {
  room.clearTimers();
  const c = room.pitch.cur, qa = room.settings.pitch.qa;
  if (qa > 0) {
    room.phase = "qa";
    c.endsAt = now() + qa * 1000;
    if (!c.qPick) { const top = topQuestions(c)[0]; if (top) c.qPick = top.id; }
    room.schedule(qa * 1000 + 200, () => { if (room.phase === "qa") beginVote2(room); });
    room.bump();
  } else beginVote2(room);
}

function beginVote2(room) {
  room.clearTimers();
  const c = room.pitch.cur;
  room.phase = "pitch-vote2";
  c.endsAt = now() + VOTE2_MS;
  room.schedule(VOTE2_MS + 200, () => { if (room.phase === "pitch-vote2") revealSwing(room); });
  room.bump();
}

// ---------- scoring ----------
function revealSwing(room) {
  if (room.phase !== "pitch-vote2") return;
  room.clearTimers();
  const pt = room.pitch, c = pt.cur;
  const pr = pt.presenters[c.i];
  const presenter = room.players.get(c.presenterId);
  const both = Object.keys(c.before).filter((id) => c.after[id] && room.players.has(id) && id !== c.presenterId);
  const n = both.length;
  const beforeAgree = both.filter((id) => c.before[id].vote === "agree").length;
  const afterAgree = both.filter((id) => c.after[id] === "agree").length;
  const beforePct = n ? Math.round((beforeAgree * 100) / n) : 0;
  const afterPct = n ? Math.round((afterAgree * 100) / n) : 0;
  const toward = [], away = [];
  let net = 0;
  for (const id of both) {
    const p = room.players.get(id), b = c.before[id].vote, a = c.after[id];
    p.pstats.voted++;
    if (b === a) continue;
    p.pstats.switches++;
    if (a === "agree") {
      p.pstats.toward++;
      // Friend guard: someone who has switched toward the presenter in every pitch round (2+) counts half.
      const w = p.pstats.voted >= 2 && p.pstats.toward === p.pstats.voted ? 0.5 : 1;
      net += w; toward.push({ id, name: p.name, avatar: p.avatar, color: p.color, weight: w });
    } else { net -= 1; away.push({ id, name: p.name, avatar: p.avatar, color: p.color }); }
  }
  const swing = n ? Math.round((net / n) * 100) : 0;
  const small = n < SMALL_ROOM;
  const presenterPoints = n ? Math.max(0, small ? Math.round(net * 400) : swing * 50) : 0;
  let verdict = "ROOM HELD";
  if (!n) verdict = "NO VOTES";
  else if (small ? net >= 1 : swing >= 10) verdict = "MIND CHANGER";
  else if (small ? net <= -1 : swing <= -10) verdict = "BACKFIRED";
  for (const p of room.players.values()) { p.prevRank = room.rankOf(p.score); p.lastPoints = 0; }
  const per = [];
  for (const p of room.players.values()) {
    if (p.id === c.presenterId) continue;
    const b = c.before[p.id];
    let pts = 0, err = null;
    if (b && n) {
      err = Math.abs(b.predict - afterPct);
      pts = Math.round(Math.max(0, 1000 * (1 - err / 50)));
      p.pstats.predErrors.push(err);
    }
    p.score += pts; p.lastPoints = pts;
    per.push({ id: p.id, name: p.name, avatar: p.avatar, color: p.color, before: b ? b.vote : null, after: c.after[p.id] || null,
      predict: b ? b.predict : null, error: err, points: pts, switched: !!(b && c.after[p.id] && b.vote !== c.after[p.id]) });
  }
  if (presenter) {
    presenter.score += presenterPoints; presenter.lastPoints = presenterPoints;
    const ups = c.questions.reduce((s, q) => s + q.votes.size, 0);
    presenter.pstats.presented = { swing, start: beforePct, net, small };
    presenter.pstats.upvotesReceived += ups;
  }
  c.results = { n, beforePct, afterPct, swing, net, small, verdict, presenterPoints, toward, away, perPlayer: per,
    presenter: presenter ? { id: presenter.id, name: presenter.name, avatar: presenter.avatar, color: presenter.color } : null,
    take: pr.take, avgPredict: per.filter((x) => x.predict !== null).length
      ? Math.round(per.filter((x) => x.predict !== null).reduce((s, x) => s + x.predict, 0) / per.filter((x) => x.predict !== null).length) : null };
  pt.rounds.push(c.results);
  (room.history || (room.history = [])).push({ type: "pitch", take: pr.take, deckName: "Pitch round", presenter: c.results.presenter,
    beforePct, afterPct, swing, net, small, verdict, voters: n, points: presenterPoints,
    toward: toward.map((x) => x.id), away: away.map((x) => x.id), avgPredict: c.results.avgPredict });
  room.phase = "swing";
  room.bump();
}

// ---------- host "next" ----------
function next(room) {
  switch (room.phase) {
    case "deal": room.clearTimers(); if (room.settings.pitch.hotseat) beginPitchRound(room, 0); else if (room.queue.length) room.beginQuestion(); else enterPrepWait(room); return { ok: true };
    case "prep-wait": startPitches(room); return { ok: true };
    case "pitch-vote": beginPitch(room); return { ok: true };
    case "pitch": endPitch(room); return { ok: true };
    case "qa": beginVote2(room); return { ok: true };
    case "pitch-vote2": revealSwing(room); return { ok: true };
    case "swing": room.phase = "leaderboard"; room.bump(); return { ok: true };
    default: return null;
  }
}

// ---------- player / presenter actions ----------
function topQuestions(c) {
  return c.questions.slice().sort((a, b) => b.votes.size - a.votes.size || a.at - b.at);
}

const PITCH_ACTIONS = new Set(["skip", "swap", "useDeck", "make", "ready", "slide", "endPitch", "pvote", "pvote2", "question", "upvote", "pickQ", "react"]);

async function action(room, p, isHost, msg) {
  const pt = room.pitch, t = msg.type;
  if (!PITCH_ACTIONS.has(t)) return null; // not a pitch action: the normal handlers take it
  if (t === "skip") {
    if (!p) return { error: "Only players can skip." };
    if (room.phase !== "lobby") return { error: "You can change this in the lobby." };
    p.skipPitch = !!msg.on; room.bump(); return { ok: true };
  }
  if (!pt) return { error: "Pitch rounds aren't on in this game." };
  const mine = p && presenterOf(room, p.id);
  if (t === "swap") {
    if (!mine) return { error: "Only presenters can swap." };
    if (mine.swapsLeft < 1) return { error: "You've used your swap." };
    if (now() > pt.dealtAt + DEAL_MS + SWAP_MS) return { error: "The swap window has closed." };
    const nt = pt.draw();
    if (!nt) return { error: "No more takes to swap to." };
    Object.assign(mine, { takeId: nt.id, take: nt.text, start: nt.crowd, deck: deckOf(room, nt.id), source: nt.slides ? "custom" : "prebuilt", swapsLeft: mine.swapsLeft - 1, ready: false, error: null });
    room.bump(); return { ok: true };
  }
  if (t === "useDeck") {
    if (!mine) return { error: "Only presenters have slides." };
    mine.deck = deckOf(room, mine.takeId); mine.source = room.pitchCustom && room.pitchCustom[mine.takeId] ? "custom" : "prebuilt"; mine.error = null; room.bump(); return { ok: true };
  }
  if (t === "make") {
    if (!mine) return { error: "Only presenters have slides." };
    if (pt.state !== "prep") return { error: "Prep time is over." };
    if (mine.making) return { error: "Already making your slides…" };
    mine.making = true; mine.error = null; room.bump();
    const takeId = mine.takeId;
    const r = await makeItMine(takeId, msg.answers || {}, deckOf(room, takeId));
    mine.making = false;
    if (mine.takeId !== takeId) { room.bump(); return { error: "You swapped takes while we were writing. Try again." }; }
    if (r.error) { mine.error = r.error; room.bump(); return { error: r.error }; }
    mine.deck = r.deck; mine.source = "mine"; room.bump();
    return { ok: true, ai: !!r.deck.ai };
  }
  if (t === "ready") {
    if (!mine) return { error: "Only presenters get ready." };
    mine.ready = msg.on !== false; room.bump();
    return { ok: true };
  }
  const c = pt.cur;
  if (t === "slide") {
    if (!c || room.phase !== "pitch") return { error: "Slides move during the pitch." };
    if (!isHost && (!p || p.id !== c.presenterId)) return { error: "Only the presenter moves the slides." };
    c.slide = clampInt(msg.index, 0, (c.deck ? c.deck.slides.length : 1) - 1, c.slide);
    room.bump(); return { ok: true };
  }
  if (t === "endPitch") {
    if (!c || room.phase !== "pitch") return { error: "Not pitching right now." };
    if (!isHost && (!p || p.id !== c.presenterId)) return { error: "Only the presenter can end the pitch." };
    endPitch(room); return { ok: true };
  }
  if (t === "pvote") {
    if (room.phase !== "pitch-vote") return { error: "The first vote is closed." };
    if (!p || p.id === c.presenterId) return { error: "Presenters don't vote on their own pitch." };
    if (msg.vote !== "agree" && msg.vote !== "disagree") return { error: "Pick agree or disagree." };
    const pr = clampInt(msg.predict, 0, 100, -1);
    if (pr < 0) return { error: "Guess a percentage from 0 to 100." };
    if (c.before[p.id]) return { error: "You've already locked in." };
    c.before[p.id] = { vote: msg.vote, predict: pr };
    room.bump();
    if (eligibleVoters(room).every((x) => c.before[x.id])) beginPitch(room);
    return { ok: true };
  }
  if (t === "pvote2") {
    if (room.phase !== "pitch-vote2") return { error: "The second vote isn't open." };
    if (!p || p.id === c.presenterId) return { error: "Presenters don't vote on their own pitch." };
    if (msg.vote !== "agree" && msg.vote !== "disagree") return { error: "Pick agree or disagree." };
    if (c.after[p.id]) return { error: "You've already locked in." };
    c.after[p.id] = msg.vote;
    room.bump();
    if (eligibleVoters(room).every((x) => c.after[x.id])) revealSwing(room);
    return { ok: true };
  }
  if (t === "question") {
    if (!c || (room.phase !== "pitch" && room.phase !== "qa")) return { error: "Questions open during the pitch." };
    if (!p || p.id === c.presenterId) return { error: "You're the one answering questions!" };
    if (c.questions.filter((q) => q.by === p.id).length >= 3) return { error: "Three questions each per pitch." };
    const ck = checkTake(String(msg.text || ""));
    if (!ck.ok) return { error: ck.error.replace(/Takes/g, "Questions").replace(/takes/g, "questions") };
    c.questions.push({ id: qid(), by: p.id, name: p.name, text: ck.text, votes: new Set(), at: now() });
    room.bump(); return { ok: true };
  }
  if (t === "upvote") {
    if (!c || !p) return { error: "Nothing to upvote." };
    const q = c.questions.find((x) => x.id === msg.id);
    if (!q) return { error: "That question is gone." };
    if (q.by === p.id) return { error: "You can't upvote your own question." };
    if (q.votes.has(p.id)) q.votes.delete(p.id); else q.votes.add(p.id);
    room.bump(); return { ok: true };
  }
  if (t === "pickQ") {
    if (!c || (room.phase !== "qa" && room.phase !== "pitch")) return { error: "Questions are picked during Q&A." };
    if (!isHost && (!p || p.id !== c.presenterId)) return { error: "Only the presenter or host picks questions." };
    if (!c.questions.find((x) => x.id === msg.id)) return { error: "That question is gone." };
    c.qPick = msg.id; room.bump(); return { ok: true };
  }
  if (t === "react") {
    if (!c || room.phase !== "pitch" || !p || p.id === c.presenterId) return { error: "Reactions are for the audience during a pitch." };
    if (!REACTIONS.includes(msg.kind)) return { error: "Unknown reaction." };
    if (now() - (c.lastReact[p.id] || 0) < 1200) return { ok: true, throttled: true };
    c.lastReact[p.id] = now();
    c.reactions.push({ id: qid(), kind: msg.kind, at: now() });
    if (c.reactions.length > 30) c.reactions.splice(0, c.reactions.length - 30);
    room.bump(); return { ok: true };
  }
  return null; // not a pitch action
}

// ---------- views ----------
function qView(c, viewerId) {
  return topQuestions(c).slice(0, 12).map((q) => ({ id: q.id, name: q.name, text: q.text, votes: q.votes.size, mine: q.by === viewerId, upvoted: q.votes.has(viewerId) }));
}

// Shared by host and players. Never includes before/after votes of others or undealt takes.
function baseView(room, viewerId) {
  const pt = room.pitch;
  if (!pt) return room.settings.pitch.on ? { on: true, state: "lobby" } : undefined;
  const v = { on: true, state: pt.state, hotseat: !!room.settings.pitch.hotseat, prepEndsAt: pt.prepEndsAt, swapUntil: pt.dealtAt + DEAL_MS + SWAP_MS,
    total: pt.presenters.length, index: pt.idx + 1,
    presenters: pt.presenters.map((x) => { const p = room.players.get(x.id); return p ? { id: p.id, name: p.name, avatar: p.avatar, color: p.color, ready: x.ready, making: x.making } : null; }).filter(Boolean) };
  const c = pt.cur;
  if (c && ["pitch-vote", "pitch", "qa", "pitch-vote2", "swing", "leaderboard"].includes(room.phase)) {
    const pr = pt.presenters[c.i], p = room.players.get(c.presenterId);
    v.cur = {
      presenter: p ? { id: p.id, name: p.name, avatar: p.avatar, color: p.color } : null,
      take: pr.take, slideIndex: c.slide, slideCount: c.deck ? c.deck.slides.length : 0,
      slide: c.deck && room.phase === "pitch" ? publicSlide(c.deck.slides[c.slide]) : null, theme: (c.deck && c.deck.theme) || "spicy",
      endsAt: c.endsAt, beforeCount: Object.keys(c.before).length, afterCount: Object.keys(c.after).length,
      eligible: eligibleVoters(room).length, questions: qView(c, viewerId),
      qPick: c.qPick ? (qView(c, viewerId).find((q) => q.id === c.qPick) || null) : null,
      results: room.phase === "swing" || room.phase === "leaderboard" ? c.results : null,
    };
  }
  return v;
}
// What the big screen gets: everything but the speaker note.
const publicSlide = (s) => s && { layout: s.layout, kicker: s.kicker, headline: s.headline, body: s.body,
  media: s.media, texts: s.texts, bg: s.bg, transition: s.transition, credit: s.credit, sources: s.sources && s.sources.map((x) => ({ title: x.title })) };

function hostExtra(room, v) {
  const c = room.pitch && room.pitch.cur;
  if (v && v.cur && c) v.cur.reactions = c.reactions.filter((r) => now() - r.at < 4000);
  return v;
}

function playerExtra(room, p, v) {
  if (!v) return v;
  const pt = room.pitch;
  v.skip = !!p.skipPitch;
  if (!pt) return v;
  const mine = presenterOf(room, p.id);
  if (mine) v.me = { take: mine.take, start: mine.start, swapsLeft: mine.swapsLeft, ready: mine.ready, making: mine.making, error: mine.error,
    source: mine.source, deck: mine.deck, done: pt.rounds.some((r) => r.presenter && r.presenter.id === p.id) };
  const c = pt.cur;
  if (c && v.cur) {
    v.cur.isMe = c.presenterId === p.id;
    if (v.cur.isMe && c.deck) v.cur.deck = c.deck; // presenter's remote sees every slide + notes
    v.cur.myBefore = c.before[p.id] || null;
    v.cur.myAfter = c.after[p.id] || null;
    if (v.cur.results) v.cur.mine = v.cur.isMe ? { presenter: true, points: v.cur.results.presenterPoints } : (v.cur.results.perPlayer.find((x) => x.id === p.id) || null);
  }
  return v;
}

// ---------- awards ----------
function pitchAwards(room, given) {
  const pt = room.pitch;
  if (!pt || !pt.rounds.length) return [];
  const ps = [...room.players.values()];
  const out = [];
  const add = (title, emoji, p, detail) => { if (p && !given.has(p.id)) { given.add(p.id); out.push({ title, emoji, name: p.name, color: p.color, avatar: p.avatar, detail }); } };
  const presenters = ps.filter((p) => p.pstats && p.pstats.presented);
  const best = presenters.filter((p) => p.pstats.presented.net > 0).sort((a, b) => b.pstats.presented.swing - a.pstats.presented.swing)[0];
  if (best) add("Silver Tongue", "🎤", best, best.pstats.presented.small ? `changed ${best.pstats.presented.net} mind${best.pstats.presented.net === 1 ? "" : "s"}` : `swung the room ${best.pstats.presented.swing} points`);
  const devil = presenters.filter((p) => p.pstats.presented.net > 0 && !given.has(p.id)).sort((a, b) => a.pstats.presented.start - b.pstats.presented.start)[0];
  if (devil) add("Devil's Advocate", "😈", devil, `started with ${devil.pstats.presented.start}% on side`);
  const open = ps.filter((p) => p.pstats && p.pstats.switches > 0 && !given.has(p.id)).sort((a, b) => b.pstats.switches - a.pstats.switches)[0];
  if (open) add("Open Mind", "🔄", open, `changed their vote ${open.pstats.switches}×`);
  const wall = ps.filter((p) => p.pstats && p.pstats.voted >= 2 && p.pstats.switches === 0 && !given.has(p.id))[0];
  if (wall) add("Brick Wall", "🧱", wall, `never budged in ${wall.pstats.voted} pitches`);
  const avg = (p) => p.pstats.predErrors.reduce((s, x) => s + x, 0) / p.pstats.predErrors.length;
  const seer = ps.filter((p) => p.pstats && p.pstats.predErrors.length && !given.has(p.id)).sort((a, b) => avg(a) - avg(b))[0];
  if (seer) add("Fortune Teller", "🔮", seer, `guessed the swing within ${Math.round(avg(seer))} points`);
  const hot = presenters.filter((p) => p.pstats.upvotesReceived > 0 && !given.has(p.id)).sort((a, b) => b.pstats.upvotesReceived - a.pstats.upvotesReceived)[0];
  if (hot) add("Hot Seat", "🔥", hot, `${hot.pstats.upvotesReceived} upvotes on their Q&A`);
  return out;
}

module.exports = { defaultSettings, applySettings, startPitch, next, action, afterLeaderboard, afterLastNormal, isPrepping, baseView, hostExtra, playerExtra, pitchAwards, REACTIONS };

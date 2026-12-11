// Spicy Takes load simulation: 100 simulated people using the live game at once.
//   10 hosts (browser-host protocol), 75 players in 10 rooms, 5 deck makers, 10 casual visitors.
//   Players include reconnects, late joiners, leavers, AFK players and bad input; hosts add custom decks,
//   run write rounds, play again, and wait on the podium for the recap video.
// Usage: node tools/loadtest.js BASE OUT.json [--token T] [--rooms 10] [--quick]
const fs = require("fs");
const WebSocket = require("ws");

const args = process.argv.slice(2);
const BASE = (args[0] || "http://localhost:8090").replace(/\/$/, "");
const OUT = args[1] || "loadtest.json";
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : d; };
const TOKEN = opt("token", process.env.LOADTEST_TOKEN || "");
const QUICK = args.includes("--quick");
const RECAP_WAIT_MS = Number(opt("recap-wait", QUICK ? 60000 : 12 * 60000));
const WS_URL = BASE.replace(/^http/, "ws") + "/ws";
const T0 = Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const now = () => Date.now();
const log = (...m) => console.log(`[${((now() - T0) / 1000).toFixed(1).padStart(6)}s]`, ...m);

// ---------------- metrics ----------------
const M = {
  http: {}, // route -> {n, ms[], status:{}}
  ack: [], // ws action round-trip ms
  fanout: [], // host action -> each player's state arrival ms
  wsConnect: [], wsErrors: 0, wsDrops: 0, reconnects: { tried: 0, ok: 0 },
  expected: {}, // label -> {ok, bad}
  unexpected: [], // descriptions
  games: [], // per-room summary
  recap: [], // {room, podiumAt, readyAt, status}
  people: { hosts: 0, players: 0, deckMakers: 0, visitors: 0 },
};
function routeKey(method, path) {
  return method + " " + path.replace(/\?.*$/, "")
    .replace(/\/api\/rooms\/[A-Z0-9]{4}/, "/api/rooms/:code").replace(/\/api\/decks\/[A-Z0-9]{6}/, "/api/decks/:code")
    .replace(/\/qr\/[A-Z0-9]{4}\.png/, "/qr/:code.png").replace(/\/recap\/[A-Za-z0-9]{16}/, "/recap/:id")
    .replace(/\/api\/recaps\/[A-Za-z0-9]{16}/, "/api/recaps/:id").replace(/\/g\/[A-Z0-9]+/, "/g/:id");
}
async function http(method, path, body, headers = {}) {
  const t = now();
  const k = routeKey(method, path);
  const m = (M.http[k] = M.http[k] || { n: 0, ms: [], status: {} });
  let status = 0, data = null;
  try {
    const r = await fetch(path.startsWith("http") ? path : BASE + path, {
      method, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000),
      headers: { ...(body ? { "content-type": "application/json" } : {}), ...(TOKEN ? { "x-loadtest": TOKEN } : {}), ...headers },
    });
    status = r.status;
    const ct = r.headers.get("content-type") || "";
    data = ct.includes("json") ? await r.json() : await r.arrayBuffer();
  } catch (e) { status = e.name === "TimeoutError" ? "timeout" : "neterr"; }
  m.n++; m.ms.push(now() - t); m.status[status] = (m.status[status] || 0) + 1;
  return { status, data, ok: status >= 200 && status < 300 };
}
function expect(label, cond, detail) {
  const e = (M.expected[label] = M.expected[label] || { ok: 0, bad: 0 });
  if (cond) e.ok++; else { e.bad++; M.unexpected.push(`${label}: ${detail || ""}`.slice(0, 300)); }
  return cond;
}

// ---------------- live connection (same protocol as the web clients) ----------------
class Conn {
  constructor(code, token, label) {
    Object.assign(this, { code, token, label, state: null, seq: 0, pending: new Map(), listeners: new Set(), closed: false });
  }
  open() {
    return new Promise((resolve) => {
      const t = now();
      const ws = (this.ws = new WebSocket(WS_URL, { headers: TOKEN ? { "x-loadtest": TOKEN } : {} }));
      let first = true;
      ws.on("open", () => ws.send(JSON.stringify({ type: "hello", code: this.code, token: this.token })));
      ws.on("message", (buf) => {
        const m = JSON.parse(buf.toString());
        if (m.type === "state") {
          if (first) { first = false; M.wsConnect.push(now() - t); resolve(true); }
          this.state = m.state; this.state._at = now();
          for (const fn of this.listeners) fn(m.state);
        } else if (m.type === "ack" && this.pending.has(m.id)) { this.pending.get(m.id)(m); this.pending.delete(m.id); }
        else if (m.type === "error") { if (first) { first = false; resolve(false); } this.fatal = m.error; }
      });
      ws.on("error", () => { M.wsErrors++; if (first) { first = false; resolve(false); } });
      ws.on("close", () => { if (!this.closed && !this.dropping) { M.wsDrops++; M.unexpected.push(`ws closed by server: ${this.label} ${this.fatal || ""}`); } this.dropping = false; if (first) { first = false; resolve(false); } });
    });
  }
  act(action) {
    return new Promise((resolve) => {
      if (!this.ws || this.ws.readyState !== 1) return resolve({ error: "not connected" });
      const id = ++this.seq, t = now();
      const timer = setTimeout(() => { this.pending.delete(id); resolve({ error: "ack timeout" }); }, 15000);
      this.pending.set(id, (m) => { clearTimeout(timer); M.ack.push(now() - t); resolve(m); });
      this.ws.send(JSON.stringify({ type: "action", id, action }));
    });
  }
  waitFor(pred, ms = 120000) {
    return new Promise((resolve) => {
      if (this.state && pred(this.state)) return resolve(this.state);
      const fn = (s) => { if (pred(s)) { this.listeners.delete(fn); clearTimeout(t); resolve(s); } };
      const t = setTimeout(() => { this.listeners.delete(fn); resolve(null); }, ms);
      this.listeners.add(fn);
    });
  }
  close() { this.closed = true; try { this.ws.close(); } catch {} }
  drop() { this.dropping = true; try { this.ws.terminate(); } catch {} } // simulate a phone losing signal
}

// ---------------- content ----------------
const NAMES = ["Sam", "Priya", "Jo", "Marcus", "Ana", "Lee", "Maya", "Leo", "Zoe", "Omar", "Kai", "Nina", "Theo", "Ivy", "Raj", "Bea",
  "Finn", "Lola", "Ezra", "Mina", "Ty", "Ada", "Jules", "Rosa", "Ben", "Cleo", "Dev", "Hana", "Iris", "Ola", "Pia", "Quinn"];
const AVATARS = ["disco", "pickle", "gamepad", "egg", "popcorn", "skate", "bolt", "planet"];
const TAKES = ["Pineapple belongs on pizza.", "Cereal is a soup.", "Naps should be mandatory at work.", "Socks with sandals are fine.",
  "Group chats should have a mute-all button.", "Breakfast for dinner beats dinner.", "Cats are better roommates than people.",
  "The middle seat gets both armrests.", "Remote work is overrated.", "Board games beat video games.", "Ketchup goes on everything.",
  "Mornings are the best part of the day.", "Small talk is a skill worth learning.", "Every party needs karaoke.", "Movies are too long now."];

// ---------------- personas ----------------
const ROOM_SIZES = QUICK ? [5, 4] : [12, 10, 9, 8, 8, 7, 7, 6, 5, 3];
const roomPlans = ROOM_SIZES.map((size, i) => ({
  i, size,
  rounds: QUICK ? 3 : [5, 6, 5, 8, 5, 5, 6, 5, 5, 4][i % 10],
  timer: [20, 15, 20, 25, 20, 15, 20, 20, 30, 20][i % 10],
  writeRound: [1, 4, 7].includes(i),
  customDeck: [0, 2, 3, 5, 8].includes(i),
  playAgain: [1, 6].includes(i),
  decks: pick([["classic", "food"], ["classic"], ["food", "tech"], ["life", "classic"], ["spicy", "food", "classic"]]),
}));
const rooms = roomPlans.map(() => ({ code: null, ready: null }));
roomPlans.forEach((p, i) => { rooms[i].ready = new Promise((r) => (rooms[i].resolve = r)); });
const deckCodes = [];
let deckReady; const decksDone = new Promise((r) => (deckReady = r));

async function deckMaker(n) {
  M.people.deckMakers++;
  await sleep(rnd(0, 3000));
  // first try includes a take that breaks the rules (too long) -> expect a friendly 400
  const bad = await http("POST", "/api/decks", { title: "Office Wars " + n, takes: ["Short take.", "x".repeat(200), "Another one."] });
  expect("deck: invalid take rejected", bad.status === 400 && bad.data && /Take 2/.test(bad.data.error), JSON.stringify(bad.data));
  const takes = Array.from({ length: 8 }, (_, k) => `${pick(TAKES).replace(/\.$/, "")} (deck ${n}, #${k + 1}).`);
  const r = await http("POST", "/api/decks", { title: "Office Wars " + n, takes });
  if (!expect("deck: created", r.ok && r.data.code, JSON.stringify(r.data))) return;
  const { code, editToken } = r.data;
  const g = await http("GET", `/api/decks/${code}`, null, { "x-edit-token": editToken });
  expect("deck: owner can edit", g.ok && g.data.canEdit === true, JSON.stringify(g.data));
  const wrong = await http("PUT", `/api/decks/${code}`, { title: "Hijack", takes }, { "x-edit-token": "nope" });
  expect("deck: wrong edit token refused", wrong.status === 403, String(wrong.status));
  const up = await http("PUT", `/api/decks/${code}`, { title: "Office Wars " + n + " v2", takes: [...takes, "One more for good luck."] }, { "x-edit-token": editToken });
  expect("deck: edited", up.ok, JSON.stringify(up.data));
  deckCodes.push(code);
  if (deckCodes.length >= 5) deckReady();
}

async function visitor(n, until) {
  M.people.visitors++;
  const pages = ["/", "/play", "/host", "/create", "/api/decks", "/app.css", "/common.js", "/site.css", "/img/bg.jpg", "/api/me", "/health",
    "/art/avatars/disco.png", "/fonts/Poppins-Bold.ttf", "/link-preview.jpg"];
  while (now() < until()) {
    const p = pick(pages);
    const r = await http("GET", p);
    expect("visitor: page loads", r.ok, `${p} ${r.status}`);
    if (Math.random() < 0.12) { // someone types a wrong code
      const bad = await http("GET", "/api/rooms/ZZZZ");
      expect("visitor: wrong code is a clean 404", bad.status === 404, String(bad.status));
    }
    if (Math.random() < 0.06) {
      const bad = await http("GET", "/g/NOPE1234");
      expect("visitor: missing invite page 404", bad.status === 404, String(bad.status));
    }
    if (Math.random() < 0.1) { // a live room's QR
      const live = rooms.filter((r) => r.code);
      if (live.length) { const q = await http("GET", `/qr/${pick(live).code}.png`); expect("visitor: QR renders", q.ok, String(q.status)); }
    }
    await sleep(rnd(800, 3000));
  }
}

async function host(plan, room) {
  M.people.hosts++;
  await sleep(plan.i * 400);
  const r = await http("POST", "/api/rooms", { hostType: "web", settings: { rounds: plan.rounds, timer: plan.timer, decks: plan.decks, writeRound: plan.writeRound } });
  if (!expect("host: room created", r.ok, JSON.stringify(r.data))) return;
  room.code = r.data.code;
  const c = new Conn(room.code, r.data.hostToken, "host" + plan.i);
  expect("host: connected", await c.open(), "ws open failed");
  room.host = c;
  room.resolve();
  log(`room ${room.code} open (plan ${plan.i}: ${plan.size} players, ${plan.rounds} takes, write=${plan.writeRound}, deck=${plan.customDeck})`);
  if (plan.customDeck) {
    await Promise.race([decksDone, sleep(30000)]);
    if (deckCodes.length) {
      const a = await c.act({ type: "addDeck", code: deckCodes[plan.i % deckCodes.length] });
      expect("host: custom deck added", !a.error, a.error);
    }
    const bad = await c.act({ type: "addDeck", code: "QQQQQQ" });
    expect("host: unknown deck code refused", !!bad.error, JSON.stringify(bad));
  }
  // wait for the planned players (minus late joiners) or 70 s
  const lobbyTarget = Math.max(2, plan.size - (plan.size >= 7 ? 1 : 0));
  await c.waitFor((s) => s.players.length >= lobbyTarget, 70000);
  await sleep(rnd(1500, 4000)); // host chats, then starts
  let games = 0;
  for (;;) {
    games++;
    const startAt = now();
    const st = await c.act({ type: "start" });
    if (!expect("host: game started", !st.error, st.error)) break;
    const g = { room: room.code, plan: plan.i, game: games, players: c.state.players.length, rounds: 0, startedAt: startAt, fanoutSamples: 0 };
    let lastPhase = "";
    for (;;) {
      const s = await c.waitFor((x) => x.phase !== lastPhase || x.phase === "question" && false, 180000);
      if (!s) { expect("host: game progressed", false, `room ${room.code} stuck in ${lastPhase}`); break; }
      lastPhase = s.phase;
      if (s.phase === "write") {
        await c.waitFor((x) => x.phase !== "write" || x.writtenCount >= x.writeTarget, 50000);
        if (c.state.phase === "write") await timedNext(c, room, "question");
      } else if (s.phase === "question") {
        // timer or everyone answering ends it; sometimes the host ends voting early
        if (Math.random() < 0.15) { await sleep(plan.timer * 1000 * 0.6); if (c.state.phase === "question") await timedNext(c, room, "reveal"); }
        else await c.waitFor((x) => x.phase !== "question", plan.timer * 1000 + 8000);
      } else if (s.phase === "reveal") {
        g.rounds++;
        await sleep(rnd(2500, 5500));
        await timedNext(c, room, null);
      } else if (s.phase === "leaderboard") {
        await sleep(rnd(1500, 3500));
        await timedNext(c, room, "question");
      } else if (s.phase === "podium") {
        g.finishedAt = now(); g.durationS = Math.round((g.finishedAt - startAt) / 1000);
        g.finalPlayers = s.players.length;
        M.games.push(g);
        log(`room ${room.code} game ${games} finished: ${g.rounds} takes, ${g.finalPlayers} players, ${g.durationS}s`);
        room.podium = s;
        await sleep(2500); // let players check their podium view
        room.podiumChecked && (await room.podiumChecked);
        break;
      } else if (s.phase === "closed") break;
    }
    // recap video: wait on the podium like a real host would
    const rec = { room: room.code, game: games, podiumAt: now(), status: "none" };
    M.recap.push(rec);
    const v = await c.waitFor((x) => x.recapVideo && ["ready", "failed", "off"].includes(x.recapVideo.status), RECAP_WAIT_MS);
    rec.status = v ? v.recapVideo.status : (c.state.recapVideo ? c.state.recapVideo.status + " (timed out)" : "never queued");
    rec.readyAt = now(); rec.waitS = Math.round((rec.readyAt - rec.podiumAt) / 1000);
    rec.id = c.state.recapVideo && c.state.recapVideo.id;
    log(`room ${room.code} recap ${rec.status} after ${rec.waitS}s`);
    if (rec.status === "ready" && rec.id) {
      const page = await http("GET", `/recap/${rec.id}`);
      const api = await http("GET", `/api/recaps/${rec.id}`);
      expect("recap: page + data", page.ok && api.ok && api.data.video.status === "ready", `${page.status} ${api.status}`);
      if (api.ok && api.data.video.files.recap) {
        const head = await fetch(api.data.video.files.recap, { method: "HEAD" }).catch(() => null);
        expect("recap: video file served", head && head.ok && Number(head.headers.get("content-length")) > 100000, head && head.status);
      }
    }
    if (plan.playAgain && games === 1) {
      await sleep(2000);
      const a = await c.act({ type: "again" });
      expect("host: play again", !a.error, a.error);
      await c.act({ type: "settings", settings: { rounds: 3 } });
      await sleep(4000);
      continue;
    }
    break;
  }
  await sleep(2000);
  room.done = true;
  await c.act({ type: "end" });
  c.close();
}

// Host presses Next; measure how long until every connected player sees the new phase.
async function timedNext(c, room, expectPhase) {
  const t = now();
  const before = c.state.phase;
  const a = await c.act({ type: "next" });
  if (a.error) { expect("host: next", /Nothing to advance/.test(a.error), a.error); return; }
  const target = (s) => s.phase !== before;
  const ps = (room.players || []).filter((p) => p.conn && p.conn.ws && p.conn.ws.readyState === 1 && !p.left);
  await Promise.all(ps.map(async (p) => {
    const s = await p.conn.waitFor(target, 10000);
    if (s) M.fanout.push(s._at - t); else expect("fanout: player saw host's change", false, `${room.code} ${p.name} stuck at ${p.conn.state && p.conn.state.phase}`);
  }));
}

async function player(plan, room, idx, kind) {
  M.people.players++;
  await room.ready;
  const name = NAMES[(plan.i * 7 + idx) % NAMES.length] + (idx >= NAMES.length ? idx : "");
  const me = { name, kind, left: false };
  (room.players = room.players || []).push(me);
  if (kind === "late") await room.host.waitFor((s) => s.phase === "question" && s.round >= 2, 240000);
  else await sleep(rnd(500, 25000)); // people trickle in
  if (kind === "badname") {
    const b = await http("POST", `/api/rooms/${room.code}/join`, { name: "" });
    expect("join: empty name refused", b.status === 400, String(b.status));
  }
  const j = await http("POST", `/api/rooms/${room.code}/join`, { name, colorIndex: idx, avatar: Math.random() < 0.6 ? pick(AVATARS) : undefined });
  if (!j.ok) {
    expect("join: accepted", kind === "overflow" && j.status === 400, `${room.code} ${name} ${j.status} ${JSON.stringify(j.data)}`);
    return;
  }
  if (kind === "overflow") expect("join: 13th player refused", false, "room let a 13th player in");
  me.token = j.data.token;
  me.conn = new Conn(room.code, me.token, name);
  expect("player: connected", await me.conn.open(), name);
  const c = me.conn;
  let dropped = false, answered = new Set(), wrote = false;
  for (;;) {
    const v0 = c.state && c.state.version;
    await c.waitFor((x) => x.version !== v0, 1500);
    const s = c.state;
    if (!s || room.done || c.fatal) break;
    if (s.phase === "write" && !wrote) {
      wrote = true;
      if (kind === "troll") {
        const r = await c.act({ type: "write", text: "y".repeat(300) });
        expect("write: overlong take refused", !!r.error, JSON.stringify(r));
      }
      for (let k = 0; k < (s.writeCount || 2); k++) {
        await sleep(rnd(3000, 12000));
        if (c.state.phase !== "write") break;
        const r = await c.act({ type: "write", text: `${pick(TAKES).replace(/\.$/, "")}, says ${name}.` });
        expect("write: take accepted", !r.error || /already|written/.test(r.error), r.error);
      }
    }
    if (s.phase === "question" && !answered.has(s.round) && !s.myAnswer) {
      answered.add(s.round);
      if (kind === "afk" && Math.random() < 0.7) continue;
      if (kind === "dropper" && !dropped && s.round === 2) { // loses signal mid-vote, comes back
        dropped = true;
        c.drop();
        M.reconnects.tried++;
        await sleep(rnd(3000, 8000));
        const ok = await c.open();
        if (expect("reconnect: back in the game", ok && c.state && c.state.phase !== "closed", `${name} ${c.fatal || ""}`)) M.reconnects.ok++;
        continue;
      }
      const think = Math.min(rnd(1200, 13000), Math.max(500, s.endsAt - s.serverNow - 1500));
      await sleep(think);
      if (c.state.phase !== "question" || c.state.round !== s.round) continue;
      if (kind === "troll" && Math.random() < 0.5) {
        const r = await c.act({ type: "answer", vote: "maybe", predict: 500 });
        expect("answer: invalid vote refused", !!r.error, JSON.stringify(r));
      }
      const r = await c.act({ type: "answer", vote: Math.random() < 0.55 ? "agree" : "disagree", predict: Math.round(rnd(0, 100) / 5) * 5 });
      expect("answer: accepted", !r.error || /closed|over|already/i.test(r.error), r.error);
    }
    if (kind === "leaver" && s.round >= 3 && s.phase === "leaderboard" && !me.left) {
      me.left = true;
      const r = await c.act({ type: "leave" });
      expect("leave: player removed", !r.error, r.error);
      c.close();
      return;
    }
    if (s.phase === "podium") {
      // my podium view must agree with the host's
      const hp = room.host.state.players.find((p) => p.id === s.you.id);
      expect("podium: score matches host", hp && hp.score === s.you.score && hp.rank === s.you.rank, `${name} me=${s.you.score}/${s.you.rank} host=${hp && hp.score}/${hp && hp.rank}`);
      await c.waitFor((x) => x.phase !== "podium" || (x.recapVideo && x.recapVideo.status === "ready"), RECAP_WAIT_MS);
      if (c.state.phase === "podium") {
        if (c.state.recapVideo && c.state.recapVideo.status === "ready") expect("player: recap link shown", !!c.state.recapVideo.page, "");
        await c.waitFor((x) => x.phase !== "podium", RECAP_WAIT_MS);
      }
      if (c.state.phase === "lobby") { answered = new Set(); wrote = false; continue; }
      break;
    }
  }
  c.close();
}

// ---------------- run ----------------
(async () => {
  log(`load test against ${BASE} ${TOKEN ? "(rate-limit bypass on)" : ""}`);
  const health = await http("GET", "/health");
  if (!health.ok) { console.error("server not healthy", health.status); process.exit(1); }
  let allDone = false;
  const tasks = [];
  for (let n = 0; n < (QUICK ? 1 : 5); n++) tasks.push(deckMaker(n));
  for (let n = 0; n < (QUICK ? 1 : 10); n++) tasks.push(visitor(n, () => (allDone ? 0 : Infinity)));
  const gameTasks = [];
  roomPlans.forEach((plan, i) => {
    gameTasks.push(host(plan, rooms[i]));
    for (let k = 0; k < plan.size; k++) {
      let kind = "normal";
      if (plan.size >= 7 && k === plan.size - 1) kind = "late";
      else if (k === 1) kind = "dropper";
      else if (k === 2 && plan.size >= 5) kind = "afk";
      else if (k === 3 && plan.size >= 6) kind = "troll";
      else if (k === 4 && plan.size >= 8) kind = "leaver";
      else if (k === 5 && plan.size >= 9) kind = "badname";
      gameTasks.push(player(plan, rooms[i], k, kind));
    }
  });
  // one extra person tries to join the full 12-player room (counts toward the 100? no: it's one of room 0's guests below)
  if (!QUICK) gameTasks.push((async () => { await rooms[0].ready; await rooms[0].host.waitFor((s) => s.players.length >= 12, 300000); await sleep(1000); await player(roomPlans[0], rooms[0], 99, "overflow"); M.people.players--; })());
  await Promise.all(gameTasks);
  allDone = true;
  await Promise.all(tasks);
  // ---------------- summary ----------------
  const q = (arr, p) => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  const summary = {
    base: BASE, durationS: Math.round((now() - T0) / 1000), people: { ...M.people, total: M.people.hosts + M.people.players + M.people.deckMakers + M.people.visitors },
    http: Object.fromEntries(Object.entries(M.http).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => [k, { n: v.n, p50: q(v.ms, 0.5), p95: q(v.ms, 0.95), p99: q(v.ms, 0.99), max: Math.max(...v.ms), status: v.status }])),
    ws: { connects: M.wsConnect.length, connectP50: q(M.wsConnect, 0.5), connectP95: q(M.wsConnect, 0.95), errors: M.wsErrors, unexpectedDrops: M.wsDrops,
      ackN: M.ack.length, ackP50: q(M.ack, 0.5), ackP95: q(M.ack, 0.95), ackP99: q(M.ack, 0.99), ackMax: Math.max(0, ...M.ack),
      fanoutN: M.fanout.length, fanoutP50: q(M.fanout, 0.5), fanoutP95: q(M.fanout, 0.95), fanoutP99: q(M.fanout, 0.99), fanoutMax: Math.max(0, ...M.fanout) },
    reconnects: M.reconnects, games: M.games, recap: M.recap, checks: M.expected, problems: M.unexpected.slice(0, 80),
  };
  fs.writeFileSync(OUT, JSON.stringify(summary, null, 2));
  log("people", JSON.stringify(summary.people));
  log("ws", JSON.stringify(summary.ws));
  log("games finished", M.games.length, "recaps", JSON.stringify(M.recap.map((r) => `${r.room}:${r.status}@${r.waitS}s`)));
  const bad = Object.entries(M.expected).filter(([, v]) => v.bad);
  log("checks", Object.keys(M.expected).length, "failing:", bad.length ? JSON.stringify(Object.fromEntries(bad)) : "none");
  if (M.unexpected.length) log("first problems:\n  " + M.unexpected.slice(0, 15).join("\n  "));
  process.exit(0);
})();

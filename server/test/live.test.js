// End-to-end: real server process, Roku-style long-poll host, WebSocket phones.
const test = require("node:test");
const assert = require("node:assert");
const { spawn } = require("child_process");
const path = require("path");
const os = require("os");
const WebSocket = require("ws");

const PORT = 18000 + Math.floor(Math.random() * 1000);
const BASE = `http://localhost:${PORT}`;
let proc;

async function api(method, url, body, headers = {}) {
  const r = await fetch(BASE + url, { method, headers: { "content-type": "application/json", ...headers }, body: body ? JSON.stringify(body) : undefined });
  const ct = r.headers.get("content-type") || "";
  return { status: r.status, body: ct.includes("json") ? await r.json() : await r.arrayBuffer(), ct };
}
function phone(code, token) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    const p = { ws, state: null, waiters: [] };
    ws.on("open", () => ws.send(JSON.stringify({ type: "hello", code, token })));
    ws.on("message", (b) => {
      const m = JSON.parse(b);
      if (m.type === "state") { p.state = m.state; p.waiters = p.waiters.filter((w) => !w(m.state)); if (!p.ready) { p.ready = 1; resolve(p); } }
    });
    p.until = (fn) => new Promise((res) => { if (p.state && fn(p.state)) return res(p.state); p.waiters.push((s) => (fn(s) ? (res(s), true) : false)); });
    p.act = (action) => ws.send(JSON.stringify({ type: "action", action }));
  });
}

test.before(async () => {
  proc = spawn(process.execPath, [path.join(__dirname, "..", "index.js")], {
    env: { ...process.env, PORT, STORE_FILE: path.join(os.tmpdir(), `st-${PORT}.json`), DATABASE_URL: "" }, stdio: "pipe" });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + "/health"); return; } catch { await new Promise((r) => setTimeout(r, 100)); } }
});
test.after(() => proc.kill());

test("Roku host + 3 phones play a full game", async () => {
  const room = (await api("POST", "/api/rooms", { hostType: "roku", settings: { rounds: 3, timer: 20, decks: ["food"] } })).body;
  assert.match(room.code, /^[A-Z0-9]{4}$/);
  const host = { token: room.hostToken, version: room.state.version };
  const poll = async () => { const r = await api("GET", `/api/rooms/${room.code}/state?token=${host.token}&since=${host.version}`); host.version = r.body.version; return r.body; };

  const qr = await api("GET", `/qr/${room.code}.png`);
  assert.equal(qr.ct, "image/png");

  // the long-poll should wake when someone joins
  const pending = poll();
  const names = ["Sam", "Priya", "Jo"];
  const joins = [];
  for (const n of names) joins.push((await api("POST", `/api/rooms/${room.code}/join`, { name: n })).body);
  const first = await pending;
  assert.ok(first.players.length >= 1);
  const phones = await Promise.all(joins.map((j) => phone(room.code, j.token)));

  // custom deck: create, read, edit with token, add to the room
  const deck = (await api("POST", "/api/decks", { title: "Office Wars", takes: ["Meetings should be standing only", "Reply-all is a crime", "Casual Friday should be every day"] })).body;
  assert.match(deck.code, /^[A-Z0-9]{6}$/);
  assert.equal((await api("PUT", `/api/decks/${deck.code}`, { title: "Office Wars 2", takes: ["Meetings should be standing only", "Reply-all is a crime", "Open offices are fine"] }, { "x-edit-token": "nope" })).status, 403);
  assert.equal((await api("PUT", `/api/decks/${deck.code}`, { title: "Office Wars 2", takes: ["Meetings should be standing only", "Reply-all is a crime", "Open offices are fine"] }, { "x-edit-token": deck.editToken })).status, 200);
  const add = await api("POST", `/api/rooms/${room.code}/action`, { token: host.token, type: "addDeck", code: deck.code });
  assert.equal(add.body.title, "Office Wars 2");

  // phones cannot start the game
  assert.equal((await api("POST", `/api/rooms/${room.code}/action`, { token: joins[0].token, type: "start" })).status, 400);
  await api("POST", `/api/rooms/${room.code}/action`, { token: host.token, type: "start" });

  for (let r = 0; r < 3; r++) {
    await Promise.all(phones.map((p) => p.until((s) => s.phase === "question" && s.round === r + 1)));
    phones.forEach((p, i) => p.act({ type: "answer", vote: i === 0 ? "agree" : "disagree", predict: 33 }));
    const st = await phones[0].until((s) => s.phase === "reveal");
    if (st.result.actualPct !== 33) console.log("DEBUG round", r, JSON.stringify(st.result), st.round);
    assert.equal(st.result.actualPct, 33);
    assert.ok(st.result.mine.points >= 1000);
    let h = await poll(); while (h.phase !== "reveal") h = await poll();
    assert.equal(h.results.verdict, "LONE WOLF");
    await api("POST", `/api/rooms/${room.code}/action`, { token: host.token, type: "next" });
    h = await poll(); while (h.phase === "reveal") h = await poll();
    if (r < 2) { assert.equal(h.phase, "leaderboard"); await api("POST", `/api/rooms/${room.code}/action`, { token: host.token, type: "next" }); }
    else { assert.equal(h.phase, "podium"); assert.ok(h.awards.length >= 2); }
  }
  phones.forEach((p) => p.ws.close());
});

test("joining errors are friendly", async () => {
  assert.equal((await api("POST", "/api/rooms/ZZZZ/join", { name: "A" })).status, 404);
  const room = (await api("POST", "/api/rooms", { hostType: "web" })).body;
  await api("POST", `/api/rooms/${room.code}/join`, { name: "Sam" });
  const dup = await api("POST", `/api/rooms/${room.code}/join`, { name: "sam" });
  assert.equal(dup.status, 400);
  assert.match(dup.body.error, /already/);
  const bad = await api("POST", "/api/decks", { title: "x", takes: [] });
  assert.equal(bad.status, 400);
});

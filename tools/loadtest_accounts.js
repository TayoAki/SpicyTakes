// Accounts + scheduled games at 100 people (local server with LOADTEST_TOKEN; hosts sign up with email + password).
//   10 hosts: sign in, dashboard, make a deck, schedule a game (each preview level), edit it, open the room, run it.
//   90 guests: open the invite page before the game, check what the preview lets them see, add to calendar,
//   wait for the room to open, join from the invite page, play, see the recap link.
//   Also checks the access rules: anonymous and other hosts can't edit, open or delete someone's game.
// Usage: node tools/loadtest_accounts.js BASE OUT.json --token T
const fs = require("fs");
const WebSocket = require("ws");
const args = process.argv.slice(2);
const BASE = (args[0] || "http://localhost:8090").replace(/\/$/, "");
const OUT = args[1] || "lt-accounts.json";
const TOKEN = (() => { const i = args.indexOf("--token"); return i >= 0 ? args[i + 1] : ""; })();
const T0 = Date.now(), now = () => Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const log = (...m) => console.log(`[${((now() - T0) / 1000).toFixed(1).padStart(6)}s]`, ...m);
const M = { http: {}, checks: {}, problems: [], ack: [] };
const expect = (label, cond, detail) => {
  const e = (M.checks[label] = M.checks[label] || { ok: 0, bad: 0 });
  if (cond) e.ok++; else { e.bad++; M.problems.push(`${label}: ${detail || ""}`.slice(0, 300)); }
  return cond;
};
const rk = (m, p) => m + " " + p.replace(/\?.*$/, "").replace(/\/api\/schedules\/[A-Z0-9]{8}/, "/api/schedules/:id").replace(/\/g\/[A-Z0-9]{8}/, "/g/:id")
  .replace(/\/api\/rooms\/[A-Z0-9]{4}/, "/api/rooms/:code").replace(/\/api\/decks\/[A-Z0-9]{6}/, "/api/decks/:code");

function client() {
  const jar = {};
  async function req(method, path, body, form) {
    const t = now(), k = rk(method, path);
    const m = (M.http[k] = M.http[k] || { n: 0, ms: [], status: {} });
    const headers = { "x-loadtest": TOKEN, origin: BASE, cookie: Object.entries(jar).map(([a, b]) => `${a}=${b}`).join("; ") };
    let payload;
    if (form) { headers["content-type"] = "application/x-www-form-urlencoded"; payload = new URLSearchParams(form).toString(); }
    else if (body) { headers["content-type"] = "application/json"; payload = JSON.stringify(body); }
    let status = 0, data = null, location = null;
    try {
      const r = await fetch(BASE + path, { method, headers, body: payload, redirect: "manual", signal: AbortSignal.timeout(20000) });
      status = r.status; location = r.headers.get("location");
      for (const c of r.headers.getSetCookie ? r.headers.getSetCookie() : []) { const [kv] = c.split(";"); const i = kv.indexOf("="); jar[kv.slice(0, i)] = kv.slice(i + 1); }
      const ct = r.headers.get("content-type") || "";
      data = ct.includes("json") ? await r.json() : await r.text();
    } catch (e) { status = "neterr"; }
    m.n++; m.ms.push(now() - t); m.status[status] = (m.status[status] || 0) + 1;
    return { status, data, location, ok: status >= 200 && status < 300 };
  }
  return { req, jar };
}

function connect(code, token) {
  return new Promise((resolve) => {
    const ws = new WebSocket(BASE.replace(/^http/, "ws") + "/ws");
    const c = { ws, state: null, seq: 0, pending: new Map(), listeners: new Set() };
    c.act = (action) => new Promise((res) => { const id = ++c.seq, t = now(); c.pending.set(id, (m) => { M.ack.push(now() - t); res(m); }); ws.send(JSON.stringify({ type: "action", id, action })); });
    c.waitFor = (pred, ms = 120000) => new Promise((res) => {
      if (c.state && pred(c.state)) return res(c.state);
      const fn = (s) => { if (pred(s)) { c.listeners.delete(fn); clearTimeout(t); res(s); } };
      const t = setTimeout(() => { c.listeners.delete(fn); res(null); }, ms); c.listeners.add(fn);
    });
    let first = true;
    ws.on("open", () => ws.send(JSON.stringify({ type: "hello", code, token })));
    ws.on("message", (b) => {
      const m = JSON.parse(b);
      if (m.type === "state") { c.state = m.state; if (first) { first = false; resolve(c); } for (const f of c.listeners) f(m.state); }
      else if (m.type === "ack" && c.pending.has(m.id)) { c.pending.get(m.id)(m); c.pending.delete(m.id); }
      else if (m.type === "error" && first) { first = false; resolve(null); }
    });
    ws.on("error", () => { if (first) { first = false; resolve(null); } });
  });
}

const RUN = Date.now().toString(36);
const PREVIEWS = ["hidden", "decks", "takes"];
const hosts = Array.from({ length: 10 }, (_, i) => ({ i, name: `Host${i}`, preview: PREVIEWS[i % 3], sid: null, opened: null }));
hosts.forEach((h) => { h.scheduled = new Promise((r) => (h.onScheduled = r)); h.roomOpen = new Promise((r) => (h.onOpen = r)); });

async function runHost(h) {
  const c = client(); h.c = c;
  await sleep(rnd(0, 4000));
  const anonDash = await c.req("GET", "/dashboard");
  expect("auth: dashboard needs sign-in", anonDash.status === 302 && /\/login/.test(anonDash.location), `${anonDash.status} ${anonDash.location}`);
  const li = await c.req("POST", "/api/auth/sign-up/email", { name: h.name, email: `${h.name.toLowerCase()}-${RUN}@example.test`, password: "load-test-pass-1" });
  expect("auth: signed up", li.ok && Object.keys(c.jar).some((k) => k.includes("session_token")), `${li.status} ${JSON.stringify(li.data).slice(0, 120)}`);
  const me = await c.req("GET", "/api/me");
  expect("auth: /api/me knows the host", me.ok && me.data.user && me.data.user.firstName === h.name, JSON.stringify(me.data));
  const dash = await c.req("GET", "/dashboard"); expect("site: dashboard page", dash.ok, String(dash.status));
  const takes = Array.from({ length: 6 }, (_, k) => `${h.name}'s take number ${k + 1} is spicy.`);
  const d = await c.req("POST", "/api/decks", { title: `${h.name} Deck`, takes });
  expect("deck: saved to account", d.ok, JSON.stringify(d.data));
  const mine = await c.req("GET", "/api/me/decks");
  expect("deck: listed on dashboard", mine.ok && mine.data.decks.some((x) => x.code === d.data.code), JSON.stringify(mine.data));
  // owner edits without the edit token
  const ed = await c.req("PUT", `/api/decks/${d.data.code}`, { title: `${h.name} Deck v2`, takes });
  expect("deck: owner edits without link", ed.ok, JSON.stringify(ed.data));
  h.deck = d.data.code;
  const bad = await c.req("POST", "/api/schedules", { title: "Past", startsAt: Date.now() - 86400e3, settings: { decks: ["classic"] } });
  expect("schedule: past time refused", bad.status === 400, JSON.stringify(bad.data));
  const startsAt = Date.now() + 60 * 60e3;
  const s = await c.req("POST", "/api/schedules", { title: `${h.name} Game Night`, startsAt, timeZone: "America/New_York", note: "Bring snacks.",
    preview: h.preview, settings: { decks: ["classic"], customDecks: [h.deck], rounds: 3, timer: 15 } });
  if (!expect("schedule: created", s.ok, JSON.stringify(s.data))) return;
  h.sid = s.data.id;
  const e = await c.req("PUT", `/api/schedules/${h.sid}`, { title: `${h.name} Game Night!`, startsAt, timeZone: "America/New_York", note: "Bring snacks.",
    preview: h.preview, settings: { decks: ["classic"], customDecks: [h.deck], rounds: 3, timer: 15 } });
  expect("schedule: edited", e.ok, JSON.stringify(e.data));
  const own = await c.req("GET", `/api/schedules/${h.sid}`);
  expect("schedule: host sees every take", own.ok && own.data.isOwner && own.data.decks.every((x) => Array.isArray(x.takes)), JSON.stringify(own.data).slice(0, 200));
  const ms = await c.req("GET", "/api/me/schedules");
  expect("schedule: on dashboard", ms.ok && ms.data.schedules.some((x) => x.id === h.sid), "");
  h.onScheduled();
  log(`${h.name} scheduled ${h.sid} (guests see: ${h.preview})`);
  // let guests browse the invite page for a while, then open the room early
  await sleep(rnd(15000, 25000));
  const o = await c.req("POST", `/api/schedules/${h.sid}/open`);
  if (!expect("schedule: room opened", o.ok, JSON.stringify(o.data))) { h.onOpen(null); return; }
  const o2 = await c.req("POST", `/api/schedules/${h.sid}/open`);
  expect("schedule: reopening returns the same room", o2.ok && o2.data.code === o.data.code, JSON.stringify(o2.data));
  const hc = await connect(o.data.code, o.data.hostToken);
  h.code = o.data.code; h.onOpen(o.data.code);
  expect("room: title from schedule", hc && hc.state.title === `${h.name} Game Night!`, hc && hc.state.title);
  expect("room: account deck loaded", hc && hc.state.customDecks.some((x) => x.code === h.deck), "");
  await hc.waitFor((st) => st.players.length >= h.expected - 1, 60000);
  await sleep(2000);
  const st = await hc.act({ type: "start" });
  expect("room: started", !st.error, st.error);
  let handled = "";
  for (;;) {
    const x = hc.state, key = x.phase + x.round;
    if (key !== handled) {
      handled = key;
      if (x.phase === "reveal") { await sleep(rnd(1500, 3000)); await hc.act({ type: "next" }); continue; }
      if (x.phase === "leaderboard") { await sleep(rnd(1000, 2000)); await hc.act({ type: "next" }); continue; }
      if (x.phase === "podium") break;
    }
    const v0 = x.version;
    if (!(await hc.waitFor((q) => q.version !== v0, 90000))) { expect("room: progressed", false, `${h.code} stuck in ${x.phase}`); break; }
  }
  await sleep(1500);
  const games = await c.req("GET", "/api/me/games");
  expect("dashboard: game listed in past games", games.ok && games.data.games.some((g) => g.roomCode === h.code), JSON.stringify(games.data).slice(0, 200));
  h.done = true;
  await sleep(3000);
  await hc.act({ type: "end" }); hc.ws.close();
  const after = await c.req("GET", `/api/schedules/${h.sid}`);
  expect("invite: shows not live after the room closes", after.ok && !after.data.live, JSON.stringify(after.data.live));
  const out = await c.req("POST", "/logout", null, {});
  expect("auth: sign out", out.status === 303, String(out.status));
  const me2 = await c.req("GET", "/api/me/decks");
  expect("auth: signed out for real", me2.status === 401, String(me2.status));
}

async function runGuest(g) {
  const h = hosts[g.host];
  const c = client();
  await h.scheduled;
  await sleep(rnd(0, 10000));
  const page = await c.req("GET", `/g/${h.sid}`);
  expect("invite: page with link-preview title", page.ok && page.data.includes(`${h.name} Game Night`) && page.data.includes("og:title"), String(page.status));
  const v = await c.req("GET", `/api/schedules/${h.sid}`);
  if (expect("invite: data", v.ok, String(v.status))) {
    const d = v.data;
    expect("invite: guest is not owner", d.isOwner === false && d.settings.decks === undefined, "");
    if (h.preview === "hidden") expect("preview: hidden keeps decks secret", d.decks === null, JSON.stringify(d.decks));
    if (h.preview === "decks") expect("preview: decks shows names, not takes", d.decks && d.decks.length && d.decks.every((x) => x.takes === undefined), JSON.stringify(d.decks).slice(0, 120));
    if (h.preview === "takes") expect("preview: takes shows every take", d.decks && d.decks.every((x) => Array.isArray(x.takes) && x.takes.length), "");
  }
  if (g.n % 3 === 0) { const ics = await c.req("GET", `/api/schedules/${h.sid}.ics`); expect("invite: calendar file", ics.ok && ics.data.includes("BEGIN:VEVENT"), String(ics.status)); }
  if (g.n % 9 === 0) { // nosy guest tries to edit / open / delete
    const p = await c.req("PUT", `/api/schedules/${h.sid}`, { title: "Hacked" });
    const o = await c.req("POST", `/api/schedules/${h.sid}/open`);
    const del = await c.req("DELETE", `/api/schedules/${h.sid}`);
    expect("security: anonymous can't edit/open/delete", p.status === 401 && o.status === 401 && del.status === 401, `${p.status} ${o.status} ${del.status}`);
  }
  if (g.n % 15 === 0) { // another signed-in host tries
    await c.req("POST", "/api/auth/sign-up/email", { name: `Snoop${g.n}`, email: `snoop${g.n}-${RUN}@example.test`, password: "load-test-pass-1" });
    const p = await c.req("PUT", `/api/schedules/${h.sid}`, { title: "Hacked", startsAt: Date.now() + 3600e3, settings: { decks: ["classic"] } });
    const o = await c.req("POST", `/api/schedules/${h.sid}/open`);
    const dd = await c.req("DELETE", `/api/decks/${h.deck}`);
    expect("security: other hosts can't touch it", p.status === 404 && o.status === 404 && dd.status === 404, `${p.status} ${o.status} ${dd.status}`);
  }
  // poll the invite page like the browser does until the room opens
  let code = null;
  for (let k = 0; k < 40 && !code; k++) {
    const x = await c.req("GET", `/api/schedules/${h.sid}`);
    if (x.ok && x.data.live && x.data.live.joinable) code = x.data.live.code;
    else await sleep(rnd(2000, 4000));
  }
  if (!expect("invite: room shows as open", !!code, h.sid)) return;
  const j = await c.req("POST", `/api/rooms/${code}/join`, { name: `G${g.n}`, colorIndex: g.n % 12 });
  if (!j.ok) { expect("join: only the 13th guest of a full room is turned away", g.host === 0 && j.status === 400 && /full/.test(j.data.error), `${j.status} ${JSON.stringify(j.data)}`); return; }
  const pc = await connect(code, j.data.token);
  if (!expect("join: connected", !!pc, code)) return;
  const answered = new Set();
  for (;;) {
    const v0 = pc.state.version;
    await pc.waitFor((q) => q.version !== v0, 3000);
    const s = pc.state;
    if (s.phase === "question" && !answered.has(s.round) && !s.myAnswer) {
      answered.add(s.round);
      await sleep(rnd(800, 6000));
      if (pc.state.phase === "question") {
        const r = await pc.act({ type: "answer", vote: pick(["agree", "disagree"]), predict: Math.round(rnd(0, 20)) * 5 });
        expect("answer: accepted", !r.error || /closed|already/.test(r.error), r.error);
      }
    }
    if (s.phase === "podium") {
      expect("podium: recap entry exists", !!s.recapVideo && !!s.recapVideo.page, JSON.stringify(s.recapVideo));
      if (s.recapVideo && g.n % 10 === 0) { const rp = await c.req("GET", new URL(s.recapVideo.page).pathname); expect("recap: page opens", rp.ok, String(rp.status)); }
      break;
    }
    if (s.phase === "closed" || h.done) break;
  }
  pc.ws.close();
}

(async () => {
  log("accounts + scheduling load test against", BASE);
  // 90 guests: 9 per host; host 0 gets 13 interested guests, so 1 is turned away by the 12-player cap
  const guests = [];
  let n = 0;
  hosts.forEach((h, i) => { const k = i === 0 ? 13 : i === 9 ? 5 : 9; h.expected = Math.min(12, k); for (let j = 0; j < k; j++) guests.push({ n: n++, host: i, overflow: i === 0 && j >= 12 }); });
  log(`people: ${hosts.length} hosts + ${guests.length} guests = ${hosts.length + guests.length}`);
  await Promise.all([...hosts.map(runHost), ...guests.map(runGuest)]);
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  const out = {
    people: hosts.length + guests.length, durationS: Math.round((now() - T0) / 1000), checks: M.checks, problems: M.problems.slice(0, 60),
    ack: { n: M.ack.length, p50: q(M.ack, 0.5), p95: q(M.ack, 0.95) },
    http: Object.fromEntries(Object.entries(M.http).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => [k, { n: v.n, p50: q(v.ms, 0.5), p95: q(v.ms, 0.95), max: Math.max(...v.ms), status: v.status }])),
  };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  const bad = Object.entries(M.checks).filter(([, v]) => v.bad);
  log("checks", Object.keys(M.checks).length, "failing:", bad.length ? JSON.stringify(Object.fromEntries(bad)) : "none");
  if (M.problems.length) log("problems:\n  " + M.problems.slice(0, 15).join("\n  "));
  process.exit(0);
})();

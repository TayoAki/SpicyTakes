// Spicy Takes live server.
//   Web clients (phone controller, browser host, deck creator): static files + WebSocket /ws
//   Roku host: HTTP long-poll  GET /api/rooms/:code/state?token=&since=  +  POST /api/rooms/:code/action
const path = require("path");
const http = require("http");
const express = require("express");
const { WebSocketServer } = require("ws");
const QRCode = require("qrcode");
const { Rooms } = require("./game");
const { DECKS, checkTake, isClean } = require("./content");
const { createStore } = require("./store");
const cookieParser = require("cookie-parser");
const { createAuth } = require("./auth");
const { createRecaps } = require("./recaps");
const { createSite } = require("./site");
const pitchgame = require("./pitchgame");
const slidekit = require("./slides");
const storygame = require("./storygame");
const bots = require("./bots");

const PORT = process.env.PORT || 8080;
const ROOT = path.join(__dirname, "..");
const store = createStore();
const rooms = new Rooms();
const app = express();
app.set("trust proxy", true);
app.disable("x-powered-by");
// Browser security headers. HTTPS-only (HSTS) once a request arrives over HTTPS; pages can't be framed by other sites.
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "SAMEORIGIN",
    "Content-Security-Policy": "frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin",
  });
  if ((req.headers["x-forwarded-proto"] || req.protocol) === "https") res.set("Strict-Transport-Security", "max-age=31536000");
  next();
});
const auth = createAuth(store);
auth.mount(app); // Better Auth needs the raw body, so it goes before the JSON parser
app.use(express.json({ limit: "256kb" }));
app.use(express.urlencoded({ extended: false, limit: "8kb" }));
app.use(cookieParser());
const recaps = createRecaps({ store, rooms });
if (process.env.LOG_REQUESTS) {
  app.use((req, res, next) => {
    const t = Date.now();
    res.on("finish", () => console.log(`${req.method} ${req.originalUrl.replace(/token=[^&]+/, "token=…")} ${res.statusCode} ${Date.now() - t}ms`));
    res.on("close", () => { if (!res.writableFinished) console.log(`${req.method} ${req.originalUrl.replace(/token=[^&]+/, "token=…")} CLOSED-BY-CLIENT ${Date.now() - t}ms`); });
    next();
  });
}

// ---------- tiny per-IP rate limiter ----------
const hits = new Map();
// Client IP for rate limits. On Railway the edge sets X-Real-IP to the connecting client (X-Forwarded-For can be
// supplied by the client, so its first entry can't be trusted). Locally, the socket address.
const ON_RAILWAY = !!process.env.RAILWAY_ENVIRONMENT_NAME || !!process.env.RAILWAY_ENVIRONMENT;
function clientIp(req) {
  return (ON_RAILWAY && req.get("x-real-ip")) || req.socket.remoteAddress || "x";
}
// Load tests run many simulated users from one machine; a secret header skips the per-IP limits.
const LOADTEST = process.env.LOADTEST_TOKEN || "";
const isLoadTest = (req) => LOADTEST.length >= 16 && req.get("x-loadtest") === LOADTEST;
app.get("/api/_ip", (req, res) => {
  if (!isLoadTest(req)) return res.status(404).end();
  res.json({ ip: clientIp(req), realIp: req.get("x-real-ip") || null, xff: req.get("x-forwarded-for") || null });
});
function limit(key, max, windowMs) {
  return (req, res, next) => {
    if (isLoadTest(req)) return next();
    const k = key + ":" + clientIp(req);
    const t = Date.now();
    const arr = (hits.get(k) || []).filter((x) => t - x < windowMs);
    if (arr.length >= max) return res.status(429).json({ error: "Slow down a little and try again." });
    arr.push(t); hits.set(k, arr); next();
  };
}
setInterval(() => { const t = Date.now(); for (const [k, v] of hits) if (!v.some((x) => t - x < 120000)) hits.delete(k); }, 60000).unref();

function publicUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const proto = (req.headers["x-forwarded-proto"] || req.protocol || "http").split(",")[0];
  return `${proto}://${req.headers["x-forwarded-host"] || req.headers.host}`;
}

// ---------- room listeners: push to sockets, wake long-polls, persist votes ----------
const waiters = new Map(); // code -> Set of {res, since, viewFn, timer}
function attach(room) {
  room.listeners.add((r) => {
    // recap hook first: it attaches the recap entry synchronously, so the first podium update already carries it
    recaps.onRoomChange(r).catch((e) => console.error("recap hook failed", e.message));
    for (const ws of sockets) if (ws.room === r) send(ws);
    const set = waiters.get(r.code);
    if (set) for (const w of [...set]) if (r.version > w.since) finishWait(r.code, w);
    if (r.pendingVotes.length) {
      const rows = r.pendingVotes.splice(0);
      store.addVotes(rows).catch((e) => console.error("vote save failed", e.message));
    }
  });
}
function finishWait(code, w) {
  clearTimeout(w.timer);
  const set = waiters.get(code);
  if (set) { set.delete(w); if (!set.size) waiters.delete(code); }
  if (!w.res.headersSent) w.res.json(w.viewFn());
}

async function prefetchCrowd(room) {
  try {
    const ids = room.queue.length ? room.queue.map((t) => t.id) : (room.deckPool || []).map((t) => t.id);
    Object.assign(room.crowd, await store.getVotes(ids.filter((id) => !id.startsWith("p:"))));
  } catch (e) { console.error("crowd fetch failed", e.message); }
}

// ---------- shared action handler (HTTP + WebSocket) ----------
async function handleAction(room, tok, msg) {
  const isHost = tok && tok === room.hostToken;
  const player = isHost ? null : room.playerByToken(tok);
  if (!isHost && !player) return { error: "You're not in this room." };
  const t = msg.type;
  const pitched = await pitchgame.action(room, player, isHost, msg);
  if (pitched) return pitched;
  if (isHost) {
    if (t === "startPitches") { if (room.pitch && room.pitch.state === "prep") { room.pitch.prepEndsAt = Date.now(); room.bump(); } return { ok: true }; }
    if (t === "start") { const r = room.start(); if (r.ok) prefetchCrowd(room); return r; }
    if (t === "next") return room.next();
    if (t === "settings") return room.updateSettings(msg.settings || {});
    if (t === "kick") { room.kick(String(msg.playerId)); return { ok: true }; }
    if (t === "addBot") return bots.add(room, room.botLevel || "medium");
    if (t === "botLevel") return bots.setDifficulty(room, String(msg.level));
    if (t === "again") return room.playAgain();
    if (t === "end") { room.close(); rooms.sweep(); return { ok: true }; }
    if (t === "removeDeck") { room.removeCustomDeck(String(msg.code)); return { ok: true }; }
    if (t === "addDeck") {
      const code = String(msg.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      const d = await store.getDeck(code);
      if (!d) return { error: "No deck with that code." };
      room.addCustomDeck(code, { title: d.title, takes: d.takes, pitch: d.pitch || null });
      store.countPlay(code).catch(() => {});
      return { ok: true, title: d.title };
    }
    return { error: "Unknown host action." };
  }
  if (t === "answer") return room.phase === "question2" ? storygame.answer2(room, player, msg.vote) : room.answer(player, msg.vote, msg.predict);
  if (t === "write") return room.submitTake(player, msg.text);
  if (t === "leave") { room.kick(player.id); return { ok: true }; }
  return { error: "Unknown action." };
}

// ---------- HTTP API ----------
app.get("/health", (req, res) => res.json({ ok: true, rooms: rooms.map.size }));
app.get("/api/decks", (req, res) => res.json({ decks: DECKS.map(({ id, name, desc, color, takes }) => ({ id, name, desc, color, takes })) }));

app.post("/api/rooms", limit("room", 20, 60000), async (req, res) => {
  const user = req.body.hostType === "roku" ? null : await auth.currentUser(req, res);
  const room = rooms.create({ hostType: req.body.hostType === "roku" ? "roku" : "web", settings: req.body.settings || {}, publicUrl: publicUrl(req),
    ownerId: user ? user.id : null });
  attach(room);
  res.json({ code: room.code, hostToken: room.hostToken, state: room.hostView() });
});

app.get("/api/rooms/:code", (req, res) => {
  const room = rooms.get(req.params.code);
  if (!room || room.phase === "closed") return res.status(404).json({ error: "No game with that code. Check the TV." });
  res.json({ code: room.code, phase: room.phase, players: room.players.size, joinable: room.phase !== "podium" });
});

app.post("/api/rooms/:code/join", limit("join", 30, 60000), (req, res) => {
  const room = rooms.get(req.params.code);
  if (!room || room.phase === "closed") return res.status(404).json({ error: "No game with that code. Check the TV." });
  const r = room.join(req.body.name, req.body.colorIndex, req.body.avatar);
  if (r.error) return res.status(400).json({ error: r.error });
  res.json({ playerId: r.player.id, token: r.player.token, state: room.playerView(r.player) });
});

function viewFor(room, tok) {
  if (tok === room.hostToken) return () => room.hostView();
  const p = room.playerByToken(tok);
  return p ? () => room.playerView(p) : null;
}

// Long-poll: returns immediately when the room has changed since `since`, else waits up to 25 s.
// Available as GET (query params) and POST (JSON body); the Roku channel uses POST.
function longPoll(req, res, q) {
  const room = rooms.get(req.params.code);
  if (!room) return res.status(404).json({ error: "Room closed.", phase: "closed" });
  const viewFn = viewFor(room, String(q.token || ""));
  if (!viewFn) return res.status(403).json({ error: "Not in this room." });
  if (room.hostToken === q.token) room.touched = Date.now();
  const since = Number(q.since || 0);
  if (room.version > since || String(q.wait) === "0") return res.json(viewFn());
  const w = { res, since, viewFn };
  w.timer = setTimeout(() => finishWait(room.code, w), 25000);
  if (!waiters.has(room.code)) waiters.set(room.code, new Set());
  waiters.get(room.code).add(w);
  req.on("close", () => { clearTimeout(w.timer); const s = waiters.get(room.code); if (s) s.delete(w); });
}
app.get("/api/rooms/:code/state", (req, res) => longPoll(req, res, req.query));
app.post("/api/rooms/:code/state", (req, res) => longPoll(req, res, req.body || {}));

app.post("/api/rooms/:code/action", limit("act", 120, 60000), async (req, res) => {
  const room = rooms.get(req.params.code);
  if (!room) return res.status(404).json({ error: "Room closed." });
  const r = await handleAction(room, String(req.body.token || ""), req.body);
  res.status(r.error ? 400 : 200).json(r);
});

// ---------- recap data for the Remotion video (room members only, podium only) ----------
app.get("/api/rooms/:code/recap", (req, res) => {
  const room = rooms.get(req.params.code);
  if (!room) return res.status(404).json({ error: "Room closed." });
  if (!viewFor(room, String(req.query.token || ""))) return res.status(403).json({ error: "Not in this room." });
  const recap = room.recap();
  if (!recap) return res.status(409).json({ error: "The recap is ready when the game ends." });
  res.set("Content-Disposition", `attachment; filename="spicy-takes-${room.code}-recap.json"`).json(recap);
});

// ---------- custom decks (Kahoot-style creator) ----------
function cleanDeck(body) {
  const title = String(body.title || "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (title.length < 2) return { error: "Give your deck a title." };
  if (!isClean(title)) return { error: "Try a different title." };
  const takes = Array.isArray(body.takes) ? body.takes : [];
  if (takes.length < 3) return { error: "Add at least 3 takes." };
  if (takes.length > 100) return { error: "Decks can hold up to 100 takes." };
  const out = [];
  for (let i = 0; i < takes.length; i++) {
    const c = checkTake(takes[i]);
    if (!c.ok) return { error: `Take ${i + 1}: ${c.error}` };
    out.push(c.text);
  }
  // Slides per take: { "<take index>": {theme, slides} }. Only takes that exist; each deck checked on its own.
  let pitch = null;
  if (body.pitch && typeof body.pitch === "object") {
    for (const [k, v] of Object.entries(body.pitch)) {
      const i = Number(k);
      if (!Number.isInteger(i) || i < 0 || i >= out.length || !v) continue;
      const c = slidekit.cleanSlideDeck(v, out[i]);
      if (c.error) return { error: `Take ${i + 1} slides: ${c.error}` };
      (pitch = pitch || {})[i] = c.deck;
    }
    if (pitch && JSON.stringify(pitch).length > 900000) return { error: "This deck's slides are too big. Remove some pictures or slides." };
  }
  return { deck: { title, takes: out, pitch } };
}
app.post("/api/decks", limit("deck", 10, 60000), async (req, res) => {
  const c = cleanDeck(req.body);
  if (c.error) return res.status(400).json({ error: c.error });
  const user = await auth.currentUser(req, res);
  res.json(await store.createDeck({ ...c.deck, ownerId: user ? user.id : null }));
});
app.get("/api/decks/:code", async (req, res) => {
  const d = await store.getDeck(String(req.params.code).toUpperCase());
  if (!d) return res.status(404).json({ error: "No deck with that code." });
  const user = d.ownerId ? await auth.currentUser(req, res) : null;
  const isOwner = !!(user && user.id === d.ownerId);
  const canEdit = isOwner || (req.get("x-edit-token") && req.get("x-edit-token") === d.editToken);
  res.json({ code: d.code, title: d.title, takes: d.takes, pitch: d.pitch || null, plays: d.plays || 0, canEdit: !!canEdit, isOwner });
});
app.put("/api/decks/:code", limit("deck", 30, 60000), async (req, res) => {
  const code = String(req.params.code).toUpperCase();
  const d = await store.getDeck(code);
  if (!d) return res.status(404).json({ error: "No deck with that code." });
  const user = d.ownerId ? await auth.currentUser(req, res) : null;
  if (req.get("x-edit-token") !== d.editToken && !(user && user.id === d.ownerId)) return res.status(403).json({ error: "This link can't edit that deck." });
  const c = cleanDeck(req.body);
  if (c.error) return res.status(400).json({ error: c.error });
  await store.updateDeck(code, c.deck);
  res.json({ ok: true, code });
});

// ---------- pictures and GIFs for slides ----------
const MEDIA_TYPES = { gif: "image/gif", png: "image/png", jpeg: "image/jpeg", webp: "image/webp" };
function sniff(b) {
  if (b.length < 12) return null;
  if (b.slice(0, 6).toString("latin1") === "GIF87a" || b.slice(0, 6).toString("latin1") === "GIF89a") return MEDIA_TYPES.gif;
  if (b[0] === 0x89 && b.slice(1, 4).toString("latin1") === "PNG") return MEDIA_TYPES.png;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return MEDIA_TYPES.jpeg;
  if (b.slice(0, 4).toString("latin1") === "RIFF" && b.slice(8, 12).toString("latin1") === "WEBP") return MEDIA_TYPES.webp;
  return null;
}
app.post("/api/media", limit("media", 20, 60000), express.raw({ type: () => true, limit: "3mb" }), async (req, res) => {
  const buf = Buffer.isBuffer(req.body) ? req.body : null;
  if (!buf || !buf.length) return res.status(400).json({ error: "Choose a GIF or picture to upload." });
  const mime = sniff(buf);
  if (!mime) return res.status(400).json({ error: "Only GIF, PNG, JPEG or WebP pictures." });
  const user = await auth.currentUser(req, res);
  const id = await store.putMedia({ mime, data: buf, ownerId: user ? user.id : null });
  res.json({ src: `/media/${id}` });
});
app.use("/api/media", (err, req, res, next) => err && err.type === "entity.too.large" ? res.status(413).json({ error: "Pictures can be up to 3 MB." }) : next(err));
app.get("/media/:id", async (req, res) => {
  const m = await store.getMedia(String(req.params.id));
  if (!m) return res.status(404).end();
  res.set({ "Content-Type": m.mime, "Cache-Control": "public, max-age=31536000, immutable", "Content-Security-Policy": "default-src 'none'" }).send(m.data);
});
// A pasted Giphy/Tenor/Imgur link -> a direct picture link (pages: read their preview image; allowed sites only).
app.post("/api/media/link", limit("medialink", 30, 60000), async (req, res) => {
  const r = slidekit.resolveLink(req.body && req.body.link);
  if (r.error || r.src) return r.error ? res.status(400).json({ error: r.error }) : res.json({ src: r.src });
  try {
    const page = await fetch(r.page, { redirect: "follow", signal: AbortSignal.timeout(6000), headers: { "user-agent": "SpicyTakesBot/1.0" } });
    const host = new URL(page.url).hostname;
    if (!/(^|\.)(tenor\.com|imgur\.com)$/.test(host)) throw new Error("left the site");
    const html = (await page.text()).slice(0, 400000);
    const m = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    const src = m && slidekit.safeSrc(m[1].replace(/&amp;/g, "&").replace(/\?.*$/, ""));
    if (!src) throw new Error("no picture");
    res.json({ src });
  } catch { res.status(400).json({ error: "Couldn't find a GIF on that page. Try the GIF's direct link (right-click → Copy image address)." }); }
});

// ---------- Story Round films (pre-made) ----------
app.get("/api/stories", (req, res) => res.json({ stories: Object.values(storygame.STORIES).map((s) => ({ id: s.id, take: s.take, duration: s.duration })) }));
app.get("/api/stories/:id", (req, res) => { const s = storygame.STORIES[req.params.id]; s ? res.json(s) : res.status(404).json({ error: "No story for that take." }); });
app.get("/story/:id", (req, res) => res.sendFile(path.join(__dirname, "public", "story.html")));

// ---------- QR code for the join link ----------
app.get("/qr/:code.png", async (req, res) => {
  const code = String(req.params.code).toUpperCase().replace(/[^A-Z0-9]/g, "");
  // white background with the standard 4-module quiet zone, to sit inside the white square of the QR frame art
  const png = await QRCode.toBuffer(`${publicUrl(req)}/?room=${code}`, { width: 480, margin: 4, color: { dark: "#250E23", light: "#FFFFFF" } });
  res.type("png").set("Cache-Control", "public, max-age=3600").send(png);
});

app.get("/qr/recap/:id.png", async (req, res) => {
  const id = String(req.params.id).replace(/[^A-Za-z0-9]/g, "").slice(0, 32);
  const png = await QRCode.toBuffer(`${publicUrl(req)}/recap/${id}`, { width: 360, margin: 4, color: { dark: "#250E23", light: "#FFFFFF" } });
  res.type("png").set("Cache-Control", "public, max-age=86400").send(png);
});

// ---------- accounts, scheduled games, recap pages ----------
auth.routes(app, publicUrl);
recaps.routes(app, auth.requireUser);
require("./aideck").routes(app, { requireUser: auth.requireUser, limit });
createSite({ app, store, rooms, auth, attach, publicUrl, limit, prefetchCrowd });

// ---------- static web apps + shared art ----------
app.use("/img", express.static(path.join(ROOT, "images"), { maxAge: "7d" }));
app.use("/fonts", express.static(path.join(ROOT, "fonts"), { maxAge: "30d" }));
// Join page: fill in the absolute site address for link previews (og:image needs a full URL).
const fs = require("fs");
// "/" is the website; "/?room=CODE" (what the QR codes encode) and "/play" are the player controller.
const page = (f) => fs.readFileSync(path.join(__dirname, "public", f), "utf8");
const playHtml = page("index.html");
const homeHtml = page("home.html");
app.get(["/", "/index.html"], (req, res) => res.type("html").send((req.query.room ? playHtml : homeHtml).replaceAll("{{ORIGIN}}", publicUrl(req))));
app.get("/play", (req, res) => res.type("html").send(playHtml.replaceAll("{{ORIGIN}}", publicUrl(req))));
app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));

// ---------- WebSocket for web clients ----------
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });
const sockets = new Set();
function send(ws) {
  if (ws.readyState !== 1 || !ws.room || !ws.viewFn) return;
  ws.send(JSON.stringify({ type: "state", state: ws.viewFn() }));
}
wss.on("connection", (ws) => {
  sockets.add(ws);
  ws.isAlive = true;
  ws.on("pong", () => (ws.isAlive = true));
  ws.on("message", async (buf) => {
    let msg;
    try { msg = JSON.parse(buf.toString()); } catch { return; }
    if (msg.type === "hello") {
      const room = rooms.get(msg.code);
      if (!room || room.phase === "closed") return ws.send(JSON.stringify({ type: "error", error: "Room closed.", fatal: true }));
      const viewFn = viewFor(room, String(msg.token || ""));
      if (!viewFn) return ws.send(JSON.stringify({ type: "error", error: "Not in this room.", fatal: true }));
      ws.room = room; ws.token = String(msg.token); ws.viewFn = viewFn;
      const p = room.playerByToken(ws.token);
      if (p) room.setConnected(p, true);
      return send(ws);
    }
    if (msg.type === "action" && ws.room && msg.action && typeof msg.action === "object") {
      const r = await handleAction(ws.room, ws.token, msg.action);
      ws.send(JSON.stringify({ type: "ack", id: msg.id, ...r }));
    }
  });
  ws.on("close", () => {
    sockets.delete(ws);
    if (ws.room) {
      const p = ws.room.playerByToken(ws.token);
      const stillOpen = [...sockets].some((s) => s.room === ws.room && s.token === ws.token);
      if (p && !stillOpen) ws.room.setConnected(p, false);
    }
  });
});
setInterval(() => {
  for (const ws of sockets) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); }
  rooms.sweep();
}, 30000).unref();

store.init().then(() => auth.init()).then(() => {
  server.listen(PORT, () => console.log(`Spicy Takes server on :${PORT} (${process.env.DATABASE_URL ? "postgres" : "file store"}; accounts ${auth.provider}; recap videos ${recaps.enabled ? "on" : "off"}; pitch AI ${require("./pitch").provider || "off (template slides)"})`));
}).catch((e) => { console.error("store init failed", e); process.exit(1); });

module.exports = { app, server, rooms };

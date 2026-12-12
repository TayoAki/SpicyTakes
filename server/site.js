// Host accounts: my decks, scheduled games (with a public preview page), past games.
const fs = require("fs");
const path = require("path");
const { DECKS, DECK_BY_ID, OPINIONS } = require("./content");

const PREVIEWS = ["hidden", "decks", "takes"];
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const displayName = (u) => (u && (u.firstName || (u.email || "").split("@")[0])) || "A host";

function clampInt(v, lo, hi, d) {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
}

function createSite({ app, store, rooms, auth, attach, publicUrl, limit, prefetchCrowd }) {
  const { requireUser, currentUser } = auth;
  const pub = (f) => path.join(__dirname, "public", f);
  const tpl = (f) => fs.readFileSync(pub(f), "utf8");

  // ---------- validation ----------
  async function cleanSchedule(body) {
    const title = String(body.title || "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (title.length < 2) return { error: "Give the game a name." };
    const startsAt = Number(body.startsAt);
    if (!Number.isFinite(startsAt)) return { error: "Pick a date and time." };
    if (startsAt < Date.now() - 6 * 3600e3) return { error: "That time has already passed." };
    if (startsAt > Date.now() + 366 * 86400e3) return { error: "Schedule games up to a year ahead." };
    const s = body.settings || {};
    const decks = (Array.isArray(s.decks) ? s.decks : []).filter((d) => DECK_BY_ID[d]).slice(0, DECKS.length);
    const customDecks = [];
    for (const raw of (Array.isArray(s.customDecks) ? s.customDecks : []).slice(0, 10)) {
      const code = String(raw).toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (customDecks.includes(code)) continue;
      if (!(await store.getDeck(code))) return { error: `No deck with the code ${code}.` };
      customDecks.push(code);
    }
    const writeRound = !!s.writeRound;
    if (!decks.length && !customDecks.length && !writeRound) return { error: "Pick at least one deck, or turn on player-written takes." };
    return {
      sc: {
        title, startsAt,
        timeZone: String(body.timeZone || "UTC").slice(0, 64),
        note: String(body.note || "").replace(/\s+/g, " ").trim().slice(0, 280),
        preview: PREVIEWS.includes(body.preview) ? body.preview : "decks",
        settings: {
          rounds: clampInt(s.rounds, 3, 20, 8), timer: clampInt(s.timer, 10, 90, 30),
          decks, customDecks, writeRound, writeCount: clampInt(s.writeCount, 1, 3, 2),
        },
      },
    };
  }

  // Decks + takes for a schedule (built-in and custom).
  async function deckList(sc, withTakes) {
    const out = [];
    for (const id of sc.settings.decks) {
      const d = DECK_BY_ID[id];
      if (!d) continue;
      const takes = OPINIONS.filter((o) => o.deck === id).map((o) => o.text);
      out.push({ kind: "builtin", id, name: d.name, desc: d.desc, color: d.color, count: takes.length, takes: withTakes ? takes : undefined });
    }
    for (const code of sc.settings.customDecks) {
      const d = await store.getDeck(code);
      if (!d) continue;
      out.push({ kind: "custom", code, name: d.title, count: d.takes.length, takes: withTakes ? d.takes : undefined });
    }
    return out;
  }

  function liveRoom(sc) {
    const room = sc.roomCode && rooms.get(sc.roomCode);
    if (!room || room.phase === "closed" || room.scheduleId !== sc.id) return null;
    return { code: room.code, phase: room.phase, players: room.players.size, joinable: room.phase !== "podium" };
  }

  async function scheduleView(sc, user) {
    const isOwner = !!(user && user.id === sc.ownerId);
    const host = await store.getUser(sc.ownerId);
    const showDecks = isOwner || sc.preview !== "hidden";
    const showTakes = isOwner || sc.preview === "takes";
    return {
      id: sc.id, title: sc.title, startsAt: sc.startsAt, timeZone: sc.timeZone, note: sc.note, preview: sc.preview,
      hostName: displayName(host), isOwner,
      settings: { rounds: sc.settings.rounds, timer: sc.settings.timer, writeRound: sc.settings.writeRound, writeCount: sc.settings.writeCount,
        ...(isOwner ? { decks: sc.settings.decks, customDecks: sc.settings.customDecks } : {}) },
      decks: showDecks ? await deckList(sc, showTakes) : null,
      live: liveRoom(sc),
      url: `/g/${sc.id}`,
    };
  }

  // ---------- my stuff ----------
  app.get("/api/me/decks", requireUser(), async (req, res) => {
    const decks = await store.decksByOwner(req.user.id);
    res.json({ decks: decks.map((d) => ({ code: d.code, title: d.title, count: d.takes.length, plays: d.plays || 0, updatedAt: d.updatedAt })) });
  });
  app.get("/api/me/schedules", requireUser(), async (req, res) => {
    const list = await store.schedulesByOwner(req.user.id);
    res.json({ schedules: list.map((sc) => ({ id: sc.id, title: sc.title, startsAt: sc.startsAt, preview: sc.preview,
      rounds: sc.settings.rounds, deckCount: sc.settings.decks.length + sc.settings.customDecks.length, live: liveRoom(sc) })) });
  });
  app.get("/api/me/games", requireUser(), async (req, res) => {
    const games = await store.gamesByOwner(req.user.id);
    res.json({ games: games.map((g) => ({ id: g.id, playedAt: g.playedAt, title: g.recap.title || null, roomCode: g.roomCode,
      rounds: g.recap.rounds.length, players: g.recap.players.length,
      top: g.recap.players.slice(0, 3).map((p) => ({ name: p.name, avatar: p.avatar, score: p.score, rank: p.rank })),
      video: { status: g.video.status, files: g.video.files || {} } })) });
  });

  // ---------- scheduled games ----------
  app.post("/api/schedules", requireUser(), limit("sched", 20, 60000), async (req, res) => {
    const c = await cleanSchedule(req.body);
    if (c.error) return res.status(400).json({ error: c.error });
    const sc = await store.createSchedule({ ...c.sc, ownerId: req.user.id });
    res.json({ id: sc.id, url: `/g/${sc.id}` });
  });
  // Add-to-calendar file.
  app.get("/api/schedules/:id.ics", async (req, res) => {
    const sc = await store.getSchedule(String(req.params.id).toUpperCase());
    if (!sc) return res.status(404).send("Not found");
    const fmt = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const icsEsc = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
    const url = `${publicUrl(req)}/g/${sc.id}`;
    const ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Spicy Takes//Scheduled game//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
      `UID:${sc.id}@spicytakes`, `DTSTAMP:${fmt(Date.now())}`, `DTSTART:${fmt(sc.startsAt)}`, `DTEND:${fmt(sc.startsAt + 45 * 60000)}`,
      `SUMMARY:${icsEsc("Spicy Takes: " + sc.title)}`,
      `DESCRIPTION:${icsEsc((sc.note ? sc.note + "\n\n" : "") + "Join from your phone or computer: " + url)}`,
      `URL:${url}`, "BEGIN:VALARM", "TRIGGER:-PT10M", "ACTION:DISPLAY", "DESCRIPTION:Spicy Takes starts in 10 minutes", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR", "",
    ].join("\r\n");
    res.type("text/calendar").set("Content-Disposition", `attachment; filename="spicy-takes-${sc.id}.ics"`).send(ics);
  });

  app.get("/api/schedules/:id", async (req, res) => {
    const sc = await store.getSchedule(String(req.params.id).toUpperCase());
    if (!sc) return res.status(404).json({ error: "We couldn't find that game. The host may have cancelled it." });
    res.json(await scheduleView(sc, await currentUser(req, res)));
  });
  app.put("/api/schedules/:id", requireUser(), async (req, res) => {
    const sc = await store.getSchedule(String(req.params.id).toUpperCase());
    if (!sc || sc.ownerId !== req.user.id) return res.status(404).json({ error: "We couldn't find that game." });
    const c = await cleanSchedule(req.body);
    if (c.error) return res.status(400).json({ error: c.error });
    await store.updateSchedule(sc.id, c.sc);
    res.json({ ok: true, id: sc.id });
  });
  app.delete("/api/schedules/:id", requireUser(), async (req, res) => {
    const sc = await store.getSchedule(String(req.params.id).toUpperCase());
    if (!sc || sc.ownerId !== req.user.id) return res.status(404).json({ error: "We couldn't find that game." });
    await store.deleteSchedule(sc.id);
    res.json({ ok: true });
  });

  // Open the room for a scheduled game (the host can open it early). Reuses a room that's still running.
  app.post("/api/schedules/:id/open", requireUser(), limit("room", 20, 60000), async (req, res) => {
    const sc = await store.getSchedule(String(req.params.id).toUpperCase());
    if (!sc || sc.ownerId !== req.user.id) return res.status(404).json({ error: "We couldn't find that game." });
    const existing = sc.roomCode && rooms.get(sc.roomCode);
    if (existing && existing.phase !== "closed" && existing.hostToken === sc.hostToken) {
      return res.json({ code: existing.code, hostToken: existing.hostToken });
    }
    const room = rooms.create({ hostType: "web", settings: { ...sc.settings, customDecks: undefined }, publicUrl: publicUrl(req),
      ownerId: req.user.id, scheduleId: sc.id, title: sc.title });
    if (!sc.settings.decks.length) room.settings.decks = [];
    for (const code of sc.settings.customDecks) {
      const d = await store.getDeck(code);
      if (d) { room.addCustomDeck(code, { title: d.title, takes: d.takes, pitch: d.pitch || null }); store.countPlay(code).catch(() => {}); }
    }
    attach(room);
    prefetchCrowd(room);
    await store.updateSchedule(sc.id, { roomCode: room.code, hostToken: room.hostToken });
    res.json({ code: room.code, hostToken: room.hostToken });
  });

  // ---------- decks owned by accounts ----------
  app.delete("/api/decks/:code", requireUser(), async (req, res) => {
    const d = await store.getDeck(String(req.params.code).toUpperCase());
    if (!d || d.ownerId !== req.user.id) return res.status(404).json({ error: "No deck with that code." });
    await store.deleteDeck(d.code);
    res.json({ ok: true });
  });

  // ---------- pages ----------
  const send = (f) => (req, res) => res.type("html").send(tpl(f).replaceAll("{{ORIGIN}}", esc(publicUrl(req))));
  app.get("/dashboard", requireUser("page"), send("dashboard.html"));
  app.get("/schedule", requireUser("page"), send("schedule.html"));

  // Public pages with link-preview tags filled in (group chats show the game name and time).
  app.get("/g/:id", async (req, res) => {
    const sc = await store.getSchedule(String(req.params.id).toUpperCase());
    const when = sc ? new Date(sc.startsAt).toLocaleString("en-US", { timeZone: sc.timeZone || "UTC", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }) : "";
    res.status(sc ? 200 : 404).type("html").send(tpl("game.html")
      .replaceAll("{{ORIGIN}}", esc(publicUrl(req)))
      .replaceAll("{{TITLE}}", esc(sc ? `${sc.title} · Spicy Takes` : "Game not found · Spicy Takes"))
      .replaceAll("{{DESC}}", esc(sc ? `${when}. Vote on spicy takes and guess how the room splits. Join from your phone or computer.` : "This game link doesn't work anymore.")));
  });
  app.get("/recap/:id", async (req, res) => {
    const g = await store.getGame(String(req.params.id));
    const winner = g && g.recap.players[0];
    res.status(g ? 200 : 404).type("html").send(tpl("recap.html")
      .replaceAll("{{ORIGIN}}", esc(publicUrl(req)))
      .replaceAll("{{TITLE}}", esc(g ? `${g.recap.title || "Game recap"} · Spicy Takes` : "Recap not found · Spicy Takes"))
      .replaceAll("{{DESC}}", esc(g ? `${winner ? winner.name + " read the room best. " : ""}${g.recap.rounds.length} takes, ${g.recap.players.length} players.` : "This recap link doesn't work anymore."))
      .replaceAll("{{POSTER}}", esc(g && g.video.files && g.video.files.poster ? g.video.files.poster : publicUrl(req) + "/link-preview.jpg")));
  });

  return { displayName };
}

module.exports = { createSite };

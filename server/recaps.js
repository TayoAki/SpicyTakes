// Automatic recap videos.
// When a room reaches the podium, the server saves the game and asks the recap worker
// (a separate Railway service running Remotion + Chromium) to render it. The worker calls
// back to /internal/recaps/:id when the videos are ready.
//   RECAP_WORKER_URL  e.g. http://recap-worker.railway.internal:8080 (private network)
//   RECAP_SECRET      shared secret for both directions
const crypto = require("crypto");

const WORKER = (process.env.RECAP_WORKER_URL || "").replace(/\/$/, "");
const SECRET = process.env.RECAP_SECRET || "";
const enabled = !!(WORKER && SECRET);
const ID_CHARS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newId = () => Array.from({ length: 16 }, () => ID_CHARS[crypto.randomInt(ID_CHARS.length)]).join("");

function createRecaps({ store, rooms }) {
  const pageFor = (room, id) => `${room.publicUrl}/recap/${id}`;

  function publicVideo(room, id, video) {
    return { id, status: video.status, page: pageFor(room, id), qrUrl: `${room.publicUrl}/qr/recap/${id}.png` };
  }

  // Called from the room listener on every change; acts once per finished game.
  async function onRoomChange(room) {
    if (room.phase !== "podium" || room.recapVideo) return;
    const recap = room.recap();
    if (!recap || !recap.rounds.length || recap.players.length < 1) return;
    const id = newId();
    const video = { status: enabled ? "queued" : "off" };
    room.recapVideo = publicVideo(room, id, video); // set before any await so this runs once
    if (room.title) recap.title = room.title;
    try {
      await store.createGame({ id, ownerId: room.ownerId, scheduleId: room.scheduleId, roomCode: room.code, recap, video });
    } catch (e) {
      console.error("[recap] save failed", e.message);
      room.recapVideo = null;
      return;
    }
    room.bump();
    if (enabled) submit(id, recap).catch((e) => markFailed(id, e.message));
  }

  async function submit(id, recap) {
    const r = await fetch(`${WORKER}/render`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-recap-secret": SECRET },
      body: JSON.stringify({ id, game: recap }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new Error(`worker said ${r.status}`);
  }

  async function markFailed(id, why) {
    console.error("[recap] render request failed", id, why);
    await update(id, { status: "failed", error: String(why).slice(0, 200) });
  }

  // Apply a status change to the stored game and to the live room (if it's still on the podium).
  async function update(id, video) {
    const g = await store.getGame(id);
    if (!g) return null;
    const merged = { ...g.video, ...video, updatedAt: Date.now() };
    await store.updateGame(id, { video: merged });
    for (const room of rooms.map.values()) {
      if (room.recapVideo && room.recapVideo.id === id) {
        room.recapVideo = publicVideo(room, id, merged);
        room.bump();
      }
    }
    return merged;
  }

  function routes(app, requireUser) {
    // Worker -> server status updates: {status, files:{recap, social, poster}} with absolute URLs.
    app.post("/internal/recaps/:id", async (req, res) => {
      if (!enabled || req.get("x-recap-secret") !== SECRET) return res.status(403).json({ error: "forbidden" });
      const b = req.body || {};
      const status = ["rendering", "ready", "failed"].includes(b.status) ? b.status : null;
      if (!status) return res.status(400).json({ error: "bad status" });
      const patch = { status };
      if (b.files && typeof b.files === "object") {
        patch.files = {};
        for (const k of ["recap", "social", "poster"]) if (typeof b.files[k] === "string" && /^https?:\/\//.test(b.files[k])) patch.files[k] = b.files[k];
      }
      if (b.error) patch.error = String(b.error).slice(0, 200);
      const v = await update(req.params.id, patch);
      res.status(v ? 200 : 404).json({ ok: !!v });
    });

    // Public by unguessable link (the same link the QR code and phones show).
    app.get("/api/recaps/:id", async (req, res) => {
      const g = await store.getGame(String(req.params.id));
      if (!g) return res.status(404).json({ error: "No recap at that link." });
      const { recap, video, playedAt, roomCode } = g;
      res.json({ id: g.id, playedAt, roomCode, title: recap.title || null, video: { status: video.status, files: video.files || {} },
        players: recap.players, awards: recap.awards,
        rounds: recap.rounds.map((r) => r.type === "pitch" ? {
          type: "pitch", take: r.take, presenter: r.presenter, beforePct: r.beforePct, afterPct: r.afterPct, swing: r.swing, net: r.net,
          small: r.small, verdict: r.verdict, voters: r.voters, points: r.points, avgPredict: r.avgPredict,
          toward: (r.toward || []).map((id) => recap.players.find((x) => x.id === id)).filter(Boolean).map((p) => ({ name: p.name, avatar: p.avatar, color: p.color })),
          away: (r.away || []).map((id) => recap.players.find((x) => x.id === id)).filter(Boolean).map((p) => ({ name: p.name, avatar: p.avatar, color: p.color })),
        } : ({ take: r.take, deckName: r.deckName, actualPct: r.actualPct, avgPredict: r.avgPredict, verdict: r.verdict, fromRoom: r.fromRoom,
          votes: (r.votes || []).map((v) => {
            const p = recap.players.find((x) => x.id === v.id) || {};
            return { name: p.name || "?", avatar: p.avatar || null, color: p.color || null, choice: v.choice, predict: v.predict, points: v.points, error: v.error };
          }) })) });
    });

    // Retry a failed render (host account only, from the dashboard).
    app.post("/api/recaps/:id/retry", requireUser(), async (req, res) => {
      if (!enabled) return res.status(503).json({ error: "Recap videos aren't switched on." });
      const g = await store.getGame(String(req.params.id));
      if (!g || !req.user || g.ownerId !== req.user.id) return res.status(404).json({ error: "No recap at that link." });
      await update(g.id, { status: "queued", error: null });
      submit(g.id, g.recap).catch((e) => markFailed(g.id, e.message));
      res.json({ ok: true });
    });
  }

  return { onRoomChange, routes, enabled, update };
}

module.exports = { createRecaps };

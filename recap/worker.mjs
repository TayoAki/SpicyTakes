// Spicy Takes recap worker: renders recap videos with Remotion and serves the files.
//   POST /render {id, game}   (header x-recap-secret)  -> 202, queued
//   GET  /videos/<file>       public, unguessable names
//   GET  /health
// Env: PORT, RECAP_SECRET, CALLBACK_URL (server origin), PUBLIC_URL (this service's public origin),
//      DATA_DIR (volume, default ./data), FORMATS (default "Recap,Social"), CONCURRENCY (Chromium tabs per render),
//      KEEP_DAYS (delete videos after N days, default 30)
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8091);
const SECRET = process.env.RECAP_SECRET || "";
const CALLBACK = (process.env.CALLBACK_URL || "").replace(/\/$/, "");
const PUBLIC = (process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/$/, "");
const DATA = process.env.DATA_DIR || path.join(HERE, "data");
const VIDEOS = path.join(DATA, "videos");
const QUEUE_FILE = path.join(DATA, "queue.json");
const FORMATS = (process.env.FORMATS || "Recap,Social").split(",").map((s) => s.trim()).filter(Boolean);
const CONCURRENCY = Number(process.env.CONCURRENCY || 2); // Chromium tabs per render
const JOBS = Math.max(1, Number(process.env.JOBS || 1));      // games rendered at the same time
const KEEP_DAYS = Number(process.env.KEEP_DAYS || 30);
const BROWSER = process.env.BROWSER_EXECUTABLE || null; // local testing; Docker uses Remotion's own headless shell
const FILE_KEY = { Recap: "recap", Social: "social" };

if (!SECRET) { console.error("RECAP_SECRET is required"); process.exit(1); }
fs.mkdirSync(VIDEOS, { recursive: true });

// ---------- queue (persisted so a restart picks up where it left off) ----------
let queue = [];
try { queue = JSON.parse(fs.readFileSync(QUEUE_FILE, "utf8")); } catch {}
const saveQueue = () => fs.writeFileSync(QUEUE_FILE, JSON.stringify(queue));
let running = 0, serveUrl = null, ready = false, lastError = null, rendered = 0;
const active = new Set();

async function notify(id, body) {
  if (!CALLBACK) return;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(`${CALLBACK}/internal/recaps/${id}`, {
        method: "POST", headers: { "content-type": "application/json", "x-recap-secret": SECRET },
        body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
      });
      if (r.ok || r.status === 404) return;
    } catch (e) { console.warn("[worker] callback failed", e.message); }
    await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
  }
}

async function renderOne(format, id, inputProps, files) {
  const composition = await selectComposition({ serveUrl, id: format, inputProps, browserExecutable: BROWSER });
  const name = `${id}-${FILE_KEY[format] || format.toLowerCase()}.mp4`;
  const tmp = path.join(VIDEOS, "part-" + name);
  await renderMedia({ composition, serveUrl, codec: "h264", outputLocation: tmp, inputProps, concurrency: CONCURRENCY,
    crf: 23, x264Preset: "veryfast", audioCodec: "aac", browserExecutable: BROWSER });
  fs.renameSync(tmp, path.join(VIDEOS, name));
  files[FILE_KEY[format] || format.toLowerCase()] = `${PUBLIC}/videos/${name}`;
  if (format === "Recap") {
    // Poster: the podium scene, for link previews and the video player.
    const poster = `${id}-poster.jpg`;
    const frame = Math.max(0, composition.durationInFrames - 75);
    await renderStill({ composition, serveUrl, output: path.join(VIDEOS, poster), inputProps, frame, imageFormat: "jpeg", jpegQuality: 82, browserExecutable: BROWSER });
    files.poster = `${PUBLIC}/videos/${poster}`;
  }
}

// The main recap goes out as soon as it's done (hosts are waiting on the podium); the social clip follows.
async function renderJob(job) {
  const { id, game } = job;
  const t0 = Date.now();
  await notify(id, { status: "rendering" });
  const files = {};
  const inputProps = { ...game };
  const order = [...FORMATS].sort((a, b) => (a === "Recap" ? -1 : b === "Recap" ? 1 : 0));
  for (let i = 0; i < order.length; i++) {
    await renderOne(order[i], id, inputProps, files);
    if (i === 0) {
      console.log(`[worker] ${id} ${order[0]} ready in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
      await notify(id, { status: "ready", files: { ...files } });
    }
  }
  console.log(`[worker] ${id} rendered ${Object.keys(files).join(", ")} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  if (order.length > 1) await notify(id, { status: "ready", files });
  rendered++;
}

function pump() {
  if (!ready) return;
  while (running < JOBS) {
    // A job that failed before waits its turn (backoff) and then runs alone, since most failures are resource limits.
    const job = queue.find((j) => !active.has(j.id) && (!j.notBefore || j.notBefore <= Date.now()) && (!j.tries || running === 0));
    if (!job) return;
    active.add(job.id);
    running++;
    runJob(job).finally(() => { running--; active.delete(job.id); setImmediate(pump); });
  }
}
async function runJob(job) {
  try {
    await renderJob(job);
  } catch (e) {
    lastError = e.message;
    console.error("[worker] render failed", job.id, e);
    job.tries = (job.tries || 0) + 1;
    if (job.tries < 3) { // stays in the queue: retried after a pause, on its own
      job.notBefore = Date.now() + 10000 * job.tries;
      saveQueue();
      setTimeout(pump, 10000 * job.tries + 100);
      return;
    }
    await notify(job.id, { status: "failed", error: e.message.slice(0, 200) });
  }
  queue = queue.filter((j) => j !== job);
  saveQueue();
}

// ---------- cleanup of old videos ----------
function sweep() {
  const cutoff = Date.now() - KEEP_DAYS * 86400e3;
  for (const f of fs.readdirSync(VIDEOS)) {
    const p = path.join(VIDEOS, f);
    try {
      const age = fs.statSync(p).mtimeMs;
      if (age < cutoff || (f.startsWith("part-") && age < Date.now() - 3600e3)) fs.unlinkSync(p);
    } catch {}
  }
}

// ---------- HTTP ----------
const app = express();
app.use(express.json({ limit: "1mb" }));
app.get("/health", (req, res) => res.json({ ok: true, ready, queued: queue.length, running, jobs: JOBS, rendered, lastError }));
app.post("/render", (req, res) => {
  if (req.get("x-recap-secret") !== SECRET) return res.status(403).json({ error: "forbidden" });
  const { id, game } = req.body || {};
  if (!/^[A-Za-z0-9]{8,32}$/.test(String(id)) || !game || !Array.isArray(game.rounds) || !Array.isArray(game.players)) {
    return res.status(400).json({ error: "bad job" });
  }
  if (!queue.some((j) => j.id === id)) { queue.push({ id, game, at: Date.now() }); saveQueue(); }
  res.status(202).json({ ok: true, position: queue.findIndex((j) => j.id === id) + 1 });
  pump();
});
app.use("/videos", express.static(VIDEOS, { maxAge: "7d", immutable: true, index: false, dotfiles: "deny",
  setHeaders: (res) => res.set("Access-Control-Allow-Origin", "*") }));

app.listen(PORT, () => console.log(`[worker] listening on :${PORT}, formats ${FORMATS.join("+")}, ${JOBS} job(s) at a time`));

(async () => {
  const t0 = Date.now();
  if (!BROWSER) await ensureBrowser();
  serveUrl = await bundle({ entryPoint: path.join(HERE, "src", "index.jsx"), publicDir: path.join(HERE, "public") });
  ready = true;
  console.log(`[worker] ready in ${((Date.now() - t0) / 1000).toFixed(1)}s, ${queue.length} job(s) waiting`);
  sweep(); setInterval(sweep, 6 * 3600e3).unref();
  pump();
})().catch((e) => { console.error("[worker] startup failed", e); process.exit(1); });

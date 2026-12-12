// AI decks, in the pattern of f/family-migration-story: each stage leaves a result the next stage reads, and the
// person reviews before anything is final.
//   0. Intake   the person's take, best reason, own story, tone, audience            (browser)
//   1. Research web findings, each with a source and a confidence grade             POST /api/aideck/research
//   2. Outline  slide plan the person can edit and approve                          POST /api/aideck/outline
//   3. Slides   slides + speaker notes, wording matched to each finding's grade,     POST /api/aideck/slides
//               free Wikimedia Commons photos with credits
//   4. Checks   automatic: sources present, lengths, friendly words, talk time     (part of 3)
// Grades (like the original's belgeli / olası / aile anlatısı / tahmin):
//   documented  a reliable source states it plainly        -> said plainly
//   likely      sources point strongly to it               -> "studies suggest", "most likely"
//   your-story  the person's own experience, unverified    -> "in my experience", "when I..."
//   guess       reasonable but unproven                    -> "maybe", "I'd bet"
const ai = require("./ai");
const slidekit = require("./slides");
const { isClean } = require("./content");

const clip = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);
const GRADE_WORDING = `Match wording to each finding's grade:
- documented: state it plainly.
- likely: hedge ("studies suggest", "most likely", "the numbers point to").
- your-story: first person, clearly personal ("in my experience", "when I...").
- guess: clearly speculative ("maybe", "I'd bet").
Never present a likely/your-story/guess finding as plain fact.`;
const SAFETY = "Keep everything friendly for a party game with mixed company: no insults, slurs, sexual content, or claims about real private people. Don't invent sources, numbers or quotes.";

function cleanIntake(b = {}) {
  const take = clip(b.take, 120);
  const intake = { reason: clip(b.reason, 200), story: clip(b.story, 400), tone: ["funny", "serious", "unhinged"].includes(b.tone) ? b.tone : "funny",
    audience: clip(b.audience, 60) || "friends at a party", slides: Math.min(8, Math.max(5, Number(b.slides) || 6)), seconds: Math.min(300, Math.max(30, Number(b.seconds) || 90)) };
  if (take.length < 8) return { error: "Which take is this deck for?" };
  if (!isClean([take, intake.reason, intake.story, intake.audience].join(" "))) return { error: "Let's keep it friendly. Try different words." };
  return { take, intake };
}

function cleanFindings(list) {
  return (Array.isArray(list) ? list : []).slice(0, 12).map((f, i) => {
    const claim = clip(f && f.claim, 220);
    if (!claim) return null;
    const grade = slidekit.GRADES.includes(f.grade) ? f.grade : "guess";
    let source = null;
    try { if (f.source && f.source.url) { const u = new URL(f.source.url); if (/^https?:$/.test(u.protocol)) source = { title: clip(f.source.title, 100) || u.hostname, url: u.href.slice(0, 300) }; } } catch {}
    // A plain-fact grade needs a real link; without one it drops to "guess".
    return { id: clip(f.id, 8) || `f${i + 1}`, claim, grade: (grade === "documented" || grade === "likely") && !source ? "guess" : grade, source, use: f.use !== false };
  }).filter(Boolean);
}

// ---------- 1. research ----------
async function research(take, intake) {
  const { data, citations } = await ai.json({
    web: true, maxTokens: 1400, temperature: 0.3, timeoutMs: 45000,
    system: `You research facts that help someone defend an opinion in a short, fun party pitch. ${SAFETY}
Search the web. Return ONLY JSON: {"findings":[{"claim":"one sentence","grade":"documented|likely|guess","source":{"title":"...","url":"https://..."}}]}
Give 4-7 findings. Every documented or likely finding must cite a page you actually found. Prefer surprising, concrete, checkable facts. Include one finding that fairly states the strongest objection, so the speaker can answer it.`,
    user: `Opinion to defend: "${take}"\nTheir best reason: ${intake.reason || "(none given)"}\nAudience: ${intake.audience}`,
    check: (d) => d && Array.isArray(d.findings) && d.findings.length >= 2,
  });
  const cited = new Set(citations.map((c) => c.url));
  let findings = cleanFindings(data.findings.map((f, i) => ({ ...f, id: `f${i + 1}` })));
  // Prefer the web results the plugin actually returned when the model's link isn't among them.
  findings = findings.map((f) => (f.source && cited.size && !cited.has(f.source.url) && f.grade === "documented" ? { ...f, grade: "likely" } : f));
  if (intake.story) findings.push({ id: "you", claim: intake.story, grade: "your-story", source: null, use: true });
  return findings;
}

// ---------- 2. outline ----------
async function outline(take, intake, findings) {
  const { data } = await ai.json({
    maxTokens: 900, temperature: 0.6,
    system: `You plan a ${intake.slides}-slide pitch deck that defends an unpopular opinion at a party. ${SAFETY}
Layouts: title (the take + a hook), statement (one bold line), points (three reasons), story (a short scene), objection (they say / I say), ask (ask the room to switch their vote), image (big picture + caption).
Start with title, end with ask, include one objection. Return ONLY JSON:
{"outline":[{"layout":"...","title":"short working title","purpose":"what this slide does","uses":["f1"],"photo":"optional 2-4 word photo search, or empty"}]}`,
    user: `Take: "${take}"\nTone: ${intake.tone}\nAudience: ${intake.audience}\nTheir reason: ${intake.reason || "-"}\nFindings:\n${findings.map((f) => `${f.id} [${f.grade}] ${f.claim}`).join("\n")}`,
    check: (d) => d && Array.isArray(d.outline) && d.outline.length >= 4,
  });
  return cleanOutline(data.outline, findings);
}
function cleanOutline(list, findings) {
  const ids = new Set(findings.map((f) => f.id));
  const out = (Array.isArray(list) ? list : []).slice(0, 8).map((o) => ({
    layout: slidekit.LAYOUTS.includes(o && o.layout) && o.layout !== "blank" ? o.layout : "statement",
    title: clip(o && o.title, 80), purpose: clip(o && o.purpose, 160),
    uses: (Array.isArray(o && o.uses) ? o.uses : []).map(String).filter((x) => ids.has(x)).slice(0, 3),
    photo: clip(o && o.photo, 40),
  })).filter((o) => o.title || o.purpose);
  if (out.length && out[0].layout !== "title") out.unshift({ layout: "title", title: "The take", purpose: "Open with the take and a hook", uses: [], photo: "" });
  if (out.length && out[out.length - 1].layout !== "ask") out.push({ layout: "ask", title: "Switch your vote", purpose: "Ask the room to agree", uses: [], photo: "" });
  return out;
}

// ---------- 3. slides + 4. checks ----------
async function slides(take, intake, findings, plan, theme) {
  const byId = Object.fromEntries(findings.map((f) => [f.id, f]));
  const { data } = await ai.json({
    maxTokens: 2600, temperature: 0.7,
    system: `You write pitch slides from an approved outline. Tone: ${intake.tone}. ${SAFETY}
${GRADE_WORDING}
Slides are read from across a room: headline under 12 words, at most 3 short body lines, kicker 1-4 words. "note" is what the speaker says (1-3 sentences, spoken style).
Field use by layout: title {kicker, headline=the take, body:[hook]}; statement {kicker, headline}; points {kicker, headline, body:[3 reasons]}; story {kicker, headline, body:[the scene]};
objection {kicker, headline=what critics say, body:[the comeback]}; ask {kicker, headline=the call to vote, body:[the take]}; image {kicker, headline=caption}.
Return ONLY JSON: {"slides":[{"layout":"...","kicker":"...","headline":"...","body":["..."],"note":"...","uses":["f1"]}]} with exactly one slide per outline item, in order.`,
    user: `Take: "${take}"\nAudience: ${intake.audience}\nOutline:\n${plan.map((o, i) => `${i + 1}. ${o.layout}: ${o.title} (${o.purpose}) uses ${o.uses.join(",") || "-"}`).join("\n")}
Findings:\n${findings.map((f) => `${f.id} [${f.grade}] ${f.claim}`).join("\n")}`,
    check: (d) => d && Array.isArray(d.slides) && d.slides.length >= Math.min(4, plan.length),
  });
  const raw = data.slides.slice(0, plan.length).map((s, i) => {
    const uses = [...new Set([...(Array.isArray(s.uses) ? s.uses : []), ...(plan[i] ? plan[i].uses : [])].map(String))].filter((id) => byId[id]);
    return { ...s, layout: plan[i] ? plan[i].layout : s.layout,
      sources: uses.map((id) => byId[id]).filter((f) => f.source).map((f) => ({ title: f.source.title, url: f.source.url, grade: f.grade })),
      _photo: plan[i] && plan[i].photo, _uses: uses };
  });
  // Free photos for slides the outline asked for (up to 3), with the credit Wikimedia Commons requires.
  let photos = 0;
  for (const s of raw) {
    if (!s._photo || photos >= 3) continue;
    const p = await commonsPhoto(s._photo).catch(() => null);
    if (!p) continue;
    photos++;
    if (s.layout === "image" || s.layout === "title" || s.layout === "story") s.bg = { image: p.src, dim: 0.45 };
    else s.media = [{ src: p.src, x: 66, y: 46, w: 30, rot: 3, alt: s._photo }];
    s.credit = p.credit;
  }
  const c = slidekit.cleanSlideDeck({ theme, slides: raw }, take);
  if (c.error) throw new Error(c.error);
  const checks = runChecks(c.deck, raw, byId, intake);
  c.deck.ai = { made: true, at: Date.now(), checks: checks.map((x) => `${x.ok ? "✓" : "!"} ${x.text}`) };
  return { deck: c.deck, checks };
}

function runChecks(deck, raw, byId, intake) {
  const out = [];
  const words = deck.slides.reduce((n, s) => n + (s.note || [s.headline, ...s.body].join(" ")).split(/\s+/).filter(Boolean).length, 0);
  const secs = Math.round(words / 2.5);
  const fits = secs <= intake.seconds * 1.15 && secs >= intake.seconds * 0.4;
  out.push({ ok: fits, text: secs > intake.seconds * 1.15 ? `About ${secs} s of talking: longer than the ${intake.seconds} s pitch. Trim a slide.`
    : secs < intake.seconds * 0.4 ? `About ${secs} s of notes for a ${intake.seconds} s pitch: add your own stories as you go.` : `About ${secs} s to present (pitch time ${intake.seconds} s)` });
  const unsourced = raw.filter((s) => s._uses.some((id) => byId[id] && (byId[id].grade === "documented" || byId[id].grade === "likely") && !byId[id].source));
  out.push({ ok: !unsourced.length, text: unsourced.length ? `${unsourced.length} slide(s) state facts without a source` : "Every fact on the slides has a source" });
  const long = deck.slides.filter((s) => s.headline.split(/\s+/).length > 14);
  out.push({ ok: !long.length, text: long.length ? `${long.length} headline(s) may be hard to read from across the room` : "Headlines are short enough to read from the couch" });
  out.push({ ok: deck.slides[deck.slides.length - 1].layout === "ask", text: "Ends by asking the room to switch" });
  if (deck.slides.some((s) => s.credit)) out.push({ ok: true, text: "Photo credits added for Wikimedia Commons pictures" });
  return out;
}

// Wikimedia Commons: free photos, no key. Returns {src, credit} or null.
async function commonsPhoto(q) {
  const u = new URL("https://commons.wikimedia.org/w/api.php");
  Object.entries({ action: "query", format: "json", generator: "search", gsrnamespace: "6", gsrlimit: "6", gsrsearch: `${q} filetype:bitmap`,
    prop: "imageinfo", iiprop: "url|extmetadata|mime", iiurlwidth: "960" }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u, { signal: AbortSignal.timeout(6000), headers: { "user-agent": "SpicyTakes/1.0 (https://www.playspicytakes.com)" } });
  if (!r.ok) return null;
  const pages = Object.values(((await r.json()).query || {}).pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  for (const p of pages) {
    const ii = p.imageinfo && p.imageinfo[0];
    if (!ii || !/image\/(jpeg|png|webp)/.test(ii.mime || "")) continue;
    const src = slidekit.safeSrc(ii.thumburl || ii.url);
    if (!src) continue;
    const meta = ii.extmetadata || {};
    const strip = (h) => clip(String(h || "").replace(/<[^>]+>/g, ""), 60);
    const credit = clip(`Photo: ${strip(meta.Artist && meta.Artist.value) || "Wikimedia Commons"}, ${strip(meta.LicenseShortName && meta.LicenseShortName.value) || "see source"}, via Wikimedia Commons`, 160);
    return { src, credit, page: ii.descriptionurl || "" };
  }
  return null;
}

// ---------- HTTP ----------
const daily = new Map(); // userId -> {day, n}: a simple daily cap so one account can't run up the AI bill
function underCap(id, max = 40) {
  const day = new Date().toISOString().slice(0, 10);
  const d = daily.get(id);
  if (!d || d.day !== day) { daily.set(id, { day, n: 1 }); return true; }
  return ++d.n <= max;
}

function routes(app, { requireUser, limit }) {
  const guard = [requireUser(), limit("aideck", 12, 60000), (req, res, next) => {
    if (!ai.enabled()) return res.status(503).json({ error: "AI decks switch on once the site owner adds an OpenRouter key.", aiOff: true });
    if (!underCap(req.user.id)) return res.status(429).json({ error: "You've made a lot of AI decks today. Try again tomorrow." });
    next();
  }];
  const fail = (res, e) => { console.warn("[aideck]", e.message); res.status(502).json({ error: "The AI couldn't finish that step. Try again in a moment." }); };
  app.get("/api/aideck/status", (req, res) => res.json({ on: ai.enabled(), model: ai.MAIN, backup: ai.BACKUP }));
  app.post("/api/aideck/research", ...guard, async (req, res) => {
    const c = cleanIntake(req.body); if (c.error) return res.status(400).json(c);
    try { res.json({ findings: await research(c.take, c.intake) }); } catch (e) { fail(res, e); }
  });
  app.post("/api/aideck/outline", ...guard, async (req, res) => {
    const c = cleanIntake(req.body); if (c.error) return res.status(400).json(c);
    const findings = cleanFindings(req.body.findings).filter((f) => f.use);
    try { res.json({ outline: await outline(c.take, c.intake, findings) }); } catch (e) { fail(res, e); }
  });
  app.post("/api/aideck/slides", ...guard, async (req, res) => {
    const c = cleanIntake(req.body); if (c.error) return res.status(400).json(c);
    const findings = cleanFindings(req.body.findings).filter((f) => f.use);
    const plan = cleanOutline(req.body.outline, findings);
    if (plan.length < 3) return res.status(400).json({ error: "The outline needs at least 3 slides." });
    const theme = slidekit.THEMES.includes(req.body.theme) ? req.body.theme : "spicy";
    try { res.json(await slides(c.take, c.intake, findings, plan, theme)); } catch (e) { fail(res, e); }
  });
  // Photo search for the editor (same Commons lookup, a few results).
  app.get("/api/photos", limit("photos", 30, 60000), async (req, res) => {
    const q = clip(req.query.q, 60);
    if (q.length < 2) return res.json({ photos: [] });
    try { res.json({ photos: await commonsPhotos(q) }); } catch { res.json({ photos: [] }); }
  });
}

async function commonsPhotos(q) {
  const u = new URL("https://commons.wikimedia.org/w/api.php");
  Object.entries({ action: "query", format: "json", generator: "search", gsrnamespace: "6", gsrlimit: "12", gsrsearch: `${q} filetype:bitmap`,
    prop: "imageinfo", iiprop: "url|extmetadata|mime", iiurlwidth: "640" }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u, { signal: AbortSignal.timeout(6000), headers: { "user-agent": "SpicyTakes/1.0 (https://www.playspicytakes.com)" } });
  const pages = Object.values(((await r.json()).query || {}).pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  const strip = (h) => clip(String(h || "").replace(/<[^>]+>/g, ""), 60);
  return pages.map((p) => {
    const ii = p.imageinfo && p.imageinfo[0];
    if (!ii || !/image\/(jpeg|png|webp|gif)/.test(ii.mime || "")) return null;
    const src = slidekit.safeSrc(ii.thumburl || ii.url);
    if (!src) return null;
    const m = ii.extmetadata || {};
    return { src, credit: clip(`Photo: ${strip(m.Artist && m.Artist.value) || "Wikimedia Commons"}, ${strip(m.LicenseShortName && m.LicenseShortName.value) || "see source"}, via Wikimedia Commons`, 160) };
  }).filter(Boolean).slice(0, 9);
}

module.exports = { routes, research, outline, slides, runChecks, cleanFindings, cleanOutline, cleanIntake, commonsPhoto };

// Slide decks people make in the deck editor (a simplified DeckCraft): validation shared by the API and the game.
// A deck: { theme, slides: [slide] }. A slide keeps the game's six text layouts (plus "blank" and "image") and adds
// freeform pieces positioned in percent of a 16:9 canvas: pictures/GIFs/stickers and extra text boxes.
const { isClean } = require("./content");

const LAYOUTS = ["title", "statement", "points", "story", "objection", "ask", "image", "blank"];
const THEMES = ["spicy", "midnight", "pop", "paper", "neon"];
const TRANSITIONS = ["none", "fade", "slide", "zoom", "pop"];
const GRADES = ["documented", "likely", "your-story", "guess"];
const STICKERS = ["hosts/crowned", "hosts/deflated", "hosts/shocked", "hosts/shrug", "hosts/shushing", "hosts/thinking",
  "verdicts/hive-mind", "verdicts/lone-wolf", "verdicts/split-decision", "verdicts/unpopular",
  "awards/mind-reader", "awards/most-unpopular", "awards/quick-draw", "awards/mainstream-machine",
  "avatars/bolt", "avatars/disco", "avatars/egg", "avatars/gamepad", "avatars/pickle", "avatars/planet", "avatars/popcorn", "avatars/skate"];
// Pictures may come from our own uploads, our art, or these image hosts (direct image links only).
const IMAGE_HOSTS = ["media.giphy.com", "i.giphy.com", "media0.giphy.com", "media1.giphy.com", "media2.giphy.com", "media3.giphy.com", "media4.giphy.com",
  "media.tenor.com", "media1.tenor.com", "c.tenor.com", "i.imgur.com", "upload.wikimedia.org"];
const LIMITS = { slides: 12, media: 6, texts: 4, deckBytes: 60000 };

const clip = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);
const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n * 10) / 10)) : d; };
const color = (c, d) => (/^#[0-9a-f]{6}$/i.test(String(c || "")) ? String(c).toLowerCase() : d);

function safeSrc(src) {
  src = String(src || "").trim();
  if (/^\/media\/[A-Za-z0-9_-]{8,40}$/.test(src)) return src;
  const st = src.match(/^\/art\/([a-z]+\/[a-z0-9-]+)\.png$/);
  if (st && STICKERS.includes(st[1])) return src;
  try {
    const u = new URL(src);
    if (u.protocol === "https:" && IMAGE_HOSTS.includes(u.hostname) && /\.(gif|png|jpe?g|webp)$/i.test(u.pathname)) return u.href.slice(0, 400);
  } catch {}
  return null;
}

// Turn a pasted link into a direct image link when we can do it without any API (Giphy page links).
function resolveLink(link) {
  link = String(link || "").trim();
  const direct = safeSrc(link);
  if (direct) return { src: direct };
  let u; try { u = new URL(link); } catch { return { error: "That doesn't look like a link." }; }
  const g = u.hostname.endsWith("giphy.com") && u.pathname.match(/(?:gifs|stickers|clips)\/(?:[\w-]*-)?([A-Za-z0-9]{6,})\/?$/);
  if (g) return { src: `https://media.giphy.com/media/${g[1]}/giphy.gif` };
  if (/(^|\.)(tenor\.com|imgur\.com)$/.test(u.hostname)) return { page: u.href }; // server reads the page's preview image
  return { error: "Paste a Giphy, Tenor or Imgur link, or a direct link to a GIF or picture from one of those sites." };
}

function cleanSlide(s) {
  if (!s || typeof s !== "object") return null;
  const layout = LAYOUTS.includes(s.layout) ? s.layout : "statement";
  const out = {
    layout,
    kicker: clip(s.kicker, 40),
    headline: clip(s.headline, 120),
    body: (Array.isArray(s.body) ? s.body : []).slice(0, 3).map((b) => clip(b, 170)).filter(Boolean),
    note: clip(s.note, 300),
  };
  if (TRANSITIONS.includes(s.transition) && s.transition !== "none") out.transition = s.transition;
  const bg = s.bg && typeof s.bg === "object" ? s.bg : null;
  if (bg) {
    const b = {};
    if (color(bg.color)) b.color = color(bg.color);
    if (safeSrc(bg.image)) { b.image = safeSrc(bg.image); b.dim = num(bg.dim, 0, 0.8, 0.35); }
    if (Object.keys(b).length) out.bg = b;
  }
  const media = (Array.isArray(s.media) ? s.media : []).slice(0, LIMITS.media).map((m) => {
    const src = safeSrc(m && m.src);
    if (!src) return null;
    return { src, x: num(m.x, -20, 100, 60), y: num(m.y, -20, 100, 10), w: num(m.w, 4, 100, 30), rot: num(m.rot, -45, 45, 0), alt: clip(m.alt, 80) };
  }).filter(Boolean);
  if (media.length) out.media = media;
  const texts = (Array.isArray(s.texts) ? s.texts : []).slice(0, LIMITS.texts).map((t) => {
    const text = clip(t && t.text, 160);
    if (!text) return null;
    return { text, x: num(t.x, 0, 95, 10), y: num(t.y, 0, 95, 10), w: num(t.w, 10, 100, 40), size: num(t.size, 0.6, 4, 1.2),
      color: color(t.color, "#fff1d6"), bold: !!t.bold, align: ["left", "center", "right"].includes(t.align) ? t.align : "left" };
  }).filter(Boolean);
  if (texts.length) out.texts = texts;
  if (s.credit) out.credit = clip(s.credit, 160);
  const sources = (Array.isArray(s.sources) ? s.sources : []).slice(0, 3).map((x) => {
    try { const u = new URL(x.url); if (!/^https?:$/.test(u.protocol)) return null; return { title: clip(x.title, 90), url: u.href.slice(0, 300), grade: GRADES.includes(x.grade) ? x.grade : "likely" }; }
    catch { return null; }
  }).filter(Boolean);
  if (sources.length) out.sources = sources;
  const hasContent = out.headline || out.body.length || media.length || texts.length || (out.bg && out.bg.image);
  return hasContent ? out : null;
}

// Returns {deck} or {error}. `take` fills in an empty title slide.
function cleanSlideDeck(d, take = "") {
  if (!d || typeof d !== "object" || !Array.isArray(d.slides)) return { error: "No slides." };
  if (d.slides.length > LIMITS.slides) return { error: `Up to ${LIMITS.slides} slides per take.` };
  const slides = d.slides.map(cleanSlide).filter(Boolean);
  if (!slides.length) return { error: "Add something to at least one slide." };
  const words = slides.flatMap((s) => [s.kicker, s.headline, ...s.body, s.note, ...(s.texts || []).map((t) => t.text)]).join(" ");
  if (!isClean(words)) return { error: "Let's keep the slides friendly. Try different words." };
  const deck = { theme: THEMES.includes(d.theme) ? d.theme : "spicy", slides };
  if (d.ai && typeof d.ai === "object") deck.ai = { made: true, at: Number(d.ai.at) || Date.now(), checks: Array.isArray(d.ai.checks) ? d.ai.checks.slice(0, 8).map((c) => clip(c, 120)) : [] };
  if (JSON.stringify(deck).length > LIMITS.deckBytes) return { error: "These slides are too big. Remove a few pictures or slides." };
  if (take && slides[0].layout === "title" && !slides[0].headline) slides[0].headline = clip(take, 120);
  return { deck };
}

module.exports = { LAYOUTS, THEMES, TRANSITIONS, GRADES, STICKERS, IMAGE_HOSTS, LIMITS, cleanSlide, cleanSlideDeck, safeSrc, resolveLink };

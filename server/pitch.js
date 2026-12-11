// Pitch decks: prebuilt slides per dealable take, and "Make it mine" slides from a presenter's three answers.
// With OPENROUTER_API_KEY (preferred) or ANTHROPIC_API_KEY set, an AI model writes the personalised slides
// (fixed schema, checked, 20 s timeout);
// otherwise, or on any failure, a template merges the answers into the prebuilt deck. Either way the
// result is plain slide JSON rendered as HTML on the big screen: nothing is rendered to video.
const fs = require("fs");
const path = require("path");
const { OPINIONS, isClean } = require("./content");

const PREBUILT = JSON.parse(fs.readFileSync(path.join(__dirname, "pitch_decks.json"), "utf8"));
const LAYOUTS = ["title", "statement", "points", "story", "objection", "ask"];
const TONES = ["funny", "serious", "unhinged"];
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY || "";
const OPENROUTER_URL = (process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1").replace(/\/$/, "");
const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY || "";
const PROVIDER = OPENROUTER_KEY ? "openrouter" : ANTHROPIC_KEY ? "anthropic" : null;
// OpenRouter's "~anthropic/claude-sonnet-latest" always points at the newest Claude Sonnet.
const MODEL = process.env.PITCH_MODEL || (PROVIDER === "openrouter" ? "~anthropic/claude-sonnet-latest" : "claude-sonnet-5-5");
const PUBLIC_URL = process.env.PUBLIC_URL || "https://spicy-takes-server-production.up.railway.app";

// Takes a presenter can be dealt: the side most rooms disagree with, so there is room to swing.
const DEALABLE = OPINIONS.filter((o) => o.crowd < 50 && PREBUILT[o.id]);

function prebuilt(takeId) {
  const d = PREBUILT[takeId];
  return d ? { source: "prebuilt", take: d.take, slides: d.slides.map((s) => ({ ...s, body: [...s.body] })) } : null;
}

const clip = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

// Validate the presenter's answers. Returns {answers} or {error}.
function checkAnswers(a = {}) {
  const reason = clip(a.reason, 140), story = clip(a.story, 240);
  const tone = TONES.includes(a.tone) ? a.tone : "funny";
  if (reason.length < 6) return { error: "Give us your best reason (a few words is fine)." };
  if (story && story.length < 6) return { error: "Add a bit more to your story, or leave it empty." };
  if (!isClean(reason) || (story && !isClean(story))) return { error: "Let's keep it friendly. Try different words." };
  return { answers: { reason, story, tone } };
}

const TONE_WORDS = {
  funny: { kicker: "Hear me out", ask: "Do the right thing. Vote agree." },
  serious: { kicker: "Consider this", ask: "Think it over, then vote agree." },
  unhinged: { kicker: "I will not be taking questions (I will)", ask: "Agree or I'm moving into your house." },
};

// Template version: the presenter's reason leads the three points, their story replaces the stock one,
// and the tone changes the framing lines.
function templateDeck(takeId, answers) {
  const base = prebuilt(takeId);
  if (!base) return null;
  const t = TONE_WORDS[answers.tone] || TONE_WORDS.funny;
  const slides = base.slides.map((s) => {
    if (s.layout === "statement") return { ...s, kicker: t.kicker };
    if (s.layout === "points") return { ...s, body: [answers.reason, ...s.body.filter((b) => b !== answers.reason)].slice(0, 3),
      note: "Start with your own reason; it's the one you believe most. Then the other two." };
    if (s.layout === "story" && answers.story) return { ...s, body: [answers.story], note: "Your story. Tell it like you're telling a friend." };
    if (s.layout === "ask") return { ...s, headline: t.ask };
    return s;
  });
  return { source: "mine", take: base.take, slides, tone: answers.tone };
}

// Check whatever the model sends back against the schema; anything off means we use the template.
function validDeck(take, data) {
  if (!data || !Array.isArray(data.slides)) return null;
  const slides = data.slides.slice(0, 8).map((s) => ({
    layout: LAYOUTS.includes(s.layout) ? s.layout : "statement",
    kicker: clip(s.kicker, 40), headline: clip(s.headline, 110),
    body: (Array.isArray(s.body) ? s.body : []).slice(0, 3).map((b) => clip(b, 160)).filter(Boolean),
    note: clip(s.note, 200),
  })).filter((s) => s.headline);
  if (slides.length < 4) return null;
  const all = slides.flatMap((s) => [s.kicker, s.headline, ...s.body, s.note]).join(" ");
  if (!isClean(all)) return null;
  if (slides[0].layout !== "title") slides.unshift({ layout: "title", kicker: "I'm here to defend", headline: take, body: [], note: "Read the take slowly." });
  return slides;
}

// One prompt in, the model's text out, through whichever provider is configured.
async function complete(prompt) {
  if (PROVIDER === "openrouter") {
    const r = await fetch(`${OPENROUTER_URL}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${OPENROUTER_KEY}`, "HTTP-Referer": PUBLIC_URL, "X-Title": "Spicy Takes" },
      body: JSON.stringify({ model: MODEL, max_tokens: 1500, temperature: 0.8, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) throw new Error(`OpenRouter said ${r.status}`);
    const j = await r.json();
    const c = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
    return Array.isArray(c) ? c.map((x) => x.text || "").join("") : String(c || "");
  }
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": ANTHROPIC_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, max_tokens: 1500, messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`Anthropic said ${r.status}`);
  const j = await r.json();
  return (j.content || []).map((c) => c.text || "").join("");
}

async function claudeDeck(takeId, answers) {
  const base = prebuilt(takeId);
  const prompt = [
    "You write short, punchy slides for a party game where a player defends an unpopular opinion for about 3 minutes.",
    `The take to defend: "${base.take}"`,
    `The player's best reason: "${answers.reason}"`,
    answers.story ? `A story or example from the player: "${answers.story}"` : "The player gave no story; invent a relatable everyday scenario, clearly hypothetical.",
    `Tone: ${answers.tone}.`,
    "Rules: 6 slides in this order: title, statement, points (exactly 3 short reasons, the player's reason first), story, objection (headline = the strongest objection, body = one comeback), ask.",
    "Headlines under 12 words, body lines under 22 words. No statistics or facts you are not sure of. Keep it friendly: no insults, slurs, or mean jokes about groups of people.",
    "Each slide gets a one-sentence speaker note telling the presenter how to deliver it.",
    'Reply with JSON only: {"slides":[{"layout":"title","kicker":"...","headline":"...","body":["..."],"note":"..."}]}',
  ].join("\n");
  const text = await complete(prompt);
  const m = text.match(/\{[\s\S]*\}/);
  const slides = validDeck(base.take, m ? JSON.parse(m[0]) : null);
  if (!slides) throw new Error("model output failed checks");
  return { source: "mine", take: base.take, slides, tone: answers.tone, ai: true };
}

// "Make it mine": AI when configured, template otherwise or on failure. Never throws.
async function makeItMine(takeId, rawAnswers) {
  const c = checkAnswers(rawAnswers);
  if (c.error) return { error: c.error };
  if (PROVIDER) {
    try { return { deck: await claudeDeck(takeId, c.answers) }; }
    catch (e) { console.warn("[pitch] AI slides failed, using template:", e.message); }
  }
  return { deck: templateDeck(takeId, c.answers) };
}

module.exports = { DEALABLE, prebuilt, makeItMine, checkAnswers, templateDeck, LAYOUTS, aiEnabled: !!PROVIDER, provider: PROVIDER, model: MODEL };

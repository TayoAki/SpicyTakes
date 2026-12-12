// One AI client for the whole server, through OpenRouter.
//   Main model: AI_MODEL (default typesafe/jev-router: picks a model and reasoning effort per request, free on OpenRouter).
//   Backup: AI_FALLBACK_MODEL (default ~anthropic/claude-sonnet-latest), used by OpenRouter when the main model fails,
//   and by us when the main model's reply can't be used.
//   Key: OPENROUTER_API_KEY. Tests point OPENROUTER_BASE_URL at a local mock.
const KEY = () => process.env.OPENROUTER_API_KEY || "";
const BASE = () => (process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1").replace(/\/$/, "");
const MAIN = process.env.AI_MODEL || "typesafe/jev-router";
const BACKUP = process.env.AI_FALLBACK_MODEL || "~anthropic/claude-sonnet-latest";
const SITE = process.env.PUBLIC_URL || "https://www.playspicytakes.com";

const enabled = () => !!KEY();

// messages: [{role, content}]. web: let the model search the web (OpenRouter web plugin; adds about a cent).
// Returns { text, citations: [{url, title}], model }.
async function complete({ messages, maxTokens = 1500, temperature = 0.7, web = false, timeoutMs = 30000, model }) {
  if (!enabled()) throw new Error("AI is off (no OPENROUTER_API_KEY)");
  const body = { models: model ? [model] : [MAIN, BACKUP], max_tokens: maxTokens, temperature, messages };
  if (web) body.plugins = [{ id: "web", max_results: 5 }];
  const r = await fetch(`${BASE()}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${KEY()}`, "HTTP-Referer": SITE, "X-Title": "Spicy Takes" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!r.ok) throw new Error(`OpenRouter said ${r.status}`);
  const j = await r.json();
  const msg = (j.choices && j.choices[0] && j.choices[0].message) || {};
  const c = msg.content;
  const text = Array.isArray(c) ? c.map((x) => x.text || "").join("") : String(c || "");
  const citations = (msg.annotations || []).filter((a) => a && a.type === "url_citation" && a.url_citation)
    .map((a) => ({ url: a.url_citation.url, title: a.url_citation.title || "" }));
  return { text, citations, model: j.model || "" };
}

// Pull the first JSON object out of a reply (models sometimes wrap it in prose or code fences).
function parseJson(text) {
  const s = String(text || "");
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

// Ask for JSON; if the main model's reply doesn't parse or fails `check`, ask the backup model once.
async function json({ system, user, maxTokens, temperature, web, check = (x) => !!x, timeoutMs }) {
  const messages = [{ role: "system", content: system }, { role: "user", content: user }];
  let first = null;
  try {
    first = await complete({ messages, maxTokens, temperature, web, timeoutMs });
    const data = parseJson(first.text);
    if (check(data)) return { data, citations: first.citations, model: first.model };
  } catch (e) { if (!/OpenRouter said|aborted|timeout/i.test(e.message)) throw e; }
  const second = await complete({ messages, maxTokens, temperature, web, timeoutMs, model: BACKUP });
  const data = parseJson(second.text);
  if (!check(data)) throw new Error("the AI's answer didn't fit");
  return { data, citations: [...(first ? first.citations : []), ...second.citations], model: second.model };
}

module.exports = { complete, json, parseJson, enabled, MAIN, BACKUP };

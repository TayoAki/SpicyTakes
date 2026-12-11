// Built-in decks (shared with the Roku channel's data/opinions.json) and text checks
// for player-written takes and custom decks.
const fs = require("fs");
const path = require("path");

const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "opinions.json"), "utf8"));
const DECKS = raw.decks.map((d) => ({ ...d, color: "#" + d.color.slice(2, 8) }));
const OPINIONS = raw.opinions;
const DECK_BY_ID = Object.fromEntries(DECKS.map((d) => [d.id, d]));
for (const d of DECKS) d.takes = OPINIONS.filter((o) => o.deck === d.id).length;

// A short blocklist keeps obvious slurs and explicit words off a shared TV screen.
// It is a first line of defense, not moderation; see docs/12 for the moderation plan.
const BLOCKED = [
  "nigger", "nigga", "faggot", "fag", "retard", "chink", "spic", "kike", "tranny",
  "cunt", "fuck", "shit", "porn", "rape", "nazi",
];
const LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s" };

function normalize(s) {
  return s.toLowerCase().replace(/[0-9@$]/g, (c) => LEET[c] || c).replace(/[^a-z]/g, "");
}

function isClean(text) {
  const flat = normalize(text);
  const words = text.toLowerCase().split(/[^a-z0-9@$]+/).map(normalize);
  return !BLOCKED.some((b) => words.includes(b) || (b.length >= 5 && flat.includes(b)));
}

// Returns { ok, text } or { ok:false, error }
function checkTake(input) {
  if (typeof input !== "string") return { ok: false, error: "Take must be text." };
  const text = input.replace(/\s+/g, " ").trim();
  if (text.length < 8) return { ok: false, error: "Takes need at least 8 characters." };
  if (text.length > 120) return { ok: false, error: "Keep takes under 120 characters." };
  if (!isClean(text)) return { ok: false, error: "Let's keep it friendly. Try different words." };
  return { ok: true, text };
}

function checkName(input) {
  if (typeof input !== "string") return { ok: false, error: "Pick a name." };
  const name = input.replace(/\s+/g, " ").trim().slice(0, 12);
  if (name.length < 1) return { ok: false, error: "Pick a name." };
  if (!isClean(name)) return { ok: false, error: "Try a different name." };
  return { ok: true, name };
}

module.exports = { DECKS, OPINIONS, DECK_BY_ID, checkTake, checkName, isClean };

// Story Rounds: vote on a built-in take -> a ~2-minute animated story defending it plays on the big screen ->
// everyone votes again -> the reveal shows who changed their mind. Points still come from the first round's guess,
// which in a story round predicts how the room will vote AFTER the story.
// Stories are made ahead of time (tools/stories), so nothing is generated or rendered during a game.
const fs = require("fs");
const path = require("path");

const DIR = path.join(__dirname, "stories");
const STORIES = {};
try {
  for (const f of fs.readdirSync(DIR)) if (f.endsWith(".json")) { const s = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")); STORIES[s.id] = s; }
} catch {}
const VOTE2_MS = 20000;
const now = () => Date.now();

const has = (takeId) => !!STORIES[takeId];
const ids = () => Object.keys(STORIES);
const isOn = (room) => !!room.settings.story;
const isStoryRound = (room) => isOn(room) && room.current && room.current.take && has(room.current.take.id);

// Called by reveal() when the first vote closes. Returns true if a story starts instead of the reveal.
function interceptReveal(room) {
  if (!isStoryRound(room) || room.current.storyDone) return false;
  const st = STORIES[room.current.take.id];
  room.clearTimers();
  room.current.before = Object.fromEntries(Object.entries(room.current.answers).map(([id, a]) => [id, a.vote]));
  room.current.storyStartedAt = now() + 600; // a beat for the screen to change
  room.current.storyEndsAt = room.current.storyStartedAt + Math.round(st.duration * 1000) + 800;
  room.phase = "story";
  room.schedule(room.current.storyEndsAt - now(), () => { if (room.phase === "story") beginVote2(room); });
  room.bump();
  return true;
}

function beginVote2(room) {
  room.clearTimers();
  room.current.vote2 = {};
  room.current.vote2EndsAt = now() + VOTE2_MS;
  room.phase = "question2";
  room.schedule(VOTE2_MS + 300, () => { if (room.phase === "question2") finish(room); });
  room.bump();
}

function answer2(room, p, vote) {
  if (room.phase !== "question2") return { error: "Voting is closed." };
  if (vote !== "agree" && vote !== "disagree") return { error: "Pick agree or disagree." };
  if (!room.current.answers[p.id]) return { error: "Only people who voted the first time vote again." };
  if (room.current.vote2[p.id]) return { error: "You've already voted again." };
  room.current.vote2[p.id] = vote;
  room.bump();
  const waiting = Object.keys(room.current.answers).filter((id) => { const x = room.players.get(id); return x && x.connected && !room.current.vote2[id]; });
  if (!waiting.length) finish(room);
  return { ok: true };
}

// Merge: the final vote (second vote, or the first if they didn't vote again) with the first round's guess, then reveal.
function finish(room) {
  room.clearTimers();
  const c = room.current;
  for (const [id, a] of Object.entries(c.answers)) if (c.vote2 && c.vote2[id]) a.vote = c.vote2[id];
  c.storyDone = true;
  room.phase = "question";
  room.reveal();
}

// Extra reveal data: before vs after and who switched.
function revealExtra(room) {
  const c = room.current;
  if (!c || !c.before) return null;
  const name = (id) => (room.players.get(id) || {}).name;
  const ids = Object.keys(c.before).filter((id) => room.players.has(id));
  const beforeAgree = ids.filter((id) => c.before[id] === "agree").length;
  const toward = ids.filter((id) => c.before[id] === "disagree" && c.answers[id].vote === "agree").map(name);
  const away = ids.filter((id) => c.before[id] === "agree" && c.answers[id].vote === "disagree").map(name);
  const net = toward.length - away.length;
  return { beforePct: ids.length ? Math.round((beforeAgree * 100) / ids.length) : 0, beforeAgree, toward, away,
    verdict: net > 0 ? "MIND CHANGER" : net < 0 ? "BACKFIRED" : "ROOM HELD" };
}

function next(room) {
  if (room.phase === "story") { beginVote2(room); return { ok: true }; }
  if (room.phase === "question2") { finish(room); return { ok: true }; }
  return null;
}

function endsAt(room) {
  if (room.phase === "story") return room.current.storyEndsAt;
  if (room.phase === "question2") return room.current.vote2EndsAt;
  return null;
}

// What the screens need. The TV gets the whole story; phones get just enough to say "watch the TV".
function hostExtra(room) {
  const v = { on: isOn(room), available: ids().length };
  if (room.current && isStoryRound(room)) {
    v.round = true;
    if (room.phase === "story") v.story = { ...STORIES[room.current.take.id], startedAt: room.current.storyStartedAt };
    if (room.phase === "question2") { v.revoted = Object.keys(room.current.vote2).length; v.voters = Object.keys(room.current.answers).length; }
  }
  return v;
}
function playerExtra(room, p) {
  if (!isStoryRound(room)) return isOn(room) ? { on: true } : null;
  const v = { on: true, round: true };
  if (room.phase === "question2") { v.firstVote = room.current.answers[p.id] ? room.current.answers[p.id].vote : null; v.myVote2 = room.current.vote2[p.id] || null; }
  return v;
}

module.exports = { STORIES, has, ids, isOn, isStoryRound, interceptReveal, answer2, finish, revealExtra, next, endsAt, hostExtra, playerExtra };

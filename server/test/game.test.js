const test = require("node:test");
const assert = require("node:assert");
const { Room, Rooms, scoreAnswer } = require("../game");
const { checkTake, checkName } = require("../content");

function room(settings = {}) {
  const rs = new Rooms();
  const r = rs.create({ settings: { rounds: 3, timer: 30, ...settings }, publicUrl: "http://x" });
  return r;
}
const join = (r, n) => r.join(n).player;

test("scoring: exact guess = 1000 + speed, 50 off = 0", () => {
  assert.equal(scoreAnswer(50, 50, 0, 0, 1000).points, 1200);
  assert.equal(scoreAnswer(50, 50, 1000, 0, 1000).points, 1000);
  assert.equal(scoreAnswer(0, 50, 0, 0, 1000).points, 0);
  assert.equal(scoreAnswer(25, 50, 1000, 0, 1000).accuracy, 500);
});

test("needs 2 players and a deck to start", () => {
  const r = room();
  join(r, "Sam");
  assert.ok(r.start().error);
  join(r, "Priya");
  assert.ok(r.start().ok);
  assert.equal(r.phase, "question");
  assert.equal(r.queue.length, 3);
});

test("names: unique, trimmed, filtered; colors unique", () => {
  const r = room();
  assert.ok(join(r, "  Sam  "));
  assert.ok(r.join("sam").error);
  assert.ok(r.join("fuck").error);
  const b = join(r, "Bo");
  assert.notEqual(b.color, r.ranked()[0].color);
  assert.equal(checkName("abcdefghijklmnopq").name.length, 12);
});

test("spicy is not blocked; slurs are", () => {
  assert.ok(checkTake("Spicy food is overrated and so is shiitake.").ok);
  assert.ok(!checkTake("you are a f4ggot").ok);
  assert.ok(!checkTake("short").ok);
});

test("full game: answers, auto-reveal when all answered, verdicts, podium, awards", () => {
  const r = room({ rounds: 3 });
  const a = join(r, "A"), b = join(r, "B"), c = join(r, "C");
  r.start();
  r.answer(a, "agree", 33); r.answer(b, "disagree", 33);
  assert.equal(r.phase, "question");
  assert.ok(r.answer(a, "agree", 50).error, "cannot answer twice");
  r.answer(c, "disagree", 90);
  assert.equal(r.phase, "reveal");
  assert.equal(r.results.actualPct, 33);
  assert.equal(r.results.verdict, "LONE WOLF");
  assert.deepEqual(r.results.minorityNames, ["A"]);
  assert.deepEqual(r.results.closest.sort(), ["A", "B"]);
  assert.ok(a.score >= 1000 && c.score === 0);
  r.next(); assert.equal(r.phase, "leaderboard");
  r.next(); assert.equal(r.phase, "question"); assert.equal(r.round, 1);
  r.answer(a, "agree", 100); r.answer(b, "agree", 100); r.answer(c, "agree", 100);
  assert.equal(r.results.verdict, "HIVE MIND");
  r.next(); r.next();
  r.answer(a, "agree", 50); r.answer(b, "disagree", 50); r.answer(c, "agree", 50);
  assert.equal(r.results.verdict, "LONE WOLF");
  r.next(); assert.equal(r.phase, "podium");
  const aw = r.awards();
  assert.equal(new Set(aw.map((x) => x.name)).size, aw.length, "one award per player");
  assert.ok(r.playAgain().ok); assert.equal(r.phase, "lobby"); assert.equal(a.score, 0);
});

test("ties share a rank", () => {
  const r = room();
  const a = join(r, "A"), b = join(r, "B"), c = join(r, "C");
  a.score = 500; b.score = 500; c.score = 100;
  assert.equal(r.rankOf(a.score), 1); assert.equal(r.rankOf(b.score), 1); assert.equal(r.rankOf(c.score), 3);
});

test("timer ends the question even if someone never answers", async () => {
  const r = room({ timer: 10 });
  const a = join(r, "A"); join(r, "B");
  r.settings.timer = 0.05; // speed up
  r.start();
  r.answer(a, "agree", 50);
  await new Promise((res) => setTimeout(res, 500));
  assert.equal(r.phase, "reveal");
  assert.equal(r.results.voters, 1);
  r.clearTimers();
});

test("write round: player takes go into the queue, interleaved with decks", () => {
  const r = room({ rounds: 4, writeRound: true, writeCount: 1 });
  const a = join(r, "A"), b = join(r, "B");
  r.start();
  assert.equal(r.phase, "write");
  assert.ok(r.submitTake(a, "bad").error);
  r.submitTake(a, "Cats secretly run the government.");
  assert.equal(r.phase, "write");
  r.submitTake(b, "Toast is just bread with a tan.");
  assert.equal(r.phase, "question");
  assert.equal(r.queue.length, 4);
  assert.equal(r.queue.filter((t) => t.source === "room").length, 2);
  assert.ok(r.hostView().take.fromRoom || r.queue[0].source === "room");
  r.clearTimers();
});

test("custom deck only", () => {
  const r = room({ decks: [] });
  r.settings.decks = [];
  r.addCustomDeck("ABC123", { title: "Office", takes: ["Meetings are fun", "Email is great", "Fridays are long"] });
  join(r, "A"); join(r, "B");
  assert.ok(r.start().ok);
  assert.ok(r.queue.every((t) => t.source === "custom"));
  r.clearTimers();
});

test("crowd estimate blends seed with global votes", () => {
  const r = room();
  const take = { id: "x", seed: 20 };
  r.crowd.x = { a: 50, d: 0 };
  assert.equal(r.crowdPct(take), 60);
  assert.equal(r.crowdPct({ id: "y", seed: null }), null);
});

test("player view never leaks other players' answers during the question", () => {
  const r = room();
  const a = join(r, "A"), b = join(r, "B"); join(r, "C");
  r.start();
  r.answer(a, "agree", 40);
  const v = JSON.stringify(r.playerView(b));
  assert.ok(!v.includes('"predict":40'));
  const hv = r.hostView();
  assert.equal(hv.answeredCount, 1);
  assert.ok(!JSON.stringify(hv.players).includes("agree"));
  r.clearTimers();
});

test("avatars: chosen, defaulted to unused, can repeat past 8 players", () => {
  const r = room();
  assert.equal(join(r, "A").avatar, "disco");
  assert.equal(r.join("B", 1, "planet").player.avatar, "planet");
  assert.equal(r.join("C", 2, "not-an-avatar").player.avatar, "pickle");
  for (const n of ["D", "E", "F", "G", "H", "I"]) join(r, n);
  assert.equal(r.players.size, 9);
});

test("recap: rounds, votes and final standings at the podium only", () => {
  const r = room({ rounds: 3 });
  const a = join(r, "A"), b = join(r, "B"), c = join(r, "C");
  r.start();
  assert.equal(r.recap(), null);
  for (let i = 0; i < 3; i++) {
    r.answer(a, "agree", 33); r.answer(b, "disagree", 30); r.answer(c, "disagree", 70);
    r.next(); if (i < 2) r.next();
  }
  const rc = r.recap();
  assert.equal(rc.mode, "live");
  assert.equal(rc.rounds.length, 3);
  assert.equal(rc.rounds[0].votes.length, 3);
  assert.equal(rc.rounds[0].verdict, "LONE WOLF");
  assert.equal(rc.players[0].rank, 1);
  assert.ok(rc.players.every((p) => p.avatar));
});

test('Roku hosts cannot enable browser-only Story or Pitch rounds', () => {
  const room = new Room({ hostType: 'roku', settings: { story: true, pitch: { on: true } } });
  assert.equal(room.settings.story, false);
  assert.equal(room.settings.pitch.on, false);
  assert.match(room.updateSettings({ story: true }).error, /browser host/);
  assert.match(room.updateSettings({ pitch: { on: true } }).error, /browser host/);
  assert.equal(room.settings.story, false);
  assert.equal(room.settings.pitch.on, false);
  assert.equal(room.updateSettings({ writeRound: true }).ok, true);
  assert.equal(room.settings.writeRound, true);
});

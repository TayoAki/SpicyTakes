const test = require("node:test");
const assert = require("node:assert");
const { Rooms } = require("../game");
const bots = require("../bots");

test("AI players join from the lobby, answer on their own, and never present", async () => {
  const room = new Rooms().create({ settings: { rounds: 3, timer: 10, decks: ["classic"] } });
  const human = room.join("Sam").player;
  assert.ok(bots.add(room, "sharp").ok);
  assert.ok(bots.add(room).ok);
  const bs = bots.bots(room);
  assert.equal(bs.length, 2);
  assert.ok(bs.every((b) => b.skipPitch && b.bot));
  assert.equal(room.hostView().players.filter((p) => p.bot).length, 2);
  for (let i = 0; i < 3; i++) bots.add(room);
  assert.match(bots.add(room).error, /Up to 4/);
  room.start();
  assert.equal(room.phase, "question");
  // bots answer within ~6 s at most for a 10 s timer
  await new Promise((r) => setTimeout(r, 6200));
  const answered = bots.bots(room).filter((b) => room.current.answers[b.id]).length;
  assert.equal(answered, 4);
  room.answer(human, "agree", 40);
  assert.equal(room.phase, "reveal");
  const g = room.results.perPlayer.filter((x) => x.vote).map((x) => x.predict);
  assert.ok(g.every((x) => x % 5 === 0 && x >= 0 && x <= 100));
  room.close();
});

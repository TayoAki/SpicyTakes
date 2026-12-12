const test = require("node:test");
const assert = require("node:assert");
const { Rooms } = require("../game");
const sg = require("../storygame");

test("story rounds: vote, story, vote again, reveal shows who switched; points use the first guess against the final vote", () => {
  assert.ok(sg.ids().length >= 8);
  const rooms = new Rooms();
  const room = rooms.create({ settings: { rounds: 3, timer: 10, decks: ["classic"], story: true, pitch: { on: true } } });
  assert.equal(room.settings.pitch.on, false);
  const ps = [0, 1, 2].map((i) => room.join("P" + i, i).player);
  assert.ok(room.start().ok);
  assert.equal(room.queue.length, 3);
  assert.ok(room.queue.every((t) => sg.has(t.id)));
  assert.equal(room.queue[0].deck, "classic");
  room.answer(ps[0], "disagree", 70); room.answer(ps[1], "disagree", 30); room.answer(ps[2], "agree", 50);
  assert.equal(room.phase, "story");
  const hv = room.hostView();
  assert.ok(hv.story.story.scenes.length >= 6 && hv.story.story.audio);
  assert.ok(hv.endsAt > Date.now() + 60000);
  room.next(); // skip the story
  assert.equal(room.phase, "question2");
  assert.equal(room.playerView(ps[0]).story.firstVote, "disagree");
  assert.ok(sg.answer2(room, ps[0], "agree").ok);
  sg.answer2(room, ps[1], "disagree"); sg.answer2(room, ps[2], "agree");
  assert.equal(room.phase, "reveal");
  const r = room.results;
  assert.equal(r.story.beforePct, 33);
  assert.equal(r.actualPct, 67);
  assert.deepEqual(r.story.toward, ["P0"]);
  assert.equal(r.story.verdict, "MIND CHANGER");
  const p0 = r.perPlayer.find((x) => x.name === "P0");
  assert.equal(p0.error, 3); // guessed 70, final 67
  assert.equal(room.playerView(ps[0]).result.story.verdict, "MIND CHANGER");
  room.close();
});

test("turning on pitch rounds or the writing round turns story rounds off", () => {
  const room = new Rooms().create({ settings: { story: true } });
  room.updateSettings({ pitch: { on: true } });
  assert.equal(room.settings.story, false);
  room.updateSettings({ story: true });
  assert.equal(room.settings.pitch.on, false);
  assert.equal(room.settings.writeRound, false);
  room.close();
});

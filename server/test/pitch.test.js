const test = require("node:test");
const assert = require("node:assert");
const { Rooms } = require("../game");
const pg = require("../pitchgame");

function setup(n, pitch = {}) {
  const rooms = new Rooms();
  const room = rooms.create({ settings: { rounds: 3, timer: 10, decks: ["classic", "food"], pitch: { on: true, ...pitch } } });
  const ps = [];
  for (let i = 0; i < n; i++) ps.push(room.join("P" + i, i).player);
  return { room, ps };
}
const act = (room, p, msg, host = false) => pg.action(room, p, host, msg);
// Jump past prep: finish the current normal round and go to the pitches.
function toPitches(room) {
  room.pitch.prepEndsAt = 0;
  if (room.phase === "deal") room.next();
  if (room.phase === "question") room.next();
  if (room.phase === "reveal") room.next();
  if (room.phase === "leaderboard") room.next();
}

test("pitch needs 3 players and deals unpopular takes to presenters", () => {
  const a = setup(2); assert.match(a.room.start().error, /3 players/);
  const { room } = setup(4, { maxPresenters: 2 });
  assert.ok(room.start().ok);
  assert.equal(room.phase, "deal");
  assert.equal(room.pitch.presenters.length, 2);
  for (const pr of room.pitch.presenters) { assert.ok(pr.start < 50); assert.equal(pr.deck.slides.length, 6); }
  assert.notEqual(room.pitch.presenters[0].takeId, room.pitch.presenters[1].takeId);
  room.close();
});

test("skip me keeps a player out of the lineup; presenters skip normal rounds during prep", async () => {
  const { room, ps } = setup(4, { maxPresenters: 6 });
  await act(room, ps[0], { type: "skip", on: true });
  room.start();
  assert.ok(!room.pitch.presenters.some((x) => x.id === ps[0].id));
  assert.equal(room.pitch.presenters.length, 3);
  room.next(); // deal -> normal question
  assert.equal(room.phase, "question");
  room.answer(ps[0], "agree", 50); // the only non-presenter answers -> reveal right away
  assert.equal(room.phase, "reveal");
  room.close();
});

test("swap once, inside the window", async () => {
  const { room, ps } = setup(3, { maxPresenters: 1 });
  room.start();
  const pid = room.pitch.presenters[0].id, p = ps.find((x) => x.id === pid);
  const before = room.pitch.presenters[0].takeId;
  assert.ok((await act(room, p, { type: "swap" })).ok);
  assert.notEqual(room.pitch.presenters[0].takeId, before);
  assert.match((await act(room, p, { type: "swap" })).error, /used your swap/);
  const other = ps.find((x) => x.id !== pid);
  assert.match((await act(room, other, { type: "swap" })).error, /Only presenters/);
  room.close();
});

test("make it mine merges the presenter's answers (template without an API key)", async () => {
  const { room, ps } = setup(3, { maxPresenters: 1 });
  room.start();
  const p = ps.find((x) => x.id === room.pitch.presenters[0].id);
  assert.match((await act(room, p, { type: "make", answers: { reason: "x" } })).error, /best reason/);
  const r = await act(room, p, { type: "make", answers: { reason: "It saves me ten minutes every day", story: "My roommate tried it and never went back", tone: "serious" } });
  assert.ok(r.ok);
  const d = room.pitch.presenters[0].deck;
  assert.equal(d.source, "mine");
  assert.equal(d.slides.find((s) => s.layout === "points").body[0], "It saves me ten minutes every day");
  assert.equal(d.slides.find((s) => s.layout === "story").body[0], "My roommate tried it and never went back");
  room.close();
});

test("full pitch round: votes, slides, Q&A, swing scoring in a small room", async () => {
  const { room, ps } = setup(4, { maxPresenters: 1, qa: 30 });
  room.start();
  const pid = room.pitch.presenters[0].id, presenter = ps.find((x) => x.id === pid);
  const voters = ps.filter((x) => x.id !== pid);
  toPitches(room);
  assert.equal(room.phase, "pitch-vote");
  assert.match((await act(room, presenter, { type: "pvote", vote: "agree", predict: 50 })).error, /own pitch/);
  await act(room, voters[0], { type: "pvote", vote: "agree", predict: 100 });
  await act(room, voters[1], { type: "pvote", vote: "disagree", predict: 60 });
  // others' before-votes are never in anyone's view
  assert.ok(!JSON.stringify(room.playerView(voters[1])).includes('"predict":100'));
  await act(room, voters[2], { type: "pvote", vote: "disagree", predict: 30 });
  assert.equal(room.phase, "pitch"); // everyone voted -> pitch starts
  assert.match((await act(room, voters[0], { type: "slide", index: 2 })).error, /Only the presenter/);
  await act(room, presenter, { type: "slide", index: 2 });
  assert.equal(room.playerView(voters[0]).pitch.cur.slide.layout, "points");
  assert.equal(room.playerView(voters[0]).pitch.cur.deck, undefined); // speaker notes stay on the presenter's phone
  assert.ok(room.playerView(presenter).pitch.cur.deck.slides[0].note);
  await act(room, voters[1], { type: "question", text: "What about people who hate this?" });
  const qid = room.pitch.cur.questions[0].id;
  await act(room, voters[2], { type: "upvote", id: qid });
  assert.match((await act(room, voters[1], { type: "upvote", id: qid })).error, /own question/);
  assert.ok((await act(room, voters[0], { type: "react", kind: "fire" })).ok);
  assert.equal(room.hostView().pitch.cur.reactions.length, 1);
  await act(room, presenter, { type: "endPitch" });
  assert.equal(room.phase, "qa");
  assert.equal(room.hostView().pitch.cur.qPick.text, "What about people who hate this?");
  room.next(); // host ends Q&A
  assert.equal(room.phase, "pitch-vote2");
  for (const v of voters) await act(room, v, { type: "pvote2", vote: "agree" });
  assert.equal(room.phase, "swing");
  const r = room.pitch.cur.results;
  assert.equal(r.n, 3); assert.equal(r.beforePct, 33); assert.equal(r.afterPct, 100);
  assert.equal(r.net, 2); assert.equal(r.small, true); assert.equal(r.verdict, "MIND CHANGER");
  assert.equal(r.presenterPoints, 800); // 400 per mind changed in a small room
  assert.equal(presenter.score, 800);
  assert.equal(voters[0].lastPoints, 1000); // predicted 100, actual 100
  assert.equal(voters[2].lastPoints, 0); // predicted 30, 70 off
  room.next(); assert.equal(room.phase, "leaderboard");
  room.next(); assert.equal(room.phase, "podium");
  const aw = room.awards();
  assert.equal(aw[0].title, "Silver Tongue"); assert.equal(aw[0].name, presenter.name);
  const rec = room.recap();
  assert.equal(rec.rounds.at(-1).type, "pitch");
  room.close();
});

test("big rooms score the swing percentage; backfire scores zero", async () => {
  const { room, ps } = setup(8, { maxPresenters: 1, qa: 0 });
  room.start();
  const pid = room.pitch.presenters[0].id, voters = ps.filter((x) => x.id !== pid);
  toPitches(room);
  for (const [i, v] of voters.entries()) await act(room, v, { type: "pvote", vote: i < 2 ? "agree" : "disagree", predict: 40 });
  room.next(); // end the pitch (no Q&A) -> second vote
  assert.equal(room.phase, "pitch-vote2");
  for (const [i, v] of voters.entries()) await act(room, v, { type: "pvote2", vote: i < 4 ? "agree" : "disagree" });
  const r = room.pitch.cur.results;
  assert.equal(r.n, 7); assert.equal(r.small, false);
  assert.equal(r.swing, Math.round((2 / 7) * 100)); // 29
  assert.equal(r.presenterPoints, 29 * 50);
  room.close();

  const b = setup(8, { maxPresenters: 1, qa: 0 });
  b.room.start();
  const vs = b.ps.filter((x) => x.id !== b.room.pitch.presenters[0].id);
  toPitches(b.room);
  for (const v of vs) await act(b.room, v, { type: "pvote", vote: "agree", predict: 50 });
  b.room.next();
  for (const v of vs) await act(b.room, v, { type: "pvote2", vote: "disagree" });
  assert.equal(b.room.pitch.cur.results.verdict, "BACKFIRED");
  assert.equal(b.room.pitch.cur.results.presenterPoints, 0);
  b.room.close();
});

test("friend guard: always switching toward presenters counts half from the second pitch on", async () => {
  const { room, ps } = setup(4, { maxPresenters: 2, qa: 0 });
  room.start();
  toPitches(room);
  for (let k = 0; k < 2; k++) {
    const pid = room.pitch.cur.presenterId, voters = ps.filter((x) => x.id !== pid);
    for (const v of voters) await act(room, v, { type: "pvote", vote: "disagree", predict: 50 });
    room.next();
    const presenterIds = room.pitch.presenters.map((x) => x.id);
    const friend = voters.find((v) => !presenterIds.includes(v.id)); // votes in both rounds
    for (const v of voters) await act(room, v, { type: "pvote2", vote: v === friend ? "agree" : "disagree" });
    const r = room.pitch.cur.results;
    if (k === 0) assert.equal(r.net, 1);
    room.next(); room.next(); // leaderboard -> next presenter / podium
  }
  // a voter who switched toward both presenters counts 0.5 on the second (if they voted in both)
  const second = room.pitch.rounds[1];
  assert.equal(second.net, 0.5);
  room.close();
});

test("non-pitch actions fall through to the normal handlers", async () => {
  const { room, ps } = setup(3);
  assert.equal(await act(room, ps[0], { type: "answer" }), null);
  assert.equal(await act(room, null, { type: "next" }, true), null);
  room.close();
});

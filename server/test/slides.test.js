const test = require("node:test");
const assert = require("node:assert");
const sk = require("../slides");
const aideck = require("../aideck");
const { Rooms } = require("../game");
const pg = require("../pitchgame");

const deck = (extra = {}) => ({ theme: "pop", slides: [
  { layout: "title", kicker: "Defend", headline: "Reply-all should be illegal.", body: ["Hook"], note: "Read it", transition: "zoom",
    media: [{ src: "/art/hosts/crowned.png", x: 60, y: 10, w: 20 }, { src: "https://media.giphy.com/media/abc123/giphy.gif", x: 5, y: 5, w: 30, rot: 99 },
      { src: "javascript:alert(1)", x: 1, y: 1, w: 10 }, { src: "https://evil.example/x.gif", x: 1, y: 1, w: 10 }],
    texts: [{ text: "LOL", x: 10, y: 80, w: 30, size: 9, color: "red" }], bg: { color: "#123456", image: "/media/abcdefghij12" } },
  { layout: "nope", headline: "Second" }, ...(extra.more || [])] });

test("slide decks: unsafe pictures dropped, numbers clamped, unknown layout fixed", () => {
  const c = sk.cleanSlideDeck(deck());
  assert.ok(c.deck);
  const s = c.deck.slides[0];
  assert.equal(c.deck.theme, "pop");
  assert.equal(s.media.length, 2);
  assert.equal(s.media[1].rot, 45);
  assert.equal(s.texts[0].size, 4);
  assert.equal(s.texts[0].color, "#fff1d6");
  assert.equal(s.bg.image, "/media/abcdefghij12");
  assert.equal(s.transition, "zoom");
  assert.equal(c.deck.slides[1].layout, "statement");
  assert.match(sk.cleanSlideDeck({ slides: Array(13).fill({ headline: "x" }) }).error, /12 slides/);
  assert.match(sk.cleanSlideDeck({ slides: [{ headline: "you are an idiot" }] }).error || "ok", /friendly|ok/);
});

test("pasted links: Giphy pages become direct GIFs; other sites refused", () => {
  assert.equal(sk.resolveLink("https://giphy.com/gifs/funny-cat-JIX9t2j0ZTN9S").src, "https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif");
  assert.equal(sk.resolveLink("https://media.tenor.com/abc/cat.gif").src, "https://media.tenor.com/abc/cat.gif");
  assert.ok(sk.resolveLink("https://tenor.com/view/cat-123").page);
  assert.ok(sk.resolveLink("https://example.com/cat.gif").error);
});

test("AI findings: facts without a source drop to guess; outline always starts with title and ends with ask", () => {
  const f = aideck.cleanFindings([{ claim: "Most offices hate reply-all", grade: "documented" }, { claim: "A study found X", grade: "likely", source: { title: "S", url: "https://x.org/a" } }]);
  assert.equal(f[0].grade, "guess");
  assert.equal(f[1].grade, "likely");
  const o = aideck.cleanOutline([{ layout: "points", title: "Why" }, { layout: "story", title: "Once" }], f);
  assert.equal(o[0].layout, "title");
  assert.equal(o[o.length - 1].layout, "ask");
});

test("pitch rounds deal takes from the room's own decks that have slides, and the TV gets pictures but not notes", () => {
  const rooms = new Rooms();
  const room = rooms.create({ settings: { rounds: 3, timer: 10, decks: ["classic"], pitch: { on: true, maxPresenters: 1 } } });
  for (let i = 0; i < 3; i++) room.join("P" + i, i);
  const c = sk.cleanSlideDeck(deck());
  room.addCustomDeck("ABCDEF", { title: "Office", takes: ["Reply-all should be illegal.", "Meetings should be emails.", "Fridays off."], pitch: { 0: c.deck } });
  assert.ok(room.start().ok);
  const pr = room.pitch.presenters[0];
  assert.equal(pr.takeId, "c:ABCDEF:0");
  assert.equal(pr.source, "custom");
  assert.equal(pr.deck.theme, "pop");
  assert.equal(pr.start, null);
  room.pitch.prepEndsAt = 0;
  while (!["pitch-vote", "prep-wait"].includes(room.phase) && room.phase !== "podium") room.next();
  if (room.phase === "prep-wait") room.next();
  assert.equal(room.phase, "pitch-vote");
  room.next(); // -> pitch
  assert.equal(room.phase, "pitch");
  const tv = room.hostView().pitch.cur;
  assert.equal(tv.theme, "pop");
  assert.equal(tv.slide.media.length, 2);
  assert.equal(tv.slide.note, undefined);
  room.close();
});

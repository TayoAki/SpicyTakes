// Phone pitch screens: presenter prep + remote, audience votes, reactions, questions. Uses globals from
// index.html: h, conn, state, offset, screen, header, timerBar, avatar, fmt, cue, buzz, toast, sealArt, ST.
let mineDraft = { reason: "", story: "", tone: "funny" }, prepTab = "prebuilt", qDraft = "";
let pdraft = { vote: null, predict: 50, idx: -1 };
let pitchResultShown = -1;

const PITCH_PHONE_PHASES = ["deal", "prep-wait", "pitch-vote", "pitch", "qa", "pitch-vote2", "swing"];

// Part of the redraw key. Things that change often (questions, counts) update in place instead (pitchPhoneUpdate).
function pitchPhoneKey(s) {
  const pt = s.pitch;
  if (!pt) return "";
  const me = pt.me, c = pt.cur;
  const prepping = me && (pt.state === "prep" || s.phase === "deal") && !me.done;
  return [pt.on, pt.skip, pt.state, prepping ? [me.take, me.swapsLeft, me.ready, me.making, me.source, me.error].join("/") : "",
    c ? [c.isMe, c.slideIndex, !!c.myBefore, !!c.myAfter, !!c.results, c.isMe && s.phase === "qa" ? c.qPick && c.qPick.id : ""].join("/") : "", pt.index].join("|");
}

// Returns true when the pitch code drew the screen.
function pitchPhoneRender(s) {
  const pt = s.pitch;
  if (!pt || !pt.on) return false;
  if (s.phase === "lobby") return false;
  const me = pt.me;
  const prepping = me && !me.done && (s.phase === "deal" || (pt.state === "prep" && ["question", "reveal", "leaderboard", "prep-wait"].includes(s.phase)));
  if (prepping) { renderPrep(s); return true; }
  if (!PITCH_PHONE_PHASES.includes(s.phase) && !(s.phase === "leaderboard" && pt.cur && pt.cur.results)) return false;
  if (s.phase === "deal") return msg("Dealing the takes…", "Watch the big screen. Presenters get their take on their phone.", "/art/hosts/shushing.png");
  if (s.phase === "prep-wait") return msg("Presenters are prepping", "The pitches start in a moment. Get your thumbs ready.", "/art/hosts/thinking.png");
  const c = pt.cur;
  if (s.phase === "pitch-vote") return c.isMe ? presenterWaiting(s, "The room is voting before your pitch. Deep breath.") : audienceVote(s, 1);
  if (s.phase === "pitch") return c.isMe ? presenterRemote(s) : audiencePitch(s);
  if (s.phase === "qa") return c.isMe ? presenterQA(s) : audiencePitch(s);
  if (s.phase === "pitch-vote2") return c.isMe ? presenterWaiting(s, "Second vote. Did you change their minds?") : audienceVote(s, 2);
  if (s.phase === "swing" || s.phase === "leaderboard") return swingResult(s);
  return false;
}

function msg(title, text, art) {
  screen(header(), h("div", { class: "card center", style: "display:grid;gap:10px;justify-items:center" },
    art ? h("img", { class: "hero-art", src: art, alt: "", style: "max-height:170px" }) : null, h("h2", {}, title), h("p", { class: "muted", style: "margin:0" }, text)));
  return true;
}

// ---------- presenter prep ----------
function renderPrep(s) {
  const pt = s.pitch, me = pt.me;
  const swapOpen = me.swapsLeft > 0 && Date.now() + offset < pt.swapUntil;
  const takeCard = h("div", { class: "card", style: "display:grid;gap:8px;background:linear-gradient(135deg,#ff7948,#c2366a)" },
    h("div", { class: "kicker", style: "color:var(--ink)" }, "You're defending"), h("p", { class: "take", style: "margin:0;color:#fff" }, `“${me.take}”`),
    h("div", { style: "color:#fff1d6;font-size:14px" }, me.start == null ? "A take from this room's deck. Change their minds." : `Only about ${me.start}% of people agree. Change their minds.`),
    swapOpen ? h("button", { class: "btn", style: "background:rgba(0,0,0,.25);color:#fff", onclick: async () => { const r = await conn.act({ type: "swap" }); if (r.error) toast(r.error); else buzz(15); } }, "↻ Swap for another take (once)") : null);
  const prepLeft = h("div", { class: "dim center", id: "preptime" });
  const tick = () => { const left = Math.max(0, pt.prepEndsAt - (Date.now() + offset)); const t = Math.ceil(left / 1000);
    prepLeft.textContent = s.phase === "deal" ? "Prep starts after the deal" : left ? `Prep time left: ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}` : "Prep's over: you're up after this round"; };
  tick(); clearInterval(renderPrep._t); renderPrep._t = setInterval(() => { if (document.body.contains(prepLeft)) tick(); else clearInterval(renderPrep._t); }, 1000);
  const tabs = h("div", { class: "vote", style: "grid-template-columns:1fr 1fr;gap:8px" },
    h("button", { class: "btn" + (prepTab === "prebuilt" ? " gold" : ""), onclick: () => { prepTab = "prebuilt"; renderPrep(state); } }, "Ready-made slides"),
    h("button", { class: "btn" + (prepTab === "mine" ? " gold" : ""), onclick: () => { prepTab = "mine"; renderPrep(state); } }, "✏️ Make it mine"));
  let body;
  if (me.making) body = h("div", { class: "card center", style: "display:grid;gap:10px;justify-items:center" }, h("div", { class: "spinner", style: "width:44px;height:44px;border-radius:50%;border:5px solid var(--surface2);border-top-color:var(--primary);animation:spin 1s linear infinite" }),
    h("b", {}, "Writing your slides…"), h("span", { class: "dim" }, "About 20 seconds."), h("style", {}, "@keyframes spin{to{transform:rotate(360deg)}}"));
  else if (prepTab === "mine" && !pt.hotseat) body = mineForm(me);
  else body = deckPreview(me.deck, me.source === "mine" ? "Your slides" : "Ready-made slides");
  const ready = h("button", { class: "btn block " + (me.ready ? "" : "primary"), onclick: async () => { const r = await conn.act({ type: "ready", on: !me.ready }); if (r.error) toast(r.error); else buzz(20); } },
    me.ready ? "✓ Ready (tap to keep prepping)" : "I'm ready");
  screen(header(), takeCard, prepLeft, s.pitch.state === "prep" ? tabs : null, body, s.pitch.state === "prep" ? ready : null,
    h("p", { class: "dim center", style: "font-size:13px;margin:0" }, "You skip the quick rounds while you prep. You'll score on how many minds you change."));
}

function deckPreview(deck, title) {
  if (!deck) return h("div", { class: "card" }, "No slides yet.");
  return h("div", { class: "card", style: "display:grid;gap:12px" }, h("div", { class: "kicker" }, `${title} · ${deck.slides.length} slides`),
    ...deck.slides.map((sl, i) => h("div", { style: "display:grid;gap:6px" }, h("div", { style: "font-size:8.5px" }, ST.slide(sl, deck.theme)),
      sl.note ? h("div", { class: "dim", style: "font-size:13px" }, `${i + 1}. ${sl.note}`) : null)));
}

function mineForm(me) {
  const reason = h("textarea", { class: "field", maxlength: 140, placeholder: "My best reason is…", "aria-label": "Your best reason", style: "min-height:80px" });
  reason.value = mineDraft.reason; reason.oninput = () => (mineDraft.reason = reason.value);
  const story = h("textarea", { class: "field", maxlength: 240, placeholder: "A story or example (optional)", "aria-label": "A story or example", style: "min-height:80px" });
  story.value = mineDraft.story; story.oninput = () => (mineDraft.story = story.value);
  const tones = h("div", { class: "vote", style: "grid-template-columns:repeat(3,1fr);gap:8px" }, ["funny", "serious", "unhinged"].map((t) =>
    h("button", { class: "btn" + (mineDraft.tone === t ? " gold" : ""), style: "min-height:44px;padding:8px", onclick: () => { mineDraft.tone = t; renderPrep(state); } }, t)));
  const err = h("div", { class: "err" }, me.error || "");
  const go = h("button", { class: "btn primary block", onclick: async () => {
    go.disabled = true;
    const r = await conn.act({ type: "make", answers: { ...mineDraft } });
    if (r.error) { err.textContent = r.error; go.disabled = false; } else { prepTab = "prebuilt"; buzz(25); cue("lock-in"); }
  } }, me.source === "mine" ? "Rewrite my slides" : "Make my slides");
  return h("div", { class: "card", style: "display:grid;gap:10px" }, h("div", { class: "kicker" }, "Three quick answers"),
    h("label", { class: "muted" }, "Your best reason"), reason, h("label", { class: "muted" }, "A story that proves it"), story,
    h("label", { class: "muted" }, "Tone"), tones, err, go,
    me.source === "mine" ? h("button", { class: "btn block", onclick: () => conn.act({ type: "useDeck" }) }, "Go back to the ready-made slides") : null);
}

// ---------- audience ----------
function audienceVote(s, which) {
  const c = s.pitch.cur;
  const mine = which === 1 ? c.myBefore : c.myAfter;
  const head = h("div", { class: "card", style: "display:grid;gap:8px" },
    h("div", { class: "row", style: "display:flex;gap:10px;align-items:center" }, avatar(c.presenter.avatar, 40), h("b", {}, which === 1 ? `${c.presenter.name} will defend` : `Did ${c.presenter.name} change your mind?`)),
    h("p", { class: "take", style: "margin:0" }, `“${c.take}”`));
  if (mine) return screen(header(), timerBar(), head, h("div", { class: "card center" }, sealArt(), h("h2", {}, "Vote locked"),
    h("p", { class: "muted" }, which === 1 ? `You said ${mine.vote.toUpperCase()} and guessed ${mine.predict}% will agree after.` : `You said ${String(mine).toUpperCase()}.`))), true;
  if (pdraft.idx !== s.pitch.index * 10 + which) pdraft = { vote: which === 2 && c.myBefore ? c.myBefore.vote : null, predict: 50, idx: s.pitch.index * 10 + which };
  const draw = () => audienceVote(state, which);
  const vote = h("div", { class: "vote" + (pdraft.vote ? " chosen" : "") },
    h("button", { class: "vbtn dis" + (pdraft.vote === "disagree" ? " on" : ""), onclick: () => { pdraft.vote = "disagree"; draw(); } }, h("img", { src: "/img/vote_disagree.png", alt: "" }), "DISAGREE"),
    h("button", { class: "vbtn agr" + (pdraft.vote === "agree" ? " on" : ""), onclick: () => { pdraft.vote = "agree"; draw(); } }, h("img", { src: "/img/vote_agree.png", alt: "" }), "AGREE"));
  const pct = h("div", { class: "pct" }, `${pdraft.predict}%`);
  const slider = h("input", { type: "range", min: 0, max: 100, step: 5, value: pdraft.predict, "aria-label": "What percent will agree after the pitch?" });
  slider.oninput = () => { pdraft.predict = Number(slider.value); pct.textContent = `${pdraft.predict}%`; };
  const err = h("div", { class: "err" });
  const lock = h("button", { class: "btn primary block", disabled: !pdraft.vote }, "Lock it in");
  lock.onclick = async () => {
    lock.disabled = true;
    const r = await conn.act(which === 1 ? { type: "pvote", vote: pdraft.vote, predict: pdraft.predict } : { type: "pvote2", vote: pdraft.vote });
    if (r.error) { err.textContent = r.error; lock.disabled = false; } else { cue("lock-in"); buzz(25); }
  };
  screen(header(), timerBar(), head,
    which === 2 && c.myBefore ? h("p", { class: "dim center", style: "margin:0" }, `Before the pitch you said ${c.myBefore.vote.toUpperCase()}.`) : null,
    vote,
    which === 1 ? h("div", { class: "card" + (pdraft.vote ? "" : " dim"), style: "display:grid;gap:8px" },
      h("div", { class: "kicker" }, "What % will agree AFTER the pitch?"), pct, slider,
      h("div", { class: "scale" }, h("span", {}, "Nobody"), h("span", {}, "Half"), h("span", {}, "Everyone"))) : null,
    err, lock);
  return true;
}

function audiencePitch(s) {
  const c = s.pitch.cur;
  const reacts = s.phase === "pitch" ? h("div", { class: "vote", style: "grid-template-columns:repeat(4,1fr);gap:8px" }, Object.entries(ST.REACT).map(([k, e]) =>
    h("button", { class: "btn", style: "font-size:30px;min-height:64px;padding:6px", "aria-label": k, onclick: () => { conn.act({ type: "react", kind: k }); buzz(10); } }, e))) : null;
  const input = h("input", { class: "field", maxlength: 120, placeholder: "Ask a question or throw a rebuttal", "aria-label": "Your question", style: "font-size:16px" });
  input.value = qDraft; input.oninput = () => (qDraft = input.value);
  const err = h("div", { class: "err", id: "qerr" });
  const send = h("button", { class: "btn primary", onclick: async () => {
    const text = input.value; if (!text.trim()) return;
    send.disabled = true; const r = await conn.act({ type: "question", text }); send.disabled = false;
    if (r.error) err.textContent = r.error; else { qDraft = ""; input.value = ""; err.textContent = ""; buzz(15); }
  } }, "Send");
  screen(header(), timerBar(),
    h("div", { class: "card", style: "display:grid;gap:6px" }, h("div", { class: "row", style: "display:flex;gap:10px;align-items:center" }, avatar(c.presenter.avatar, 36),
      h("b", {}, s.phase === "pitch" ? `${c.presenter.name} is pitching` : `Q&A with ${c.presenter.name}`)), h("div", { class: "muted", style: "font-size:15px" }, `“${c.take}”`)),
    reacts,
    h("div", { class: "card", style: "display:grid;gap:10px" }, h("div", { class: "kicker" }, "Questions"), h("div", { style: "display:flex;gap:8px" }, input, send), err,
      h("div", { id: "qlist", style: "display:grid;gap:8px" })),
    h("p", { class: "dim center", style: "margin:0;font-size:13px" }, "Upvote the questions you want answered. The second vote opens after Q&A."));
  updateQList(s);
  return true;
}

function updateQList(s) {
  const el = document.getElementById("qlist");
  if (!el || !s.pitch || !s.pitch.cur) return;
  const c = s.pitch.cur;
  el.replaceChildren(...(c.questions.length ? c.questions.map((q) => h("div", { style: "display:flex;gap:10px;align-items:center" + (c.qPick && c.qPick.id === q.id ? ";outline:2px solid var(--gold);border-radius:12px;padding:6px" : "") },
    h("button", { class: "btn", style: `min-height:40px;padding:6px 12px;font-size:15px;${q.upvoted ? "background:var(--gold);color:var(--ink)" : ""}`, disabled: q.mine,
      onclick: () => conn.act({ type: "upvote", id: q.id }) }, `▲ ${q.votes}`),
    h("div", { style: "flex:1" }, h("div", {}, q.text), h("div", { class: "dim", style: "font-size:12px" }, q.mine ? "you" : q.name)))) : [h("div", { class: "dim" }, "No questions yet.")]));
}

// ---------- presenter on stage ----------
function presenterWaiting(s, text) {
  const c = s.pitch.cur;
  screen(header(), timerBar(), h("div", { class: "card center", style: "display:grid;gap:10px;justify-items:center" },
    h("img", { class: "hero-art", src: "/art/hosts/shocked.png", alt: "", style: "max-height:150px" }), h("h2", {}, "You're up!"), h("p", { class: "muted", style: "margin:0" }, text),
    h("p", { class: "take", style: "margin:0" }, `“${c.take}”`)),
    c.deck ? h("div", { style: "font-size:9px" }, ST.slide(c.deck.slides[0], c.deck.theme)) : null);
  return true;
}

function presenterRemote(s) {
  const c = s.pitch.cur, d = c.deck;
  const sl = d.slides[c.slideIndex];
  const go = (i) => conn.act({ type: "slide", index: i }).then((r) => { if (r.error) toast(r.error); else buzz(10); });
  screen(header(), timerBar(),
    h("div", { style: "font-size:9.5px" }, ST.slide(sl, d.theme)),
    h("div", { class: "card", style: "display:grid;gap:4px" }, h("div", { class: "kicker" }, `Speaker note · ${c.slideIndex + 1} of ${d.slides.length}`), h("div", {}, sl.note || "Say it with confidence.")),
    h("div", { class: "vote", style: "grid-template-columns:1fr 1fr" },
      h("button", { class: "btn", style: "min-height:80px;font-size:22px", disabled: c.slideIndex === 0, onclick: () => go(c.slideIndex - 1) }, "◀ Back"),
      h("button", { class: "btn primary", style: "min-height:80px;font-size:22px", disabled: c.slideIndex >= d.slides.length - 1, onclick: () => go(c.slideIndex + 1) }, "Next ▶")),
    h("div", { style: "display:flex;gap:6px;overflow-x:auto;padding-bottom:4px" }, d.slides.map((x, i) => h("button", {
      style: `flex:none;width:96px;font-size:3.2px;border:0;padding:0;border-radius:6px;outline:${i === c.slideIndex ? "3px solid var(--gold)" : "none"};background:none;cursor:pointer`,
      "aria-label": `Slide ${i + 1}`, onclick: () => go(i) }, ST.slide(x, d.theme, { noFoot: true })))),
    h("div", { class: "dim center", id: "qcount" }, `💬 ${c.questions.length} question${c.questions.length === 1 ? "" : "s"} waiting for Q&A`),
    h("button", { class: "btn block", onclick: () => conn.act({ type: "endPitch" }) }, "I'm done: go to Q&A"));
  return true;
}

function presenterQA(s) {
  screen(header(), timerBar(), h("div", { class: "card", style: "display:grid;gap:8px" }, h("h2", { style: "margin:0" }, "Q&A"),
    h("p", { class: "muted", style: "margin:0" }, "Tap a question to put it on the big screen, then answer it out loud.")),
    h("div", { id: "qpick", style: "display:grid;gap:8px" }));
  updateQPick(s);
  return true;
}
function updateQPick(s) {
  const el = document.getElementById("qpick");
  if (!el) return;
  const c = s.pitch.cur;
  el.replaceChildren(...(c.questions.length ? c.questions.map((q) => h("button", { class: "card", style: `text-align:left;border:0;color:var(--text);cursor:pointer;${c.qPick && c.qPick.id === q.id ? "outline:3px solid var(--gold)" : ""}`,
    onclick: () => conn.act({ type: "pickQ", id: q.id }) }, h("div", { class: "dim", style: "font-size:13px" }, `▲ ${q.votes} · ${q.name}`), h("div", { style: "font-size:18px" }, q.text)))
    : [h("div", { class: "dim center" }, "No questions yet. Invite someone to challenge you!")]));
}

// ---------- the swing ----------
function swingResult(s) {
  const c = s.pitch.cur, r = c.results, m = c.mine;
  const first = pitchResultShown !== s.pitch.index; pitchResultShown = s.pitch.index;
  const lines = [h("div", { class: "kicker" }, r.verdict),
    h("div", { class: "display", style: "font-size:22px" }, `${r.beforePct}% → ${r.afterPct}% agree`)];
  if (m && m.presenter) {
    const pts = h("div", { class: "big" }, `+${fmt(m.points)}`); if (first) ST.countUp(pts, m.points);
    lines.push(pts, h("p", { class: "muted", style: "margin:0" }, r.small ? `You changed ${Math.max(0, r.net)} mind${r.net === 1 ? "" : "s"}.` : `You swung the room ${r.swing} points.`));
  } else if (m) {
    const pts = h("div", { class: "big" }, `+${fmt(m.points)}`); if (first && m.points) ST.countUp(pts, m.points);
    lines.push(pts, h("p", { class: "muted", style: "margin:0" }, m.predict === null ? "You didn't guess this time." : `You guessed ${m.predict}% would agree after (${m.error} off).`),
      m.switched ? h("span", { class: "move" }, "You changed your mind") : null);
  }
  if (first) { cue(r.verdict === "BACKFIRED" ? "lock-in" : "stamp-hit"); buzz([15, 35, 20]); }
  screen(header(), h("div", { class: "card center", style: "display:grid;gap:8px;justify-items:center" }, avatar(c.presenter.avatar, 64), ...lines),
    h("p", { class: "center dim" }, "Eyes on the big screen"));
  return true;
}

// Called on every update (without a full redraw) to refresh lists that change often.
function pitchPhoneUpdate(s) {
  if (!s.pitch || !s.pitch.cur) return;
  updateQList(s); updateQPick(s);
  const qc = document.getElementById("qcount");
  if (qc) qc.textContent = `💬 ${s.pitch.cur.questions.length} question${s.pitch.cur.questions.length === 1 ? "" : "s"} waiting for Q&A`;
}

// Lobby extra: pitch rounds are on, and "Skip me".
function pitchLobbyBits(s) {
  if (!s.pitch || !s.pitch.on) return null;
  return h("div", { class: "card", style: "display:grid;gap:8px" }, h("div", { class: "kicker" }, "🎤 Pitch rounds are on"),
    h("p", { class: "muted", style: "margin:0" }, "Some players get an unpopular take to defend with ready-made slides. You'll have time to prep."),
    h("button", { class: "btn block" + (s.pitch.skip ? " gold" : ""), onclick: () => conn.act({ type: "skip", on: !s.pitch.skip }) },
      s.pitch.skip ? "✓ You won't be picked to pitch (tap to undo)" : "I'd rather not pitch"));
}

// Big-screen pitch screens (browser host). Uses globals from host.html: h, show, primary, act, state, offset,
// countdown, cue, fmt, avatar, ST, next.
const PITCH_PHASES = ["deal", "prep-wait", "pitch-vote", "pitch", "qa", "pitch-vote2", "swing"];
const seenReacts = new Set();
let pitchSwingShown = -1;

function pitchKey(s) {
  const c = s.pitch && s.pitch.cur;
  if (s.phase === "pitch") return `pt${s.pitch.index}-${c.slideIndex}-${c.questions.length}`;
  if (s.phase === "qa") return `qa${s.pitch.index}-${c.qPick ? c.qPick.id + c.qPick.votes : ""}-${c.questions.map((q) => q.id + q.votes).join(",")}`;
  if (s.phase === "pitch-vote" || s.phase === "pitch-vote2") return `${s.phase}${s.pitch.index}`;
  if (s.phase === "prep-wait") return "pw" + s.pitch.presenters.map((p) => +p.ready).join("");
  return s.phase + (s.pitch ? s.pitch.index : "");
}

function pitchHint(s) {
  return { deal: "Enter: skip the deal", "prep-wait": "Enter: start the pitches now", "pitch-vote": "Enter: start the pitch", pitch: "← → slides · Enter: end the pitch",
    qa: "Enter: open the second vote", "pitch-vote2": "Enter: reveal the swing", swing: "Enter: leaderboard" }[s.phase] || "";
}

function ringEl(id = "ring") { return h("div", { class: "ring", id }, h("span", { id: id + "-s" }, "")); }
function runRing(endsAt, id = "ring") {
  const ring = document.getElementById(id), secs = document.getElementById(id + "-s");
  if (!ring) return;
  const total = Math.max(1000, endsAt - state.serverNow);
  ring._onTick = (left) => { ring.style.setProperty("--p", (100 * left / total) + "%"); const t = Math.ceil(left / 1000);
    secs.textContent = t >= 60 ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}` : t; ring.classList.toggle("urgent", left > 0 && left <= 5000); };
  countdown(ring, endsAt, offset, total);
}
const who = (p, size = 72) => h("div", { class: "row", style: "gap:16px" }, avatar(p.avatar, size), h("span", { class: "bold", style: `font-size:${size * 0.55}px` }, p.name));

function pitchDraw(s, fresh) {
  const pt = s.pitch, c = pt && pt.cur;
  if (s.phase === "deal") return dealScreen(s);
  if (s.phase === "prep-wait") return prepWaitScreen(s);
  if (s.phase === "pitch-vote") return fresh ? voteScreen(s, 1) : voteProgress(s, 1);
  if (s.phase === "pitch-vote2") return fresh ? voteScreen(s, 2) : voteProgress(s, 2);
  if (s.phase === "pitch") return pitchScreen(s);
  if (s.phase === "qa") return qaScreen(s);
  if (s.phase === "swing") return swingScreen(s);
}

function dealScreen(s) {
  const pt = s.pitch;
  const n = pt.presenters.length;
  show(h("div", { class: "kicker" }, "Pitch rounds"),
    h("h1", { class: "title" }, "Dealing the takes…"),
    h("p", { class: "muted", style: "font-size:36px;margin:0" }, `${n} presenter${n === 1 ? "" : "s"} will each defend an unpopular take. Check your phone. You can swap once.`),
    h("div", { style: "position:relative;flex:1" },
      h("div", { style: "position:absolute;left:50%;top:40px;transform:translateX(-50%);width:150px;height:200px;border-radius:18px;background:linear-gradient(135deg,#ff7948,#c2366a);box-shadow:0 10px 30px rgba(0,0,0,.4)" }),
      h("div", { style: "position:absolute;left:0;right:0;bottom:30px;display:flex;justify-content:center;gap:60px" },
        pt.presenters.map((p, i) => h("div", { style: "display:grid;justify-items:center;gap:10px;position:relative" },
          h("div", { style: `width:90px;height:120px;border-radius:12px;background:linear-gradient(135deg,#ff7948,#c2366a);animation:deal .7s ${0.4 + i * 0.35}s both cubic-bezier(.2,.8,.2,1);--dx:${(n / 2 - i - 0.5) * 210}px` }),
          avatar(p.avatar, 110), h("span", { class: "bold", style: "font-size:32px" }, p.name))))),
    h("style", {}, "@keyframes deal{from{transform:translate(var(--dx),-330px) rotate(-20deg);opacity:0}to{transform:none;opacity:1}}"));
  pt.presenters.forEach((_, i) => setTimeout(() => cue("lock-in"), 400 + i * 350));
}

function presenterStatus(pt) {
  return h("div", { class: "chips" }, pt.presenters.map((p) => h("div", { class: "chip" + (p.ready ? " done" : "") }, avatar(p.avatar, 56), p.name,
    h("span", { class: "muted", style: "font-size:22px" }, p.ready ? "ready" : p.making ? "writing slides…" : "prepping"))));
}

function prepWaitScreen(s) {
  show(h("div", { class: "row" }, h("div", { class: "grow" }, h("div", { class: "kicker" }, "Pitch rounds"), h("h1", { class: "title" }, "Presenters are prepping")),
      h("img", { src: "/art/hosts/thinking.png", alt: "", style: "width:180px" }), ringEl()),
    h("p", { class: "muted", style: "font-size:36px;margin:0" }, "The pitches start when the timer ends or everyone's ready."),
    presenterStatus(s.pitch), h("div", { style: "margin-top:auto" }, primary("Start the pitches now", next)));
  runRing(s.pitch.prepEndsAt);
}

function voteScreen(s, which) {
  const c = s.pitch.cur;
  show(h("div", { class: "row" }, h("div", { class: "kicker grow" }, `Pitch ${s.pitch.index} of ${s.pitch.total} · ${which === 1 ? "vote before the pitch" : "vote again"}`), ringEl()),
    h("div", { class: "row", style: "gap:24px" }, avatar(c.presenter.avatar, 120),
      h("div", {}, h("div", { class: "bold", style: "font-size:44px" }, which === 1 ? `${c.presenter.name} will defend:` : `Did ${c.presenter.name} change your mind?`))),
    h("div", { class: "card", style: "flex:1;display:grid;place-items:center" }, h("div", { class: "take" }, `“${c.take}”`)),
    h("div", { class: "row" }, h("div", { class: "grow" }, h("div", { class: "url", id: "pprog" }, ""),
        h("div", { class: "muted", style: "font-size:28px;margin-top:6px" }, which === 1 ? "Agree or disagree on your phone, then guess how many will agree after the pitch." : "Same buttons. Your first vote is shown on your phone.")),
      primary(which === 1 ? "Start the pitch" : "Reveal the swing", next)));
  runRing(c.endsAt);
  voteProgress(s, which);
}
let lastPCount = 0;
function voteProgress(s, which) {
  const c = s.pitch.cur, el = document.getElementById("pprog");
  if (!el) return;
  const n = which === 1 ? c.beforeCount : c.afterCount;
  if (n > lastPCount) cue("lock-in");
  lastPCount = n;
  el.textContent = `${n} of ${c.eligible} voted`;
}

function pitchScreen(s) {
  const c = s.pitch.cur;
  lastPCount = 0;
  const existing = document.getElementById("pslide");
  const key = `${s.pitch.index}:${c.slideIndex}`;
  if (existing && document.getElementById("pitchscr") && existing.dataset.key === key) {
    document.getElementById("pq").textContent = `💬 ${c.questions.length} question${c.questions.length === 1 ? "" : "s"}`;
    return;
  }
  // Animate only when the slide changes, not on every update (reactions arrive all the time).
  const slideBox = h("div", { id: "pslide", "data-key": key, style: "font-size:27px;width:1100px;margin:0 auto" }, ST.slide(c.slide, c.theme, { animate: true }));
  if (existing && document.getElementById("pitchscr")) {
    existing.replaceWith(slideBox);
    document.getElementById("pcount").textContent = `${c.slideIndex + 1} / ${c.slideCount}`;
    document.getElementById("pq").textContent = `💬 ${c.questions.length} question${c.questions.length === 1 ? "" : "s"}`;
    return;
  }
  show(h("div", { class: "row", id: "pitchscr" }, who(c.presenter, 70), h("div", { class: "kicker grow", style: "margin-left:12px" }, `Pitch ${s.pitch.index} of ${s.pitch.total}`),
      h("span", { class: "muted", id: "pcount", style: "font-size:28px" }, `${c.slideIndex + 1} / ${c.slideCount}`), ringEl()),
    slideBox,
    h("div", { class: "row" }, h("span", { class: "muted grow", id: "pq", style: "font-size:28px" }, `💬 ${c.questions.length} question${c.questions.length === 1 ? "" : "s"}`),
      h("span", { class: "dim", style: "font-size:24px" }, "Audience: react and send questions from your phone"), primary("End the pitch", next)));
  runRing(c.endsAt);
}
function pitchReactions(s) {
  const c = s.pitch && s.pitch.cur;
  if (!c || !c.reactions || s.phase !== "pitch") return;
  for (const r of c.reactions) {
    if (seenReacts.has(r.id)) continue;
    seenReacts.add(r.id);
    const el = h("div", { class: "react-float", style: `left:${200 + Math.random() * 1500}px` }, ST.REACT[r.kind] || "🔥");
    document.getElementById("stage").append(el);
    setTimeout(() => el.remove(), 3500);
  }
}

function qaScreen(s) {
  const c = s.pitch.cur, q = c.qPick;
  const others = c.questions.filter((x) => !q || x.id !== q.id).slice(0, 5);
  show(h("div", { class: "row" }, who(c.presenter, 70), h("div", { class: "kicker grow", style: "margin-left:12px" }, `Q&A · ${c.presenter.name} answers`), ringEl()),
    h("div", { class: "card", style: "flex:1;display:grid;align-content:center;gap:20px;padding:50px" },
      q ? [h("div", { class: "muted", style: "font-size:30px" }, `${q.name} asks · ▲ ${q.votes}`), h("div", { class: "take", style: "text-align:left;font-size:64px" }, q.text)]
        : [h("div", { class: "take", style: "font-size:56px" }, "No questions yet."), h("div", { class: "muted", style: "font-size:32px;text-align:center" }, "Send one from your phone. The presenter picks which to answer.")]),
    others.length ? h("div", { style: "display:grid;gap:10px" }, others.map((x) => h("div", { class: "row", style: "font-size:26px;gap:16px" },
      h("span", { class: "pill", style: "background:var(--surface2);color:var(--text)" }, `▲ ${x.votes}`), h("span", {}, x.text), h("span", { class: "dim" }, `· ${x.name}`)))) : null,
    h("div", { class: "row", style: "justify-content:flex-end" }, primary("Vote again", next)));
  runRing(c.endsAt);
}

function swingScreen(s) {
  const c = s.pitch.cur, r = c.results;
  if (!r) return;
  const color = { "MIND CHANGER": "var(--agree)", BACKFIRED: "var(--disagree)", "ROOM HELD": "var(--gold)", "NO VOTES": "var(--muted)" }[r.verdict];
  const bar = (label, pct, id) => h("div", { style: "display:grid;gap:10px" }, h("div", { class: "row display", style: "font-size:36px" },
      h("span", { class: "grow" }, label), h("span", { style: "color:var(--agree)" }, `${pct}% agree`)),
    h("div", { class: "split" }, h("i", { class: "d", style: "width:100%" }), h("i", { class: "a", id, style: "width:0;position:absolute;right:0;top:0;bottom:0" })));
  const swingText = r.small ? `${r.net > 0 ? r.net : r.net < 0 ? r.net : 0} mind${Math.abs(r.net) === 1 ? "" : "s"} changed` : `${r.swing > 0 ? "+" : ""}${r.swing} point swing`;
  show(h("div", { class: "row" }, h("div", { class: "kicker grow" }, `Pitch ${s.pitch.index} of ${s.pitch.total} · the swing`)),
    h("div", { class: "row", style: "gap:24px" }, avatar(c.presenter.avatar, 110),
      h("div", { class: "grow" }, h("div", { class: "bold", style: "font-size:40px" }, c.presenter.name), h("div", { class: "muted", style: "font-size:30px" }, `“${r.take}”`)),
      h("div", { class: "pstamp", style: `color:${color}` }, r.verdict)),
    bar("Before the pitch", r.beforePct, "sb1"), bar("After the pitch", r.afterPct, "sb2"),
    h("div", { class: "row", style: "align-items:flex-start;gap:40px" },
      h("div", { class: "card", style: "flex:1;display:grid;gap:14px" },
        h("div", { class: "display", style: `font-size:64px;color:${color}` }, swingText),
        h("div", { style: "font-size:30px" }, h("b", {}, `+${fmt(r.presenterPoints)}`), h("span", { class: "muted" }, ` for ${c.presenter.name}`), r.small ? h("span", { class: "dim" }, ` · ${r.n} voters, 400 per mind changed`) : null),
        r.avgPredict !== null ? h("div", { class: "muted", style: "font-size:26px" }, `The room guessed ${r.avgPredict}% would agree after. Closest guesses score the most.`) : null),
      h("div", { class: "card", style: "width:620px;display:grid;gap:12px" },
        h("div", { class: "kicker", style: "color:var(--agree)" }, `Switched to agree (${r.toward.length})`),
        h("div", { class: "chips", style: "gap:10px" }, r.toward.map((p, i) => h("div", { class: "chip", style: `font-size:24px;animation:slidein .6s ${2 + i * 0.25}s both` }, avatar(p.avatar, 44), p.name))),
        r.away.length ? h("div", { class: "kicker", style: "color:var(--disagree)" }, `Switched away (${r.away.length})`) : null,
        r.away.length ? h("div", { class: "chips", style: "gap:10px" }, r.away.map((p) => h("div", { class: "chip", style: "font-size:24px" }, avatar(p.avatar, 44), p.name))) : null)),
    h("div", { style: "position:absolute;right:150px;bottom:60px" }, primary("Leaderboard", next)),
    h("style", {}, "@keyframes slidein{from{transform:translateX(-160px);opacity:0}}"));
  if (pitchSwingShown !== s.pitch.index) { pitchSwingShown = s.pitch.index; cue("drumroll"); setTimeout(() => cue(r.verdict === "BACKFIRED" ? "lock-in" : "stamp-hit"), 1600); }
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const a = document.getElementById("sb1"), b = document.getElementById("sb2");
    if (a) a.style.width = r.beforePct + "%";
    if (b) setTimeout(() => { b.style.width = r.afterPct + "%"; }, 700);
  }));
}

// Small banner during the quick normal rounds while presenters prep.
function prepBanner(s) {
  let el = document.getElementById("prepbar");
  const on = s.pitch && s.pitch.state === "prep" && ["question", "reveal", "leaderboard"].includes(s.phase);
  if (!on) { if (el) el.remove(); return; }
  if (!el) {
    el = h("div", { id: "prepbar", class: "card", style: "position:absolute;left:50%;top:14px;transform:translateX(-50%);padding:10px 26px;border-radius:999px;display:flex;gap:18px;align-items:center;font-size:22px;z-index:6" });
    document.getElementById("stage").append(el);
  }
  const left = Math.max(0, s.pitch.prepEndsAt - (Date.now() + offset));
  const t = Math.ceil(left / 1000);
  el.replaceChildren(h("b", { style: "color:var(--primary)" }, "Pitches next"), h("span", { class: "muted" }, left ? `prep ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}` : "after this round"),
    ...s.pitch.presenters.map((p) => h("span", { class: "row", style: "gap:6px" }, avatar(p.avatar, 30), p.name, p.ready ? h("span", { style: "color:var(--agree)" }, "✓") : null)));
}
setInterval(() => { if (state) prepBanner(state); }, 1000);

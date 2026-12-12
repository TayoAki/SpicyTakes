// Story Round player for the big screen: plays the pre-made narration and animates the scenes in step with it.
// The clock, not the audio, drives the picture, so it stays in sync with the server (and works even if the browser
// blocks sound until someone clicks). StoryPlayer.mount(stageEl, story, startedAt, offset, {round, total}) -> stop()
const StoryPlayer = (() => {
  const { h } = ST;
  const GRADE = { documented: ["Documented", "#82E0A9"], likely: ["Likely", "#FFCC54"], "your-story": ["Their story", "#BB95FF"], guess: ["A guess", "#FF6690"] };
  const css = `
  .sp { position:absolute; inset:0; overflow:hidden; color:#fff1d6; font-family:PopB, sans-serif; }
  .sp-bg { position:absolute; inset:0; transition: background 1.2s ease; }
  .sp-blob { position:absolute; border-radius:50%; filter: blur(80px); opacity:.55; animation: spFloat 14s ease-in-out infinite alternate; }
  .sp-blob.b2 { animation-duration: 18s; animation-direction: alternate-reverse; } .sp-blob.b3 { animation-duration: 22s; }
  @keyframes spFloat { from { transform: translate(0,0) scale(1); } to { transform: translate(120px,-80px) scale(1.25); } }
  .sp-grain { position:absolute; inset:0; background: radial-gradient(circle at 50% 120%, rgba(0,0,0,.55), transparent 60%); }
  .sp-top { position:absolute; left:110px; right:110px; top:60px; display:flex; align-items:center; gap:24px; font-size:26px; letter-spacing:.12em; text-transform:uppercase; color:rgba(255,241,214,.8); }
  .sp-dots { margin-left:auto; display:flex; gap:10px; } .sp-dots i { width:44px; height:8px; border-radius:4px; background:rgba(255,241,214,.25); }
  .sp-dots i.on { background:#fff1d6; } .sp-dots i.done { background:rgba(255,241,214,.6); }
  .sp-main { position:absolute; left:110px; top:170px; width:1060px; bottom:330px; display:flex; flex-direction:column; justify-content:center; gap:22px; }
  .sp-kicker { font-size:30px; letter-spacing:.14em; text-transform:uppercase; color:#ffcc54; }
  .sp-title { font-family:Archivo, sans-serif; font-size:96px; line-height:1.02; text-shadow:0 6px 30px rgba(0,0,0,.35); }
  .sp-take { font-family:Archivo, sans-serif; font-size:104px; line-height:1.02; }
  .sp-anim-in { animation: spIn .7s cubic-bezier(.2,.8,.2,1) both; } .sp-anim-in.d2 { animation-delay:.12s; } .sp-anim-in.d3 { animation-delay:.24s; }
  @keyframes spIn { from { opacity:0; transform: translateY(40px); } }
  .sp-visual { position:absolute; right:140px; top:200px; width:560px; height:560px; display:grid; place-items:center; }
  .sp-visual .em { font-size:330px; line-height:1; filter: drop-shadow(0 30px 40px rgba(0,0,0,.35)); animation: spPop .8s cubic-bezier(.3,1.6,.5,1) both, spBob 3.2s ease-in-out .8s infinite; }
  .sp-visual img { width:440px; animation: spPop .8s cubic-bezier(.3,1.6,.5,1) both, spBob 3.2s ease-in-out .8s infinite; filter: drop-shadow(0 30px 40px rgba(0,0,0,.35)); }
  .sp-visual .sp-ring { position:absolute; inset:40px; border-radius:50%; border:6px dashed rgba(255,241,214,.22); animation: spSpin 40s linear infinite; }
  @keyframes spPop { from { transform: scale(.2) rotate(-25deg); opacity:0; } }
  @keyframes spBob { 50% { transform: translateY(-22px) rotate(3deg); } }
  @keyframes spSpin { to { transform: rotate(360deg); } }
  .sp-chips { display:flex; gap:14px; flex-wrap:wrap; min-height:52px; }
  .sp-chip { display:flex; align-items:center; gap:12px; background:rgba(20,6,18,.55); border:2px solid rgba(255,241,214,.18); border-radius:999px; padding:8px 20px 8px 10px; font-size:24px; animation: spIn .5s ease both; }
  .sp-chip b { color:#250e23; border-radius:999px; padding:4px 14px; font-size:20px; }
  .sp-cap { position:absolute; left:110px; right:110px; bottom:120px; min-height:150px; display:flex; align-items:flex-end; }
  .sp-line { font-size:52px; line-height:1.25; max-width:1600px; text-shadow:0 3px 18px rgba(0,0,0,.5); }
  .sp-line span { opacity:.35; transition: opacity .15s; } .sp-line span.on { opacity:1; }
  .sp-crowd { background:#ff6690; color:#250e23; border-radius:34px 34px 34px 8px; padding:24px 36px; box-shadow:0 14px 40px rgba(0,0,0,.35); text-shadow:none; animation: spIn .4s ease both; }
  .sp-crowd .who { display:block; font-size:24px; letter-spacing:.12em; text-transform:uppercase; margin-bottom:6px; opacity:.85; }
  .sp-crowd span { opacity:.45; } .sp-crowd span.on { opacity:1; }
  .sp-bar { position:absolute; left:0; bottom:0; height:10px; background:#ff7948; width:0; }
  .sp-foot { position:absolute; right:110px; bottom:44px; font-size:20px; color:rgba(255,241,214,.55); display:flex; gap:24px; align-items:center; }
  .sp-snd { position:absolute; right:110px; top:120px; background:#fff1d6; color:#250e23; border:0; border-radius:999px; padding:14px 26px; font-family:PopB; font-size:24px; cursor:pointer; }
  .sp-meanwhile .sp-kicker::before { content:"⏳ "; }
  .sp-wipe { position:absolute; inset:0; background:#250e23; transform: translateX(-100%); pointer-events:none; }
  .sp-wipe.go { animation: spWipe .9s cubic-bezier(.7,0,.3,1); }
  @keyframes spWipe { 0% { transform: translateX(-100%); } 45%, 55% { transform: translateX(0); } 100% { transform: translateX(100%); } }
  @media (prefers-reduced-motion: reduce) { .sp *, .sp-wipe.go { animation: none !important; } }`;

  function mount(stage, story, startedAt, offset, info = {}) {
    if (!document.getElementById("sp-css")) document.head.append(h("style", { id: "sp-css" }, css));
    const clock = () => (Date.now() + offset - startedAt) / 1000;
    const bg = h("div", { class: "sp-bg" });
    const blobs = [h("div", { class: "sp-blob", style: "width:900px;height:900px;left:-200px;top:-300px" }),
      h("div", { class: "sp-blob b2", style: "width:700px;height:700px;right:-150px;bottom:-250px" }),
      h("div", { class: "sp-blob b3", style: "width:500px;height:500px;left:700px;top:500px" })];
    const dots = h("div", { class: "sp-dots" }, ...story.scenes.map(() => h("i")));
    const main = h("div", { class: "sp-main" }), visual = h("div", { class: "sp-visual" }), cap = h("div", { class: "sp-cap" });
    const bar = h("div", { class: "sp-bar" }), wipe = h("div", { class: "sp-wipe" });
    const audio = new Audio(story.audio); audio.preload = "auto";
    const snd = h("button", { class: "sp-snd", type: "button", hidden: true, onclick: () => { tryPlay(true); } }, "🔊 Tap for sound");
    const root = h("div", { class: "sp" }, bg, ...blobs, h("div", { class: "sp-grain" }),
      h("div", { class: "sp-top" }, h("span", {}, `🎬 Story round${info.round ? ` · take ${info.round} of ${info.total}` : ""}`), dots),
      main, visual, cap, wipe, bar, snd,
      h("div", { class: "sp-foot" }, h("span", {}, "Narration: " + (story.credits && story.credits.voices ? "Piper TTS (public-domain voices)" : "")), h("span", {}, "Enter: skip to the vote")));
    stage.append(root);

    let sceneIdx = -1, lineKey = "", raf = 0, stopped = false;
    function tryPlay(user) {
      const t = clock();
      if (t < 0 || t > story.duration) return;
      audio.currentTime = Math.max(0, t);
      audio.play().then(() => { snd.hidden = true; }).catch(() => { snd.hidden = false; if (user) snd.textContent = "🔊 Sound blocked: click again"; });
    }
    function setScene(i) {
      const sc = story.scenes[i];
      const color = (sc.visual && sc.visual.color) || "#ff7948";
      bg.style.background = `radial-gradient(circle at 30% 30%, ${color} 0%, #250e23 72%)`;
      blobs[0].style.background = color; blobs[1].style.background = "#ff7948"; blobs[2].style.background = "#bb95ff";
      [...dots.children].forEach((d, k) => { d.className = k < i ? "done" : k === i ? "on" : ""; });
      root.classList.toggle("sp-meanwhile", sc.kind === "meanwhile");
      if (sc.kind === "meanwhile") { wipe.classList.remove("go"); void wipe.offsetWidth; wipe.classList.add("go"); }
      const big = sc.kind === "open" ? h("div", { class: "sp-take sp-anim-in d2" }, `“${story.take}”`) : h("div", { class: "sp-title sp-anim-in d2" }, sc.title);
      main.replaceChildren(h("div", { class: "sp-kicker sp-anim-in" }, sc.kicker), big, h("div", { class: "sp-chips", id: "spchips" }));
      const v = sc.visual || {};
      visual.replaceChildren(h("div", { class: "sp-ring" }), v.sticker ? h("img", { src: `/art/${v.sticker}.png`, alt: "" }) : h("div", { class: "em" }, v.emoji || "🌶️"));
    }
    function setLine(sc, ln) {
      const words = ln.text.split(/\s+/);
      const spans = words.map((w) => h("span", {}, w + " "));
      const box = ln.voice === "crowd" ? h("div", { class: "sp-line sp-crowd" }, h("span", { class: "who on" }, "🙄 The skeptic"), ...spans) : h("div", { class: "sp-line" }, ...spans);
      cap.replaceChildren(box);
      cap._spans = spans; cap._ln = ln;
      const chips = document.getElementById("spchips");
      if (chips && ln.sources && ln.sources.length) {
        chips.replaceChildren(...ln.sources.map((s) => { const g = GRADE[s.grade] || GRADE.likely; return h("div", { class: "sp-chip" }, h("b", { style: `background:${g[1]}` }, g[0]), s.title); }));
      }
    }
    function frame() {
      if (stopped) return;
      const t = clock();
      bar.style.width = Math.min(100, Math.max(0, (t / story.duration) * 100)) + "%";
      const i = Math.max(0, story.scenes.findIndex((s) => t < s.end));
      const si = t >= story.duration ? story.scenes.length - 1 : i;
      if (si !== sceneIdx) { sceneIdx = si; lineKey = ""; setScene(si); }
      const sc = story.scenes[sceneIdx];
      const ln = sc.lines.find((l) => t >= l.start - 0.05 && t < l.end + 0.3) || null;
      const key = ln ? ln.start : "";
      if (ln && key !== lineKey) { lineKey = key; setLine(sc, ln); }
      if (cap._spans && cap._ln) {
        const p = (t - cap._ln.start) / Math.max(0.5, cap._ln.end - cap._ln.start);
        const lit = Math.ceil(p * cap._spans.length);
        cap._spans.forEach((s, k) => s.classList.toggle("on", k < lit));
      }
      // keep sound within 0.4 s of the clock
      if (!audio.paused && Math.abs(audio.currentTime - t) > 0.4 && t < story.duration) audio.currentTime = t;
      raf = requestAnimationFrame(frame);
    }
    const wait = startedAt - (Date.now() + offset);
    const startT = setTimeout(() => tryPlay(false), Math.max(0, wait));
    frame();
    return function stop() { stopped = true; cancelAnimationFrame(raf); clearTimeout(startT); audio.pause(); audio.src = ""; root.remove(); };
  }
  return { mount };
})();

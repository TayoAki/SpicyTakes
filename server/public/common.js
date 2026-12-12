// Shared helpers for the Spicy Takes web clients. All user text goes through textContent (never innerHTML).
const ST = (() => {
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k.startsWith("aria-") && typeof v === "boolean") { el.setAttribute(k, String(v)); continue; }
      if (v === undefined || v === null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "style") el.style.cssText = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return el;
  }
  async function api(method, url, body, headers) {
    const r = await fetch(url, { method, headers: { "content-type": "application/json", ...(headers || {}) }, body: body ? JSON.stringify(body) : undefined });
    let data = {};
    try { data = await r.json(); } catch {}
    if (!r.ok) throw new Error(data.error || "Something went wrong. Try again.");
    return data;
  }
  // Live connection with auto-reconnect. onState(state, clockOffsetMs). act(action) -> Promise<ack>
  function connect(code, token, onState, onFatal) {
    let ws, closed = false, retry = 0, seq = 0;
    const pending = new Map();
    function open() {
      ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws");
      ws.onopen = () => { retry = 0; ws.send(JSON.stringify({ type: "hello", code, token })); banner(false); };
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.type === "state") onState(m.state, m.state.serverNow - Date.now());
        else if (m.type === "ack" && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
        else if (m.type === "error" && m.fatal) { closed = true; onFatal && onFatal(m.error); }
      };
      ws.onclose = () => { if (closed) return; banner(true); setTimeout(open, Math.min(5000, 500 * 2 ** retry++)); };
    }
    function act(action) {
      return new Promise((resolve) => {
        if (!ws || ws.readyState !== 1) return resolve({ error: "Reconnecting… try again in a second." });
        const id = ++seq;
        pending.set(id, resolve);
        ws.send(JSON.stringify({ type: "action", id, action }));
        setTimeout(() => { if (pending.has(id)) { pending.delete(id); resolve({ error: "No answer from the game. Try again." }); } }, 8000);
      });
    }
    open();
    return { act, close: () => { closed = true; ws && ws.close(); } };
  }
  function banner(on) {
    let b = document.getElementById("conn-banner");
    if (!b) { b = h("div", { id: "conn-banner", class: "toast hidden" }, "Reconnecting…"); document.body.append(b); }
    b.classList.toggle("hidden", !on);
  }
  function toast(msg, ms = 2600) {
    const t = h("div", { class: "toast", role: "status" }, msg);
    document.body.append(t);
    setTimeout(() => t.remove(), ms);
  }
  const fmt = (n) => Number(n || 0).toLocaleString("en-US");
  function badge(name, color, size = 44) {
    return h("span", { class: "badge", style: `background:${color};width:${size}px;height:${size}px;font-size:${Math.round(size * .46)}px` }, (name || "?")[0].toUpperCase());
  }
  // Countdown element bound to endsAt with server clock offset
  function countdown(el, endsAt, offset, total) {
    clearInterval(el._t);
    const tick = () => {
      const left = Math.max(0, endsAt - (Date.now() + offset));
      el.dataset.left = Math.ceil(left / 1000);
      if (el._onTick) el._onTick(left, total);
      if (!left) clearInterval(el._t);
    };
    tick(); el._t = setInterval(tick, 200);
  }
  // ---------- motion kit: sound cues, haptics, count-up ----------
  const AVATARS = ["disco", "pickle", "gamepad", "egg", "popcorn", "skate", "bolt", "planet"];
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cues = {};
  const isOn = () => localStorage.getItem("st-sound") === "on";
  function cue(id) {
    if (!isOn()) return;
    const a = cues[id] || (cues[id] = new Audio(`/sound/${id}.wav`));
    try { a.currentTime = 0; a.play().catch(() => {}); } catch {}
  }
  function buzz(pattern) { if (!reduced() && navigator.vibrate) navigator.vibrate(pattern); }
  function soundToggle() {
    const label = () => (isOn() ? "🔊 Sound on" : "🔈 Sound off");
    const b = h("button", { class: "snd", type: "button", "aria-pressed": isOn(), title: "Sound" }, label());
    b.onclick = () => { localStorage.setItem("st-sound", isOn() ? "off" : "on"); b.setAttribute("aria-pressed", isOn()); b.textContent = label(); cue("lock-in"); };
    return b;
  }
  function countUp(el, target, ms = 720, prefix = "+") {
    if (reduced()) { el.textContent = prefix + fmt(target); return; }
    const t0 = performance.now();
    const step = (now) => { const t = Math.min(1, (now - t0) / ms); el.textContent = prefix + fmt(Math.round(target * (1 - (1 - t) ** 3))); if (t < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function avatar(id, size = 44, extra = "") {
    return h("img", { class: "av", src: `/art/avatars/${AVATARS.includes(id) ? id : "disco"}.png`, alt: "", width: size, height: size, style: `width:${size}px;height:${size}px;${extra}` });
  }
  const COLORS = ["#FF7948", "#82E0A9", "#FFCC54", "#BB95FF", "#FF6690", "#6CC4FF", "#C8E86B", "#FFA24C", "#F2A0E6", "#7FE3E0", "#E8CAD7", "#FFD9A8"];
  // A pitch slide. Layouts: title, statement, points, story, objection, ask, image, blank. Size it with font-size on a parent.
  // Extras from the slide editor: theme (deck-wide), bg {color, image, dim}, media [{src,x,y,w,rot}] and texts [{text,x,y,w,size,color,bold,align}]
  // positioned in % of the 16:9 slide, transition, credit (photo credit) and sources (shown small at the bottom).
  const SLIDE_ART = { title: null, statement: "/art/hosts/shocked.png", points: null, story: "/art/hosts/thinking.png", objection: null, ask: "/art/hosts/crowned.png" };
  const okSrc = (s) => typeof s === "string" && (/^\/(media|art)\//.test(s) || /^https:\/\/(media\d?\.giphy\.com|i\.giphy\.com|media1?\.tenor\.com|c\.tenor\.com|i\.imgur\.com|upload\.wikimedia\.org)\//.test(s));
  function slide(sl, theme, opts = {}) {
    if (!sl) return h("div", { class: "slide" });
    const body = sl.body || [];
    const custom = !!(sl.media || sl.texts || sl.bg);
    const kids = [sl.kicker ? h("div", { class: "sk" }, sl.kicker) : null];
    if (sl.layout === "points") kids.push(h("div", { class: "sh", style: "font-size:1.6em" }, sl.headline), h("ol", {}, body.map((b) => h("li", {}, b))));
    else if (sl.layout === "objection") kids.push(h("div", { class: "duel" }, h("div", { class: "box they" }, h("b", {}, "They say"), sl.headline),
      h("div", { class: "box me" }, h("b", {}, "I say"), body[0] || "")));
    else if (sl.layout === "story") kids.push(h("div", { class: "sb" }, body[0] || sl.headline));
    else if (sl.layout === "blank") { /* freeform only */ }
    else kids.push(sl.headline ? h("div", { class: "sh" }, sl.headline) : null, ...body.map((b) => h("div", { class: "sb" }, b)));
    if (SLIDE_ART[sl.layout] && !custom && !opts.noArt) kids.push(h("img", { class: "art", src: SLIDE_ART[sl.layout], alt: "" }));
    const style = [];
    if (sl.bg && sl.bg.color) style.push(`background:${sl.bg.color}`);
    const layers = [];
    if (sl.bg && okSrc(sl.bg.image)) layers.push(h("div", { class: "sbg", style: `background-image:url('${sl.bg.image}');--dim:${sl.bg.dim == null ? 0.35 : sl.bg.dim}` }));
    (sl.media || []).forEach((m, i) => { if (okSrc(m.src)) layers.push(h("img", { class: "smedia", "data-i": i, "data-kind": "media", src: m.src, alt: m.alt || "", draggable: "false",
      style: `left:${m.x}%;top:${m.y}%;width:${m.w}%;transform:rotate(${m.rot || 0}deg)` })); });
    (sl.texts || []).forEach((t, i) => layers.push(h("div", { class: "stext", "data-i": i, "data-kind": "text",
      style: `left:${t.x}%;top:${t.y}%;width:${t.w}%;font-size:${t.size}em;color:${t.color || "#fff1d6"};text-align:${t.align || "left"};font-family:${t.bold ? "Archivo" : "PopB"}` }, t.text)));
    const foot = [];
    if (sl.credit) foot.push(sl.credit);
    if (sl.sources && sl.sources.length) foot.push("Sources: " + sl.sources.map((s) => s.title).join(" · "));
    if (foot.length && !opts.noFoot) layers.push(h("div", { class: "sfoot" }, foot.join("  ·  ")));
    return h("div", { class: `slide L-${sl.layout || "statement"} T-${theme || "spicy"}${custom ? " custom" : ""}${opts.animate && sl.transition ? " tr-" + sl.transition : ""}`, style: style.join(";") },
      ...layers.slice(0, sl.bg && sl.bg.image ? 1 : 0), h("div", { class: "scontent" }, ...kids), ...layers.slice(sl.bg && sl.bg.image ? 1 : 0));
  }
  const THEMES = { spicy: "Spicy", midnight: "Midnight", pop: "Pop", paper: "Paper", neon: "Neon" };
  const REACT = { fire: "🔥", laugh: "😂", eyeroll: "🙄", clap: "👏" };
  return { slide, THEMES, REACT, h, api, connect, toast, fmt, badge, countdown, COLORS, AVATARS, cue, buzz, soundToggle, countUp, avatar, reduced };
})();

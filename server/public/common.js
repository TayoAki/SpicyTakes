// Shared helpers for the Spicy Takes web clients. All user text goes through textContent (never innerHTML).
const ST = (() => {
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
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
  return { h, api, connect, toast, fmt, badge, countdown, COLORS, AVATARS, cue, buzz, soundToggle, countUp, avatar, reduced };
})();

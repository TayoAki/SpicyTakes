// Slide editor for pitch decks: a simplified, browser-only take on DeckCraft (github.com/storytold/deckcraft).
// Slides keep the game's text layouts and add freeform pictures, GIFs, stickers and text boxes, themes, backgrounds,
// transitions and speaker notes. "Make it with AI" runs the staged AI deck flow (slide-ai.js).
// SlideEditor.open({ take, deck, onSave(deck|null) })
const SlideEditor = (() => {
  const { h, api, toast } = ST;
  const LAYOUTS = { title: "Title", statement: "Big statement", points: "Three points", story: "Story", objection: "They say / I say", ask: "The ask", image: "Big picture", blank: "Blank" };
  const FIELDS = {
    title: [["kicker", "Small line on top"], ["headline", "The take"], ["body0", "Hook line"]],
    statement: [["kicker", "Small line on top"], ["headline", "Your big line"], ["body0", "Line under it (optional)"]],
    points: [["kicker", "Small line on top"], ["headline", "Heading"], ["body0", "Point 1"], ["body1", "Point 2"], ["body2", "Point 3"]],
    story: [["kicker", "Small line on top"], ["body0", "The story"]],
    objection: [["kicker", "Small line on top"], ["headline", "They say…"], ["body0", "I say…"]],
    ask: [["kicker", "Small line on top"], ["headline", "Your ask"], ["body0", "The take again (optional)"]],
    image: [["kicker", "Small line on top"], ["headline", "Caption"]],
    blank: [],
  };
  const TRANSITIONS = { none: "None", fade: "Fade", slide: "Slide in", zoom: "Zoom", pop: "Pop" };
  const STICKERS = ["hosts/crowned", "hosts/shocked", "hosts/thinking", "hosts/shrug", "hosts/deflated", "hosts/shushing",
    "verdicts/unpopular", "verdicts/lone-wolf", "verdicts/hive-mind", "verdicts/split-decision",
    "awards/mind-reader", "awards/most-unpopular", "awards/quick-draw", "awards/mainstream-machine",
    "avatars/bolt", "avatars/disco", "avatars/egg", "avatars/gamepad", "avatars/pickle", "avatars/planet", "avatars/popcorn", "avatars/skate"];
  const GRADE = { documented: ["Documented", "var(--agree)"], likely: ["Likely", "var(--gold)"], "your-story": ["Your story", "var(--violet)"], guess: ["Guess", "var(--disagree)"] };
  const MAX_SLIDES = 12;
  const clone = (x) => JSON.parse(JSON.stringify(x));

  function starter(take) {
    return { theme: "spicy", slides: [
      { layout: "title", kicker: "I'm here to defend", headline: take, body: ["One line that makes them lean in."], note: "Read the take slowly. Let the groans happen." },
      { layout: "statement", kicker: "Here's the thing", headline: "Your boldest line goes here.", body: [], note: "Say it like it's obvious. Pause." },
      { layout: "points", kicker: "Three reasons", headline: "Why I'm right", body: ["First reason", "Second reason", "Third reason"], note: "One reason at a time." },
      { layout: "story", kicker: "Picture this", headline: "", body: ["A short story from your life that proves it."], note: "Tell it like it happened to you." },
      { layout: "objection", kicker: "But what about", headline: "What people usually say back", body: ["Your comeback"], note: "Say the objection fairly, then hit back." },
      { layout: "ask", kicker: "So vote with me", headline: "Switch your vote. Agree.", body: [take], note: "Look around the room and ask." },
    ] };
  }

  function open({ take, deck, onSave }) {
    let d = deck && deck.slides && deck.slides.length ? clone(deck) : null;
    let cur = 0, sel = null, tab = "text";
    const undo = [], redo = [];
    const root = h("div", { class: "sed", role: "dialog", "aria-modal": "true", "aria-label": "Slide editor" });
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.append(root);

    function snap() { undo.push(JSON.stringify(d)); if (undo.length > 80) undo.shift(); redo.length = 0; }
    function change(fn, { soft } = {}) { if (!soft) snap(); fn(); draw(); }
    const slideNow = () => d.slides[cur];
    function close(save) {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      root.remove();
      if (save) onSave(d && d.slides.length ? d : null);
    }

    // ---------- start screen ----------
    function startScreen() {
      root.replaceChildren(h("div", { class: "sed-start" },
        h("div", { class: "kicker" }, "Pitch slides for"), h("h2", {}, `“${take}”`),
        h("p", { class: "muted" }, "These slides go up on the TV when someone is dealt this take in a pitch round. The presenter's phone becomes the clicker with your speaker notes."),
        h("div", { class: "sed-choices" },
          h("button", { class: "sed-choice ai", type: "button", onclick: () => SlideAI.open({ take, onDone: (nd) => { d = nd; cur = 0; draw(); } }) },
            h("b", {}, "✨ Make it with AI"), h("span", {}, "Answer 3 questions. AI researches facts with sources, shows you an outline, then writes the slides.")),
          h("button", { class: "sed-choice", type: "button", onclick: () => { d = starter(take); draw(); } },
            h("b", {}, "Start from 6 starter slides"), h("span", {}, "Title, big line, three points, story, comeback, the ask. Fill in your words.")),
          h("button", { class: "sed-choice", type: "button", onclick: () => { d = { theme: "spicy", slides: [{ layout: "title", kicker: "I'm here to defend", headline: take, body: [], note: "" }] }; draw(); } },
            h("b", {}, "Blank deck"), h("span", {}, "One title slide. Build the rest yourself."))),
        h("button", { class: "btn ghost", type: "button", onclick: () => close(false) }, "Cancel")));
    }

    // ---------- main editor ----------
    function draw() {
      if (!d) return startScreen();
      cur = Math.max(0, Math.min(cur, d.slides.length - 1));
      const sl = slideNow();
      if (sel && !(sl[sel.kind === "media" ? "media" : "texts"] || [])[sel.i]) sel = null;
      root.replaceChildren(
        h("div", { class: "sed-top" },
          h("div", { class: "sed-title" }, h("div", { class: "kicker" }, "Slides"), h("div", { class: "bold sed-take" }, take)),
          h("div", { class: "sed-tools" },
            h("button", { class: "tog", type: "button", title: "Undo (Ctrl+Z)", disabled: !undo.length, onclick: doUndo }, "↶ Undo"),
            h("button", { class: "tog", type: "button", title: "Redo", disabled: !redo.length, onclick: doRedo }, "↷"),
            h("button", { class: "tog", type: "button", onclick: () => SlideAI.open({ take, onDone: (nd) => change(() => { d = nd; cur = 0; sel = null; }) }) }, "✨ AI deck"),
            h("button", { class: "tog", type: "button", onclick: present }, "▶ Present"),
            h("button", { class: "tog", type: "button", onclick: () => { if (confirm("Remove all slides for this take?")) { d = null; close(true); } } }, "Delete deck"),
            h("button", { class: "btn ghost", type: "button", onclick: () => close(false) }, "Cancel"),
            h("button", { class: "btn primary", type: "button", onclick: () => close(true) }, "Done"))),
        h("div", { class: "sed-body" }, rail(), stage(sl), panel(sl)));
      placeHandle();
    }

    function rail() {
      return h("div", { class: "sed-rail", "aria-label": "Slides" },
        ...d.slides.map((s, i) => h("div", { class: "sed-thumb" + (i === cur ? " on" : "") },
          h("button", { class: "sed-thumb-btn", type: "button", "aria-label": `Slide ${i + 1}: ${LAYOUTS[s.layout] || s.layout}`, onclick: () => { cur = i; sel = null; draw(); } },
            h("span", { class: "n" }, i + 1), h("div", { class: "mini" }, ST.slide(s, d.theme, { noFoot: true }))),
          i === cur ? h("div", { class: "sed-thumb-ops" },
            h("button", { type: "button", title: "Move up", disabled: i === 0, onclick: () => change(() => { [d.slides[i - 1], d.slides[i]] = [d.slides[i], d.slides[i - 1]]; cur = i - 1; }) }, "↑"),
            h("button", { type: "button", title: "Move down", disabled: i === d.slides.length - 1, onclick: () => change(() => { [d.slides[i + 1], d.slides[i]] = [d.slides[i], d.slides[i + 1]]; cur = i + 1; }) }, "↓"),
            h("button", { type: "button", title: "Duplicate", disabled: d.slides.length >= MAX_SLIDES, onclick: () => change(() => { d.slides.splice(i + 1, 0, clone(s)); cur = i + 1; }) }, "⧉"),
            h("button", { type: "button", title: "Delete slide", disabled: d.slides.length <= 1, onclick: () => change(() => { d.slides.splice(i, 1); }) }, "🗑")) : null)),
        d.slides.length < MAX_SLIDES ? addMenu() : h("p", { class: "dim", style: "font-size:13px" }, `${MAX_SLIDES} slides max`));
    }
    function addMenu() {
      const menu = h("div", { class: "sed-addmenu", hidden: true }, ...Object.entries(LAYOUTS).map(([k, label]) => h("button", { type: "button", onclick: () => change(() => {
        d.slides.splice(cur + 1, 0, { layout: k, kicker: "", headline: k === "blank" ? "" : label, body: k === "points" ? ["", "", ""] : [], note: "" }); cur++; sel = null;
      }) }, label)));
      return h("div", { class: "sed-add" }, h("button", { class: "btn block", type: "button", onclick: () => { menu.hidden = !menu.hidden; } }, "+ Add slide"), menu);
    }

    // ---------- canvas with drag / resize ----------
    let canvas = null, handle = null;
    function stage(sl) {
      canvas = h("div", { class: "sed-canvas" }, ST.slide(sl, d.theme));
      handle = h("div", { class: "sed-handle", hidden: true }, h("div", { class: "grip", title: "Drag to resize" }));
      const wrap = h("div", { class: "sed-stage" }, h("div", { class: "sed-canvas-wrap" }, canvas, handle),
        h("div", { class: "dim sed-hint" }, "Drag pictures and text boxes to move them. Drag the corner to resize. Delete removes, arrows nudge."));
      requestAnimationFrame(() => { fitCanvas(); placeHandle(); });
      canvas.addEventListener("pointerdown", onDown);
      handle.querySelector(".grip").addEventListener("pointerdown", onResize);
      return wrap;
    }
    function fitCanvas() { if (canvas) canvas.style.fontSize = (canvas.clientWidth / 1100 * 27) + "px"; }
    function elFor(s) { return s && canvas && canvas.querySelector(`[data-kind="${s.kind}"][data-i="${s.i}"]`); }
    function placeHandle() {
      if (!handle) return;
      const el = elFor(sel);
      if (!el) { handle.hidden = true; return; }
      const c = canvas.getBoundingClientRect(), r = el.getBoundingClientRect();
      Object.assign(handle.style, { left: (r.left - c.left) + "px", top: (r.top - c.top) + "px", width: r.width + "px", height: r.height + "px" });
      handle.hidden = false;
    }
    function itemOf(s) { const sl = slideNow(); return s.kind === "media" ? sl.media[s.i] : sl.texts[s.i]; }
    function onDown(e) {
      const el = e.target.closest("[data-kind]");
      if (!el) { sel = null; placeHandle(); if (tab === "item") { tab = "media"; draw(); } return; }
      e.preventDefault();
      const s = { kind: el.dataset.kind, i: Number(el.dataset.i) };
      const changed = !sel || sel.kind !== s.kind || sel.i !== s.i;
      sel = s;
      const it = itemOf(s), c = canvas.getBoundingClientRect();
      const sx = e.clientX, sy = e.clientY, ox = it.x, oy = it.y;
      let moved = false;
      snap();
      const move = (ev) => {
        const dx = (ev.clientX - sx) / c.width * 100, dy = (ev.clientY - sy) / c.height * 100;
        if (Math.abs(dx) + Math.abs(dy) > 0.3) moved = true;
        it.x = Math.round(Math.max(-20, Math.min(100, ox + dx)) * 2) / 2;
        it.y = Math.round(Math.max(-20, Math.min(100, oy + dy)) * 2) / 2;
        el.style.left = it.x + "%"; el.style.top = it.y + "%"; placeHandle();
      };
      const up = () => {
        removeEventListener("pointermove", move); removeEventListener("pointerup", up);
        if (!moved) undo.pop();
        tab = "item"; draw();
      };
      addEventListener("pointermove", move); addEventListener("pointerup", up);
      if (changed) placeHandle();
    }
    function onResize(e) {
      e.preventDefault(); e.stopPropagation();
      const it = itemOf(sel), el = elFor(sel), c = canvas.getBoundingClientRect();
      const sx = e.clientX, ow = it.w;
      snap();
      const move = (ev) => {
        it.w = Math.round(Math.max(sel.kind === "media" ? 4 : 10, Math.min(100, ow + (ev.clientX - sx) / c.width * 100)) * 2) / 2;
        el.style.width = it.w + "%"; placeHandle();
      };
      const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); draw(); };
      addEventListener("pointermove", move); addEventListener("pointerup", up);
    }

    // ---------- side panel ----------
    function panel(sl) {
      const tabs = [["text", "Text"], ["media", "Pictures & GIFs"], ["design", "Design"], ["notes", "Notes"]];
      if (sel) tabs.unshift(["item", sel.kind === "media" ? "Selected picture" : "Selected text"]);
      if (tab === "item" && !sel) tab = "text";
      return h("div", { class: "sed-panel" },
        h("div", { class: "sed-tabs", role: "tablist" }, ...tabs.map(([k, l]) => h("button", { type: "button", role: "tab", "aria-selected": String(tab === k), class: tab === k ? "on" : "", onclick: () => { tab = k; draw(); } }, l))),
        h("div", { class: "sed-tabbody" }, ({ item: itemTab, text: textTab, media: mediaTab, design: designTab, notes: notesTab })[tab](sl)));
    }
    const field = (label, input) => h("label", { class: "sed-field" }, h("span", {}, label), input);
    function textInput(val, maxlength, oninput, multi) {
      const el = h(multi ? "textarea" : "input", { class: "field", maxlength, value: val || "" });
      if (multi) el.value = val || "";
      let snapped = false;
      el.addEventListener("focus", () => { snapped = false; });
      el.addEventListener("input", () => { if (!snapped) { snap(); snapped = true; } oninput(el.value); refreshCanvas(); });
      return el;
    }
    function refreshCanvas() {
      if (!canvas) return;
      canvas.replaceChildren(ST.slide(slideNow(), d.theme));
      const mini = root.querySelector(".sed-thumb.on .mini");
      if (mini) mini.replaceChildren(ST.slide(slideNow(), d.theme, { noFoot: true }));
      placeHandle();
    }
    function textTab(sl) {
      const layoutSel = h("select", { class: "field", onchange: (e) => change(() => { sl.layout = e.target.value; }) },
        ...Object.entries(LAYOUTS).map(([k, l]) => h("option", { value: k, selected: k === sl.layout }, l)));
      const rows = (FIELDS[sl.layout] || []).map(([k, label]) => {
        if (k.startsWith("body")) {
          const n = Number(k.slice(4));
          return field(label, textInput(sl.body[n], 170, (v) => { sl.body[n] = v; sl.body = sl.body.slice(0, 3); }, sl.layout === "story"));
        }
        return field(label, textInput(sl[k], k === "kicker" ? 40 : 120, (v) => { sl[k] = v; }, k === "headline"));
      });
      const boxes = (sl.texts || []).map((t, i) => h("button", { class: "tog", type: "button", onclick: () => { sel = { kind: "text", i }; tab = "item"; draw(); } }, `✎ ${t.text.slice(0, 24)}`));
      return h("div", { class: "sed-stack" }, field("Layout", layoutSel), ...rows,
        h("div", { class: "sed-sub" }, "Extra text boxes"),
        h("div", { class: "row", style: "flex-wrap:wrap;gap:8px" }, ...boxes,
          (sl.texts || []).length < 4 ? h("button", { class: "tog", type: "button", onclick: () => change(() => {
            sl.texts = sl.texts || []; sl.texts.push({ text: "New text", x: 10, y: 70, w: 40, size: 1.3, color: "#fff1d6", bold: true, align: "left" });
            sel = { kind: "text", i: sl.texts.length - 1 }; tab = "item"; }) }, "+ Text box") : null));
    }
    function itemTab(sl) {
      const it = itemOf(sel);
      const range = (label, key, min, max, step) => field(`${label}`, h("input", { type: "range", min, max, step, value: it[key],
        onpointerdown: snap, oninput: (e) => { it[key] = Number(e.target.value); refreshCanvas(); } }));
      const del = h("button", { class: "tog", type: "button", onclick: () => change(() => { (sel.kind === "media" ? sl.media : sl.texts).splice(sel.i, 1); sel = null; tab = sel ? "item" : "media"; }) }, "🗑 Remove");
      const order = h("button", { class: "tog", type: "button", title: "Bring to front", onclick: () => change(() => {
        const arr = sel.kind === "media" ? sl.media : sl.texts; arr.push(arr.splice(sel.i, 1)[0]); sel.i = arr.length - 1; }) }, "⬆ Front");
      if (sel.kind === "text") {
        return h("div", { class: "sed-stack" },
          field("Text", textInput(it.text, 160, (v) => { it.text = v || " "; }, true)),
          range("Size", "size", 0.6, 4, 0.1),
          field("Color", h("input", { type: "color", value: it.color || "#fff1d6", onpointerdown: snap, oninput: (e) => { it.color = e.target.value; refreshCanvas(); } })),
          h("div", { class: "row", style: "gap:8px;flex-wrap:wrap" },
            h("button", { class: "tog", type: "button", "aria-pressed": String(!!it.bold), onclick: () => change(() => { it.bold = !it.bold; }) }, "Bold"),
            ...["left", "center", "right"].map((a) => h("button", { class: "tog", type: "button", "aria-pressed": String(it.align === a), onclick: () => change(() => { it.align = a; }) }, a[0].toUpperCase() + a.slice(1))),
            order, del));
      }
      return h("div", { class: "sed-stack" },
        h("img", { src: it.src, alt: "", class: "sed-preview" }),
        range("Size", "w", 4, 100, 0.5), range("Rotate", "rot", -45, 45, 1),
        field("Description (for screen readers)", textInput(it.alt, 80, (v) => { it.alt = v; })),
        h("div", { class: "row", style: "gap:8px;flex-wrap:wrap" },
          h("button", { class: "tog", type: "button", onclick: () => change(() => { sl.bg = { ...(sl.bg || {}), image: it.src, dim: 0.35 }; sl.media.splice(sel.i, 1); sel = null; tab = "design"; }) }, "Use as background"),
          order, del));
    }
    function addMedia(src, extra = {}) {
      change(() => {
        const sl = slideNow();
        sl.media = sl.media || [];
        if (sl.media.length >= 6) { toast("Up to 6 pictures per slide."); return; }
        sl.media.push({ src, x: 58 - sl.media.length * 4, y: 12 + sl.media.length * 4, w: src.startsWith("/art/") ? 18 : 34, rot: 0, alt: extra.alt || "" });
        if (extra.credit) sl.credit = extra.credit;
        sel = { kind: "media", i: sl.media.length - 1 }; tab = "item";
      });
    }
    function mediaTab() {
      const file = h("input", { type: "file", accept: "image/gif,image/png,image/jpeg,image/webp", hidden: true, onchange: async (e) => {
        const f = e.target.files[0]; if (!f) return;
        if (f.size > 3 * 1024 * 1024) return toast("Pictures can be up to 3 MB.");
        up.disabled = true; up.textContent = "Uploading…";
        try {
          const r = await fetch("/api/media", { method: "POST", headers: { "content-type": f.type || "application/octet-stream" }, body: f });
          const j = await r.json(); if (!r.ok) throw new Error(j.error || "Upload failed");
          addMedia(j.src, { alt: f.name.replace(/\.[a-z]+$/i, "") });
        } catch (x) { toast(x.message); up.disabled = false; up.textContent = "⬆ Upload a GIF or picture"; }
      } });
      const up = h("button", { class: "btn block", type: "button", onclick: () => file.click() }, "⬆ Upload a GIF or picture");
      const link = h("input", { class: "field", placeholder: "Paste a Giphy, Tenor or Imgur link", "aria-label": "GIF link" });
      const addLink = async () => {
        if (!link.value.trim()) return;
        try { const r = await api("POST", "/api/media/link", { link: link.value }); link.value = ""; addMedia(r.src); } catch (x) { toast(x.message); }
      };
      link.addEventListener("keydown", (e) => { if (e.key === "Enter") addLink(); });
      const results = h("div", { class: "sed-grid" });
      const q = h("input", { class: "field", placeholder: "Search free photos (Wikimedia Commons)", "aria-label": "Photo search" });
      const search = async () => {
        if (q.value.trim().length < 2) return;
        results.replaceChildren(h("span", { class: "dim" }, "Searching…"));
        try {
          const r = await api("GET", "/api/photos?q=" + encodeURIComponent(q.value.trim()));
          results.replaceChildren(...(r.photos.length ? r.photos.map((p) => h("button", { type: "button", title: p.credit, onclick: () => addMedia(p.src, { credit: p.credit, alt: q.value.trim() }) },
            h("img", { src: p.src, alt: "", loading: "lazy" }))) : [h("span", { class: "dim" }, "No photos found. Try other words.")]));
        } catch { results.replaceChildren(h("span", { class: "dim" }, "Photo search isn't available right now.")); }
      };
      q.addEventListener("keydown", (e) => { if (e.key === "Enter") search(); });
      return h("div", { class: "sed-stack" }, up, file,
        h("div", { class: "row", style: "gap:8px" }, link, h("button", { class: "tog", type: "button", onclick: addLink }, "Add")),
        h("p", { class: "dim", style: "margin:0;font-size:13px" }, "Find a GIF on giphy.com or tenor.com, copy its link, and paste it here."),
        h("div", { class: "sed-sub" }, "Free photos"),
        h("div", { class: "row", style: "gap:8px" }, q, h("button", { class: "tog", type: "button", onclick: search }, "Search")), results,
        h("div", { class: "sed-sub" }, "Stickers"),
        h("div", { class: "sed-grid stickers" }, ...STICKERS.map((s) => h("button", { type: "button", title: s.split("/")[1].replace(/-/g, " "), onclick: () => addMedia(`/art/${s}.png`) },
          h("img", { src: `/art/${s}.png`, alt: s.split("/")[1].replace(/-/g, " ") })))));
    }
    function designTab(sl) {
      const themes = Object.entries(ST.THEMES).map(([k, l]) => h("button", { type: "button", class: "sed-theme" + (d.theme === k ? " on" : ""), onclick: () => change(() => { d.theme = k; }) },
        h("div", { class: "mini" }, ST.slide({ layout: "title", kicker: "Theme", headline: l, body: [] }, k, { noArt: true })), l));
      const bg = sl.bg || {};
      return h("div", { class: "sed-stack" },
        h("div", { class: "sed-sub" }, "Theme (whole deck)"), h("div", { class: "sed-themes" }, ...themes),
        h("div", { class: "sed-sub" }, "This slide"),
        field("Background color", h("div", { class: "row", style: "gap:8px" },
          h("input", { type: "color", value: bg.color || "#3b1c38", onpointerdown: snap, oninput: (e) => { sl.bg = { ...(sl.bg || {}), color: e.target.value }; refreshCanvas(); } }),
          bg.color ? h("button", { class: "tog", type: "button", onclick: () => change(() => { delete sl.bg.color; if (!Object.keys(sl.bg).length) delete sl.bg; }) }, "Use theme color") : null)),
        bg.image ? h("div", { class: "sed-stack" },
          field("Darken background picture", h("input", { type: "range", min: 0, max: 0.8, step: 0.05, value: bg.dim == null ? 0.35 : bg.dim, onpointerdown: snap, oninput: (e) => { sl.bg.dim = Number(e.target.value); refreshCanvas(); } })),
          h("button", { class: "tog", type: "button", onclick: () => change(() => { delete sl.bg.image; delete sl.bg.dim; if (!Object.keys(sl.bg).length) delete sl.bg; }) }, "Remove background picture"))
          : h("p", { class: "dim", style: "margin:0;font-size:13px" }, "To use a picture as the background, add it, select it, then choose Use as background."),
        field("Transition into this slide", h("select", { class: "field", onchange: (e) => change(() => { if (e.target.value === "none") delete sl.transition; else sl.transition = e.target.value; }) },
          ...Object.entries(TRANSITIONS).map(([k, l]) => h("option", { value: k, selected: (sl.transition || "none") === k }, l)))),
        sl.credit ? field("Photo credit (shown small on the slide)", textInput(sl.credit, 160, (v) => { sl.credit = v; })) : null);
    }
    function notesTab(sl) {
      return h("div", { class: "sed-stack" },
        field("Speaker note (only the presenter's phone shows this)", textInput(sl.note, 300, (v) => { sl.note = v; }, true)),
        sl.sources && sl.sources.length ? h("div", { class: "sed-stack" }, h("div", { class: "sed-sub" }, "Sources for this slide"),
          ...sl.sources.map((s) => h("div", { class: "sed-source" }, h("span", { class: "chip", style: `background:${(GRADE[s.grade] || GRADE.likely)[1]}` }, (GRADE[s.grade] || GRADE.likely)[0]),
            h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.title)))) : null,
        d.ai && d.ai.checks && d.ai.checks.length ? h("div", { class: "sed-stack" }, h("div", { class: "sed-sub" }, "AI checks"), ...d.ai.checks.map((c) => h("div", { class: "dim", style: "font-size:14px" }, c))) : null);
    }

    // ---------- present preview ----------
    function present() {
      let i = cur;
      const box = h("div", { class: "sed-present", tabindex: "0" });
      const paint = () => {
        box.replaceChildren(h("div", { class: "sed-present-slide" }, ST.slide(d.slides[i], d.theme, { animate: true })),
          h("div", { class: "sed-present-bar" }, h("span", {}, `${i + 1} / ${d.slides.length}`), h("span", { class: "dim" }, d.slides[i].note || ""), h("span", { class: "dim" }, "← → to move · Esc to exit")));
        const s = box.querySelector(".sed-present-slide");
        s.style.fontSize = Math.min(innerWidth * 0.9 / 1100 * 27, innerHeight * 0.78 / 619 * 27) + "px";
      };
      const key = (e) => {
        if (e.key === "Escape") { e.stopPropagation(); box.remove(); document.removeEventListener("keydown", key, true); }
        else if (e.key === "ArrowRight" || e.key === " ") { i = Math.min(d.slides.length - 1, i + 1); paint(); }
        else if (e.key === "ArrowLeft") { i = Math.max(0, i - 1); paint(); }
      };
      box.addEventListener("click", () => { i = (i + 1) % d.slides.length; paint(); });
      document.addEventListener("keydown", key, true);
      root.append(box); paint(); box.focus();
    }

    function doUndo() { if (!undo.length) return; redo.push(JSON.stringify(d)); d = JSON.parse(undo.pop()); sel = null; draw(); }
    function doRedo() { if (!redo.length) return; undo.push(JSON.stringify(d)); d = JSON.parse(redo.pop()); sel = null; draw(); }
    function onKey(e) {
      if (!d || document.querySelector(".sed-present, .sai")) return;
      const typing = e.target.matches("input, textarea, select");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); return; }
      if (typing || !sel) return;
      const it = itemOf(sel);
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); change(() => { (sel.kind === "media" ? slideNow().media : slideNow().texts).splice(sel.i, 1); sel = null; tab = "media"; }); }
      const step = e.shiftKey ? 5 : 1;
      const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (mv) { e.preventDefault(); change(() => { it.x = Math.max(-20, Math.min(100, it.x + mv[0])); it.y = Math.max(-20, Math.min(100, it.y + mv[1])); }); }
    }
    document.addEventListener("keydown", onKey);
    addEventListener("resize", () => { fitCanvas(); placeHandle(); });
    draw();
  }
  return { open, starter, LAYOUTS };
})();

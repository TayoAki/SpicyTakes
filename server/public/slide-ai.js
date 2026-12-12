// "Make it with AI": a staged deck builder in the pattern of f/family-migration-story.
// 0 Questions -> 1 Research (sources + confidence grades, you choose what to keep) -> 2 Outline (you edit and approve)
// -> 3 Slides + automatic checks -> open in the editor. Each stage is saved in this browser, so a closed window picks up
// where it left off.  SlideAI.open({ take, onDone(deck) })
const SlideAI = (() => {
  const { h, api, toast } = ST;
  const GRADE = { documented: ["Documented", "var(--agree)", "A reliable source says it plainly"], likely: ["Likely", "var(--gold)", "Sources point strongly to it"],
    "your-story": ["Your story", "var(--violet)", "Your own experience"], guess: ["Guess", "var(--disagree)", "Reasonable, but no source"] };
  const STEPS = ["Questions", "Research", "Outline", "Slides"];
  const LAYOUTS = { title: "Title", statement: "Big statement", points: "Three points", story: "Story", objection: "They say / I say", ask: "The ask", image: "Big picture" };
  const keyFor = (take) => "st-aideck-" + take.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60);

  function open({ take, onDone }) {
    const KEY = keyFor(take);
    let st = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } })()
      || { step: 0, intake: { reason: "", story: "", tone: "funny", audience: "friends at a party", slides: 6, seconds: 90 }, findings: null, outline: null, result: null, theme: "spicy" };
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
    const root = h("div", { class: "sai", role: "dialog", "aria-modal": "true", "aria-label": "Make slides with AI" });
    document.body.append(root);
    const close = () => root.remove();
    const body = () => ({ take, ...st.intake });

    function frame(content, foot) {
      root.replaceChildren(h("div", { class: "sai-card" },
        h("div", { class: "sai-head" }, h("div", {}, h("div", { class: "kicker" }, "✨ AI deck"), h("div", { class: "bold" }, `“${take}”`)),
          h("button", { class: "x", type: "button", "aria-label": "Close", onclick: close }, "×")),
        h("ol", { class: "sai-steps" }, ...STEPS.map((s, i) => h("li", { class: i === st.step ? "on" : i < st.step ? "done" : "" }, s))),
        h("div", { class: "sai-body" }, content), foot ? h("div", { class: "sai-foot" }, ...foot) : null));
    }
    function busy(text) { frame(h("div", { class: "sai-busy" }, h("div", { class: "spin" }), h("p", {}, text))); }
    async function call(path, payload, msg) {
      busy(msg);
      try { return await api("POST", path, payload); }
      catch (x) {
        const signIn = /sign in/i.test(x.message);
        frame(h("div", { class: "sai-stack" }, h("p", { class: "err" }, x.message),
          signIn ? h("a", { class: "btn primary", href: "/login?next=" + encodeURIComponent(location.pathname + location.search + location.hash) }, "Sign in (free)") : null),
          [h("button", { class: "btn ghost", type: "button", onclick: draw }, "Back")]);
        return null;
      }
    }

    function draw() {
      save();
      [questions, research, outline, done][st.step]();
    }

    // 0 · questions (like the original's intake: the family stories nobody has written down)
    function questions() {
      const i = st.intake;
      const ta = (k, label, ph, max) => { const el = h("textarea", { class: "field", maxlength: max, placeholder: ph }); el.value = i[k] || ""; el.oninput = () => { i[k] = el.value; save(); };
        return h("label", { class: "sed-field" }, h("span", {}, label), el); };
      const pick = (k, opts) => h("div", { class: "row", style: "gap:8px;flex-wrap:wrap" }, ...opts.map(([v, l]) => h("button", { class: "tog", type: "button", "aria-pressed": String(i[k] === v),
        onclick: () => { i[k] = v; draw(); } }, l)));
      frame(h("div", { class: "sai-stack" },
        h("p", { class: "muted", style: "margin:0" }, "Three quick answers. The AI uses them, plus facts it finds on the web, to build your deck. You approve the research and the outline before any slides are written."),
        ta("reason", "Why do you believe this? (your best reason)", "Mornings are quiet. Nobody needs anything from me yet.", 200),
        ta("story", "A story or moment from your life that proves it (optional)", "The one week I got up at 6 I finished a whole book.", 400),
        h("div", { class: "sed-field" }, h("span", {}, "Tone"), pick("tone", [["funny", "😂 Funny"], ["serious", "🧐 Serious"], ["unhinged", "🤪 Unhinged"]])),
        h("label", { class: "sed-field" }, h("span", {}, "Who's watching?"), (() => { const el = h("input", { class: "field", maxlength: 60, value: i.audience }); el.oninput = () => { i.audience = el.value; save(); }; return el; })()),
        h("div", { class: "sed-field" }, h("span", {}, "How long is the pitch?"), pick("seconds", [[60, "1 min"], [90, "1½ min"], [120, "2 min"], [180, "3 min"]])),
        h("div", { class: "sed-field" }, h("span", {}, "Slides"), pick("slides", [[5, "5"], [6, "6"], [7, "7"], [8, "8"]]))),
        [h("button", { class: "btn primary", type: "button", onclick: async () => {
          const r = await call("/api/aideck/research", body(), "Researching your take on the web… (about 20 seconds)");
          if (!r) return;
          st.findings = r.findings; st.step = 1; st.outline = null; st.result = null; draw();
        } }, "Research it →")]);
    }

    // 1 · research: every finding shows its grade and source; the person decides what goes in
    function research() {
      const list = st.findings || [];
      frame(h("div", { class: "sai-stack" },
        h("p", { class: "muted", style: "margin:0" }, "Here's what the AI found. Each finding has a grade, and the slides will be worded to match: facts said plainly, likely things hedged, your story told as yours, guesses as guesses. Untick anything you don't want."),
        h("div", { class: "sai-legend" }, ...Object.values(GRADE).map(([l, c, t]) => h("span", { title: t }, h("i", { style: `background:${c}` }), l))),
        ...list.map((f) => h("label", { class: "sai-finding" + (f.use === false ? " off" : "") },
          h("input", { type: "checkbox", checked: f.use !== false, onchange: (e) => { f.use = e.target.checked; draw(); } }),
          h("div", {}, h("div", {}, f.claim),
            h("div", { class: "sai-meta" }, h("span", { class: "chip", style: `background:${(GRADE[f.grade] || GRADE.guess)[1]}` }, (GRADE[f.grade] || GRADE.guess)[0]),
              f.source ? h("a", { href: f.source.url, target: "_blank", rel: "noopener" }, f.source.title) : h("span", { class: "dim" }, f.grade === "your-story" ? "from your answers" : "no source"))))),
        list.length ? null : h("p", { class: "dim" }, "No findings came back. Go back and try again.")),
        [h("button", { class: "btn ghost", type: "button", onclick: () => { st.step = 0; draw(); } }, "← Questions"),
          h("button", { class: "btn ghost", type: "button", onclick: async () => { const r = await call("/api/aideck/research", body(), "Researching again…"); if (r) { st.findings = r.findings; draw(); } } }, "Research again"),
          h("button", { class: "btn primary", type: "button", disabled: !list.some((f) => f.use !== false), onclick: async () => {
            const r = await call("/api/aideck/outline", { ...body(), findings: list }, "Planning your slides…");
            if (!r) return;
            st.outline = r.outline; st.step = 2; draw();
          } }, "Plan the slides →")]);
    }

    // 2 · outline: the draft the person reviews before anything is written (the original shows the story draft before narration)
    function outline() {
      const o = st.outline || [];
      const used = (st.findings || []).filter((f) => f.use !== false);
      const row = (it, i) => h("div", { class: "sai-out" },
        h("span", { class: "n" }, i + 1),
        h("div", { class: "sai-out-main" },
          h("div", { class: "row", style: "gap:8px" },
            h("select", { class: "field", onchange: (e) => { it.layout = e.target.value; save(); } }, ...Object.entries(LAYOUTS).map(([k, l]) => h("option", { value: k, selected: k === it.layout }, l))),
            (() => { const el = h("input", { class: "field", maxlength: 80, value: it.title, "aria-label": "Slide title" }); el.oninput = () => { it.title = el.value; save(); }; return el; })()),
          (() => { const el = h("input", { class: "field", maxlength: 160, value: it.purpose, placeholder: "What this slide should do", "aria-label": "What this slide does" }); el.oninput = () => { it.purpose = el.value; save(); }; return el; })(),
          it.uses && it.uses.length ? h("div", { class: "dim", style: "font-size:13px" }, "Uses: " + it.uses.map((id) => (used.find((f) => f.id === id) || {}).claim).filter(Boolean).map((c) => c.slice(0, 50) + "…").join(" · ")) : null),
        h("div", { class: "sai-out-ops" },
          h("button", { type: "button", title: "Up", disabled: i === 0, onclick: () => { [o[i - 1], o[i]] = [o[i], o[i - 1]]; draw(); } }, "↑"),
          h("button", { type: "button", title: "Down", disabled: i === o.length - 1, onclick: () => { [o[i + 1], o[i]] = [o[i], o[i + 1]]; draw(); } }, "↓"),
          h("button", { type: "button", title: "Remove", disabled: o.length <= 3, onclick: () => { o.splice(i, 1); draw(); } }, "🗑")));
      frame(h("div", { class: "sai-stack" },
        h("p", { class: "muted", style: "margin:0" }, "Your slide plan. Rename, reorder or remove slides, then the AI writes them."),
        ...o.map(row),
        o.length < 8 ? h("button", { class: "tog", type: "button", onclick: () => { o.splice(o.length - 1, 0, { layout: "statement", title: "New slide", purpose: "", uses: [], photo: "" }); draw(); } }, "+ Add a slide") : null,
        h("div", { class: "sed-field" }, h("span", {}, "Theme"), h("div", { class: "row", style: "gap:8px;flex-wrap:wrap" },
          ...Object.entries(ST.THEMES).map(([k, l]) => h("button", { class: "tog", type: "button", "aria-pressed": String(st.theme === k), onclick: () => { st.theme = k; draw(); } }, l))))),
        [h("button", { class: "btn ghost", type: "button", onclick: () => { st.step = 1; draw(); } }, "← Research"),
          h("button", { class: "btn primary", type: "button", onclick: async () => {
            const r = await call("/api/aideck/slides", { ...body(), findings: st.findings, outline: o, theme: st.theme }, "Writing your slides and finding free photos…");
            if (!r) return;
            st.result = r; st.step = 3; draw();
          } }, "Write my slides →")]);
    }

    // 3 · slides + checks
    function done() {
      const r = st.result;
      frame(h("div", { class: "sai-stack" },
        h("div", { class: "sai-checks" }, ...r.checks.map((c) => h("div", { class: c.ok ? "ok" : "warn" }, c.ok ? "✓ " : "! ", c.text))),
        h("div", { class: "sai-thumbs" }, ...r.deck.slides.map((s) => h("div", { class: "mini" }, ST.slide(s, r.deck.theme, { noFoot: true }))))),
        [h("button", { class: "btn ghost", type: "button", onclick: () => { st.step = 2; draw(); } }, "← Outline"),
          h("button", { class: "btn primary", type: "button", onclick: () => { const deck = r.deck; localStorage.removeItem(KEY); close(); onDone(deck); toast("Slides ready. Make any changes, then press Done."); } }, "Open in the editor →")]);
    }

    draw();
  }
  return { open };
})();

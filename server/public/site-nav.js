// Website header: brand, links, and sign-in state. Exposes SITE.me (Promise of {user, accounts}).
const SITE = (() => {
  const { h } = ST;
  const me = fetch("/api/me").then((r) => r.json()).catch(() => ({ user: null, accounts: false }));
  function logout() {
    const f = h("form", { method: "post", action: "/logout" });
    document.body.append(f);
    f.submit();
  }
  function mount() {
    const links = h("div", { class: "links" },
      h("a", { href: "/play", class: "keep" }, "Join a game"),
      h("a", { href: "/host" }, "Host now"),
      h("a", { href: "/create" }, "Make a deck"),
      h("a", { href: "/rules" }, "How to play"));
    const nav = h("nav", { class: "site-nav", "aria-label": "Main" },
      h("div", { class: "in" }, h("a", { class: "brand", href: "/" }, h("img", { src: "/img/brand.png", alt: "Spicy Takes home" })), links));
    document.body.prepend(nav);
    if (!document.querySelector(".site-foot")) document.body.append(h("footer", { class: "site-foot", style: "text-align:center;padding:28px 16px 36px;font-size:14px;opacity:.75" },
      ...[["/rules", "How to play"], ["/support", "Support"], ["/privacy", "Privacy"], ["/terms", "Terms"]].flatMap(([u, t], i) => [i ? " · " : "", h("a", { href: u, style: "color:inherit" }, t)]),
      h("div", { style: "margin-top:6px" }, "© 2026 UGCMediakits")));
    me.then(({ user, accounts }) => {
      if (user) {
        const name = user.firstName || (user.email || "").split("@")[0];
        links.append(
          h("a", { href: "/dashboard", class: "keep" }, "Dashboard"),
          h("span", { class: "me" }, user.picture ? h("img", { src: user.picture, alt: "" }) : h("span", { class: "ini" }, (name[0] || "?").toUpperCase()), name),
          h("button", { type: "button", onclick: logout }, "Sign out"));
      } else if (accounts) {
        links.append(h("a", { href: "/login?next=" + encodeURIComponent(location.pathname + location.search), class: "keep" }, "Sign in"),
          h("a", { href: "/login?signup=1", class: "cta" }, "Create account"));
      }
    });
  }
  const when = (ms, opts) => new Date(ms).toLocaleString([], opts || { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const ago = (ms) => {
    const s = (Date.now() - ms) / 1000;
    if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return when(ms, { month: "short", day: "numeric" });
  };
  return { me, mount, logout, when, ago };
})();

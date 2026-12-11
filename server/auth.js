// Host accounts with Better Auth: email + password, stored in our own database. No outside service or API keys.
//   Postgres (DATABASE_URL) in production; a local SQLite file (node:sqlite) otherwise.
//   Session signing secret: BETTER_AUTH_SECRET, else the existing WORKOS_COOKIE_PASSWORD, else a random one per run (local only).
// Interface used by the rest of the server: currentUser(req,res) -> {id,email,firstName,lastName,picture} | null,
// requireUser(kind), mount(app) (before body parsers), routes(app, publicUrl), init(), configured.
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");

const ON_RAILWAY = !!process.env.RAILWAY_ENVIRONMENT_NAME || !!process.env.RAILWAY_ENVIRONMENT;
const PROD = ON_RAILWAY || process.env.NODE_ENV === "production";
const SECRET = process.env.BETTER_AUTH_SECRET || process.env.WORKOS_COOKIE_PASSWORD || (PROD ? "" : crypto.randomBytes(32).toString("hex"));

const ORIGINS = [
  process.env.PUBLIC_URL, process.env.RAILWAY_PUBLIC_DOMAIN && `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`,
  "https://www.playspicytakes.com", "https://playspicytakes.com", "https://spicy-takes-server-production.up.railway.app",
  ...(process.env.AUTH_TRUSTED_ORIGINS || "").split(","),
].filter(Boolean).map((s) => s.trim().replace(/\/$/, ""));

function database() {
  if (process.env.DATABASE_URL) {
    const { Pool } = require("pg");
    const url = process.env.DATABASE_URL; // same SSL rule as store.js
    const ssl = /railway\.internal|sslmode=disable|@localhost|@127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false };
    return new Pool({ connectionString: url, max: 4, ssl });
  }
  const { DatabaseSync } = require("node:sqlite");
  const file = process.env.AUTH_DB_FILE || path.join(process.env.STORE_FILE ? path.dirname(process.env.STORE_FILE) : path.join(__dirname, ".data"), "auth.sqlite");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  return new DatabaseSync(file);
}

function safeNext(n) {
  n = String(n || "");
  return n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") ? n : "/dashboard";
}

function shape(u) {
  const [firstName, ...rest] = String(u.name || "").trim().split(/\s+/);
  return { id: u.id, email: u.email, firstName: firstName || "", lastName: rest.join(" "), picture: u.image || null };
}

function createAuth(store) {
  const configured = !!SECRET;
  if (!configured) console.warn("[auth] no BETTER_AUTH_SECRET: host accounts are off");
  const { betterAuth } = require("better-auth");
  const { toNodeHandler, fromNodeHeaders } = require("better-auth/node");
  const options = {
    appName: "Spicy Takes",
    secret: SECRET || "x".repeat(32),
    database: database(),
    basePath: "/api/auth",
    // Several addresses reach this server (www, bare domain, Railway's own); allow each by host.
    baseURL: {
      allowedHosts: [...ORIGINS.map((o) => new URL(o).host), ...(PROD ? [] : ["localhost:*", "127.0.0.1:*"])],
      fallback: ORIGINS[0],
      protocol: PROD ? "https" : "http",
    },
    trustedOrigins: (req) => {
      const own = [];
      try { if (req && !PROD) own.push(new URL(req.url).origin); } catch {}
      return [...ORIGINS, ...own];
    },
    emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128, autoSignIn: true },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    user: { modelName: "auth_user" },
    account: { modelName: "auth_account" },
    verification: { modelName: "auth_verification" },
    rateLimit: { enabled: PROD, window: 60, max: 30, customRules: { "/sign-in/email": { window: 60, max: 8 }, "/sign-up/email": { window: 60, max: 5 } } },
    advanced: {
      useSecureCookies: PROD,
      cookiePrefix: "spicy",
      ipAddress: { ipAddressHeaders: ON_RAILWAY ? ["x-real-ip"] : ["x-forwarded-for"] },
    },
    telemetry: { enabled: false },
  };
  options.session.modelName = "auth_session";
  const ba = betterAuth(options);
  const handler = toNodeHandler(ba);
  const seen = new Set();

  async function init() {
    const { getMigrations } = require("better-auth/db/migration");
    const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(ba.options);
    if (toBeCreated.length || toBeAdded.length) {
      await runMigrations();
      console.log(`[auth] tables ready (${toBeCreated.map((t) => t.table).join(", ") || "columns added"})`);
    }
  }

  async function currentUser(req, res) {
    if (req._user !== undefined) return req._user;
    req._user = null;
    if (!configured) return null;
    try {
      const s = await ba.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (s && s.user) {
        req._user = shape(s.user);
        if (!seen.has(req._user.id)) { await store.upsertUser(req._user); seen.add(req._user.id); }
      }
    } catch (e) {
      console.warn("[auth] session check failed:", e.message);
    }
    return req._user;
  }

  function requireUser(kind = "api") {
    return async (req, res, next) => {
      const u = await currentUser(req, res);
      if (u) { req.user = u; return next(); }
      if (kind === "page") return res.redirect("/login?next=" + encodeURIComponent(req.originalUrl));
      res.status(401).json({ error: "Sign in to do that.", signIn: true });
    };
  }

  // Better Auth reads the raw request body, so this goes before express.json().
  function mount(app) {
    app.all("/api/auth/*", (req, res) => handler(req, res));
  }

  function routes(app, publicUrl) {
    app.get(["/login", "/signup"], (req, res) => {
      if (!configured) return res.status(503).type("html").send(notReadyPage());
      res.type("html").send(loginPage(safeNext(req.query.next), req.path === "/signup" || !!req.query.signup));
    });
    // Old WorkOS callback address: send people to the sign-in page.
    app.get("/callback", (req, res) => res.redirect("/login"));

    // POST only, from this site's own pages (blocks cross-site logout).
    app.post("/logout", async (req, res) => {
      const origin = req.get("origin");
      if (origin && origin !== publicUrl(req) && !ORIGINS.includes(origin)) return res.status(403).send("Bad origin");
      try {
        const r = await ba.api.signOut({ headers: fromNodeHeaders(req.headers), asResponse: true });
        const cookies = typeof r.headers.getSetCookie === "function" ? r.headers.getSetCookie() : [r.headers.get("set-cookie")].filter(Boolean);
        if (cookies.length) res.append("Set-Cookie", cookies);
      } catch {}
      res.redirect(303, "/");
    });

    app.get("/api/me", async (req, res) => {
      const u = await currentUser(req, res);
      res.json({ user: u, accounts: configured });
    });
  }

  return { currentUser, requireUser, routes, mount, init, configured, provider: configured ? "email + password" : "off" };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function shell(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Spicy Takes</title><link rel="icon" href="/favicon.ico"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/site.css">
<style>
  .auth { max-width: 460px; margin: 0 auto; }
  .auth h1 { font-size: 40px; margin: 6px 0 4px; }
  .auth form { display: grid; gap: 14px; margin-top: 18px; }
  .auth label span { display: block; font-family: PopB, sans-serif; font-size: 15px; margin-bottom: 6px; color: var(--muted); }
  .auth input { width: 100%; box-sizing: border-box; }
  .auth .err { color: var(--disagree); min-height: 22px; font-size: 15px; }
  .auth .switch { margin-top: 16px; color: var(--muted); }
  .auth .switch a { color: var(--gold); }
  .auth .fine { font-size: 13px; color: var(--dim); margin-top: 14px; }
</style></head>
<body class="site"><script src="/common.js"></script><script src="/site-nav.js"></script><script>SITE.mount()</script>
<main class="site-narrow">${body}</main></body></html>`;
}
function loginPage(next, signup) {
  return shell(signup ? "Create account" : "Sign in", `<div class="card auth">
<div class="kicker">${signup ? "Free host account" : "Welcome back"}</div>
<h1 id="h">${signup ? "Create your account" : "Sign in"}</h1>
<p class="muted" id="sub">${signup ? "Save decks, schedule game nights and keep every recap." : "Hosts sign in to save decks and schedule games. Players never need an account."}</p>
<form id="f" novalidate>
  <label id="nameRow" ${signup ? "" : "hidden"}><span>Your name</span><input class="field" name="name" autocomplete="name" maxlength="40"></label>
  <label><span>Email</span><input class="field" name="email" type="email" autocomplete="email" required></label>
  <label><span>Password</span><input class="field" name="password" type="password" minlength="8" autocomplete="${signup ? "new-password" : "current-password"}" required></label>
  <div class="err" id="err" role="alert"></div>
  <button class="btn primary block" id="go" type="submit">${signup ? "Create account" : "Sign in"}</button>
</form>
<div class="switch" id="sw"></div>
<p class="fine">There's no password reset yet, so keep your password somewhere safe.</p>
</div>
<script>
const NEXT = ${JSON.stringify(next)};
let signup = ${signup ? "true" : "false"};
const f = document.getElementById("f"), err = document.getElementById("err"), go = document.getElementById("go");
function paint() {
  document.getElementById("h").textContent = signup ? "Create your account" : "Sign in";
  document.title = (signup ? "Create account" : "Sign in") + " · Spicy Takes";
  document.getElementById("nameRow").hidden = !signup;
  f.password.autocomplete = signup ? "new-password" : "current-password";
  go.textContent = signup ? "Create account" : "Sign in";
  const sw = document.getElementById("sw"); sw.textContent = signup ? "Already have an account? " : "New here? ";
  const a = document.createElement("a"); a.href = "#"; a.textContent = signup ? "Sign in" : "Create an account";
  a.onclick = (e) => { e.preventDefault(); signup = !signup; err.textContent = ""; paint(); }; sw.append(a);
}
paint();
f.onsubmit = async (e) => {
  e.preventDefault(); err.textContent = "";
  const email = f.email.value.trim(), password = f.password.value, name = f.name.value.trim();
  if (!/^\\S+@\\S+\\.\\S+$/.test(email)) return (err.textContent = "Enter a valid email address.");
  if (password.length < 8) return (err.textContent = "Passwords need at least 8 characters.");
  if (signup && !name) return (err.textContent = "Add your name so players know who's hosting.");
  go.disabled = true; go.textContent = signup ? "Creating…" : "Signing in…";
  try {
    const r = await fetch(signup ? "/api/auth/sign-up/email" : "/api/auth/sign-in/email", {
      method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin",
      body: JSON.stringify(signup ? { name, email, password } : { email, password, rememberMe: true }) });
    if (r.ok) return location.assign(NEXT);
    const j = await r.json().catch(() => ({}));
    const code = j.code || "";
    err.textContent = code === "USER_ALREADY_EXISTS" || code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" ? "There's already an account with that email. Sign in instead."
      : code === "INVALID_EMAIL_OR_PASSWORD" ? "That email and password don't match."
      : r.status === 429 ? "Too many tries. Wait a minute and try again."
      : (j.message || "Something went wrong. Try again.");
  } catch { err.textContent = "Couldn't reach the server. Check your connection."; }
  go.disabled = false; paint();
};
</script>`);
}
function notReadyPage() {
  return shell("Sign in", `<div class="card"><h1>Accounts are almost ready</h1><p class="muted">Host sign-in hasn't been switched on for this server yet.
You can still <a href="/host">host a game</a> or <a href="/create">make a deck</a> without an account.</p></div>`);
}

module.exports = { createAuth, safeNext };

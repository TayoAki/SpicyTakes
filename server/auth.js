// Host accounts via WorkOS AuthKit (hosted sign-up / sign-in pages).
// Env: WORKOS_API_KEY, WORKOS_CLIENT_ID, WORKOS_COOKIE_PASSWORD (32+ chars).
// Local testing without WorkOS: DEV_AUTH=1 (refused when NODE_ENV=production).
const crypto = require("crypto");

const COOKIE = "wos-session";
const DEV_COOKIE = "st-dev-user";
const API_KEY = process.env.WORKOS_API_KEY;
const CLIENT_ID = process.env.WORKOS_CLIENT_ID;
const COOKIE_PASSWORD = process.env.WORKOS_COOKIE_PASSWORD || "";
const PROD = process.env.NODE_ENV === "production";
const configured = !!(API_KEY && CLIENT_ID && COOKIE_PASSWORD.length >= 32);
const devMode = !configured && process.env.DEV_AUTH === "1" && !PROD;
const DEV_SECRET = crypto.randomBytes(32);

let workos = null;
if (configured) {
  const { WorkOS } = require("@workos-inc/node");
  workos = new WorkOS(API_KEY, { clientId: CLIENT_ID });
}
if (!configured && (API_KEY || CLIENT_ID)) console.warn("[auth] WorkOS is partly configured: set WORKOS_API_KEY, WORKOS_CLIENT_ID and a 32+ character WORKOS_COOKIE_PASSWORD");

function cookieOpts(req) {
  const secure = PROD || (req.headers["x-forwarded-proto"] || req.protocol) === "https";
  return { path: "/", httpOnly: true, secure, sameSite: "lax", maxAge: 1000 * 60 * 60 * 24 * 30 };
}

// Only allow redirects back to a path on this site.
function safeNext(n) {
  n = String(n || "");
  return n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") ? n : "/dashboard";
}

function shape(u) {
  return { id: u.id, email: u.email, firstName: u.firstName || "", lastName: u.lastName || "", picture: u.profilePictureUrl || u.picture || null };
}

function signDev(id) { return id + "." + crypto.createHmac("sha256", DEV_SECRET).update(id).digest("hex").slice(0, 32); }
function readDev(v) {
  const [id, sig] = String(v || "").split(".");
  return id && sig && signDev(id) === `${id}.${sig}` ? id : null;
}

function createAuth(store) {
  // Returns the signed-in user (and refreshes an expired access token) or null. Cached per request.
  async function currentUser(req, res) {
    if (req._user !== undefined) return req._user;
    req._user = null;
    if (devMode) {
      const id = readDev(req.cookies && req.cookies[DEV_COOKIE]);
      if (id) req._user = await store.getUser(id);
      return req._user;
    }
    if (!configured) return null;
    const sealed = req.cookies && req.cookies[COOKIE];
    if (!sealed) return null;
    try {
      const session = workos.userManagement.loadSealedSession({ sessionData: sealed, cookiePassword: COOKIE_PASSWORD });
      const a = await session.authenticate();
      if (a.authenticated) { req._user = shape(a.user); return req._user; }
      const r = await session.refresh();
      if (r.authenticated && r.sealedSession) {
        res.cookie(COOKIE, r.sealedSession, cookieOpts(req));
        req._user = shape(r.user);
        return req._user;
      }
    } catch (e) {
      console.warn("[auth] session check failed:", e.message);
    }
    res.clearCookie(COOKIE, { path: "/" });
    return null;
  }

  // Middleware: JSON 401 for APIs, redirect to sign-in for pages.
  function requireUser(kind = "api") {
    return async (req, res, next) => {
      const u = await currentUser(req, res);
      if (u) { req.user = u; return next(); }
      if (kind === "page") return res.redirect("/login?next=" + encodeURIComponent(req.originalUrl));
      res.status(401).json({ error: "Sign in to do that.", signIn: true });
    };
  }

  function routes(app, publicUrl) {
    app.get("/login", async (req, res) => {
      const next = safeNext(req.query.next);
      if (devMode) return res.type("html").send(devLoginPage(next));
      if (!configured) return res.status(503).type("html").send(notReadyPage());
      const url = workos.userManagement.getAuthorizationUrl({
        provider: "authkit",
        redirectUri: `${publicUrl(req)}/callback`,
        clientId: CLIENT_ID,
        state: Buffer.from(next).toString("base64url"),
        ...(req.query.signup ? { screenHint: "sign-up" } : {}),
      });
      res.redirect(url);
    });

    app.get("/callback", async (req, res) => {
      if (!configured) return res.redirect("/");
      const code = String(req.query.code || "");
      if (!code) return res.redirect("/login");
      let next = "/dashboard";
      try { next = safeNext(Buffer.from(String(req.query.state || ""), "base64url").toString()); } catch {}
      try {
        const auth = await workos.userManagement.authenticateWithCode({
          clientId: CLIENT_ID, code,
          session: { sealSession: true, cookiePassword: COOKIE_PASSWORD },
        });
        await store.upsertUser(shape(auth.user));
        res.cookie(COOKIE, auth.sealedSession, cookieOpts(req));
        res.redirect(next);
      } catch (e) {
        console.warn("[auth] callback failed:", e.message);
        res.redirect("/login");
      }
    });

    // POST only, and only from this site's own pages (blocks cross-site logout).
    app.post("/logout", async (req, res) => {
      const origin = req.get("origin");
      if (origin && origin !== publicUrl(req)) return res.status(403).send("Bad origin");
      let to = "/";
      if (devMode) res.clearCookie(DEV_COOKIE, { path: "/" });
      if (configured && req.cookies[COOKIE]) {
        try {
          const session = workos.userManagement.loadSealedSession({ sessionData: req.cookies[COOKIE], cookiePassword: COOKIE_PASSWORD });
          to = await session.getLogoutUrl({ returnTo: publicUrl(req) + "/" });
        } catch {}
      }
      res.clearCookie(COOKIE, { path: "/" });
      res.redirect(303, to);
    });

    if (devMode) {
      app.post("/dev-login", async (req, res) => {
        const name = String(req.body.name || "Dev Host").slice(0, 30);
        const id = "dev_" + crypto.createHash("sha1").update(name.toLowerCase()).digest("hex").slice(0, 12);
        await store.upsertUser({ id, email: `${id}@example.test`, firstName: name, lastName: "", picture: null });
        res.cookie(DEV_COOKIE, signDev(id), cookieOpts(req));
        res.redirect(303, safeNext(req.body.next));
      });
    }

    app.get("/api/me", async (req, res) => {
      const u = await currentUser(req, res);
      res.json({ user: u, accounts: configured || devMode });
    });
  }

  return { currentUser, requireUser, routes, configured, devMode };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function shell(body) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in · Spicy Takes</title><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/site.css"></head>
<body class="site"><main class="site-narrow">${body}</main></body></html>`;
}
function devLoginPage(next) {
  return shell(`<div class="card"><h1>Dev sign-in</h1><p class="muted">WorkOS isn't configured, so this local-only form stands in for AuthKit.</p>
<form method="post" action="/dev-login"><input type="hidden" name="next" value="${esc(next)}">
<label class="field"><span>Your name</span><input name="name" value="Dev Host" maxlength="30"></label>
<button class="btn primary" type="submit">Sign in</button></form></div>`);
}
function notReadyPage() {
  return shell(`<div class="card"><h1>Accounts are almost ready</h1><p class="muted">Host sign-in hasn't been switched on for this server yet.
You can still <a href="/host">host a game</a> or <a href="/create">make a deck</a> without an account.</p></div>`);
}

module.exports = { createAuth, safeNext };

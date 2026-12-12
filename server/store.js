// Persistence for custom decks and global vote counts.
// Uses Postgres when DATABASE_URL is set (Railway), otherwise a JSON file (local dev / tests).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const CODE_CHARS = "BCDFGHJKLMNPQRSTVWXZ23456789";
function makeCode(n) {
  let s = "";
  for (let i = 0; i < n; i++) s += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
  return s;
}

class FileStore {
  constructor(file) {
    this.file = file;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
    for (const k of ["decks", "votes", "users", "schedules", "games"]) this.data[k] = this.data[k] || {};
    this.mediaDir = path.join(path.dirname(file), "media");
  }
  // ---------- uploaded pictures / GIFs for slides ----------
  async putMedia(m) {
    fs.mkdirSync(this.mediaDir, { recursive: true });
    const id = crypto.randomBytes(12).toString("base64url");
    fs.writeFileSync(path.join(this.mediaDir, id), m.data);
    fs.writeFileSync(path.join(this.mediaDir, id + ".json"), JSON.stringify({ mime: m.mime, size: m.data.length, ownerId: m.ownerId || null }));
    return id;
  }
  async getMedia(id) {
    const f = path.join(this.mediaDir, id);
    if (!/^[A-Za-z0-9_-]{8,40}$/.test(id) || !fs.existsSync(f)) return null;
    return { ...JSON.parse(fs.readFileSync(f + ".json", "utf8")), data: fs.readFileSync(f) };
  }
  async init() {}
  save() { fs.writeFileSync(this.file, JSON.stringify(this.data)); }
  async createDeck(deck) {
    let code;
    do code = makeCode(6); while (this.data.decks[code]);
    const editToken = crypto.randomBytes(16).toString("hex");
    this.data.decks[code] = { ...deck, ownerId: deck.ownerId || null, code, editToken, plays: 0, createdAt: Date.now(), updatedAt: Date.now() };
    this.save();
    return { code, editToken };
  }
  async getDeck(code) { return this.data.decks[code] || null; }
  async updateDeck(code, deck) {
    const d = this.data.decks[code];
    if (!d) return null;
    Object.assign(d, deck, { updatedAt: Date.now() });
    this.save();
    return d;
  }
  async countPlay(code) { const d = this.data.decks[code]; if (d) { d.plays++; this.save(); } }
  async deleteDeck(code) { delete this.data.decks[code]; this.save(); }
  async decksByOwner(ownerId) {
    return Object.values(this.data.decks).filter((d) => d.ownerId === ownerId).sort((a, b) => b.updatedAt - a.updatedAt);
  }
  // ---------- accounts ----------
  async upsertUser(u) {
    const old = this.data.users[u.id] || { createdAt: Date.now() };
    this.data.users[u.id] = { ...old, ...u, lastSeen: Date.now() };
    this.save();
    return this.data.users[u.id];
  }
  async getUser(id) { return this.data.users[id] || null; }
  // ---------- scheduled games ----------
  async createSchedule(sc) {
    let id;
    do id = makeCode(8); while (this.data.schedules[id]);
    this.data.schedules[id] = { ...sc, id, roomCode: null, hostToken: null, createdAt: Date.now(), updatedAt: Date.now() };
    this.save();
    return this.data.schedules[id];
  }
  async getSchedule(id) { return this.data.schedules[id] || null; }
  async updateSchedule(id, patch) {
    const sc = this.data.schedules[id];
    if (!sc) return null;
    Object.assign(sc, patch, { updatedAt: Date.now() });
    this.save();
    return sc;
  }
  async deleteSchedule(id) { delete this.data.schedules[id]; this.save(); }
  async schedulesByOwner(ownerId) {
    return Object.values(this.data.schedules).filter((x) => x.ownerId === ownerId).sort((a, b) => a.startsAt - b.startsAt);
  }
  // ---------- finished games + recap videos ----------
  async createGame(g) { this.data.games[g.id] = { ...g, playedAt: Date.now() }; this.save(); return this.data.games[g.id]; }
  async getGame(id) { return this.data.games[id] || null; }
  async updateGame(id, patch) {
    const g = this.data.games[id];
    if (!g) return null;
    Object.assign(g, patch);
    this.save();
    return g;
  }
  async gamesByOwner(ownerId, limit = 30) {
    return Object.values(this.data.games).filter((g) => g.ownerId === ownerId).sort((a, b) => b.playedAt - a.playedAt).slice(0, limit);
  }
  async addVotes(rows) {
    for (const { takeId, agree, disagree } of rows) {
      const v = this.data.votes[takeId] || { a: 0, d: 0 };
      v.a += agree; v.d += disagree;
      this.data.votes[takeId] = v;
    }
    this.save();
  }
  async getVotes(takeIds) {
    const out = {};
    for (const id of takeIds) if (this.data.votes[id]) out[id] = this.data.votes[id];
    return out;
  }
}

class PgStore {
  constructor(url) {
    const { Pool } = require("pg");
    this.pool = new Pool({ connectionString: url, ssl: /railway\.internal|sslmode=disable|@localhost|@127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } });
  }
  async init() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS decks (
        code TEXT PRIMARY KEY, edit_token TEXT NOT NULL, title TEXT NOT NULL,
        takes JSONB NOT NULL, plays INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
      CREATE TABLE IF NOT EXISTS take_votes (
        take_id TEXT PRIMARY KEY, agree INT NOT NULL DEFAULT 0, disagree INT NOT NULL DEFAULT 0);
      ALTER TABLE decks ADD COLUMN IF NOT EXISTS owner_id TEXT;
      CREATE INDEX IF NOT EXISTS decks_owner ON decks(owner_id);
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, email TEXT, first_name TEXT, last_name TEXT, picture TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_seen TIMESTAMPTZ NOT NULL DEFAULT now());
      CREATE TABLE IF NOT EXISTS schedules (
        id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, data JSONB NOT NULL,
        starts_at TIMESTAMPTZ NOT NULL, room_code TEXT, host_token TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
      CREATE INDEX IF NOT EXISTS schedules_owner ON schedules(owner_id);
      CREATE TABLE IF NOT EXISTS games (
        id TEXT PRIMARY KEY, owner_id TEXT, schedule_id TEXT, room_code TEXT,
        recap JSONB NOT NULL, video JSONB NOT NULL DEFAULT '{}'::jsonb,
        played_at TIMESTAMPTZ NOT NULL DEFAULT now());
      CREATE INDEX IF NOT EXISTS games_owner ON games(owner_id, played_at DESC);
      ALTER TABLE decks ADD COLUMN IF NOT EXISTS pitch JSONB;
      CREATE TABLE IF NOT EXISTS media (
        id TEXT PRIMARY KEY, owner_id TEXT, mime TEXT NOT NULL, size INT NOT NULL, data BYTEA NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now());`);
  }
  row(r) {
    return r && { code: r.code, editToken: r.edit_token, title: r.title, takes: r.takes, pitch: r.pitch || null, plays: r.plays, ownerId: r.owner_id,
      createdAt: +r.created_at, updatedAt: +r.updated_at };
  }
  async createDeck(deck) {
    for (let i = 0; i < 5; i++) {
      const code = makeCode(6);
      const editToken = crypto.randomBytes(16).toString("hex");
      const res = await this.pool.query(
        "INSERT INTO decks(code, edit_token, title, takes, owner_id, pitch) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING code",
        [code, editToken, deck.title, JSON.stringify(deck.takes), deck.ownerId || null, deck.pitch ? JSON.stringify(deck.pitch) : null]);
      if (res.rowCount) return { code, editToken };
    }
    throw new Error("Could not allocate a deck code");
  }
  async getDeck(code) {
    const r = await this.pool.query("SELECT * FROM decks WHERE code=$1", [code]);
    return this.row(r.rows[0]);
  }
  async updateDeck(code, deck) {
    const r = await this.pool.query(
      "UPDATE decks SET title=$2, takes=$3, pitch=$4, updated_at=now() WHERE code=$1 RETURNING *",
      [code, deck.title, JSON.stringify(deck.takes), deck.pitch ? JSON.stringify(deck.pitch) : null]);
    return this.row(r.rows[0]);
  }
  async countPlay(code) { await this.pool.query("UPDATE decks SET plays=plays+1 WHERE code=$1", [code]); }
  async deleteDeck(code) { await this.pool.query("DELETE FROM decks WHERE code=$1", [code]); }
  async decksByOwner(ownerId) {
    const r = await this.pool.query("SELECT * FROM decks WHERE owner_id=$1 ORDER BY updated_at DESC LIMIT 200", [ownerId]);
    return r.rows.map((x) => this.row(x));
  }
  async putMedia(m) {
    const id = crypto.randomBytes(12).toString("base64url");
    await this.pool.query("INSERT INTO media(id, owner_id, mime, size, data) VALUES($1,$2,$3,$4,$5)", [id, m.ownerId || null, m.mime, m.data.length, m.data]);
    return id;
  }
  async getMedia(id) {
    if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) return null;
    const r = await this.pool.query("SELECT mime, size, data, owner_id FROM media WHERE id=$1", [id]);
    return r.rows[0] ? { mime: r.rows[0].mime, size: r.rows[0].size, data: r.rows[0].data, ownerId: r.rows[0].owner_id } : null;
  }
  userRow(r) {
    return r && { id: r.id, email: r.email, firstName: r.first_name, lastName: r.last_name, picture: r.picture, createdAt: +r.created_at };
  }
  async upsertUser(u) {
    const r = await this.pool.query(
      `INSERT INTO users(id, email, first_name, last_name, picture) VALUES($1,$2,$3,$4,$5)
       ON CONFLICT (id) DO UPDATE SET email=$2, first_name=$3, last_name=$4, picture=$5, last_seen=now() RETURNING *`,
      [u.id, u.email || null, u.firstName || null, u.lastName || null, u.picture || null]);
    return this.userRow(r.rows[0]);
  }
  async getUser(id) { return this.userRow((await this.pool.query("SELECT * FROM users WHERE id=$1", [id])).rows[0]); }
  schedRow(r) {
    return r && { ...r.data, id: r.id, ownerId: r.owner_id, startsAt: +r.starts_at, roomCode: r.room_code, hostToken: r.host_token,
      createdAt: +r.created_at, updatedAt: +r.updated_at };
  }
  splitSched(sc) {
    const { id, ownerId, startsAt, roomCode, hostToken, createdAt, updatedAt, ...data } = sc;
    return { data, startsAt, roomCode, hostToken };
  }
  async createSchedule(sc) {
    const { data, startsAt } = this.splitSched(sc);
    for (let i = 0; i < 5; i++) {
      const id = makeCode(8);
      const r = await this.pool.query(
        "INSERT INTO schedules(id, owner_id, data, starts_at) VALUES($1,$2,$3,to_timestamp($4/1000.0)) ON CONFLICT DO NOTHING RETURNING *",
        [id, sc.ownerId, JSON.stringify(data), startsAt]);
      if (r.rowCount) return this.schedRow(r.rows[0]);
    }
    throw new Error("Could not allocate a schedule id");
  }
  async getSchedule(id) { return this.schedRow((await this.pool.query("SELECT * FROM schedules WHERE id=$1", [id])).rows[0]); }
  async updateSchedule(id, patch) {
    const cur = await this.getSchedule(id);
    if (!cur) return null;
    const { data, startsAt, roomCode, hostToken } = this.splitSched({ ...cur, ...patch });
    const r = await this.pool.query(
      "UPDATE schedules SET data=$2, starts_at=to_timestamp($3/1000.0), room_code=$4, host_token=$5, updated_at=now() WHERE id=$1 RETURNING *",
      [id, JSON.stringify(data), startsAt, roomCode || null, hostToken || null]);
    return this.schedRow(r.rows[0]);
  }
  async deleteSchedule(id) { await this.pool.query("DELETE FROM schedules WHERE id=$1", [id]); }
  async schedulesByOwner(ownerId) {
    const r = await this.pool.query("SELECT * FROM schedules WHERE owner_id=$1 ORDER BY starts_at ASC LIMIT 200", [ownerId]);
    return r.rows.map((x) => this.schedRow(x));
  }
  gameRow(r) {
    return r && { id: r.id, ownerId: r.owner_id, scheduleId: r.schedule_id, roomCode: r.room_code, recap: r.recap, video: r.video, playedAt: +r.played_at };
  }
  async createGame(g) {
    const r = await this.pool.query(
      "INSERT INTO games(id, owner_id, schedule_id, room_code, recap, video) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
      [g.id, g.ownerId || null, g.scheduleId || null, g.roomCode || null, JSON.stringify(g.recap), JSON.stringify(g.video || {})]);
    return this.gameRow(r.rows[0]);
  }
  async getGame(id) { return this.gameRow((await this.pool.query("SELECT * FROM games WHERE id=$1", [id])).rows[0]); }
  async updateGame(id, patch) {
    if (!patch.video) return this.getGame(id);
    const r = await this.pool.query("UPDATE games SET video=$2 WHERE id=$1 RETURNING *", [id, JSON.stringify(patch.video)]);
    return this.gameRow(r.rows[0]);
  }
  async gamesByOwner(ownerId, limit = 30) {
    const r = await this.pool.query("SELECT * FROM games WHERE owner_id=$1 ORDER BY played_at DESC LIMIT $2", [ownerId, limit]);
    return r.rows.map((x) => this.gameRow(x));
  }
  async addVotes(rows) {
    for (const { takeId, agree, disagree } of rows) {
      await this.pool.query(
        `INSERT INTO take_votes(take_id, agree, disagree) VALUES($1,$2,$3)
         ON CONFLICT (take_id) DO UPDATE SET agree=take_votes.agree+$2, disagree=take_votes.disagree+$3`,
        [takeId, agree, disagree]);
    }
  }
  async getVotes(takeIds) {
    if (!takeIds.length) return {};
    const r = await this.pool.query("SELECT * FROM take_votes WHERE take_id = ANY($1)", [takeIds]);
    return Object.fromEntries(r.rows.map((x) => [x.take_id, { a: x.agree, d: x.disagree }]));
  }
}

function createStore() {
  if (process.env.DATABASE_URL) return new PgStore(process.env.DATABASE_URL);
  return new FileStore(process.env.STORE_FILE || path.join(__dirname, ".data", "store.json"));
}

module.exports = { createStore, makeCode };

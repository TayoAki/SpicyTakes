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
    this.data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { decks: {}, votes: {} };
  }
  async init() {}
  save() { fs.writeFileSync(this.file, JSON.stringify(this.data)); }
  async createDeck(deck) {
    let code;
    do code = makeCode(6); while (this.data.decks[code]);
    const editToken = crypto.randomBytes(16).toString("hex");
    this.data.decks[code] = { ...deck, code, editToken, plays: 0, createdAt: Date.now(), updatedAt: Date.now() };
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
    this.pool = new Pool({ connectionString: url, ssl: url.includes("railway.internal") ? false : { rejectUnauthorized: false } });
  }
  async init() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS decks (
        code TEXT PRIMARY KEY, edit_token TEXT NOT NULL, title TEXT NOT NULL,
        takes JSONB NOT NULL, plays INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
      CREATE TABLE IF NOT EXISTS take_votes (
        take_id TEXT PRIMARY KEY, agree INT NOT NULL DEFAULT 0, disagree INT NOT NULL DEFAULT 0);`);
  }
  row(r) {
    return r && { code: r.code, editToken: r.edit_token, title: r.title, takes: r.takes, plays: r.plays };
  }
  async createDeck(deck) {
    for (let i = 0; i < 5; i++) {
      const code = makeCode(6);
      const editToken = crypto.randomBytes(16).toString("hex");
      const res = await this.pool.query(
        "INSERT INTO decks(code, edit_token, title, takes) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING code",
        [code, editToken, deck.title, JSON.stringify(deck.takes)]);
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
      "UPDATE decks SET title=$2, takes=$3, updated_at=now() WHERE code=$1 RETURNING *",
      [code, deck.title, JSON.stringify(deck.takes)]);
    return this.row(r.rows[0]);
  }
  async countPlay(code) { await this.pool.query("UPDATE decks SET plays=plays+1 WHERE code=$1", [code]); }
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

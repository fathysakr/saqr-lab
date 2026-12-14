'use strict';

/**
 * Storage layer for Saqr Lab.
 * - Production: PostgreSQL via DATABASE_URL.
 * - Local/dev: JSON file (server/data/db.json) when DATABASE_URL is not set.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SEED_FILE = path.join(__dirname, 'seed.json');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;          // 12 hours
const REMEMBER_TTL_MS = 30 * 24 * 60 * 60 * 1000;    // 30 days

const USERS_SEED = [
  { username: 'admin',      password: 'Admin@2026', name: 'الدكتور عصام صقر',   role: 'admin',      roleLabel: 'مدير النظام (أدمن)', avatar: 'عص' },
  { username: 'accountant', password: 'Acc@2026',   name: 'أ. محمد السيد',      role: 'accountant', roleLabel: 'محاسب',              avatar: 'مح' },
  { username: 'tech1',      password: 'Tech@2026',  name: 'أ. أحمد محمود',      role: 'technician', roleLabel: 'فني معمل',           avatar: 'أم' },
  { username: 'tech2',      password: 'Tech@2026',  name: 'أ. خالد حسن',        role: 'technician', roleLabel: 'فني معمل',           avatar: 'خح' },
  { username: 'tech3',      password: 'Tech@2026',  name: 'أ. مصطفى علي',       role: 'technician', roleLabel: 'فني معمل',           avatar: 'مص' },
  { username: 'tech4',      password: 'Tech@2026',  name: 'أ. عمر إبراهيم',     role: 'technician', roleLabel: 'فني معمل',           avatar: 'عم' },
  { username: 'tech5',      password: 'Tech@2026',  name: 'أ. حسين عبد الرحمن', role: 'technician', roleLabel: 'فني معمل',           avatar: 'حع' }
];

// ----------------------------- helpers -----------------------------
function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), s, 64).toString('hex');
  return 'scrypt$' + s + '$' + hash;
}

function verifyPassword(password, stored) {
  try {
    const parts = String(stored || '').split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
    const salt = parts[1];
    const expected = Buffer.from(parts[2], 'hex');
    const actual = crypto.scryptSync(String(password), salt, 64);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch (e) {
    return false;
  }
}

function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

function nowISO() {
  return new Date().toISOString();
}

function publicUser(u) {
  return {
    username: u.username,
    name: u.name,
    role: u.role,
    roleLabel: u.roleLabel || u.role_label || '',
    avatar: u.avatar || ''
  };
}

function numericId(id) {
  const m = String(id || '').match(/(\d+)\s*$/);
  return m ? parseInt(m[1], 10) : 0;
}

function readSeed() {
  const raw = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
  const samples = Array.isArray(raw.samples) ? raw.samples : [];
  return samples.map(s => ({
    id: s.id,
    patient: s.patient || '',
    phone: s.phone || '',
    age: (s.age === 0 || s.age) ? Number(s.age) : null,
    gender: s.gender || '',
    testCode: s.testCode || s.test_code || '',
    test: s.test || '',
    status: s.status || 'pending',
    date: s.date || '',
    time: s.time || '00:00',
    price: Number(s.price) || 0,
    results: Array.isArray(s.results) ? s.results : [],
    resultText: s.resultText || s.result_text || '',
    notes: s.notes || '',
    updatedAt: s.updatedAt || nowISO()
  }));
}

function normalizeSample(sample, existing) {
  const src = sample || {};
  const base = existing || {};
  const status = ['pending', 'review', 'done'].includes(src.status) ? src.status : (base.status || 'pending');
  return {
    patient: String(src.patient != null ? src.patient : base.patient || '').trim(),
    phone: String(src.phone != null ? src.phone : base.phone || '').trim(),
    age: src.age === null || src.age === '' ? null : (src.age != null ? Number(src.age) : (base.age != null ? base.age : null)),
    gender: src.gender != null ? String(src.gender) : (base.gender || ''),
    testCode: String(src.testCode != null ? src.testCode : base.testCode || 'CUSTOM').trim(),
    test: String(src.test != null ? src.test : base.test || '').trim(),
    status,
    date: String(src.date != null && src.date !== '' ? src.date : base.date || '').trim(),
    time: String(src.time != null && src.time !== '' ? src.time : base.time || '').trim(),
    price: src.price != null && src.price !== '' ? Math.max(0, Number(src.price) || 0) : (Number(base.price) || 0),
    results: Array.isArray(src.results) ? src.results.slice(0, 300) : (Array.isArray(base.results) ? base.results : []),
    resultText: String(src.resultText != null ? src.resultText : base.resultText || '').trim(),
    notes: String(src.notes != null ? src.notes : base.notes || '').trim()
  };
}

// ----------------------------- JSON store -----------------------------
class JsonStore {
  constructor(file) {
    this.kind = 'json';
    this.file = file;
    this.data = null;
  }

  async init() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    if (fs.existsSync(this.file)) {
      try {
        this.data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      } catch (e) {
        this.data = null;
      }
    }
    if (!this.data || typeof this.data !== 'object') {
      this.data = { users: [], sessions: [], samples: [], meta: {}, seq: 843 };
    }
    if (!Array.isArray(this.data.users)) this.data.users = [];
    if (!Array.isArray(this.data.sessions)) this.data.sessions = [];
    if (!Array.isArray(this.data.samples)) this.data.samples = [];

    if (this.data.users.length === 0) {
      this.data.users = USERS_SEED.map((u, i) => ({
        id: i + 1,
        username: u.username,
        password_hash: hashPassword(u.password),
        name: u.name,
        role: u.role,
        roleLabel: u.roleLabel,
        avatar: u.avatar
      }));
    }
    if (this.data.samples.length === 0) {
      this.data.samples = readSeed();
    }
    this.data.meta = Object.assign(
      { labName: 'صقر لاب', doctor: 'الدكتور عصام صقر', lastBackup: null, revision: 0 },
      this.data.meta || {}
    );
    const maxSeq = this.data.samples.reduce((m, s) => Math.max(m, numericId(s.id)), 842);
    this.data.seq = Math.max(Number(this.data.seq) || 843, maxSeq + 1);
    this.persist();
  }

  persist() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
  }

  bumpRevision() {
    this.data.meta.revision = (Number(this.data.meta.revision) || 0) + 1;
    this.persist();
    return this.data.meta.revision;
  }

  async verifyUser(username, password) {
    const name = String(username || '').trim().toLowerCase();
    const u = this.data.users.find(x => String(x.username).toLowerCase() === name);
    if (!u || !verifyPassword(password, u.password_hash)) return null;
    return publicUser(u);
  }

  async listUsers() {
    return this.data.users.map(publicUser);
  }

  async createSession(user, remember) {
    this.data.sessions = this.data.sessions.filter(s => new Date(s.expiresAt).getTime() > Date.now());
    const token = newToken();
    const ttl = remember ? REMEMBER_TTL_MS : SESSION_TTL_MS;
    this.data.sessions.push({
      token,
      username: user.username,
      expiresAt: new Date(Date.now() + ttl).toISOString()
    });
    this.persist();
    return { token, maxAgeMs: ttl };
  }

  async getSessionUser(token) {
    const s = this.data.sessions.find(x => x.token === token);
    if (!s) return null;
    if (new Date(s.expiresAt).getTime() <= Date.now()) {
      this.data.sessions = this.data.sessions.filter(x => x.token !== token);
      this.persist();
      return null;
    }
    const u = this.data.users.find(x => x.username === s.username);
    return u ? publicUser(u) : null;
  }

  async deleteSession(token) {
    this.data.sessions = this.data.sessions.filter(x => x.token !== token);
    this.persist();
  }

  allSamples() {
    return this.data.samples
      .slice()
      .sort((a, b) => (String(b.date) + String(b.time)).localeCompare(String(a.date) + String(a.time)) || String(b.id).localeCompare(String(a.id)));
  }

  async getState() {
    return {
      meta: {
        labName: this.data.meta.labName,
        doctor: this.data.meta.doctor,
        lastBackup: this.data.meta.lastBackup,
        revision: Number(this.data.meta.revision) || 0
      },
      samples: this.allSamples(),
      revision: Number(this.data.meta.revision) || 0
    };
  }

  async getSamples() {
    return {
      samples: this.allSamples(),
      revision: Number(this.data.meta.revision) || 0,
      meta: { lastBackup: this.data.meta.lastBackup }
    };
  }

  async createSample(input) {
    const n = Number(this.data.seq) || 843;
    this.data.seq = n + 1;
    const data = normalizeSample(input, null);
    const sample = Object.assign({
      id: 'LAB-' + String(n).padStart(4, '0'),
      updatedAt: nowISO()
    }, data);
    this.data.samples.push(sample);
    const revision = this.bumpRevision();
    return { sample, revision };
  }

  async updateSample(id, input) {
    const idx = this.data.samples.findIndex(s => s.id === id);
    if (idx === -1) return null;
    const merged = normalizeSample(input, this.data.samples[idx]);
    this.data.samples[idx] = Object.assign({}, this.data.samples[idx], merged, { updatedAt: nowISO() });
    const revision = this.bumpRevision();
    return { sample: this.data.samples[idx], revision };
  }

  async resetDemo() {
    this.data.samples = readSeed();
    this.data.seq = 843;
    const maxSeq = this.data.samples.reduce((m, s) => Math.max(m, numericId(s.id)), 842);
    this.data.seq = Math.max(843, maxSeq + 1);
    this.bumpRevision();
    return this.getState();
  }

  async importSamples(samples) {
    let inserted = 0;
    for (const raw of (Array.isArray(samples) ? samples : [])) {
      if (!raw || !raw.id) continue;
      if (this.data.samples.some(s => s.id === raw.id)) continue;
      this.data.samples.push(Object.assign({
        updatedAt: nowISO()
      }, normalizeSample(raw, null), { id: String(raw.id) }));
      inserted++;
    }
    const maxSeq = this.data.samples.reduce((m, s) => Math.max(m, numericId(s.id)), 842);
    this.data.seq = Math.max(Number(this.data.seq) || 843, maxSeq + 1);
    this.bumpRevision();
    return { inserted, state: await this.getState() };
  }

  async setMeta(key, value) {
    this.data.meta[key] = value;
    this.persist();
  }

  async setPassword(username, password) {
    const target = String(username || '').trim().toLowerCase();
    const user = this.data.users.find(u => String(u.username).toLowerCase() === target);
    if (!user) return false;
    user.password_hash = hashPassword(password);
    this.data.sessions = this.data.sessions.filter(s => s.username !== user.username);
    this.persist();
    return true;
  }
}

// ----------------------------- PostgreSQL store -----------------------------
class PgStore {
  constructor(url) {
    this.kind = 'postgres';
    this.url = url;
    const { Pool } = require('pg');
    const useSsl = /sslmode=require|neon\.tech|supabase|render\.com/i.test(url);
    this.pool = new Pool({
      connectionString: url,
      max: Number(process.env.DB_POOL_SIZE) || 5,
      idleTimeoutMillis: 30000,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined
    });
    // Never let a dropped idle connection (DB restart / network blip) crash the server.
    this.pool.on('error', (err) => {
      console.error('[saqr-lab] idle database connection error:', err && err.message ? err.message : err);
    });
  }

  async init() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id serial PRIMARY KEY,
        username text UNIQUE NOT NULL,
        password_hash text NOT NULL,
        name text NOT NULL,
        role text NOT NULL,
        role_label text NOT NULL,
        avatar text DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token text PRIMARY KEY,
        user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS samples (
        id text PRIMARY KEY,
        patient text NOT NULL,
        phone text DEFAULT '',
        age integer,
        gender text DEFAULT '',
        test_code text DEFAULT '',
        test text NOT NULL,
        status text NOT NULL DEFAULT 'pending',
        date text NOT NULL,
        time text NOT NULL,
        price numeric(10,2) DEFAULT 0,
        results jsonb NOT NULL DEFAULT '[]'::jsonb,
        result_text text DEFAULT '',
        notes text DEFAULT '',
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS meta (
        key text PRIMARY KEY,
        value jsonb NOT NULL
      );
      CREATE SEQUENCE IF NOT EXISTS sample_seq;
    `);

    const usersCount = await this.pool.query('SELECT COUNT(*)::int AS c FROM users');
    if (usersCount.rows[0].c === 0) {
      for (const u of USERS_SEED) {
        await this.pool.query(
          'INSERT INTO users (username, password_hash, name, role, role_label, avatar) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (username) DO NOTHING',
          [u.username, hashPassword(u.password), u.name, u.role, u.roleLabel, u.avatar]
        );
      }
    }

    const metaDefaults = [
      ['labName', 'صقر لاب'],
      ['doctor', 'الدكتور عصام صقر'],
      ['lastBackup', null],
      ['revision', 0]
    ];
    for (const [key, value] of metaDefaults) {
      await this.pool.query(
        'INSERT INTO meta (key, value) VALUES ($1, $2::jsonb) ON CONFLICT (key) DO NOTHING',
        [key, JSON.stringify(value)]
      );
    }

    const samplesCount = await this.pool.query('SELECT COUNT(*)::int AS c FROM samples');
    if (samplesCount.rows[0].c === 0) {
      const seed = readSeed();
      for (const s of seed) {
        await this.insertSeedSample(s);
      }
    }
    await this.syncSequence();
  }

  async insertSeedSample(s) {
    await this.pool.query(
      `INSERT INTO samples (id, patient, phone, age, gender, test_code, test, status, date, time, price, results, result_text, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14)
       ON CONFLICT (id) DO NOTHING`,
      [s.id, s.patient, s.phone, s.age, s.gender, s.testCode, s.test, s.status, s.date, s.time,
       s.price, JSON.stringify(s.results), s.resultText, s.notes]
    );
  }

  async syncSequence() {
    const r = await this.pool.query(
      `SELECT COALESCE(MAX(NULLIF(regexp_replace(id, '[^0-9]', '', 'g'), '')::int), 842) AS m FROM samples`
    );
    const next = Math.max(842, r.rows[0].m || 842) + 1;
    await this.pool.query('SELECT setval(\'sample_seq\', $1, false)', [next]);
  }

  async bumpRevision() {
    const r = await this.pool.query(
      `UPDATE meta SET value = to_jsonb(((value::text)::int + 1)) WHERE key = 'revision' RETURNING (value::text)::int AS rev`
    );
    return r.rows[0] ? r.rows[0].rev : 0;
  }

  async verifyUser(username, password) {
    const r = await this.pool.query('SELECT * FROM users WHERE lower(username) = lower($1)', [String(username || '').trim()]);
    const u = r.rows[0];
    if (!u || !verifyPassword(password, u.password_hash)) return null;
    return publicUser({ username: u.username, name: u.name, role: u.role, role_label: u.role_label, avatar: u.avatar });
  }

  async listUsers() {
    const r = await this.pool.query('SELECT username, name, role, role_label, avatar FROM users ORDER BY id');
    return r.rows.map(publicUser);
  }

  async createSession(user, remember) {
    await this.pool.query('DELETE FROM sessions WHERE expires_at < now()');
    const token = newToken();
    const ttl = remember ? REMEMBER_TTL_MS : SESSION_TTL_MS;
    const expires = new Date(Date.now() + ttl);
    await this.pool.query(
      'INSERT INTO sessions (token, user_id, expires_at) SELECT $1, id, $2 FROM users WHERE username = $3',
      [token, expires.toISOString(), user.username]
    );
    return { token, maxAgeMs: ttl };
  }

  async getSessionUser(token) {
    const r = await this.pool.query(
      `SELECT u.username, u.name, u.role, u.role_label, u.avatar
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token = $1 AND s.expires_at > now()`,
      [token]
    );
    return r.rows[0] ? publicUser(r.rows[0]) : null;
  }

  async deleteSession(token) {
    await this.pool.query('DELETE FROM sessions WHERE token = $1', [token]);
  }

  sampleFromRow(r) {
    return {
      id: r.id,
      patient: r.patient,
      phone: r.phone || '',
      age: r.age === null ? null : Number(r.age),
      gender: r.gender || '',
      testCode: r.test_code || '',
      test: r.test,
      status: r.status,
      date: r.date,
      time: r.time,
      price: Number(r.price) || 0,
      results: r.results || [],
      resultText: r.result_text || '',
      notes: r.notes || '',
      updatedAt: r.updated_at
    };
  }

  async getMetaMap() {
    const r = await this.pool.query('SELECT key, value FROM meta');
    const meta = {};
    for (const row of r.rows) meta[row.key] = row.value;
    return meta;
  }

  async getState() {
    const meta = await this.getMetaMap();
    const r = await this.pool.query('SELECT * FROM samples ORDER BY date DESC, time DESC, id DESC');
    return {
      meta: {
        labName: meta.labName || 'صقر لاب',
        doctor: meta.doctor || 'الدكتور عصام صقر',
        lastBackup: meta.lastBackup || null,
        revision: Number(meta.revision) || 0
      },
      samples: r.rows.map(row => this.sampleFromRow(row)),
      revision: Number(meta.revision) || 0
    };
  }

  async getSamples() {
    const meta = await this.getMetaMap();
    const r = await this.pool.query('SELECT * FROM samples ORDER BY date DESC, time DESC, id DESC');
    return {
      samples: r.rows.map(row => this.sampleFromRow(row)),
      revision: Number(meta.revision) || 0,
      meta: { lastBackup: meta.lastBackup || null }
    };
  }

  async createSample(input) {
    const seq = await this.pool.query('SELECT nextval(\'sample_seq\')::int AS n');
    const id = 'LAB-' + String(seq.rows[0].n).padStart(4, '0');
    const data = normalizeSample(input, null);
    const r = await this.pool.query(
      `INSERT INTO samples (id, patient, phone, age, gender, test_code, test, status, date, time, price, results, result_text, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14) RETURNING *`,
      [id, data.patient, data.phone, data.age, data.gender, data.testCode, data.test, data.status,
       data.date, data.time, data.price, JSON.stringify(data.results), data.resultText, data.notes]
    );
    const revision = await this.bumpRevision();
    return { sample: this.sampleFromRow(r.rows[0]), revision };
  }

  async updateSample(id, input) {
    const current = await this.pool.query('SELECT * FROM samples WHERE id = $1', [id]);
    if (!current.rows[0]) return null;
    const merged = normalizeSample(input, this.sampleFromRow(current.rows[0]));
    const r = await this.pool.query(
      `UPDATE samples SET patient=$1, phone=$2, age=$3, gender=$4, test_code=$5, test=$6, status=$7,
              date=$8, time=$9, price=$10, results=$11::jsonb, result_text=$12, notes=$13, updated_at=now()
        WHERE id=$14 RETURNING *`,
      [merged.patient, merged.phone, merged.age, merged.gender, merged.testCode, merged.test, merged.status,
       merged.date, merged.time, merged.price, JSON.stringify(merged.results), merged.resultText, merged.notes, id]
    );
    const revision = await this.bumpRevision();
    return { sample: this.sampleFromRow(r.rows[0]), revision };
  }

  async resetDemo() {
    await this.pool.query('BEGIN');
    try {
      await this.pool.query('DELETE FROM samples');
      for (const s of readSeed()) await this.insertSeedSample(s);
      await this.syncSequence();
      await this.pool.query('COMMIT');
    } catch (e) {
      await this.pool.query('ROLLBACK');
      throw e;
    }
    await this.bumpRevision();
    return this.getState();
  }

  async importSamples(samples) {
    let inserted = 0;
    for (const raw of (Array.isArray(samples) ? samples : [])) {
      if (!raw || !raw.id) continue;
      const data = normalizeSample(raw, null);
      const r = await this.pool.query(
        `INSERT INTO samples (id, patient, phone, age, gender, test_code, test, status, date, time, price, results, result_text, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14)
         ON CONFLICT (id) DO NOTHING`,
        [String(raw.id), data.patient, data.phone, data.age, data.gender, data.testCode, data.test, data.status,
         data.date, data.time, data.price, JSON.stringify(data.results), data.resultText, data.notes]
      );
      inserted += r.rowCount || 0;
    }
    await this.syncSequence();
    await this.bumpRevision();
    return { inserted, state: await this.getState() };
  }

  async setMeta(key, value) {
    await this.pool.query(
      'INSERT INTO meta (key, value) VALUES ($1, $2::jsonb) ON CONFLICT (key) DO UPDATE SET value = $2::jsonb',
      [key, JSON.stringify(value)]
    );
  }

  async setPassword(username, password) {
    const r = await this.pool.query(
      'UPDATE users SET password_hash = $2 WHERE lower(username) = lower($1) RETURNING id',
      [String(username || '').trim(), hashPassword(password)]
    );
    if (!r.rows[0]) return false;
    await this.pool.query('DELETE FROM sessions WHERE user_id = $1', [r.rows[0].id]);
    return true;
  }
}

function createStore() {
  const url = process.env.DATABASE_URL || '';
  if (url) return new PgStore(url);
  const file = process.env.DATA_FILE || path.join(__dirname, 'data', 'db.json');
  return new JsonStore(file);
}

module.exports = {
  createStore,
  hashPassword,
  verifyPassword,
  SESSION_TTL_MS,
  REMEMBER_TTL_MS,
  publicUser
};

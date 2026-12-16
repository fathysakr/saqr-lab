'use strict';

/**
 * Storage layer for Saqr Lab.
 * - Production: PostgreSQL via DATABASE_URL.
 * - Local/dev: JSON file (server/data/db.json) when DATABASE_URL is not set.
 *
 * V3 adds reports (multi-test), report numbering/status/snapshot, print logs,
 * audit logs, doctors, patient search fields and admin-editable catalog.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { mergeCatalog } = require('./catalog');

const SEED_FILE = path.join(__dirname, 'seed.json');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;          // 12 hours
const REMEMBER_TTL_MS = 30 * 24 * 60 * 60 * 1000;    // 30 days
const REPORT_STATUSES = ['Draft', 'Final', 'Delivered', 'Cancelled'];

const USERS_SEED = [
  { username: 'admin',      password: 'Admin@2026', name: 'الدكتور عصام صقر',   role: 'admin',      roleLabel: 'مدير النظام (أدمن)', avatar: 'عص' },
  { username: 'accountant', password: 'Acc@2026',   name: 'أ. محمد السيد',      role: 'accountant', roleLabel: 'محاسب',              avatar: 'مح' },
  { username: 'tech1',      password: 'Tech@2026',  name: 'أ. أحمد محمود',      role: 'technician', roleLabel: 'فني معمل',           avatar: 'أم' },
  { username: 'tech2',      password: 'Tech@2026',  name: 'أ. خالد حسن',        role: 'technician', roleLabel: 'فني معمل',           avatar: 'خح' },
  { username: 'tech3',      password: 'Tech@2026',  name: 'أ. سارة علي',        role: 'technician', roleLabel: 'فني معمل',           avatar: 'سع' },
  { username: 'tech4',      password: 'Tech@2026',  name: 'أ. منى عبد الله',    role: 'technician', roleLabel: 'فني معمل',           avatar: 'مع' },
  { username: 'tech5',      password: 'Tech@2026',  name: 'أ. يوسف إبراهيم',    role: 'technician', roleLabel: 'فني معمل',           avatar: 'يإ' }
];

// ----------------------------- shared helpers -----------------------------
function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  return 'scrypt$' + s + '$' + crypto.scryptSync(String(password), s, 64).toString('hex');
}

function verifyPassword(password, stored) {
  try {
    const parts = String(stored || '').split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
    const expected = Buffer.from(parts[2], 'hex');
    const actual = crypto.scryptSync(String(password), parts[1], expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch (e) { return false; }
}

function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

function nowISO() {
  return new Date().toISOString();
}

function pad(n, len) {
  return String(n).padStart(len || 2, '0');
}

function txt(value, max) {
  return String(value == null ? '' : value).trim().slice(0, max || 255);
}

function clampAge(value, base) {
  if (value === null || value === '' || value === undefined) {
    return base === undefined ? null : (base == null ? null : Number(base));
  }
  const n = parseInt(value, 10);
  if (!Number.isFinite(n)) return base == null ? null : Number(base);
  return Math.max(0, Math.min(130, n));
}

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id || null,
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

function reportSeqFromNumber(number) {
  const m = String(number || '').match(/-(\d+)\s*$/);
  return m ? parseInt(m[1], 10) : 0;
}

function makeReportNumber(year, seq) {
  return 'RPT-' + year + '-' + String(seq).padStart(5, '0');
}

function normalizeFlag(flag) {
  return ['H', 'L'].includes(flag) ? flag : '';
}

function normalizeResults(results, existing) {
  const src = Array.isArray(results) ? results : (Array.isArray(existing) ? existing : []);
  return src.slice(0, 300).map(r => ({
    key: txt(r && r.key, 80),
    name: txt(r && r.name, 200),
    value: r && r.value !== null && r.value !== undefined ? String(r.value).slice(0, 200) : '',
    unit: txt(r && r.unit, 60),
    ref: txt(r && r.ref, 160),
    flag: normalizeFlag(r && r.flag)
  }));
}

function blankResultsForTest(code, gender) {
  const test = mergeCatalog([]).find(t => t.code === code);
  if (!test || !Array.isArray(test.parameters)) return [];
  return test.parameters.map(p => {
    let low = p.low;
    let high = p.high;
    if (gender === 'أنثى') {
      if (p.lowF !== undefined && p.lowF !== null) low = p.lowF;
      if (p.highF !== undefined && p.highF !== null) high = p.highF;
    }
    return {
      key: txt(p.key, 80),
      name: txt(p.name, 200),
      value: '',
      unit: txt(p.unit, 60),
      ref: txt(p.ref, 160),
      flag: ''
    };
  });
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
    fileNumber: s.fileNumber || s.file_number || '',
    reportId: s.reportId || s.report_id || null,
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
    age: clampAge(src.age, base.age),
    gender: src.gender != null ? String(src.gender) : (base.gender || ''),
    testCode: String(src.testCode != null ? src.testCode : base.testCode || 'CUSTOM').trim(),
    test: String(src.test != null ? src.test : base.test || '').trim(),
    status,
    date: String(src.date != null && src.date !== '' ? src.date : base.date || '').trim(),
    time: String(src.time != null && src.time !== '' ? src.time : base.time || '').trim(),
    price: src.price != null && src.price !== '' ? Math.max(0, Number(src.price) || 0) : (Number(base.price) || 0),
    results: normalizeResults(src.results, base.results),
    resultText: String(src.resultText != null ? src.resultText : base.resultText || '').trim(),
    notes: String(src.notes != null ? src.notes : base.notes || '').trim(),
    fileNumber: String(src.fileNumber != null ? src.fileNumber : base.fileNumber || '').trim(),
    reportId: src.reportId != null ? Number(src.reportId) || null : (base.reportId || null)
  };
}

function normalizeReportInput(input, base) {
  const src = input || {};
  const old = base || {};
  return {
    patient: String(src.patient != null ? src.patient : old.patient || '').trim(),
    phone: String(src.phone != null ? src.phone : old.phone || '').trim(),
    age: clampAge(src.age, old.age),
    gender: src.gender != null ? String(src.gender) : (old.gender || ''),
    fileNumber: String(src.fileNumber != null ? src.fileNumber : old.file_number || old.fileNumber || '').trim(),
    doctorName: String(src.doctorName != null ? src.doctorName : old.doctor_name || old.doctorName || '').trim(),
    date: String(src.date != null && src.date !== '' ? src.date : old.date || '').trim(),
    time: String(src.time != null && src.time !== '' ? src.time : old.time || '').trim(),
    notes: String(src.notes != null ? src.notes : old.notes || '').trim(),
    status: REPORT_STATUSES.includes(src.status) ? src.status : (old.status || 'Draft')
  };
}

function buildSnapshot(report, tests) {
  return {
    report_number: report.report_number,
    patient: report.patient,
    phone: report.phone || '',
    age: report.age == null ? null : Number(report.age),
    gender: report.gender || '',
    file_number: report.file_number || '',
    doctor_name: report.doctor_name || '',
    date: report.date,
    time: report.time || '',
    notes: report.notes || '',
    tests: (tests || []).map(t => ({
      code: t.code,
      name: t.name,
      status: t.status || '',
      results: Array.isArray(t.results) ? t.results : [],
      result_text: t.result_text || ''
    }))
  };
}

function normalizeText(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
    .trim();
}

function editDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev2 = null;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      }
    }
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

function matchesQuery(haystack, query) {
  const q = normalizeText(query);
  if (!q) return true;
  const hay = normalizeText(haystack);
  if (hay.includes(q)) return true;
  const qTokens = q.split(/\s+/).filter(Boolean);
  const hTokens = hay.split(/\s+/).filter(Boolean);
  return qTokens.every(qt => hTokens.some(ht => {
    if (ht.includes(qt) || qt.includes(ht)) return true;
    if (qt.length >= 4 && ht.length >= 4 && editDistance(qt, ht) <= 1) return true;
    return false;
  }));
}

function searchPatientRecords(samples, reports) {
  const byKey = new Map();
  const add = (s, report) => {
    const fileNo = String((s && s.fileNumber) || (report && report.file_number) || '').trim();
    // Prefer file number as stable identity. Fallback only when no file number exists.
    const key = fileNo
      ? 'F:' + normalizeText(fileNo)
      : 'P:' + normalizeText(s && s.patient) + '|' + normalizeText(s && s.phone) + '|' + normalizeText(s && s.gender);
    const prev = byKey.get(key);
    const date = String((s && s.date) || (report && report.date) || '');
    if (!prev || date > prev.last_date) {
      byKey.set(key, {
        patient: (s && s.patient) || (report && report.patient) || (prev ? prev.patient : ''),
        phone: (s && s.phone) || (report && report.phone) || (prev ? prev.phone : ''),
        age: (s && s.age) != null ? s.age : (report && report.age != null ? report.age : (prev ? prev.age : null)),
        gender: (s && s.gender) || (report && report.gender) || (prev ? prev.gender : ''),
        file_number: fileNo || (prev ? prev.file_number : ''),
        doctor_name: (report && report.doctor_name) || (s && s.doctor_name) || (prev ? prev.doctor_name : ''),
        last_date: date,
        report_number: (report ? report.report_number : '') || (prev ? prev.report_number : ''),
        sample_id: (s && s.id) || (prev ? prev.sample_id : '')
      });
    } else {
      if (fileNo && !prev.file_number) prev.file_number = fileNo;
      if (report && report.doctor_name) prev.doctor_name = report.doctor_name;
      if (report && report.report_number) prev.report_number = report.report_number;
      if (report && report.age != null && prev.age == null) prev.age = report.age;
      if (report && report.gender && !prev.gender) prev.gender = report.gender;
      if (s && s.phone && !prev.phone) prev.phone = s.phone;
      if (s && s.patient && !prev.patient) prev.patient = s.patient;
    }
  };
  (Array.isArray(samples) ? samples : []).forEach(s => add(s, null));
  (Array.isArray(reports) ? reports : []).forEach(r => {
    (r.tests || []).forEach(t => {
      const s = t.sampleRow || null;
      add(s || {
        patient: r.patient, phone: r.phone, age: r.age, gender: r.gender,
        fileNumber: r.file_number, date: r.date
      }, r);
    });
    if (!r.tests || r.tests.length === 0) {
      add({ patient: r.patient, phone: r.phone, age: r.age, gender: r.gender, fileNumber: r.file_number, date: r.date, id: '' }, r);
    }
  });
  return Array.from(byKey.values()).sort((a, b) => String(b.last_date).localeCompare(String(a.last_date)));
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
    const defaults = {
      users: [], sessions: [], samples: [], meta: {}, seq: 843,
      reports: [], reportTests: [], printLogs: [], auditLogs: [],
      doctors: [], catalog: [], reportSeq: 0
    };
    if (!this.data || typeof this.data !== 'object') this.data = defaults;
    else this.data = Object.assign({}, defaults, this.data);

    ['users', 'sessions', 'samples', 'reports', 'reportTests', 'printLogs', 'auditLogs', 'doctors', 'catalog']
      .forEach(key => { if (!Array.isArray(this.data[key])) this.data[key] = []; });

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
    if (this.data.samples.length === 0) this.data.samples = readSeed();
    if (this.data.doctors.length === 0) {
      this.data.doctors = [{ id: 1, name: 'الدكتور عصام صقر', specialty: 'مدير المعمل' }];
    }
    this.data.meta = Object.assign(
      {
        labName: 'صقر لاب', doctor: 'الدكتور عصام صقر', lastBackup: null, revision: 0,
        logoText: 'SL'
      },
      this.data.meta || {}
    );
    const maxSeq = this.data.samples.reduce((m, s) => Math.max(m, numericId(s.id)), 842);
    this.data.seq = Math.max(Number(this.data.seq) || 843, maxSeq + 1);
    this.syncReportSequence();
    this.persist();
  }

  syncReportSequence() {
    const max = this.data.reports.reduce((m, r) => Math.max(m, reportSeqFromNumber(r.report_number)), 0);
    this.data.reportSeq = Math.max(Number(this.data.reportSeq) || 0, max);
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
        logoText: this.data.meta.logoText || 'SL',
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
    this.data.reports = [];
    this.data.reportTests = [];
    this.data.printLogs = [];
    this.data.auditLogs = [];
    this.data.seq = 843;
    const maxSeq = this.data.samples.reduce((m, s) => Math.max(m, numericId(s.id)), 842);
    this.data.seq = Math.max(843, maxSeq + 1);
    this.syncReportSequence();
    this.bumpRevision();
    return this.getState();
  }

  async importSamples(samples) {
    let inserted = 0;
    for (const raw of (Array.isArray(samples) ? samples : [])) {
      if (!raw || !raw.id) continue;
      if (this.data.samples.some(s => s.id === raw.id)) continue;
      this.data.samples.push(Object.assign({ updatedAt: nowISO() }, normalizeSample(raw, null), { id: String(raw.id) }));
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

  // -------------------- V3: catalog / doctors / reports --------------------
  async getCatalog() {
    return mergeCatalog(this.data.catalog);
  }

  async saveCatalog(test) {
    const code = txt(test && test.code, 30);
    if (!code) throw new Error('Test code is required');
    const clean = {
      code,
      name: txt(test.name, 200),
      group: txt(test.group, 100) || 'أخرى',
      price: Math.max(0, Number(test.price) || 0),
      sampleType: txt(test.sampleType, 100),
      tat: txt(test.tat, 80),
      parameters: Array.isArray(test.parameters) ? test.parameters.slice(0, 300).map(p => ({
        key: txt(p.key, 80),
        name: txt(p.name, 200),
        unit: txt(p.unit, 60),
        ref: txt(p.ref, 160),
        low: p.low === '' || p.low == null ? null : Number(p.low),
        high: p.high === '' || p.high == null ? null : Number(p.high),
        lowF: p.lowF === '' || p.lowF == null ? null : Number(p.lowF),
        highF: p.highF === '' || p.highF == null ? null : Number(p.highF),
        type: ['number', 'text', 'select'].includes(p.type) ? p.type : 'number',
        options: Array.isArray(p.options) ? p.options.slice(0, 50).map(o => txt(o, 100)) : [],
        step: txt(p.step, 20) || '1'
      })) : []
    };
    const idx = this.data.catalog.findIndex(t => t.code === code);
    if (idx >= 0) this.data.catalog[idx] = clean;
    else this.data.catalog.push(clean);
    this.persist();
    return clean;
  }

  async listDoctors() {
    return this.data.doctors.slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }

  async addDoctor(input) {
    const name = txt(input && input.name, 160);
    if (!name) throw new Error('Doctor name is required');
    let doctor = this.data.doctors.find(d => String(d.name).toLowerCase() === name.toLowerCase());
    if (!doctor) {
      doctor = { id: this.data.doctors.reduce((m, d) => Math.max(m, Number(d.id) || 0), 0) + 1, name, specialty: txt(input.specialty, 120) };
      this.data.doctors.push(doctor);
      this.persist();
    }
    return doctor;
  }

  nextReportNumber() {
    this.syncReportSequence();
    const seq = Number(this.data.reportSeq) + 1;
    this.data.reportSeq = seq;
    const number = makeReportNumber(new Date().getFullYear(), seq);
    this.persist();
    return number;
  }

  addAudit(reportId, user, action, details) {
    this.data.auditLogs.push({
      id: this.data.auditLogs.reduce((m, a) => Math.max(m, Number(a.id) || 0), 0) + 1,
      report_id: Number(reportId),
      user_id: user && user.id ? Number(user.id) : null,
      username: user ? user.username : '',
      action: txt(action, 80),
      details: details || {},
      created_at: nowISO()
    });
    this.persist();
  }

  buildReportObj(report) {
    if (!report) return null;
    const links = this.data.reportTests
      .filter(rt => Number(rt.report_id) === Number(report.id))
      .sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
    const tests = links.map(rt => {
      const s = this.data.samples.find(x => x.id === rt.sample_id) || null;
      return {
        code: rt.test_code || (s && s.testCode) || '',
        name: rt.test_name || (s && s.test) || '',
        sample_id: rt.sample_id,
        status: s ? s.status : '',
        results: s ? s.results : [],
        result_text: s ? s.result_text : '',
        price: s ? Number(s.price) || 0 : 0,
        sampleRow: s
      };
    });
    const print_count = this.data.printLogs.filter(p => Number(p.report_id) === Number(report.id)).length;
    return {
      id: report.id,
      report_number: report.report_number,
      patient: report.patient,
      phone: report.phone || '',
      age: report.age == null ? null : Number(report.age),
      gender: report.gender || '',
      file_number: report.file_number || '',
      doctor_name: report.doctor_name || '',
      date: report.date,
      time: report.time || '',
      notes: report.notes || '',
      status: report.status,
      first_printed_at: report.first_printed_at || null,
      delivery_date: report.first_printed_at || null,
      print_count,
      snapshot: report.snapshot || null,
      created_by: report.created_by || '',
      updated_by: report.updated_by || '',
      created_at: report.created_at || nowISO(),
      updated_at: report.updated_at || nowISO(),
      total_price: tests.reduce((sum, t) => sum + (Number(t.price) || 0), 0),
      tests
    };
  }

  async getReports() {
    const rows = this.data.reports
      .slice()
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.report_number).localeCompare(String(a.report_number)))
      .map(r => this.buildReportObj(r));
    for (const report of rows) {
      report.print_count = this.data.printLogs.filter(p => Number(p.report_id) === Number(report.id)).length;
    }
    return rows;
  }

  async getReport(id) {
    const report = this.data.reports.find(r => Number(r.id) === Number(id));
    return report ? this.buildReportObj(report) : null;
  }

  async getReportByNumber(number) {
    const report = this.data.reports.find(r => r.report_number === number);
    return report ? this.buildReportObj(report) : null;
  }

  async createReport(input, user) {
    const number = this.nextReportNumber();
    const data = normalizeReportInput(input, null);
    let fileNumber = data.fileNumber;
    if (!fileNumber) {
      const existing = searchPatientRecords(this.allSamples(), await this.getReports())
        .find(p => normalizeText(p.patient) === normalizeText(data.patient)
          && (!data.phone || !p.phone || normalizeText(p.phone) === normalizeText(data.phone))
          && p.file_number);
      fileNumber = existing ? existing.file_number : '';
    }
    if (!fileNumber) fileNumber = 'PT-' + String(reportSeqFromNumber(number)).padStart(5, '0');
    const report = {
      id: this.data.reports.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1,
      report_number: number,
      patient: data.patient || 'مريض',
      phone: data.phone,
      age: data.age,
      gender: data.gender || 'ذكر',
      file_number: fileNumber,
      doctor_name: data.doctorName || (this.data.meta.doctor || ''),
      date: data.date || new Date().toISOString().slice(0, 10),
      time: data.time || nowISO().slice(11, 16),
      notes: data.notes,
      status: 'Draft',
      first_printed_at: null,
      snapshot: null,
      created_by: user ? user.username : '',
      updated_by: user ? user.username : '',
      created_at: nowISO(),
      updated_at: nowISO()
    };
    this.data.reports.push(report);
    const testsIn = Array.isArray(input && input.tests) ? input.tests : [];
    if (testsIn.length === 0) throw new Error('يجب اختيار تحليل واحد على الأقل.');
    const samples = [];
    for (let i = 0; i < testsIn.length; i++) {
      const t = testsIn[i] || {};
      const created = await this.createSample({
        patient: report.patient,
        phone: report.phone,
        age: report.age,
        gender: report.gender,
        fileNumber: report.file_number,
        reportId: report.id,
        testCode: txt(t.code, 30) || 'CUSTOM',
        test: txt(t.name, 200) || txt(t.code, 30) || 'تحليل',
        price: t.price,
        status: 'pending',
        date: report.date,
        time: report.time,
        results: blankResultsForTest(txt(t.code, 30), report.gender),
        resultText: '',
        notes: ''
      });
      samples.push(created.sample);
      this.data.reportTests.push({
        report_id: report.id,
        sample_id: created.sample.id,
        test_code: txt(t.code, 30) || 'CUSTOM',
        test_name: txt(t.name, 200) || created.sample.test,
        sort_order: i
      });
    }
    this.addAudit(report.id, user, 'report_created', { report_number: report.report_number, tests: samples.map(s => s.id) });
    const revision = this.bumpRevision();
    return { report: this.buildReportObj(report), samples, revision };
  }

  async updateReport(id, input, user) {
    const report = this.data.reports.find(r => Number(r.id) === Number(id));
    if (!report) return null;
    const data = normalizeReportInput(input, report);
    const before = this.buildReportObj(report);
    report.patient = data.patient || report.patient;
    report.phone = data.phone;
    report.age = data.age;
    report.gender = data.gender || report.gender;
    report.file_number = data.fileNumber || report.file_number;
    report.doctor_name = data.doctorName || report.doctor_name;
    report.notes = data.notes;
    report.updated_by = user ? user.username : '';
    report.updated_at = nowISO();
    this.addAudit(report.id, user, 'report_updated', { before: { patient: before.patient, doctor_name: before.doctor_name, notes: before.notes }, after: { patient: report.patient, doctor_name: report.doctor_name, notes: report.notes } });
    const revision = this.bumpRevision();
    return { report: this.buildReportObj(report), revision };
  }

  async recordPrint(id, user) {
    const report = this.data.reports.find(r => Number(r.id) === Number(id));
    if (!report) return null;
    if (!['Final', 'Delivered'].includes(report.status)) {
      const err = new Error('التقرير يجب أن يكون Final أو Delivered قبل الطباعة.');
      err.code = 'INVALID_STATUS';
      throw err;
    }
    const printedAt = nowISO();
    const wasFirstPrint = !report.first_printed_at;
    if (!report.first_printed_at) report.first_printed_at = printedAt;
    if (report.status === 'Final') report.status = 'Delivered';
    report.updated_by = user ? user.username : '';
    report.updated_at = printedAt;
    const full = this.buildReportObj(report);
    if (!report.snapshot) report.snapshot = buildSnapshot(report, full.tests);
    this.data.printLogs.push({
      id: this.data.printLogs.reduce((m, p) => Math.max(m, Number(p.id) || 0), 0) + 1,
      report_id: report.id,
      report_number: report.report_number,
      printed_at: printedAt,
      user_id: user && user.id ? Number(user.id) : null,
      username: user ? user.username : '',
      user_name: user ? user.name : ''
    });
    this.addAudit(report.id, user, 'report_printed', { printed_at: printedAt, first_print: wasFirstPrint });
    const revision = this.bumpRevision();
    return { report: this.buildReportObj(report), revision, print: { printed_at: printedAt, first_printed_at: report.first_printed_at, print_count: this.data.printLogs.filter(p => Number(p.report_id) === report.id).length } };
  }

  async setReportStatus(id, status, user) {
    if (!REPORT_STATUSES.includes(status)) {
      const err = new Error('حالة التقرير غير صحيحة.');
      err.code = 'INVALID_STATUS';
      throw err;
    }
    const report = this.data.reports.find(r => Number(r.id) === Number(id));
    if (!report) return null;
    const before = report.status;
    report.status = status;
    report.updated_by = user ? user.username : '';
    report.updated_at = nowISO();
    this.addAudit(report.id, user, 'status_changed', { from: before, to: status });
    const revision = this.bumpRevision();
    return { report: this.buildReportObj(report), revision };
  }

  async getPrintLogs(reportId) {
    return this.data.printLogs
      .filter(p => reportId == null || Number(p.report_id) === Number(reportId))
      .slice()
      .sort((a, b) => String(b.printed_at).localeCompare(String(a.printed_at)));
  }

  async getAuditLogs(reportId) {
    return this.data.auditLogs
      .filter(a => reportId == null || Number(a.report_id) === Number(reportId))
      .slice()
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  }

  async searchPatients(query) {
    const reports = await this.getReports();
    return searchPatientRecords(this.allSamples(), reports)
      .filter(p => matchesQuery([p.patient, p.phone, p.file_number, p.report_number, p.doctor_name].join(' '), query))
      .slice(0, 20);
  }

  async publicVerify(number) {
    const report = await this.getReportByNumber(String(number || '').trim());
    if (!report) return null;
    return {
      report_number: report.report_number,
      patient: report.patient,
      age: report.age,
      gender: report.gender,
      file_number: report.file_number,
      doctor_name: report.doctor_name,
      status: report.status,
      first_printed_at: report.first_printed_at,
      tests: report.tests.map(t => ({ name: t.name, code: t.code }))
    };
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
        file_number text DEFAULT '',
        report_id integer,
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      ALTER TABLE samples ADD COLUMN IF NOT EXISTS file_number text DEFAULT '';
      ALTER TABLE samples ADD COLUMN IF NOT EXISTS report_id integer;
      CREATE TABLE IF NOT EXISTS meta (
        key text PRIMARY KEY,
        value jsonb NOT NULL
      );
      CREATE SEQUENCE IF NOT EXISTS sample_seq;

      CREATE TABLE IF NOT EXISTS reports (
        id serial PRIMARY KEY,
        report_number text UNIQUE NOT NULL,
        patient text NOT NULL,
        phone text DEFAULT '',
        age integer,
        gender text DEFAULT '',
        file_number text DEFAULT '',
        doctor_name text DEFAULT '',
        date text NOT NULL,
        time text NOT NULL DEFAULT '00:00',
        notes text DEFAULT '',
        status text NOT NULL DEFAULT 'Draft',
        first_printed_at timestamptz,
        snapshot jsonb,
        print_count integer NOT NULL DEFAULT 0,
        created_by text DEFAULT '',
        updated_by text DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE SEQUENCE IF NOT EXISTS report_seq;
      CREATE TABLE IF NOT EXISTS report_tests (
        report_id integer NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
        sample_id text NOT NULL REFERENCES samples(id) ON DELETE CASCADE,
        test_code text NOT NULL DEFAULT '',
        test_name text NOT NULL DEFAULT '',
        sort_order integer NOT NULL DEFAULT 0,
        PRIMARY KEY (report_id, sample_id)
      );
      CREATE TABLE IF NOT EXISTS print_logs (
        id serial PRIMARY KEY,
        report_id integer REFERENCES reports(id) ON DELETE CASCADE,
        report_number text DEFAULT '',
        printed_at timestamptz NOT NULL DEFAULT now(),
        user_id integer REFERENCES users(id) ON DELETE SET NULL,
        username text DEFAULT '',
        user_name text DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS audit_logs (
        id serial PRIMARY KEY,
        report_id integer REFERENCES reports(id) ON DELETE CASCADE,
        user_id integer REFERENCES users(id) ON DELETE SET NULL,
        username text DEFAULT '',
        action text NOT NULL,
        details jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS doctors (
        id serial PRIMARY KEY,
        name text UNIQUE NOT NULL,
        specialty text DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS test_catalog (
        code text PRIMARY KEY,
        name text NOT NULL,
        group_name text DEFAULT '',
        price numeric(10,2) NOT NULL DEFAULT 0,
        sample_type text DEFAULT '',
        tat text DEFAULT '',
        parameters jsonb NOT NULL DEFAULT '[]'::jsonb,
        updated_at timestamptz NOT NULL DEFAULT now()
      );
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
      ['logoText', 'SL'],
      ['lastBackup', null],
      ['revision', 0]
    ];
    for (const [key, value] of metaDefaults) {
      await this.pool.query(
        'INSERT INTO meta (key, value) VALUES ($1, $2::jsonb) ON CONFLICT (key) DO NOTHING',
        [key, JSON.stringify(value)]
      );
    }
    await this.pool.query(
      `INSERT INTO doctors (name, specialty) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING`,
      ['الدكتور عصام صقر', 'مدير المعمل']
    );

    const samplesCount = await this.pool.query('SELECT COUNT(*)::int AS c FROM samples');
    if (samplesCount.rows[0].c === 0) {
      const seed = readSeed();
      for (const s of seed) await this.insertSeedSample(s);
    }
    await this.syncSequence();
    await this.syncReportSequence();
  }

  async insertSeedSample(s) {
    await this.pool.query(
      `INSERT INTO samples (id, patient, phone, age, gender, test_code, test, status, date, time, price, results, result_text, notes, file_number)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15)
       ON CONFLICT (id) DO NOTHING`,
      [s.id, s.patient, s.phone, s.age, s.gender, s.testCode, s.test, s.status, s.date, s.time,
       s.price, JSON.stringify(s.results), s.resultText, s.notes, s.fileNumber || '']
    );
  }

  async syncSequence() {
    const r = await this.pool.query(
      `SELECT COALESCE(MAX(NULLIF(regexp_replace(id, '[^0-9]', '', 'g'), '')::int), 842) AS m FROM samples`
    );
    const next = Math.max(842, r.rows[0].m || 842) + 1;
    await this.pool.query('SELECT setval(\'sample_seq\', $1, false)', [next]);
  }

  async syncReportSequence() {
    const r = await this.pool.query(
      `SELECT COALESCE(MAX(NULLIF(regexp_replace(report_number, '[^0-9]', '', 'g'), '')::int), 0) AS m FROM reports`
    );
    const next = Math.max(0, r.rows[0].m || 0);
    await this.pool.query('SELECT setval(\'report_seq\', $1, false)', [next <= 0 ? 1 : next]);
  }

  async bumpRevision(client) {
    const runner = client || this.pool;
    const r = await runner.query(
      `UPDATE meta SET value = to_jsonb(((value::text)::int + 1)) WHERE key = 'revision' RETURNING (value::text)::int AS rev`
    );
    return r.rows[0] ? r.rows[0].rev : 0;
  }

  async verifyUser(username, password) {
    const r = await this.pool.query('SELECT * FROM users WHERE lower(username) = lower($1)', [String(username || '').trim()]);
    const u = r.rows[0];
    if (!u || !verifyPassword(password, u.password_hash)) return null;
    return publicUser({ id: u.id, username: u.username, name: u.name, role: u.role, role_label: u.role_label, avatar: u.avatar });
  }

  async listUsers() {
    const r = await this.pool.query('SELECT id, username, name, role, role_label, avatar FROM users ORDER BY id');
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
      `SELECT u.id, u.username, u.name, u.role, u.role_label, u.avatar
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
      fileNumber: r.file_number || '',
      reportId: r.report_id == null ? null : Number(r.report_id),
      updatedAt: r.updated_at
    };
  }

  reportFromRow(r) {
    return {
      id: Number(r.id),
      report_number: r.report_number,
      patient: r.patient,
      phone: r.phone || '',
      age: r.age == null ? null : Number(r.age),
      gender: r.gender || '',
      file_number: r.file_number || '',
      doctor_name: r.doctor_name || '',
      date: r.date,
      time: r.time || '',
      notes: r.notes || '',
      status: r.status,
      first_printed_at: r.first_printed_at || null,
      delivery_date: r.first_printed_at || null,
      snapshot: r.snapshot || null,
      print_count: Number(r.print_count) || 0,
      created_by: r.created_by || '',
      updated_by: r.updated_by || '',
      created_at: r.created_at,
      updated_at: r.updated_at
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
        logoText: meta.logoText || 'SL',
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
      `INSERT INTO samples (id, patient, phone, age, gender, test_code, test, status, date, time, price, results, result_text, notes, file_number, report_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16) RETURNING *`,
      [id, data.patient, data.phone, data.age, data.gender, data.testCode, data.test, data.status,
       data.date, data.time, data.price, JSON.stringify(data.results), data.resultText, data.notes,
       data.fileNumber, data.reportId]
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
              date=$8, time=$9, price=$10, results=$11::jsonb, result_text=$12, notes=$13,
              file_number=$14, report_id=$15, updated_at=now()
        WHERE id=$16 RETURNING *`,
      [merged.patient, merged.phone, merged.age, merged.gender, merged.testCode, merged.test, merged.status,
       merged.date, merged.time, merged.price, JSON.stringify(merged.results), merged.resultText, merged.notes,
       merged.fileNumber, merged.reportId, id]
    );
    const revision = await this.bumpRevision();
    return { sample: this.sampleFromRow(r.rows[0]), revision };
  }

  async resetDemo() {
    await this.pool.query('BEGIN');
    try {
      await this.pool.query('DELETE FROM reports');
      await this.pool.query('DELETE FROM samples');
      for (const s of readSeed()) await this.insertSeedSample(s);
      await this.syncSequence();
      await this.syncReportSequence();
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
        `INSERT INTO samples (id, patient, phone, age, gender, test_code, test, status, date, time, price, results, result_text, notes, file_number)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15)
         ON CONFLICT (id) DO NOTHING`,
        [String(raw.id), data.patient, data.phone, data.age, data.gender, data.testCode, data.test, data.status,
         data.date, data.time, data.price, JSON.stringify(data.results), data.resultText, data.notes, data.fileNumber]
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

  // -------------------- V3: catalog / doctors / reports --------------------
  async getCatalog() {
    const r = await this.pool.query(
      `SELECT code, name, group_name AS "group", price, sample_type AS "sampleType", tat, parameters FROM test_catalog`
    );
    return mergeCatalog(r.rows.map(row => ({
      code: row.code,
      name: row.name,
      group: row.group,
      price: Number(row.price) || 0,
      sampleType: row.sampleType || '',
      tat: row.tat || '',
      parameters: row.parameters || []
    })));
  }

  async saveCatalog(test) {
    const code = txt(test && test.code, 30);
    if (!code) throw new Error('Test code is required');
    const clean = {
      code,
      name: txt(test.name, 200),
      group: txt(test.group, 100) || 'أخرى',
      price: Math.max(0, Number(test.price) || 0),
      sampleType: txt(test.sampleType, 100),
      tat: txt(test.tat, 80),
      parameters: Array.isArray(test.parameters) ? test.parameters.slice(0, 300).map(p => ({
        key: txt(p.key, 80),
        name: txt(p.name, 200),
        unit: txt(p.unit, 60),
        ref: txt(p.ref, 160),
        low: p.low === '' || p.low == null ? null : Number(p.low),
        high: p.high === '' || p.high == null ? null : Number(p.high),
        lowF: p.lowF === '' || p.lowF == null ? null : Number(p.lowF),
        highF: p.highF === '' || p.highF == null ? null : Number(p.highF),
        type: ['number', 'text', 'select'].includes(p.type) ? p.type : 'number',
        options: Array.isArray(p.options) ? p.options.slice(0, 50).map(o => txt(o, 100)) : [],
        step: txt(p.step, 20) || '1'
      })) : []
    };
    await this.pool.query(
      `INSERT INTO test_catalog (code, name, group_name, price, sample_type, tat, parameters, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,now())
       ON CONFLICT (code) DO UPDATE SET name=$2, group_name=$3, price=$4, sample_type=$5, tat=$6, parameters=$7::jsonb, updated_at=now()`,
      [clean.code, clean.name, clean.group, clean.price, clean.sampleType, clean.tat, JSON.stringify(clean.parameters)]
    );
    return clean;
  }

  async listDoctors() {
    const r = await this.pool.query('SELECT id, name, specialty FROM doctors ORDER BY name');
    return r.rows;
  }

  async addDoctor(input) {
    const name = txt(input && input.name, 160);
    if (!name) throw new Error('Doctor name is required');
    const r = await this.pool.query(
      `INSERT INTO doctors (name, specialty) VALUES ($1,$2)
       ON CONFLICT (name) DO UPDATE SET specialty = EXCLUDED.specialty
       RETURNING id, name, specialty`,
      [name, txt(input.specialty, 120)]
    );
    return r.rows[0];
  }

  async nextReportNumber() {
    const r = await this.pool.query('SELECT nextval(\'report_seq\')::int AS n');
    return makeReportNumber(new Date().getFullYear(), r.rows[0].n);
  }

  async addAudit(reportId, user, action, details, client) {
    const runner = client || this.pool;
    await runner.query(
      `INSERT INTO audit_logs (report_id, user_id, username, action, details)
       VALUES ($1,$2,$3,$4,$5::jsonb)`,
      [Number(reportId), user && user.id ? Number(user.id) : null, user ? user.username : '', txt(action, 80), JSON.stringify(details || {})]
    );
  }

  reportFromRows(reportRow, testRows, printCount) {
    const report = this.reportFromRow(reportRow);
    const tests = testRows.map(row => ({
      code: row.rt_code || row.test_code || '',
      name: row.rt_name || row.test_name || '',
      sample_id: row.sample_id,
      status: row.sample_status || '',
      results: row.results || [],
      result_text: row.result_text || '',
      price: Number(row.price) || 0,
      sampleRow: this.sampleFromRow(row)
    }));
    return Object.assign({}, report, {
      print_count: Number(printCount) || 0,
      total_price: tests.reduce((sum, t) => sum + (Number(t.price) || 0), 0),
      tests
    });
  }

  async getReport(id) {
    const rr = await this.pool.query('SELECT * FROM reports WHERE id = $1', [Number(id)]);
    if (!rr.rows[0]) return null;
    const tq = await this.pool.query(
      `SELECT rt.sample_id, rt.test_code AS rt_code, rt.test_name AS rt_name,
              s.id, s.patient, s.phone, s.age, s.gender, s.test_code, s.test, s.status AS sample_status,
              s.date, s.time, s.price, s.results, s.result_text, s.notes, s.file_number, s.report_id, s.updated_at
         FROM report_tests rt JOIN samples s ON s.id = rt.sample_id
        WHERE rt.report_id = $1
        ORDER BY rt.sort_order`,
      [Number(id)]
    );
    const cq = await this.pool.query('SELECT COUNT(*)::int AS c FROM print_logs WHERE report_id = $1', [Number(id)]);
    return this.reportFromRows(rr.rows[0], tq.rows, cq.rows[0].c);
  }

  async getReportByNumber(number) {
    const rr = await this.pool.query('SELECT id FROM reports WHERE report_number = $1', [String(number || '').trim()]);
    return rr.rows[0] ? this.getReport(rr.rows[0].id) : null;
  }

  async getReports() {
    const r = await this.pool.query('SELECT id FROM reports ORDER BY date DESC, report_number DESC');
    const out = [];
    for (const row of r.rows) out.push(await this.getReport(row.id));
    return out.filter(Boolean);
  }

  async createReport(input, user) {
    const testsIn = Array.isArray(input && input.tests) ? input.tests : [];
    if (testsIn.length === 0) throw new Error('يجب اختيار تحليل واحد على الأقل.');
    const number = await this.nextReportNumber();
    const data = normalizeReportInput(input, null);
    let fileNumber = data.fileNumber;
    if (!fileNumber) {
      const [samplesRes, reports] = await Promise.all([this.getSamples().then(x => x.samples), this.getReports()]);
      const existing = searchPatientRecords(samplesRes, reports)
        .find(p => normalizeText(p.patient) === normalizeText(data.patient)
          && (!data.phone || !p.phone || normalizeText(p.phone) === normalizeText(data.phone))
          && p.file_number);
      fileNumber = existing ? existing.file_number : '';
    }
    if (!fileNumber) fileNumber = 'PT-' + String(reportSeqFromNumber(number)).padStart(5, '0');
    const rr = await this.pool.query(
      `INSERT INTO reports (report_number, patient, phone, age, gender, file_number, doctor_name, date, time, notes, status, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Draft',$11,$11) RETURNING *`,
      [number, data.patient || 'مريض', data.phone, data.age, data.gender || 'ذكر', fileNumber,
       data.doctorName || 'الدكتور عصام صقر', data.date || new Date().toISOString().slice(0, 10),
       data.time || nowISO().slice(11, 16), data.notes, user ? user.username : '']
    );
    const reportId = rr.rows[0].id;
    const samples = [];
    for (let i = 0; i < testsIn.length; i++) {
      const t = testsIn[i] || {};
      const created = await this.createSample({
        patient: rr.rows[0].patient,
        phone: rr.rows[0].phone,
        age: rr.rows[0].age,
        gender: rr.rows[0].gender,
        fileNumber: rr.rows[0].file_number,
        reportId,
        testCode: txt(t.code, 30) || 'CUSTOM',
        test: txt(t.name, 200) || txt(t.code, 30) || 'تحليل',
        price: t.price,
        status: 'pending',
        date: rr.rows[0].date,
        time: rr.rows[0].time,
        results: blankResultsForTest(txt(t.code, 30), rr.rows[0].gender),
        resultText: '',
        notes: ''
      });
      samples.push(created.sample);
      await this.pool.query(
        `INSERT INTO report_tests (report_id, sample_id, test_code, test_name, sort_order)
         VALUES ($1,$2,$3,$4,$5) ON CONFLICT (report_id, sample_id) DO NOTHING`,
        [reportId, created.sample.id, txt(t.code, 30) || 'CUSTOM', txt(t.name, 200) || created.sample.test, i]
      );
    }
    await this.addAudit(reportId, user, 'report_created', { report_number: number, tests: samples.map(s => s.id) });
    const revision = await this.bumpRevision();
    return { report: await this.getReport(reportId), samples, revision };
  }

  async updateReport(id, input, user) {
    const current = await this.pool.query('SELECT * FROM reports WHERE id = $1', [Number(id)]);
    if (!current.rows[0]) return null;
    const data = normalizeReportInput(input, this.reportFromRow(current.rows[0]));
    await this.pool.query(
      `UPDATE reports SET patient=$1, phone=$2, age=$3, gender=$4, file_number=$5, doctor_name=$6,
              notes=$7, updated_by=$8, updated_at=now()
        WHERE id=$9`,
      [data.patient || current.rows[0].patient, data.phone, data.age, data.gender || current.rows[0].gender,
       data.fileNumber || current.rows[0].file_number, data.doctorName || current.rows[0].doctor_name,
       data.notes, user ? user.username : '', Number(id)]
    );
    await this.addAudit(id, user, 'report_updated', { after: { patient: data.patient, doctor_name: data.doctorName, notes: data.notes } });
    const revision = await this.bumpRevision();
    return { report: await this.getReport(id), revision };
  }

  async recordPrint(id, user) {
    const client = await this.pool.connect();
    let printedAtISO = null;
    let firstPrint = false;
    try {
      await client.query('BEGIN');
      const rr = await client.query('SELECT * FROM reports WHERE id = $1 FOR UPDATE', [Number(id)]);
      if (!rr.rows[0]) { await client.query('ROLLBACK'); return null; }
      const report = rr.rows[0];
      if (!['Final', 'Delivered'].includes(report.status)) {
        await client.query('ROLLBACK');
        const err = new Error('التقرير يجب أن يكون Final أو Delivered قبل الطباعة.');
        err.code = 'INVALID_STATUS';
        throw err;
      }
      const printedAt = new Date().toISOString();
      printedAtISO = printedAt;
      firstPrint = !report.first_printed_at;
      const first = report.first_printed_at || printedAt;
      const newStatus = report.status === 'Final' ? 'Delivered' : report.status;
      await client.query(
        `UPDATE reports SET first_printed_at=$1, status=$2, print_count=COALESCE(print_count,0)+1, updated_by=$3, updated_at=$4 WHERE id=$5`,
        [first, newStatus, user ? user.username : '', printedAt, Number(id)]
      );
      await client.query(
        `INSERT INTO print_logs (report_id, report_number, printed_at, user_id, username, user_name)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [Number(id), report.report_number, printedAt, user && user.id ? Number(user.id) : null,
         user ? user.username : '', user ? user.name : '']
      );
      // Snapshot is written once, from the joined view read outside the locked row.
      await client.query('COMMIT');
    } catch (e) {
      if (client) { try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ } }
      throw e;
    } finally {
      client.release();
    }
    const full = await this.getReport(id);
    if (full && !full.snapshot) {
      await this.pool.query('UPDATE reports SET snapshot = $1::jsonb WHERE id = $2 AND snapshot IS NULL',
        [JSON.stringify(buildSnapshot(full, full.tests)), Number(id)]);
    }
    await this.addAudit(id, user, 'report_printed', { printed_at: printedAtISO || new Date().toISOString(), first_print: firstPrint });
    const revision = await this.bumpRevision();
    const finalReport = await this.getReport(id);
    return {
      report: finalReport,
      revision,
      print: {
        printed_at: printedAtISO || new Date().toISOString(),
        first_printed_at: finalReport ? finalReport.first_printed_at : null,
        print_count: finalReport ? finalReport.print_count : 0
      }
    };
  }

  async setReportStatus(id, status, user) {
    if (!REPORT_STATUSES.includes(status)) {
      const err = new Error('حالة التقرير غير صحيحة.');
      err.code = 'INVALID_STATUS';
      throw err;
    }
    const current = await this.pool.query('SELECT status FROM reports WHERE id = $1', [Number(id)]);
    if (!current.rows[0]) return null;
    await this.pool.query(
      `UPDATE reports SET status=$1, updated_by=$2, updated_at=now() WHERE id=$3`,
      [status, user ? user.username : '', Number(id)]
    );
    await this.addAudit(id, user, 'status_changed', { from: current.rows[0].status, to: status });
    const revision = await this.bumpRevision();
    return { report: await this.getReport(id), revision };
  }

  async getPrintLogs(reportId) {
    const sql = reportId == null
      ? 'SELECT * FROM print_logs ORDER BY printed_at DESC'
      : 'SELECT * FROM print_logs WHERE report_id = $1 ORDER BY printed_at DESC';
    const r = await this.pool.query(sql, reportId == null ? [] : [Number(reportId)]);
    return r.rows.map(row => ({
      id: row.id,
      report_id: row.report_id,
      report_number: row.report_number,
      printed_at: row.printed_at,
      user_id: row.user_id,
      username: row.username,
      user_name: row.user_name
    }));
  }

  async getAuditLogs(reportId) {
    const sql = reportId == null
      ? 'SELECT * FROM audit_logs ORDER BY created_at DESC'
      : 'SELECT * FROM audit_logs WHERE report_id = $1 ORDER BY created_at DESC';
    const r = await this.pool.query(sql, reportId == null ? [] : [Number(reportId)]);
    return r.rows.map(row => ({
      id: row.id,
      report_id: row.report_id,
      user_id: row.user_id,
      username: row.username,
      action: row.action,
      details: row.details || {},
      created_at: row.created_at
    }));
  }

  async searchPatients(query) {
    const [samples, reports] = await Promise.all([
      this.getSamples().then(x => x.samples),
      this.getReports()
    ]);
    return searchPatientRecords(samples, reports)
      .filter(p => matchesQuery([p.patient, p.phone, p.file_number, p.report_number, p.doctor_name].join(' '), query))
      .slice(0, 20);
  }

  async publicVerify(number) {
    const report = await this.getReportByNumber(number);
    if (!report) return null;
    return {
      report_number: report.report_number,
      patient: report.patient,
      age: report.age,
      gender: report.gender,
      file_number: report.file_number,
      doctor_name: report.doctor_name,
      status: report.status,
      first_printed_at: report.first_printed_at,
      tests: report.tests.map(t => ({ name: t.name, code: t.code }))
    };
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
  REPORT_STATUSES,
  buildSnapshot
};

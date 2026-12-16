'use strict';

const express = require('express');
const path = require('path');
const QRCode = require('qrcode');
const { createStore } = require('./store');

const ROOT = path.join(__dirname, '..');
const COOKIE_NAME = 'saqr_session';
const COOKIE_SECURE = process.env.COOKIE_SECURE === '1' ||
  (process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== '0');

const store = createStore();
const ready = store.init().catch(err => {
  console.error('[saqr-lab] storage init failed:', err);
  throw err;
});

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use((req, res, next) => {
  ready.then(() => next()).catch(next);
});

// ----------------------------- helpers -----------------------------
function ah(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) {
      try {
        out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
      } catch (e) {
        out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
      }
    }
  }
  return out;
}

function sessionCookie(token, maxAgeMs) {
  const bits = [
    COOKIE_NAME + '=' + encodeURIComponent(token),
    'Path=/',
    'HttpOnly',
    'SameSite=Lax'
  ];
  if (maxAgeMs) bits.push('Max-Age=' + Math.floor(maxAgeMs / 1000));
  if (COOKIE_SECURE) bits.push('Secure');
  return bits.join('; ');
}

function clearCookie() {
  const bits = [COOKIE_NAME + '=', 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (COOKIE_SECURE) bits.push('Secure');
  return bits.join('; ');
}

function txt(value, max) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function localDate(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function localTime(d) {
  d = d || new Date();
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function baseUrl(req) {
  return req.protocol + '://' + (req.get('host') || 'localhost');
}

function filterReports(reports, query) {
  let rows = Array.isArray(reports) ? reports.slice() : [];
  const q = txt(query.q, 120).toLowerCase();
  const from = txt(query.dateFrom, 10);
  const to = txt(query.dateTo, 10);
  const doctor = txt(query.doctor, 120).toLowerCase();
  const status = txt(query.status, 30);
  const op = txt(query.printCountOp, 10) || 'all';
  const count = parseInt(query.printCount, 10);
  if (q) rows = rows.filter(r => [r.report_number, r.patient, r.phone, r.file_number, r.doctor_name, (r.tests || []).map(t => t.name).join(' ')].join(' ').toLowerCase().includes(q));
  if (from) rows = rows.filter(r => String(r.date) >= from);
  if (to) rows = rows.filter(r => String(r.date) <= to);
  if (doctor) rows = rows.filter(r => String(r.doctor_name || '').toLowerCase().includes(doctor));
  if (status) rows = rows.filter(r => r.status === status);
  if (Number.isFinite(count) && op !== 'all') {
    rows = rows.filter(r => {
      const n = Number(r.print_count) || 0;
      if (op === 'lt') return n < count;
      if (op === 'lte') return n <= count;
      if (op === 'gt') return n > count;
      if (op === 'gte') return n >= count;
      return n === count;
    });
  }
  const sort = txt(query.sort, 30) || 'delivery_desc';
  rows.sort((a, b) => {
    if (sort === 'delivery_asc') return String(a.delivery_date || '').localeCompare(String(b.delivery_date || ''));
    if (sort === 'print_desc') return (Number(b.print_count) || 0) - (Number(a.print_count) || 0);
    if (sort === 'print_asc') return (Number(a.print_count) || 0) - (Number(b.print_count) || 0);
    if (sort === 'patient_asc') return String(a.patient || '').localeCompare(String(b.patient || ''));
    if (sort === 'date_asc') return String(a.date || '').localeCompare(String(b.date || ''));
    return String(b.delivery_date || b.date || '').localeCompare(String(a.delivery_date || a.date || ''));
  });
  return rows;
}

const loginAttempts = new Map();
function loginRateLimit(req, res, next) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  let entry = loginAttempts.get(key);
  if (!entry || entry.reset < now) {
    entry = { count: 0, reset: now + 10 * 60 * 1000 };
    loginAttempts.set(key, entry);
  }
  entry.count++;
  if (entry.count > 30) {
    return res.status(429).json({ error: 'محاولات دخول كثيرة. يرجى المحاولة بعد بضع دقائق.' });
  }
  next();
}

async function requireAuth(req, res, next) {
  try {
    const token = parseCookies(req)[COOKIE_NAME];
    if (!token) return res.status(401).json({ error: 'غير مسجل الدخول.' });
    const user = await store.getSessionUser(token);
    if (!user) return res.status(401).json({ error: 'انتهت الجلسة. يرجى تسجيل الدخول مجددًا.' });
    req.user = user;
    req.sessionToken = token;
    next();
  } catch (e) {
    next(e);
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'هذه العملية متاحة للمدير فقط.' });
  }
  next();
}

// ----------------------------- auth -----------------------------
app.post('/api/auth/login', loginRateLimit, ah(async (req, res) => {
  const username = txt(req.body && req.body.username, 60);
  const password = String((req.body && req.body.password) || '');
  const remember = !!(req.body && req.body.remember);
  if (!username || !password) {
    return res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور.' });
  }
  const user = await store.verifyUser(username, password);
  if (!user) {
    return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
  }
  const session = await store.createSession(user, remember);
  res.append('Set-Cookie', sessionCookie(session.token, session.maxAgeMs));
  res.json({ user });
}));

app.post('/api/auth/logout', ah(async (req, res) => {
  const token = parseCookies(req)[COOKIE_NAME];
  if (token) await store.deleteSession(token);
  res.append('Set-Cookie', clearCookie());
  res.json({ ok: true });
}));

app.get('/api/auth/me', ah(async (req, res) => {
  const token = parseCookies(req)[COOKIE_NAME];
  const user = token ? await store.getSessionUser(token) : null;
  res.json({ user: user || null });
}));

// ----------------------------- data -----------------------------
app.get('/api/state', requireAuth, ah(async (req, res) => {
  res.json(await store.getState());
}));

app.get('/api/samples', requireAuth, ah(async (req, res) => {
  res.json(await store.getSamples());
}));

app.post('/api/samples', requireAuth, ah(async (req, res) => {
  const body = req.body || {};
  const patient = txt(body.patient, 120);
  const test = txt(body.test, 160);
  if (!patient) return res.status(400).json({ error: 'اسم المريض مطلوب.' });
  if (!test) return res.status(400).json({ error: 'نوع التحليل مطلوب.' });
  const age = body.age === null || body.age === '' || body.age === undefined
    ? null
    : Math.max(0, Math.min(130, parseInt(body.age, 10) || 0));
  const result = await store.createSample({
    patient,
    phone: txt(body.phone, 30),
    age,
    gender: body.gender === 'أنثى' ? 'أنثى' : 'ذكر',
    testCode: txt(body.testCode, 30) || 'CUSTOM',
    test,
    status: 'pending',
    date: txt(body.date, 10) || localDate(),
    time: txt(body.time, 5) || localTime(),
    price: Math.max(0, Number(body.price) || 0),
    results: Array.isArray(body.results) ? body.results : [],
    resultText: txt(body.resultText, 2000),
    notes: txt(body.notes, 1000)
  });
  res.status(201).json(result);
}));

app.patch('/api/samples/:id', requireAuth, ah(async (req, res) => {
  const body = req.body || {};
  if (body.status && !['pending', 'review', 'done'].includes(body.status)) {
    return res.status(400).json({ error: 'حالة التحليل غير صحيحة.' });
  }
  if (body.results !== undefined && !Array.isArray(body.results)) {
    return res.status(400).json({ error: 'صيغة النتائج غير صحيحة.' });
  }
  const patch = {};
  for (const key of ['patient', 'phone', 'age', 'gender', 'testCode', 'test', 'status', 'price', 'results', 'resultText', 'notes']) {
    if (Object.prototype.hasOwnProperty.call(body, key)) patch[key] = body[key];
  }
  const result = await store.updateSample(String(req.params.id), patch);
  if (!result) return res.status(404).json({ error: 'لم يتم العثور على العينة.' });
  res.json(result);
}));

app.get('/api/users', requireAuth, requireAdmin, ah(async (req, res) => {
  res.json({ users: await store.listUsers() });
}));

app.post('/api/admin/users/:username/password', requireAuth, requireAdmin, ah(async (req, res) => {
  const username = txt(req.params.username, 60);
  const password = String((req.body && req.body.password) || '');
  if (password.length < 8) {
    return res.status(400).json({ error: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.' });
  }
  const ok = await store.setPassword(username, password);
  if (!ok) return res.status(404).json({ error: 'المستخدم غير موجود.' });
  res.json({ ok: true });
}));

// ----------------------------- admin -----------------------------
app.post('/api/admin/reset', requireAuth, requireAdmin, ah(async (req, res) => {
  res.json(await store.resetDemo());
}));

app.post('/api/admin/import', requireAuth, requireAdmin, ah(async (req, res) => {
  const samples = req.body && req.body.samples;
  if (!Array.isArray(samples)) return res.status(400).json({ error: 'صيغة البيانات غير صحيحة.' });
  const result = await store.importSamples(samples);
  res.json(result);
}));

app.post('/api/admin/backup', requireAuth, requireAdmin, ah(async (req, res) => {
  const exportedAt = new Date().toISOString();
  const state = await store.getState();
  const [reports, catalog, doctors, printLogs, auditLogs] = await Promise.all([
    store.getReports(),
    store.getCatalog ? store.getCatalog() : Promise.resolve([]),
    store.listDoctors ? store.listDoctors() : Promise.resolve([]),
    store.getPrintLogs ? store.getPrintLogs() : Promise.resolve([]),
    store.getAuditLogs ? store.getAuditLogs() : Promise.resolve([])
  ]);
  await store.setMeta('lastBackup', exportedAt);
  res.json({
    exportedAt,
    lab: state.meta.labName || 'صقر لاب',
    doctor: state.meta.doctor || 'الدكتور عصام صقر',
    version: 3,
    data: { meta: state.meta, samples: state.samples, reports, catalog, doctors, printLogs, auditLogs }
  });
}));

// ----------------------------- catalog / doctors / patient search -----------------------------
app.get('/api/catalog', requireAuth, ah(async (req, res) => {
  res.json({ catalog: await store.getCatalog() });
}));

app.get('/api/doctors', requireAuth, ah(async (req, res) => {
  res.json({ doctors: await store.listDoctors() });
}));

app.post('/api/admin/doctors', requireAuth, requireAdmin, ah(async (req, res) => {
  const name = txt(req.body && req.body.name, 160);
  if (!name) return res.status(400).json({ error: 'اسم الطبيب مطلوب.' });
  const doctor = await store.addDoctor({ name, specialty: txt(req.body && req.body.specialty, 120) });
  res.status(201).json({ doctor });
}));

app.get('/api/patients/search', requireAuth, ah(async (req, res) => {
  const q = txt(req.query && req.query.q, 120);
  if (!q) return res.json({ patients: [] });
  res.json({ patients: await store.searchPatients(q) });
}));

app.post('/api/admin/meta', requireAuth, requireAdmin, ah(async (req, res) => {
  const body = req.body || {};
  for (const key of ['labName', 'doctor', 'logoText']) {
    if (Object.prototype.hasOwnProperty.call(body, key)) await store.setMeta(key, txt(body[key], 120));
  }
  const revision = store.bumpRevision ? await store.bumpRevision() : 0;
  res.json({ ok: true, revision });
}));

// ----------------------------- reports -----------------------------
app.post('/api/reports', requireAuth, ah(async (req, res) => {
  const body = req.body || {};
  const patient = txt(body.patient, 120);
  const tests = Array.isArray(body.tests) ? body.tests : [];
  if (!patient) return res.status(400).json({ error: 'اسم المريض مطلوب.' });
  if (tests.length === 0) return res.status(400).json({ error: 'يجب اختيار تحليل واحد على الأقل.' });
  const cleanTests = tests.slice(0, 20).map(t => ({
    code: txt(t && t.code, 30),
    name: txt(t && t.name, 200),
    price: Math.max(0, Number(t && t.price) || 0)
  })).filter(t => t.code);
  if (cleanTests.length === 0) return res.status(400).json({ error: 'بيانات التحاليل غير صحيحة.' });
  const result = await store.createReport({
    patient,
    phone: txt(body.phone, 30),
    age: body.age === '' || body.age == null ? null : Math.max(0, Math.min(130, parseInt(body.age, 10) || 0)),
    gender: body.gender === 'أنثى' ? 'أنثى' : 'ذكر',
    fileNumber: txt(body.fileNumber, 40),
    doctorName: txt(body.doctorName, 160),
    date: txt(body.date, 10) || localDate(),
    time: txt(body.time, 5) || localTime(),
    notes: txt(body.notes, 1000),
    tests: cleanTests
  }, req.user);
  res.status(201).json(result);
}));

app.get('/api/reports', requireAuth, ah(async (req, res) => {
  res.json({ reports: await store.getReports() });
}));

app.get('/api/reports/:id', requireAuth, ah(async (req, res) => {
  const report = await store.getReport(req.params.id);
  if (!report) return res.status(404).json({ error: 'لم يتم العثور على التقرير.' });
  res.json({ report });
}));

app.patch('/api/reports/:id', requireAuth, ah(async (req, res) => {
  const body = req.body || {};
  const patch = {};
  for (const key of ['patient', 'phone', 'age', 'gender', 'fileNumber', 'doctorName', 'notes']) {
    if (Object.prototype.hasOwnProperty.call(body, key)) patch[key] = body[key];
  }
  const result = await store.updateReport(req.params.id, patch, req.user);
  if (!result) return res.status(404).json({ error: 'لم يتم العثور على التقرير.' });
  res.json(result);
}));

app.post('/api/reports/:id/print', requireAuth, ah(async (req, res) => {
  try {
    const result = await store.recordPrint(req.params.id, req.user);
    if (!result) return res.status(404).json({ error: 'لم يتم العثور على التقرير.' });
    res.json(result);
  } catch (err) {
    if (err && err.code === 'INVALID_STATUS') return res.status(400).json({ error: err.message });
    throw err;
  }
}));

app.get('/api/reports/:id/qr', requireAuth, ah(async (req, res) => {
  const report = await store.getReport(req.params.id);
  if (!report) return res.status(404).json({ error: 'لم يتم العثور على التقرير.' });
  const verifyUrl = baseUrl(req) + '/verify?r=' + encodeURIComponent(report.report_number);
  const testsEn = (report.tests || []).map(t => {
    const name = String(t.name || '').trim();
    const code = String(t.code || '').trim().toUpperCase();
    if (/[A-Za-z]/.test(name)) return name;
    return code || name || 'Test';
  }).join(', ');
  const text = [
    'Saqr Lab Report',
    'ID: ' + report.report_number,
    'File: ' + (report.file_number || '—'),
    'Delivery: ' + (report.first_printed_at ? new Date(report.first_printed_at).toISOString().slice(0, 10) : '—'),
    'Tests: ' + (testsEn || '—'),
    'Verify: ' + verifyUrl
  ].join('\n');
  const dataUrl = await QRCode.toDataURL(text, {
    width: 260,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#2B302E', light: '#FFFFFF' }
  });
  res.json({ dataUrl, url: verifyUrl, text });
}));

// ----------------------------- admin reports / logs -----------------------------
app.get('/api/admin/catalog', requireAuth, requireAdmin, ah(async (req, res) => {
  res.json({ catalog: await store.getCatalog() });
}));

app.post('/api/admin/catalog', requireAuth, requireAdmin, ah(async (req, res) => {
  const saved = await store.saveCatalog(req.body || {});
  res.json({ test: saved });
}));

app.get('/api/admin/reports', requireAuth, requireAdmin, ah(async (req, res) => {
  const reports = await store.getReports();
  res.json({ reports: filterReports(reports, req.query || {}) });
}));

app.get('/api/admin/reports/:id', requireAuth, requireAdmin, ah(async (req, res) => {
  const report = await store.getReport(req.params.id);
  if (!report) return res.status(404).json({ error: 'لم يتم العثور على التقرير.' });
  const [printLogs, auditLogs] = await Promise.all([
    store.getPrintLogs(req.params.id),
    store.getAuditLogs(req.params.id)
  ]);
  res.json({ report, printLogs, auditLogs, current: report, snapshot: report.snapshot || null });
}));

app.post('/api/admin/reports/:id/status', requireAuth, requireAdmin, ah(async (req, res) => {
  const status = txt(req.body && req.body.status, 30);
  if (!['Draft', 'Final', 'Delivered', 'Cancelled'].includes(status)) {
    return res.status(400).json({ error: 'حالة التقرير غير صحيحة.' });
  }
  const result = await store.setReportStatus(req.params.id, status, req.user);
  if (!result) return res.status(404).json({ error: 'لم يتم العثور على التقرير.' });
  res.json(result);
}));

app.get('/api/admin/reports/:id/print-logs', requireAuth, requireAdmin, ah(async (req, res) => {
  res.json({ logs: await store.getPrintLogs(req.params.id) });
}));

app.get('/api/admin/reports/:id/audit', requireAuth, requireAdmin, ah(async (req, res) => {
  res.json({ logs: await store.getAuditLogs(req.params.id) });
}));

app.get('/api/admin/print-logs', requireAuth, requireAdmin, ah(async (req, res) => {
  res.json({ logs: await store.getPrintLogs() });
}));

// ----------------------------- public QR verification -----------------------------
app.get('/api/public/verify/:number', ah(async (req, res) => {
  const info = await store.publicVerify(req.params.number);
  if (!info) return res.status(404).json({ error: 'رقم التقرير غير صحيح.' });
  res.json({ report: info });
}));

app.get('/verify', ah(async (req, res) => {
  const info = await store.publicVerify(txt(req.query && req.query.r, 60));
  res.type('html').send(`<!doctype html>
<html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${info ? escapeHtml(info.report_number) : 'Saqr Lab'} — Verification</title>
<style>body{font-family:Arial,sans-serif;background:#F7F6F2;color:#2B302E;margin:0;padding:32px}
.card{max-width:620px;margin:auto;background:#fff;border:1px solid #DCE3DF;border-radius:14px;padding:28px}
.badge{display:inline-block;padding:5px 12px;border-radius:20px;background:#EDF4F0;color:#3D6B59;font-weight:700}
table{width:100%;border-collapse:collapse;margin-top:18px}td{padding:9px 4px;border-bottom:1px solid #EEE}
td:first-child{color:#69716D;width:42%}.note{font-size:12px;color:#7A827F;margin-top:20px}</style></head>
<body><div class="card">
<h1 style="color:#3D6B59;margin-top:0">Saqr Lab</h1>
${info ? `
<span class="badge">${escapeHtml(info.status)}</span>
<h2>${escapeHtml(info.report_number)}</h2>
<table>
<tr><td>Patient</td><td>${escapeHtml(info.patient)}</td></tr>
<tr><td>File number</td><td>${escapeHtml(info.file_number || '—')}</td></tr>
<tr><td>Age / Gender</td><td>${escapeHtml(info.age == null ? '—' : info.age)} / ${escapeHtml(info.gender || '—')}</td></tr>
<tr><td>Doctor</td><td>${escapeHtml(info.doctor_name || '—')}</td></tr>
<tr><td>Delivery date</td><td>${escapeHtml(info.first_printed_at ? new Date(info.first_printed_at).toISOString().slice(0, 10) : '—')}</td></tr>
<tr><td>Tests</td><td>${escapeHtml((info.tests || []).map(t => {
  const name = String(t.name || '').trim();
  const code = String(t.code || '').trim().toUpperCase();
  return /[A-Za-z]/.test(name) ? name : (code || name || '—');
}).join(', ') || '—')}</td></tr>
</table>` : '<h2>Report not found</h2><p>The QR code does not match a report in this system.</p>'}
<p class="note">This public verification page shows basic report data only. Medical results are available to authorised lab users.</p>
</div></body></html>`);
}));

app.get('/api/health', ah(async (req, res) => {
  res.json({ ok: true, storage: store.kind, time: new Date().toISOString() });
}));

// ----------------------------- static files -----------------------------
function sendFile(res, file, type) {
  res.setHeader('Cache-Control', 'no-cache');
  if (type) res.type(type);
  res.sendFile(path.join(ROOT, file));
}

app.get(['/', '/index.html'], (req, res) => sendFile(res, 'index.html', 'html'));
app.get('/styles.css', (req, res) => sendFile(res, 'styles.css', 'css'));
app.get('/app.js', (req, res) => sendFile(res, 'app.js', 'js'));
app.get('/favicon.ico', (req, res) => res.status(204).end());
app.use('/assets', express.static(path.join(ROOT, 'assets'), { fallthrough: false, maxAge: '1d' }));

app.use('/api', (req, res) => res.status(404).json({ error: 'المسار غير موجود.' }));
app.use((req, res) => res.status(404).type('text/plain').send('Not found'));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (res.headersSent) return;
  const raw = err && (err.status || err.statusCode) ? Number(err.status || err.statusCode) : 500;
  const status = raw >= 400 && raw < 600 ? raw : 500;
  if (status >= 500) console.error('[saqr-lab] error:', err && err.message ? err.message : err);
  const message = status === 400
    ? 'صيغة الطلب غير صحيحة.'
    : 'حدث خطأ في السيرفر. يرجى المحاولة مرة أخرى.';
  res.status(status).json({ error: message });
});

module.exports = app;
module.exports.ready = ready;

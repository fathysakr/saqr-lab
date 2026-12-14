'use strict';

const express = require('express');
const path = require('path');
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
  await store.setMeta('lastBackup', exportedAt);
  res.json({
    exportedAt,
    lab: 'صقر لاب',
    doctor: 'الدكتور عصام صقر',
    version: 2,
    data: { meta: state.meta, samples: state.samples }
  });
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

'use strict';

/**
 * Default test catalog loader.
 * The authoritative demo catalog lives in the browser file app.js. This module
 * extracts it once on the server so admin overrides can be merged with the
 * same 42 tests without duplicating the definition in two places.
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP_FILE = path.join(__dirname, '..', 'app.js');
let cached = null;

function loadDefaultCatalog() {
  if (cached) return cached;
  const src = fs.readFileSync(APP_FILE, 'utf8');
  const start = src.indexOf('const TEST_CATALOG = [');
  if (start === -1) throw new Error('TEST_CATALOG not found in app.js');
  const end = src.indexOf('\n  ];', start);
  if (end === -1) throw new Error('TEST_CATALOG end not found in app.js');
  const expr = src.slice(start + 'const TEST_CATALOG = '.length, end + 4).trim();
  const catalog = vm.runInNewContext('(' + expr + ')', Object.create(null), { timeout: 2000 });
  if (!Array.isArray(catalog)) throw new Error('TEST_CATALOG is not an array');
  cached = catalog;
  return catalog;
}

function mergeCatalog(overrides) {
  const byCode = {};
  loadDefaultCatalog().forEach(t => { byCode[t.code] = Object.assign({}, t); });
  (Array.isArray(overrides) ? overrides : []).forEach(t => {
    if (!t || !t.code) return;
    const prev = byCode[t.code] || {};
    byCode[t.code] = Object.assign({}, prev, t, {
      code: t.code,
      price: Number(t.price != null ? t.price : prev.price) || 0,
      parameters: Array.isArray(t.parameters) ? t.parameters : (prev.parameters || [])
    });
  });
  return Object.keys(byCode).map(code => byCode[code]).sort((a, b) => String(a.code).localeCompare(String(b.code)));
}

module.exports = { loadDefaultCatalog, mergeCatalog };

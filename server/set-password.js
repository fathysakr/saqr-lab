'use strict';

/**
 * Reset a user's password.
 *
 *   npm run set-password -- <username> <new-password>
 *
 * Works against PostgreSQL when DATABASE_URL is set, otherwise against the
 * local JSON file store (server/data/db.json).
 * All existing sessions of that user are revoked.
 */

const { createStore } = require('./store');

async function main() {
  const [username, password] = process.argv.slice(2);
  if (!username || !password) {
    console.error('الاستخدام: npm run set-password -- <username> <new-password>');
    process.exit(1);
  }
  if (password.length < 8) {
    console.error('كلمة المرور قصيرة جدًا (8 أحرف على الأقل).');
    process.exit(1);
  }

  const store = createStore();
  await store.init();
  const ok = await store.setPassword(username, password);
  if (!ok) {
    console.error('لا يوجد مستخدم بهذا الاسم: ' + username);
    process.exit(1);
  }
  console.log('تم تحديث كلمة مرور المستخدم "' + username + '" في ' +
    (store.kind === 'postgres' ? 'PostgreSQL' : 'ملف JSON المحلي') + '.');
  if (store.kind !== 'postgres') {
    console.log('ملاحظة: أوقف السيرفر المحلي وأعد تشغيله ليقرأ الملف الجديد.');
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('فشل تحديث كلمة المرور:', err && err.message ? err.message : err);
  process.exit(1);
});

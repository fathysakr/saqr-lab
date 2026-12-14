'use strict';

const path = require('path');

// Load saqr-lab/.env when present (Node.js 20.12+). Real env vars win.
try {
  process.loadEnvFile(path.join(__dirname, '..', '.env'));
} catch (e) {
  // no .env file: rely on real environment variables
}

const app = require('./app');

const port = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

if (isProd && !process.env.DATABASE_URL && process.env.ALLOW_FILE_STORAGE !== '1') {
  console.error('[saqr-lab] DATABASE_URL is required in production.');
  console.error('  Without PostgreSQL the data lives on the ephemeral disk and is lost on every redeploy.');
  console.error('  Set DATABASE_URL, or set ALLOW_FILE_STORAGE=1 if you really want a file store.');
  process.exit(1);
}

app.ready
  .then(() => {
    const server = app.listen(port, () => {
      console.log('[saqr-lab] server listening on http://localhost:' + port);
      console.log('[saqr-lab] storage: ' + (process.env.DATABASE_URL ? 'PostgreSQL' : 'JSON file (local only)'));
    });

    const shutdown = (signal) => {
      console.log('[saqr-lab] ' + signal + ' received, shutting down...');
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 8000).unref();
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  })
  .catch((err) => {
    console.error('[saqr-lab] failed to start:', err);
    process.exit(1);
  });

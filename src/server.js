const fs = require('fs');
const path = require('path');
const env = require('./config/env');
const { initDb } = require('./config/db');
const { seedDatabase } = require('./db/seed');
const { createApp } = require('./app');

/**
 * Ensures required runtime directories exist (database folder and private resume upload folder).
 *
 * @param {{ dbPath: string, uploadDir: string }} paths
 */
function ensureStorageDirectories({ dbPath, uploadDir }) {
  if (dbPath && dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  if (uploadDir) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
}

/**
 * Seeds demo data when SEED_ON_START=true and the database has no users yet.
 * Checking user count avoids overwriting real user data across server restarts.
 *
 * @param {import('better-sqlite3').Database} db
 */
async function seedIfRequested(db) {
  if (process.env.SEED_ON_START !== 'true') {
    return false;
  }

  const { count } = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (count > 0) {
    return false;
  }

  await seedDatabase(db);
  return true;
}

async function startServer() {
  // Fail fast in production if SESSION_SECRET is missing or left as placeholder
  env.validateProductionConfig(process.env);

  ensureStorageDirectories({
    dbPath: env.dbPath,
    uploadDir: env.uploadDir,
  });

  const db = initDb();
  const seeded = await seedIfRequested(db);
  if (seeded) {
    console.log('SEED_ON_START=true: demo data seeded into empty database.');
  }

  const app = createApp(db);

  return app.listen(env.port, '0.0.0.0', () => {
    console.log(`JobBridge server listening on http://0.0.0.0:${env.port}`);
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = {
  ensureStorageDirectories,
  seedIfRequested,
  startServer,
};

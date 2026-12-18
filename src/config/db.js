const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const env = require('./env');

const SCHEMA_PATH = path.join(__dirname, '..', 'db', 'schema.sql');

let dbInstance = null;

/**
 * Initializes and returns the SQLite database connection.
 * Runs schema.sql idempotently so all tables and indexes exist.
 *
 * @param {string} [customPath] Optional DB path (use ':memory:' in tests).
 * @returns {import('better-sqlite3').Database}
 */
function initDb(customPath) {
  if (dbInstance) {
    return dbInstance;
  }

  const targetPath = customPath || (env.isTest ? ':memory:' : env.dbPath);

  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new Database(targetPath);

  // Enforce foreign key constraints and use WAL mode for concurrent reads/writes
  db.pragma('foreign_keys = ON');
  if (targetPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }

  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);

  dbInstance = db;
  return dbInstance;
}

/**
 * Returns the active database instance, initializing it if needed.
 */
function getDb() {
  if (!dbInstance) {
    return initDb();
  }
  return dbInstance;
}

/**
 * Closes the active database connection (useful for clean test teardown).
 */
function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = {
  initDb,
  getDb,
  closeDb,
};

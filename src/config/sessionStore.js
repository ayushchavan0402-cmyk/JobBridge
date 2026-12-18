const session = require('express-session');

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_CLEANUP_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Lightweight persistent session store backed by better-sqlite3.
 * Uses `.unref()` on the cleanup timer so tests and graceful shutdowns exit cleanly.
 */
class SqliteSessionStore extends session.Store {
  /**
   * @param {{ db: import('better-sqlite3').Database, cleanupIntervalMs?: number }} options
   */
  constructor({ db, cleanupIntervalMs = DEFAULT_CLEANUP_INTERVAL_MS }) {
    super();
    if (!db) {
      throw new Error('SqliteSessionStore requires a better-sqlite3 database instance.');
    }
    this.db = db;

    // Ensure the sessions table exists
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        sid TEXT NOT NULL PRIMARY KEY,
        sess TEXT NOT NULL,
        expire TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_expire ON sessions(expire);
    `);

    this.stmts = {
      get: this.db.prepare(
        "SELECT sess FROM sessions WHERE sid = ? AND datetime('now') < datetime(expire)"
      ),
      set: this.db.prepare(
        'INSERT OR REPLACE INTO sessions (sid, sess, expire) VALUES (?, ?, ?)'
      ),
      destroy: this.db.prepare('DELETE FROM sessions WHERE sid = ?'),
      touch: this.db.prepare(
        "UPDATE sessions SET expire = ? WHERE sid = ? AND datetime('now') < datetime(expire)"
      ),
      clearExpired: this.db.prepare(
        "DELETE FROM sessions WHERE datetime('now') >= datetime(expire)"
      ),
    };

    if (cleanupIntervalMs > 0) {
      this.cleanupTimer = setInterval(() => {
        try {
          this.stmts.clearExpired.run();
        } catch {
          // Ignore cleanup errors if DB was closed during shutdown
        }
      }, cleanupIntervalMs);
      // Allow Node.js / Jest to exit even when the interval is scheduled
      this.cleanupTimer.unref();
    }
  }

  get(sid, callback) {
    try {
      const row = this.stmts.get.get(sid);
      callback(null, row ? JSON.parse(row.sess) : null);
    } catch (err) {
      callback(err);
    }
  }

  set(sid, sess, callback = () => {}) {
    try {
      const maxAge = sess?.cookie?.maxAge || ONE_DAY_MS;
      const expire = new Date(Date.now() + maxAge).toISOString();
      this.stmts.set.run(sid, JSON.stringify(sess), expire);
      callback(null);
    } catch (err) {
      callback(err);
    }
  }

  destroy(sid, callback = () => {}) {
    try {
      this.stmts.destroy.run(sid);
      callback(null);
    } catch (err) {
      callback(err);
    }
  }

  touch(sid, sess, callback = () => {}) {
    try {
      const expire = sess?.cookie?.expires
        ? new Date(sess.cookie.expires).toISOString()
        : new Date(Date.now() + (sess?.cookie?.maxAge || ONE_DAY_MS)).toISOString();
      this.stmts.touch.run(expire, sid);
      callback(null);
    } catch (err) {
      callback(err);
    }
  }
}

module.exports = { SqliteSessionStore };

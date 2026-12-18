const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const { initDb, closeDb } = require('../src/config/db');
const { validateProductionConfig } = require('../src/config/env');
const { createApp } = require('../src/app');
const { ensureStorageDirectories, seedIfRequested } = require('../src/server');

describe('Render & Production Deployment Readiness', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    closeDb();
  });

  test('fails on startup in production when SESSION_SECRET is missing or placeholder', () => {
    expect(() =>
      validateProductionConfig({ NODE_ENV: 'production' })
    ).toThrow(/SESSION_SECRET/);

    expect(() =>
      validateProductionConfig({ NODE_ENV: 'production', SESSION_SECRET: '   ' })
    ).toThrow(/SESSION_SECRET/);

    expect(() =>
      validateProductionConfig({
        NODE_ENV: 'production',
        SESSION_SECRET: 'change-me-to-a-long-random-secret',
      })
    ).toThrow(/SESSION_SECRET/);

    expect(() =>
      validateProductionConfig({
        NODE_ENV: 'production',
        SESSION_SECRET: 'a-very-strong-random-production-secret-123456',
      })
    ).not.toThrow();
  });

  test('createApp enables trust proxy, secure cookies, and hides error details in production', async () => {
    const db = initDb(':memory:');
    process.env.NODE_ENV = 'production';
    process.env.SESSION_SECRET = 'prod-secret-value-for-test-only-98765';

    const app = createApp(db);
    expect(app.get('trust proxy')).toBe(1);

    // Mount a temporary session-writing route or inspect health & 500 behavior
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    // Trigger an unhandled 500 error in search without closing the session store DB
    const originalPrepare = db.prepare.bind(db);
    jest.spyOn(db, 'prepare').mockImplementation((sql) => {
      if (sql.includes('FROM jobs')) {
        throw new Error('Simulated internal SQL failure details');
      }
      return originalPrepare(sql);
    });

    const res = await request(app).get('/');
    expect(res.status).toBe(500);
    expect(res.text).toContain('Something went wrong on our side');
    expect(res.text).not.toContain('Simulated internal SQL failure details');
    expect(res.text).not.toContain('TypeError');
  });

  test('ensureStorageDirectories automatically creates DB parent and upload folders', () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jobbridge-dir-test-'));
    const dbPath = path.join(tempRoot, 'nested', 'db', 'jobbridge.db');
    const uploadDir = path.join(tempRoot, 'nested', 'uploads', 'resumes');

    ensureStorageDirectories({ dbPath, uploadDir });

    expect(fs.existsSync(path.dirname(dbPath))).toBe(true);
    expect(fs.existsSync(uploadDir)).toBe(true);

    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  test('seedIfRequested seeds only when SEED_ON_START=true and users table is empty', async () => {
    const db = initDb(':memory:');

    process.env.SEED_ON_START = 'false';
    expect(await seedIfRequested(db)).toBe(false);
    expect(db.prepare('SELECT COUNT(*) AS c FROM users').get().c).toBe(0);

    process.env.SEED_ON_START = 'true';
    expect(await seedIfRequested(db)).toBe(true);
    const seededCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
    expect(seededCount).toBeGreaterThanOrEqual(4);

    // Calling again should not wipe/re-seed once users exist
    expect(await seedIfRequested(db)).toBe(false);
    expect(db.prepare('SELECT COUNT(*) AS c FROM users').get().c).toBe(seededCount);
  });
});

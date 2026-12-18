const request = require('supertest');
const { initDb, closeDb } = require('../src/config/db');
const { seedDatabase } = require('../src/db/seed');
const { createApp } = require('../src/app');

describe('Phase 1: Setup & Database', () => {
  let db;
  let app;

  beforeAll(async () => {
    db = initDb(':memory:');
    await seedDatabase(db);
    app = createApp(db);
  });

  afterAll(() => {
    closeDb();
  });

  test('creates all expected tables including sessions', () => {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all()
      .map((row) => row.name);

    expect(tables).toEqual(
      expect.arrayContaining([
        'users',
        'seeker_profiles',
        'employer_profiles',
        'jobs',
        'applications',
        'sessions',
      ])
    );
  });

  test('seeds demo employers, seekers, and jobs', () => {
    const usersCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
    const jobsCount = db.prepare('SELECT COUNT(*) AS count FROM jobs').get().count;

    expect(usersCount).toBeGreaterThanOrEqual(4);
    expect(jobsCount).toBeGreaterThanOrEqual(6);
  });

  test('GET /health returns 200 OK with jobsCount', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.jobsCount).toBeGreaterThanOrEqual(6);
  });

  test('GET / renders the JobBridge home page with open seeded jobs only', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('JobBridge');
    expect(res.text).toContain('Junior Full-Stack Developer');
    // Filled and expired jobs should not be shown on the open listing preview
    expect(res.text).not.toContain('DevOps Specialist (Filled)');
    expect(res.text).not.toContain('Winter Data Analyst (Expired)');
  });

  test('GET /unknown returns 404 page', async () => {
    const res = await request(app).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.text).toContain('Page Not Found');
  });
});

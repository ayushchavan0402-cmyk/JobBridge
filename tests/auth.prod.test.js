const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const { initDb, closeDb } = require('../src/config/db');
const { createApp } = require('../src/app');
const { extractCsrf, makePdfBuffer } = require('./helpers');

/**
 * Simulates an HTTPS browser talking to Render's reverse proxy:
 * captures `Set-Cookie` headers (including `Secure` cookies that Supertest's HTTP agent drops)
 * and sends them back along with `X-Forwarded-Proto: https`.
 */
function createHttpsProxyBrowser(app) {
  const cookies = new Map();

  function storeCookies(res) {
    const setCookies = res.headers['set-cookie'] || [];
    for (const raw of setCookies) {
      const [nameVal] = raw.split(';');
      const eqIdx = nameVal.indexOf('=');
      if (eqIdx > 0) {
        const name = nameVal.slice(0, eqIdx).trim();
        const val = nameVal.slice(eqIdx + 1).trim();
        if (val === '' || raw.includes('Expires=Thu, 01 Jan 1970')) {
          cookies.delete(name);
        } else {
          cookies.set(name, val);
        }
      }
    }
  }

  function cookieHeader() {
    return Array.from(cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  return {
    async get(url) {
      const req = request(app).get(url).set('X-Forwarded-Proto', 'https');
      const header = cookieHeader();
      if (header) req.set('Cookie', header);
      const res = await req;
      storeCookies(res);
      return res;
    },
    async postForm(url, data) {
      const req = request(app)
        .post(url)
        .set('X-Forwarded-Proto', 'https')
        .type('form')
        .send(data);
      const header = cookieHeader();
      if (header) req.set('Cookie', header);
      const res = await req;
      storeCookies(res);
      return res;
    },
    async postMultipart(url, fields, fileField, fileBuffer, filename) {
      const req = request(app)
        .post(url)
        .set('X-Forwarded-Proto', 'https');
      const header = cookieHeader();
      if (header) req.set('Cookie', header);
      for (const [k, v] of Object.entries(fields)) {
        req.field(k, v);
      }
      if (fileBuffer) {
        req.attach(fileField, fileBuffer, {
          filename,
          contentType: 'application/pdf',
        });
      }
      const res = await req;
      storeCookies(res);
      return res;
    },
  };
}

describe('Production Auth Flow (NODE_ENV=production behind HTTPS proxy)', () => {
  const originalEnv = { ...process.env };
  let db;
  let app;
  let tempUploadDir;

  beforeEach(() => {
    tempUploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobbridge-prod-auth-'));
    process.env.NODE_ENV = 'production';
    process.env.SESSION_SECRET = 'production-test-secret-with-plenty-of-entropy-12345';
    process.env.UPLOAD_DIR = tempUploadDir;

    db = initDb(':memory:');
    app = createApp(db);
  });

  afterEach(() => {
    closeDb();
    process.env = { ...originalEnv };
    fs.rmSync(tempUploadDir, { recursive: true, force: true });
  });

  test('seeker can register, log out, and log back in behind HTTPS proxy with secure cookies', async () => {
    const browser = createHttpsProxyBrowser(app);

    // 1. Load register page behind HTTPS proxy
    const getReg = await browser.get('/auth/register');
    expect(getReg.status).toBe(200);
    const setCookie = getReg.headers['set-cookie'] || [];
    expect(
      setCookie.some(
        (c) =>
          c.includes('jobbridge.sid=') &&
          c.includes('HttpOnly') &&
          c.includes('Secure') &&
          c.includes('SameSite=Lax')
      )
    ).toBe(true);

    const regCsrf = extractCsrf(getReg.text);
    expect(regCsrf).toBeTruthy();

    // 2. Submit registration form
    const postReg = await browser.postForm('/auth/register', {
      _csrf: regCsrf,
      email: 'prod-seeker@example.com',
      role: 'seeker',
      password: 'Password123!',
      confirm_password: 'Password123!',
    });

    expect(postReg.status).toBe(302);
    expect(postReg.headers.location).toBe('/profile');

    // 3. Follow redirect to /profile (session persists in SQLite store)
    const profileRes = await browser.get('/profile');
    expect(profileRes.status).toBe(200);
    expect(profileRes.text).toContain('Job Seeker Profile');

    // 4. Log out
    const logoutRes = await browser.postForm('/auth/logout', {
      _csrf: extractCsrf(profileRes.text),
    });
    expect(logoutRes.status).toBe(302);
    expect(logoutRes.headers.location).toBe('/');

    // Protected route should now redirect to login
    const afterLogout = await browser.get('/dashboard/seeker');
    expect(afterLogout.status).toBe(302);
    expect(afterLogout.headers.location).toBe('/auth/login');

    // 5. Log back in
    const getLogin = await browser.get('/auth/login');
    const postLogin = await browser.postForm('/auth/login', {
      _csrf: extractCsrf(getLogin.text),
      email: 'prod-seeker@example.com',
      password: 'Password123!',
    });
    expect(postLogin.status).toBe(302);
    expect(postLogin.headers.location).toBe('/dashboard/seeker');

    const dashRes = await browser.get('/dashboard/seeker');
    expect(dashRes.status).toBe(200);
    expect(dashRes.text).toContain('My Applications');
  });

  test('employer can register, log out, and log back in behind HTTPS proxy', async () => {
    const browser = createHttpsProxyBrowser(app);

    const getReg = await browser.get('/auth/register');
    const postReg = await browser.postForm('/auth/register', {
      _csrf: extractCsrf(getReg.text),
      email: 'prod-employer@example.com',
      role: 'employer',
      password: 'Password123!',
      confirm_password: 'Password123!',
    });
    expect(postReg.status).toBe(302);
    expect(postReg.headers.location).toBe('/profile');

    const profileRes = await browser.get('/profile');
    expect(profileRes.status).toBe(200);
    expect(profileRes.text).toContain('Employer Company Profile');

    const logoutRes = await browser.postForm('/auth/logout', {
      _csrf: extractCsrf(profileRes.text),
    });
    expect(logoutRes.status).toBe(302);

    const getLogin = await browser.get('/auth/login');
    const postLogin = await browser.postForm('/auth/login', {
      _csrf: extractCsrf(getLogin.text),
      email: 'prod-employer@example.com',
      password: 'Password123!',
    });
    expect(postLogin.status).toBe(302);
    expect(postLogin.headers.location).toBe('/dashboard/employer');

    const dashRes = await browser.get('/dashboard/employer');
    expect(dashRes.status).toBe(200);
    expect(dashRes.text).toContain('Employer Dashboard');
  });

  test('rejects invalid CSRF token and duplicate email with helpful messages', async () => {
    const browser = createHttpsProxyBrowser(app);

    // Missing/bad CSRF token
    const badCsrf = await browser.postForm('/auth/register', {
      _csrf: 'invalid-token',
      email: 'someone@example.com',
      role: 'seeker',
      password: 'Password123!',
      confirm_password: 'Password123!',
    });
    expect(badCsrf.status).toBe(403);
    expect(badCsrf.text).toContain('Invalid or Expired Form Session');

    // Valid registration followed by duplicate email registration
    const getReg1 = await browser.get('/auth/register');
    const okReg = await browser.postForm('/auth/register', {
      _csrf: extractCsrf(getReg1.text),
      email: 'dup@example.com',
      role: 'seeker',
      password: 'Password123!',
      confirm_password: 'Password123!',
    });
    expect(okReg.status).toBe(302);

    // New guest browser tries same email
    const guest2 = createHttpsProxyBrowser(app);
    const getReg2 = await guest2.get('/auth/register');
    const dupRes = await guest2.postForm('/auth/register', {
      _csrf: extractCsrf(getReg2.text),
      email: 'dup@example.com',
      role: 'employer',
      password: 'Password123!',
      confirm_password: 'Password123!',
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.text).toContain('already exists');
  });

  test('Helmet CSP allows self CSS and JS assets and serves them with 200', async () => {
    const homeRes = await request(app).get('/');
    expect(homeRes.status).toBe(200);
    const csp = homeRes.headers['content-security-policy'] || '';
    expect(csp).toContain("style-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain('upgrade-insecure-requests');

    const cssRes = await request(app).get('/css/styles.css');
    expect(cssRes.status).toBe(200);
    const jsRes = await request(app).get('/js/main.js');
    expect(jsRes.status).toBe(200);
  });

  test('post job and apply with PDF resume succeed in NODE_ENV=production behind HTTPS proxy', async () => {
    const employer = createHttpsProxyBrowser(app);
    const regEmp = await employer.get('/auth/register');
    await employer.postForm('/auth/register', {
      _csrf: extractCsrf(regEmp.text),
      email: 'prod-hiring@example.com',
      role: 'employer',
      password: 'Password123!',
      confirm_password: 'Password123!',
    });

    const newJobRes = await employer.get('/jobs/new');
    const future = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const createJobRes = await employer.postForm('/jobs', {
      _csrf: extractCsrf(newJobRes.text),
      title: 'Production Test Engineer',
      description: 'Verify production flows.',
      requirements: 'Node.js, SQLite',
      location: 'Remote',
      job_type: 'remote',
      salary_range: '$80,000',
      application_deadline: future,
    });
    expect(createJobRes.status).toBe(302);
    const jobPath = createJobRes.headers.location;

    const seeker = createHttpsProxyBrowser(app);
    const regSeeker = await seeker.get('/auth/register');
    await seeker.postForm('/auth/register', {
      _csrf: extractCsrf(regSeeker.text),
      email: 'prod-applicant@example.com',
      role: 'seeker',
      password: 'Password123!',
      confirm_password: 'Password123!',
    });

    const jobDetail = await seeker.get(jobPath);
    const applyRes = await seeker.postMultipart(
      `${jobPath}/apply`,
      {
        _csrf: extractCsrf(jobDetail.text),
        cover_letter: 'Ready to contribute in production!',
      },
      'resume',
      makePdfBuffer('Prod Resume'),
      'prod-resume.pdf'
    );
    expect(applyRes.status).toBe(302);
    expect(applyRes.headers.location).toBe('/dashboard/seeker');

    const seekerDash = await seeker.get('/dashboard/seeker');
    expect(seekerDash.status).toBe(200);
    expect(seekerDash.text).toContain('Production Test Engineer');
  });
});

const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const { initDb, closeDb } = require('../src/config/db');
const { createApp } = require('../src/app');
const { extractCsrf, registerAgent, makePdfBuffer } = require('./helpers');

function futureDate(days = 14) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function pastDate(days = 3) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

describe('JobBridge End-to-End Features & Authorization', () => {
  const originalEnv = { ...process.env };
  let db;
  let app;
  let tempUploadDir;

  beforeEach(() => {
    tempUploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobbridge-portal-test-'));
    process.env.UPLOAD_DIR = tempUploadDir;
    db = initDb(':memory:');
    app = createApp(db);
  });

  afterEach(() => {
    closeDb();
    process.env = { ...originalEnv };
    fs.rmSync(tempUploadDir, { recursive: true, force: true });
  });

  test('enforces role-based permissions on server', async () => {
    const { agent: seeker } = await registerAgent(app, {
      email: 'seeker1@example.com',
      role: 'seeker',
    });
    const { agent: employer } = await registerAgent(app, {
      email: 'emp1@example.com',
      role: 'employer',
    });

    // Seeker cannot access employer routes
    const seekerJobNew = await seeker.get('/jobs/new');
    expect(seekerJobNew.status).toBe(403);
    const seekerEmpDash = await seeker.get('/dashboard/employer');
    expect(seekerEmpDash.status).toBe(403);

    // Employer cannot access seeker dashboard
    const empSeekerDash = await employer.get('/dashboard/seeker');
    expect(empSeekerDash.status).toBe(403);
  });

  test('employer job CRUD, ownership protection, and search filters', async () => {
    const { agent: emp1 } = await registerAgent(app, {
      email: 'owner@example.com',
      role: 'employer',
    });
    const { agent: emp2 } = await registerAgent(app, {
      email: 'other@example.com',
      role: 'employer',
    });

    // Update emp1 company name
    const emp1ProfilePage = await emp1.get('/profile');
    await emp1
      .post('/profile/employer')
      .type('form')
      .send({
        _csrf: extractCsrf(emp1ProfilePage.text),
        company_name: 'Horizon Tech',
        description: 'Building open tools',
        website: 'https://horizontech.example.com',
        contact_email: 'jobs@horizontech.example.com',
        contact_phone: '555-0100',
        location: 'Denver, CO',
      });

    // Create two open jobs + one expired job
    const newJobPage = await emp1.get('/jobs/new');
    const csrf1 = extractCsrf(newJobPage.text);

    const createOpen = await emp1
      .post('/jobs')
      .type('form')
      .send({
        _csrf: csrf1,
        title: 'Node.js Backend Engineer',
        description: 'Build Express APIs and SQLite schemas.',
        requirements: 'Node.js, SQL, Jest',
        location: 'Denver, CO',
        job_type: 'full-time',
        salary_range: '$90,000',
        application_deadline: futureDate(20),
      });
    expect(createOpen.status).toBe(302);
    const jobId = Number(createOpen.headers.location.split('/').pop());

    await emp1
      .post('/jobs')
      .type('form')
      .send({
        _csrf: csrf1,
        title: 'Expired Support Role',
        description: 'Already closed.',
        requirements: 'None',
        location: 'Remote',
        job_type: 'remote',
        salary_range: '',
        application_deadline: pastDate(2),
      });

    // Search filters work together and hide expired jobs
    const searchMatch = await request(app).get(
      '/?q=Horizon&location=Denver&job_type=full-time&date_posted=7d'
    );
    expect(searchMatch.status).toBe(200);
    expect(searchMatch.text).toContain('Node.js Backend Engineer');
    expect(searchMatch.text).not.toContain('Expired Support Role');

    // Other employer cannot edit or delete emp1's job
    const otherEdit = await emp2.get(`/jobs/${jobId}/edit`);
    expect(otherEdit.status).toBe(403);
    const emp2Dash = await emp2.get('/dashboard/employer');
    const otherDelete = await emp2
      .post(`/jobs/${jobId}/delete`)
      .type('form')
      .send({ _csrf: extractCsrf(emp2Dash.text) });
    expect(otherDelete.status).toBe(403);

    // Owner edits job
    const editPage = await emp1.get(`/jobs/${jobId}/edit`);
    const updateRes = await emp1
      .post(`/jobs/${jobId}`)
      .type('form')
      .send({
        _csrf: extractCsrf(editPage.text),
        title: 'Senior Node.js Backend Engineer',
        description: 'Updated description.',
        requirements: 'Node.js, SQL, Jest',
        location: 'Denver, CO',
        job_type: 'full-time',
        salary_range: '$105,000',
        application_deadline: futureDate(25),
      });
    expect(updateRes.status).toBe(302);

    // Owner marks job as filled -> hidden from search
    const emp1Dash = await emp1.get('/dashboard/employer');
    await emp1
      .post(`/jobs/${jobId}/toggle-filled`)
      .type('form')
      .send({ _csrf: extractCsrf(emp1Dash.text) });

    const afterFillSearch = await request(app).get('/?q=Senior+Node.js');
    expect(afterFillSearch.text).not.toContain('Senior Node.js Backend Engineer');
  });

  test('applications, duplicate/filled/expired blocks, withdraw, status updates, and resume file security', async () => {
    const { agent: employer } = await registerAgent(app, {
      email: 'hiring@example.com',
      role: 'employer',
    });
    const { agent: otherEmployer } = await registerAgent(app, {
      email: 'rival@example.com',
      role: 'employer',
    });
    const { agent: seeker1 } = await registerAgent(app, {
      email: 'applicant1@example.com',
      role: 'seeker',
    });
    const { agent: seeker2 } = await registerAgent(app, {
      email: 'applicant2@example.com',
      role: 'seeker',
    });

    // Employer creates an open job, a filled job, and an expired job
    const newJobPage = await employer.get('/jobs/new');
    const empCsrf = extractCsrf(newJobPage.text);

    const openRes = await employer
      .post('/jobs')
      .type('form')
      .send({
        _csrf: empCsrf,
        title: 'Junior Web Developer',
        description: 'Work on frontend and Express backend.',
        requirements: 'HTML, CSS, JS',
        location: 'Remote',
        job_type: 'remote',
        salary_range: '$60k',
        application_deadline: futureDate(15),
      });
    const openJobId = Number(openRes.headers.location.split('/').pop());

    const filledRes = await employer
      .post('/jobs')
      .type('form')
      .send({
        _csrf: empCsrf,
        title: 'Already Filled Job',
        description: 'Closed role.',
        requirements: 'JS',
        location: 'Remote',
        job_type: 'remote',
        salary_range: '',
        application_deadline: futureDate(15),
      });
    const filledJobId = Number(filledRes.headers.location.split('/').pop());
    await employer
      .post(`/jobs/${filledJobId}/toggle-filled`)
      .type('form')
      .send({ _csrf: empCsrf });

    const expiredRes = await employer
      .post('/jobs')
      .type('form')
      .send({
        _csrf: empCsrf,
        title: 'Expired Role',
        description: 'Old role.',
        requirements: 'JS',
        location: 'Remote',
        job_type: 'remote',
        salary_range: '',
        application_deadline: pastDate(1),
      });
    const expiredJobId = Number(expiredRes.headers.location.split('/').pop());

    // Seeker1 rejects non-PDF upload on profile
    const seekerProfilePage = await seeker1.get('/profile');
    const seekerCsrf = extractCsrf(seekerProfilePage.text);
    const badUpload = await seeker1
      .post('/profile/seeker')
      .field('_csrf', seekerCsrf)
      .field('full_name', 'Alex Tester')
      .attach('resume', Buffer.from('not a pdf'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });
    expect(badUpload.status).toBe(400);
    expect(badUpload.text).toContain('not a valid PDF');

    // Seeker1 applies to open job with real PDF
    const jobPage = await seeker1.get(`/jobs/${openJobId}`);
    const applyRes = await seeker1
      .post(`/jobs/${openJobId}/apply`)
      .field('_csrf', extractCsrf(jobPage.text))
      .field('cover_letter', 'Excited to contribute to JobBridge!')
      .attach('resume', makePdfBuffer('Alex Resume'), {
        filename: 'alex-resume.pdf',
        contentType: 'application/pdf',
      });
    expect(applyRes.status).toBe(302);
    expect(applyRes.headers.location).toBe('/dashboard/seeker');

    const application = db
      .prepare('SELECT id, resume_filename FROM applications WHERE job_id = ?')
      .get(openJobId);
    expect(application).toBeTruthy();
    expect(application.resume_filename).not.toBe('alex-resume.pdf');

    // Duplicate application blocked
    const dupApply = await seeker1
      .post(`/jobs/${openJobId}/apply`)
      .field('_csrf', extractCsrf(jobPage.text))
      .field('cover_letter', 'Applying again')
      .attach('resume', makePdfBuffer(), {
        filename: 'alex-resume.pdf',
        contentType: 'application/pdf',
      });
    expect(dupApply.status).toBe(409);
    expect(dupApply.text).toContain('already applied');

    // Applying to filled or expired jobs blocked
    const applyFilled = await seeker2
      .post(`/jobs/${filledJobId}/apply`)
      .field('_csrf', extractCsrf((await seeker2.get(`/jobs/${filledJobId}`)).text))
      .attach('resume', makePdfBuffer(), {
        filename: 'resume.pdf',
        contentType: 'application/pdf',
      });
    expect(applyFilled.status).toBe(400);

    const applyExpired = await seeker2
      .post(`/jobs/${expiredJobId}/apply`)
      .field('_csrf', extractCsrf((await seeker2.get(`/jobs/${expiredJobId}`)).text))
      .attach('resume', makePdfBuffer(), {
        filename: 'resume.pdf',
        contentType: 'application/pdf',
      });
    expect(applyExpired.status).toBe(400);

    // File access control: owner seeker and job employer allowed; seeker2 and rival employer get 403
    const seekerDownload = await seeker1.get(`/files/resumes/application/${application.id}`);
    expect(seekerDownload.status).toBe(200);
    const employerDownload = await employer.get(`/files/resumes/application/${application.id}`);
    expect(employerDownload.status).toBe(200);

    const seeker2Download = await seeker2.get(`/files/resumes/application/${application.id}`);
    expect(seeker2Download.status).toBe(403);
    const rivalDownload = await otherEmployer.get(`/files/resumes/application/${application.id}`);
    expect(rivalDownload.status).toBe(403);

    // Employer updates application status to Shortlisted
    const applicantsPage = await employer.get(
      `/dashboard/employer/jobs/${openJobId}/applicants`
    );
    expect(applicantsPage.status).toBe(200);
    const statusRes = await employer
      .post(`/applications/${application.id}/status`)
      .type('form')
      .send({
        _csrf: extractCsrf(applicantsPage.text),
        status: 'Shortlisted',
      });
    expect(statusRes.status).toBe(302);

    const seekerDash = await seeker1.get('/dashboard/seeker');
    expect(seekerDash.text).toContain('Shortlisted');

    // Seeker withdraws application
    const withdrawRes = await seeker1
      .post(`/applications/${application.id}/withdraw`)
      .type('form')
      .send({ _csrf: extractCsrf(seekerDash.text) });
    expect(withdrawRes.status).toBe(302);

    const remaining = db
      .prepare('SELECT COUNT(*) AS c FROM applications WHERE id = ?')
      .get(application.id).c;
    expect(remaining).toBe(0);
  });
});

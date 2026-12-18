const bcrypt = require('bcrypt');
const { initDb, closeDb } = require('../config/db');

const SALT_ROUNDS = 10;

/**
 * Formats a Date offset by `days` from today as YYYY-MM-DD.
 */
function offsetDate(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Seeds the database with demo employers, seekers, job listings, and sample applications.
 * Safe to re-run: clears existing domain rows before inserting fresh demo records.
 */
async function seedDatabase(db) {
  const passwordHash = await bcrypt.hash('Password123!', SALT_ROUNDS);

  const insertUser = db.prepare(
    'INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)'
  );
  const insertEmployerProfile = db.prepare(`
    INSERT INTO employer_profiles
      (user_id, company_name, description, website, contact_email, contact_phone, location)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertSeekerProfile = db.prepare(`
    INSERT INTO seeker_profiles
      (user_id, full_name, phone, location, headline, skills, education, work_history)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertJob = db.prepare(`
    INSERT INTO jobs
      (employer_id, title, description, requirements, location, job_type, salary_range, application_deadline, is_filled, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const runSeed = db.transaction(() => {
    // Clear existing records in dependency order
    db.exec('DELETE FROM applications; DELETE FROM jobs; DELETE FROM seeker_profiles; DELETE FROM employer_profiles; DELETE FROM users;');

    // Demo Employers
    const acmeId = insertUser.run('employer@jobbridge.dev', passwordHash, 'employer').lastInsertRowid;
    insertEmployerProfile.run(
      acmeId,
      'Northstar Labs',
      'Northstar Labs builds developer tools and civic technology for growing teams.',
      'https://northstarlabs.example.com',
      'hiring@northstarlabs.example.com',
      '+1-555-0101',
      'Austin, TX'
    );

    const greenId = insertUser.run('talent@greenleaf.dev', passwordHash, 'employer').lastInsertRowid;
    insertEmployerProfile.run(
      greenId,
      'GreenLeaf Energy',
      'Clean-energy analytics startup helping communities transition to solar power.',
      'https://greenleaf.example.com',
      'careers@greenleaf.example.com',
      '+1-555-0142',
      'Seattle, WA'
    );

    // Demo Job Seekers
    const seeker1Id = insertUser.run('seeker@jobbridge.dev', passwordHash, 'seeker').lastInsertRowid;
    insertSeekerProfile.run(
      seeker1Id,
      'Alex Rivera',
      '+1-555-0199',
      'Austin, TX',
      'Full-Stack JavaScript Developer',
      'Node.js, Express, SQLite, HTML, CSS, Git',
      'B.S. in Computer Science, State University (2025)',
      'Software Engineering Intern at WebCraft Studio (Summer 2024)'
    );

    const seeker2Id = insertUser.run('samira@jobbridge.dev', passwordHash, 'seeker').lastInsertRowid;
    insertSeekerProfile.run(
      seeker2Id,
      'Samira Patel',
      '+1-555-0188',
      'Remote',
      'Junior Backend & QA Engineer',
      'JavaScript, Jest, Supertest, REST APIs, SQL',
      'B.S. in Software Engineering (2025)',
      'Teaching Assistant for Web Systems (2023-2025)'
    );

    // Demo Jobs (mix of open, remote, internship, filled, and expired for realistic testing)
    insertJob.run(
      acmeId,
      'Junior Full-Stack Developer',
      'Join our core product team to build accessible web interfaces and reliable Node.js APIs.',
      'Experience with HTML, CSS, JavaScript, Node.js, and relational databases.',
      'Austin, TX',
      'full-time',
      '$65,000 - $80,000',
      offsetDate(30),
      0,
      new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString()
    );

    insertJob.run(
      acmeId,
      'Software Engineering Intern',
      'Summer internship working alongside senior engineers on developer productivity tools.',
      'Currently pursuing or recently completed a degree in CS or related field.',
      'Remote',
      'internship',
      '$25/hr',
      offsetDate(21),
      0,
      new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString()
    );

    insertJob.run(
      greenId,
      'Backend Node.js Engineer',
      'Design and maintain data ingestion pipelines and REST endpoints for solar telemetry.',
      '2+ years with Node.js, Express, SQL, and automated API testing.',
      'Seattle, WA',
      'full-time',
      '$95,000 - $115,000',
      offsetDate(45),
      0,
      new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString()
    );

    insertJob.run(
      greenId,
      'Frontend Accessibility Specialist',
      'Audit and refine semantic HTML, keyboard navigation, and responsive layouts.',
      'Strong CSS fundamentals, WCAG 2.1 AA knowledge, vanilla JS.',
      'Remote',
      'contract',
      '$50 - $65/hr',
      offsetDate(14),
      0,
      new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString()
    );

    // Filled job (hidden from public search)
    insertJob.run(
      acmeId,
      'DevOps Specialist (Filled)',
      'This position has already been filled.',
      'Docker, CI/CD, Linux.',
      'Austin, TX',
      'full-time',
      '$100,000',
      offsetDate(20),
      1,
      new Date(Date.now() - 12 * 24 * 60 * 60 * 1000).toISOString()
    );

    // Expired job (hidden from public search)
    insertJob.run(
      greenId,
      'Winter Data Analyst (Expired)',
      'Application window has closed for this role.',
      'SQL, spreadsheets, reporting.',
      'Seattle, WA',
      'part-time',
      '$35/hr',
      offsetDate(-5),
      0,
      new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString()
    );
  });

  runSeed();
}

// Run directly via `npm run seed`
if (require.main === module) {
  const db = initDb();
  seedDatabase(db)
    .then(() => {
      console.log('Seed completed successfully.');
      console.log('Demo Employer: employer@jobbridge.dev / Password123!');
      console.log('Demo Seeker:   seeker@jobbridge.dev / Password123!');
      closeDb();
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      closeDb();
      process.exit(1);
    });
}

module.exports = { seedDatabase };

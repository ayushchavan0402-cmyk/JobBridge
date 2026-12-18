/**
 * Database queries for job seeker and employer profiles.
 */

function getSeekerProfile(db, userId) {
  return db
    .prepare(
      `
      SELECT u.id AS user_id, u.email, sp.full_name, sp.phone, sp.location,
             sp.headline, sp.skills, sp.education, sp.work_history,
             sp.resume_filename, sp.resume_original_name, sp.updated_at
      FROM users u
      LEFT JOIN seeker_profiles sp ON sp.user_id = u.id
      WHERE u.id = ? AND u.role = 'seeker'
    `
    )
    .get(userId);
}

function updateSeekerProfile(db, userId, data) {
  const existing = db
    .prepare('SELECT user_id, resume_filename, resume_original_name FROM seeker_profiles WHERE user_id = ?')
    .get(userId);

  const resumeFilename =
    data.resumeFilename !== undefined ? data.resumeFilename : existing?.resume_filename || null;
  const resumeOriginalName =
    data.resumeOriginalName !== undefined
      ? data.resumeOriginalName
      : existing?.resume_original_name || null;

  db.prepare(
    `
    INSERT INTO seeker_profiles
      (user_id, full_name, phone, location, headline, skills, education, work_history, resume_filename, resume_original_name, updated_at)
    VALUES
      (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET
      full_name = excluded.full_name,
      phone = excluded.phone,
      location = excluded.location,
      headline = excluded.headline,
      skills = excluded.skills,
      education = excluded.education,
      work_history = excluded.work_history,
      resume_filename = excluded.resume_filename,
      resume_original_name = excluded.resume_original_name,
      updated_at = datetime('now')
  `
  ).run(
    userId,
    data.fullName,
    data.phone,
    data.location,
    data.headline,
    data.skills,
    data.education,
    data.workHistory,
    resumeFilename,
    resumeOriginalName
  );
}

function getEmployerProfile(db, userId) {
  return db
    .prepare(
      `
      SELECT u.id AS user_id, u.email, ep.company_name, ep.description,
             ep.website, ep.contact_email, ep.contact_phone, ep.location, ep.updated_at
      FROM users u
      LEFT JOIN employer_profiles ep ON ep.user_id = u.id
      WHERE u.id = ? AND u.role = 'employer'
    `
    )
    .get(userId);
}

function updateEmployerProfile(db, userId, data) {
  db.prepare(
    `
    INSERT INTO employer_profiles
      (user_id, company_name, description, website, contact_email, contact_phone, location, updated_at)
    VALUES
      (?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET
      company_name = excluded.company_name,
      description = excluded.description,
      website = excluded.website,
      contact_email = excluded.contact_email,
      contact_phone = excluded.contact_phone,
      location = excluded.location,
      updated_at = datetime('now')
  `
  ).run(
    userId,
    data.companyName,
    data.description,
    data.website,
    data.contactEmail,
    data.contactPhone,
    data.location
  );
}

/**
 * Checks whether an employer is authorized to download a seeker's profile resume
 * (true only if the seeker has applied to at least one job owned by that employer).
 */
function canEmployerAccessSeekerProfileResume(db, employerId, seekerId) {
  const row = db
    .prepare(
      `
      SELECT 1 AS allowed
      FROM applications a
      INNER JOIN jobs j ON j.id = a.job_id
      WHERE a.seeker_id = ? AND j.employer_id = ?
      LIMIT 1
    `
    )
    .get(seekerId, employerId);
  return Boolean(row);
}

module.exports = {
  getSeekerProfile,
  updateSeekerProfile,
  getEmployerProfile,
  updateEmployerProfile,
  canEmployerAccessSeekerProfileResume,
};

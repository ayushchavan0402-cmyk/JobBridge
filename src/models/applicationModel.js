/**
 * Database queries for job applications and status tracking.
 */

const VALID_APPLICATION_STATUSES = ['Applied', 'Shortlisted', 'Rejected', 'Hired'];

function findApplicationById(db, applicationId) {
  return db
    .prepare(
      `
      SELECT a.*, j.title AS job_title, j.employer_id, j.is_filled, j.application_deadline
      FROM applications a
      INNER JOIN jobs j ON j.id = a.job_id
      WHERE a.id = ?
    `
    )
    .get(applicationId);
}

function findApplicationByJobAndSeeker(db, jobId, seekerId) {
  return db
    .prepare('SELECT * FROM applications WHERE job_id = ? AND seeker_id = ?')
    .get(jobId, seekerId);
}

function createApplication(db, { jobId, seekerId, coverLetter, resumeFilename, resumeOriginalName }) {
  const result = db
    .prepare(
      `
      INSERT INTO applications
        (job_id, seeker_id, cover_letter, resume_filename, resume_original_name)
      VALUES (?, ?, ?, ?, ?)
    `
    )
    .run(jobId, seekerId, coverLetter || '', resumeFilename, resumeOriginalName);

  return Number(result.lastInsertRowid);
}

function findApplicationsBySeeker(db, seekerId) {
  return db
    .prepare(
      `
      SELECT a.*, j.title AS job_title, j.location AS job_location,
             j.job_type, j.is_filled, j.application_deadline,
             ep.company_name, j.employer_id
      FROM applications a
      INNER JOIN jobs j ON j.id = a.job_id
      LEFT JOIN employer_profiles ep ON ep.user_id = j.employer_id
      WHERE a.seeker_id = ?
      ORDER BY a.created_at DESC, a.id DESC
    `
    )
    .all(seekerId);
}

function findApplicationsByJob(db, jobId) {
  return db
    .prepare(
      `
      SELECT a.*, u.email AS seeker_email,
             sp.full_name, sp.phone, sp.location AS seeker_location,
             sp.headline, sp.skills, sp.education, sp.work_history
      FROM applications a
      INNER JOIN users u ON u.id = a.seeker_id
      LEFT JOIN seeker_profiles sp ON sp.user_id = a.seeker_id
      WHERE a.job_id = ?
      ORDER BY a.created_at DESC, a.id DESC
    `
    )
    .all(jobId);
}

function withdrawApplication(db, applicationId, seekerId) {
  const existing = db
    .prepare('SELECT id, resume_filename FROM applications WHERE id = ? AND seeker_id = ?')
    .get(applicationId, seekerId);
  if (!existing) {
    return null;
  }

  db.prepare('DELETE FROM applications WHERE id = ? AND seeker_id = ?').run(
    applicationId,
    seekerId
  );
  return existing;
}

function updateApplicationStatus(db, applicationId, employerId, status) {
  if (!VALID_APPLICATION_STATUSES.includes(status)) {
    return false;
  }

  const result = db
    .prepare(
      `
      UPDATE applications
      SET status = ?, updated_at = datetime('now')
      WHERE id = ?
        AND job_id IN (SELECT id FROM jobs WHERE employer_id = ?)
    `
    )
    .run(status, applicationId, employerId);

  return result.changes > 0;
}

module.exports = {
  VALID_APPLICATION_STATUSES,
  findApplicationById,
  findApplicationByJobAndSeeker,
  createApplication,
  findApplicationsBySeeker,
  findApplicationsByJob,
  withdrawApplication,
  updateApplicationStatus,
};

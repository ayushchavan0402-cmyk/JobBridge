/**
 * Database queries for job listings, employer management, and combined search/filtering.
 */

const VALID_JOB_TYPES = ['full-time', 'part-time', 'contract', 'internship', 'remote'];

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function createJob(db, employerId, data) {
  const result = db
    .prepare(
      `
      INSERT INTO jobs
        (employer_id, title, description, requirements, location, job_type, salary_range, application_deadline)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      employerId,
      data.title,
      data.description,
      data.requirements,
      data.location,
      data.jobType,
      data.salaryRange || '',
      data.applicationDeadline
    );

  return Number(result.lastInsertRowid);
}

function findJobById(db, jobId) {
  return db
    .prepare(
      `
      SELECT j.*, ep.company_name, ep.description AS company_description,
             ep.website AS company_website, ep.location AS company_location
      FROM jobs j
      LEFT JOIN employer_profiles ep ON ep.user_id = j.employer_id
      WHERE j.id = ?
    `
    )
    .get(jobId);
}

function updateJob(db, jobId, employerId, data) {
  const result = db
    .prepare(
      `
      UPDATE jobs
      SET title = ?, description = ?, requirements = ?, location = ?,
          job_type = ?, salary_range = ?, application_deadline = ?, updated_at = datetime('now')
      WHERE id = ? AND employer_id = ?
    `
    )
    .run(
      data.title,
      data.description,
      data.requirements,
      data.location,
      data.jobType,
      data.salaryRange || '',
      data.applicationDeadline,
      jobId,
      employerId
    );
  return result.changes > 0;
}

function toggleJobFilled(db, jobId, employerId) {
  const result = db
    .prepare(
      `
      UPDATE jobs
      SET is_filled = CASE WHEN is_filled = 1 THEN 0 ELSE 1 END,
          updated_at = datetime('now')
      WHERE id = ? AND employer_id = ?
    `
    )
    .run(jobId, employerId);
  return result.changes > 0;
}

function deleteJob(db, jobId, employerId) {
  const result = db
    .prepare('DELETE FROM jobs WHERE id = ? AND employer_id = ?')
    .run(jobId, employerId);
  return result.changes > 0;
}

function findJobsByEmployer(db, employerId) {
  return db
    .prepare(
      `
      SELECT j.*,
             COUNT(a.id) AS applicant_count
      FROM jobs j
      LEFT JOIN applications a ON a.job_id = j.id
      WHERE j.employer_id = ?
      GROUP BY j.id
      ORDER BY j.created_at DESC, j.id DESC
    `
    )
    .all(employerId);
}

function findOpenJobsByEmployer(db, employerId) {
  const today = todayIsoDate();
  return db
    .prepare(
      `
      SELECT j.*
      FROM jobs j
      WHERE j.employer_id = ? AND j.is_filled = 0 AND j.application_deadline >= ?
      ORDER BY j.created_at DESC, j.id DESC
    `
    )
    .all(employerId, today);
}

/**
 * Searches open, non-expired jobs with combined filters, sorting, and pagination.
 */
function searchJobs(db, filters = {}) {
  const today = todayIsoDate();
  const whereClauses = ['j.is_filled = 0', 'j.application_deadline >= ?'];
  const params = [today];

  const q = (filters.q || '').trim();
  if (q) {
    const pattern = `%${q}%`;
    whereClauses.push(
      "(j.title LIKE ? OR j.description LIKE ? OR COALESCE(ep.company_name, '') LIKE ?)"
    );
    params.push(pattern, pattern, pattern);
  }

  const location = (filters.location || '').trim();
  if (location) {
    whereClauses.push('j.location LIKE ?');
    params.push(`%${location}%`);
  }

  const jobType = (filters.job_type || '').trim();
  if (jobType && VALID_JOB_TYPES.includes(jobType)) {
    whereClauses.push('j.job_type = ?');
    params.push(jobType);
  }

  const datePosted = (filters.date_posted || '').trim();
  const daysByFilter = { '24h': 1, '7d': 7, '30d': 30 };
  if (daysByFilter[datePosted]) {
    const cutoff = new Date(
      Date.now() - daysByFilter[datePosted] * 24 * 60 * 60 * 1000
    ).toISOString();
    whereClauses.push('datetime(j.created_at) >= datetime(?)');
    params.push(cutoff);
  }

  const whereSql = whereClauses.join(' AND ');

  const sortMap = {
    newest: 'datetime(j.created_at) DESC, j.id DESC',
    oldest: 'datetime(j.created_at) ASC, j.id ASC',
    deadline: 'j.application_deadline ASC, j.id DESC',
  };
  const orderBy = sortMap[filters.sort] || sortMap.newest;

  const limit = Math.min(Math.max(Number(filters.limit) || 6, 1), 24);
  const requestedPage = Math.max(Number(filters.page) || 1, 1);

  const countRow = db
    .prepare(
      `
      SELECT COUNT(*) AS total
      FROM jobs j
      LEFT JOIN employer_profiles ep ON ep.user_id = j.employer_id
      WHERE ${whereSql}
    `
    )
    .get(...params);

  const total = countRow.total;
  const totalPages = Math.max(Math.ceil(total / limit), 1);
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * limit;

  const jobs = db
    .prepare(
      `
      SELECT j.*, ep.company_name
      FROM jobs j
      LEFT JOIN employer_profiles ep ON ep.user_id = j.employer_id
      WHERE ${whereSql}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `
    )
    .all(...params, limit, offset);

  return {
    jobs,
    total,
    page,
    limit,
    totalPages,
  };
}

module.exports = {
  VALID_JOB_TYPES,
  todayIsoDate,
  createJob,
  findJobById,
  updateJob,
  toggleJobFilled,
  deleteJob,
  findJobsByEmployer,
  findOpenJobsByEmployer,
  searchJobs,
};

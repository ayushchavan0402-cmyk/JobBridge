const { validationResult } = require('express-validator');
const {
  VALID_JOB_TYPES,
  todayIsoDate,
  createJob,
  findJobById,
  updateJob,
  toggleJobFilled,
  deleteJob,
  searchJobs,
} = require('../models/jobModel');
const { findApplicationByJobAndSeeker } = require('../models/applicationModel');
const { getSeekerProfile } = require('../models/profileModel');
const { setFlash } = require('../middleware/locals');

function listJobs(req, res) {
  const db = req.app.locals.db;
  const filters = {
    q: (req.query.q || '').trim(),
    location: (req.query.location || '').trim(),
    job_type: (req.query.job_type || '').trim(),
    date_posted: (req.query.date_posted || '').trim(),
    sort: (req.query.sort || 'newest').trim(),
    page: Number(req.query.page) || 1,
    limit: 6,
  };

  const results = searchJobs(db, filters);

  res.render('home', {
    jobs: results.jobs,
    total: results.total,
    page: results.page,
    totalPages: results.totalPages,
    filters,
    jobTypes: VALID_JOB_TYPES,
  });
}

function showJobDetail(req, res) {
  const db = req.app.locals.db;
  const jobId = Number(req.params.id);

  if (!Number.isInteger(jobId) || jobId <= 0) {
    return res.status(404).render('error', {
      statusCode: 404,
      title: 'Job Not Found',
      message: 'The requested job listing could not be found.',
    });
  }

  const job = findJobById(db, jobId);
  if (!job) {
    return res.status(404).render('error', {
      statusCode: 404,
      title: 'Job Not Found',
      message: 'The requested job listing could not be found.',
    });
  }

  const today = todayIsoDate();
  const isExpired = job.application_deadline < today;
  const isClosed = job.is_filled === 1 || isExpired;

  let existingApplication = null;
  let seekerProfile = null;
  if (req.session.user && req.session.user.role === 'seeker') {
    existingApplication = findApplicationByJobAndSeeker(db, job.id, req.session.user.id);
    seekerProfile = getSeekerProfile(db, req.session.user.id);
  }

  return res.render('jobs/detail', {
    job,
    isExpired,
    isClosed,
    existingApplication,
    seekerProfile,
    applyErrors: [],
    coverLetter: '',
  });
}

function showCreateJob(req, res) {
  res.render('jobs/form', {
    mode: 'create',
    job: {
      title: '',
      description: '',
      requirements: '',
      location: '',
      job_type: 'full-time',
      salary_range: '',
      application_deadline: '',
    },
    jobTypes: VALID_JOB_TYPES,
    errors: [],
    today: todayIsoDate(),
  });
}

function handleCreateJob(req, res) {
  const db = req.app.locals.db;
  const employerId = req.session.user.id;

  const formJob = {
    title: (req.body.title || '').trim(),
    description: (req.body.description || '').trim(),
    requirements: (req.body.requirements || '').trim(),
    location: (req.body.location || '').trim(),
    job_type: (req.body.job_type || '').trim(),
    salary_range: (req.body.salary_range || '').trim(),
    application_deadline: (req.body.application_deadline || '').trim(),
  };

  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).render('jobs/form', {
      mode: 'create',
      job: formJob,
      jobTypes: VALID_JOB_TYPES,
      errors: errors.array().map((e) => e.msg),
      today: todayIsoDate(),
    });
  }

  const newJobId = createJob(db, employerId, {
    title: formJob.title,
    description: formJob.description,
    requirements: formJob.requirements,
    location: formJob.location,
    jobType: formJob.job_type,
    salaryRange: formJob.salary_range,
    applicationDeadline: formJob.application_deadline,
  });

  setFlash(req, 'success', 'Job listing published.');
  return res.redirect(`/jobs/${newJobId}`);
}

function showEditJob(req, res) {
  const db = req.app.locals.db;
  const jobId = Number(req.params.id);
  const job = Number.isInteger(jobId) ? findJobById(db, jobId) : null;

  if (!job) {
    return res.status(404).render('error', {
      statusCode: 404,
      title: 'Job Not Found',
      message: 'The requested job listing could not be found.',
    });
  }

  if (job.employer_id !== req.session.user.id) {
    return res.status(403).render('error', {
      statusCode: 403,
      title: 'Access Denied',
      message: 'You can only edit your own job listings.',
    });
  }

  return res.render('jobs/form', {
    mode: 'edit',
    job,
    jobTypes: VALID_JOB_TYPES,
    errors: [],
    today: todayIsoDate(),
  });
}

function handleUpdateJob(req, res) {
  const db = req.app.locals.db;
  const jobId = Number(req.params.id);
  const existing = Number.isInteger(jobId) ? findJobById(db, jobId) : null;

  if (!existing) {
    return res.status(404).render('error', {
      statusCode: 404,
      title: 'Job Not Found',
      message: 'The requested job listing could not be found.',
    });
  }

  if (existing.employer_id !== req.session.user.id) {
    return res.status(403).render('error', {
      statusCode: 403,
      title: 'Access Denied',
      message: 'You can only update your own job listings.',
    });
  }

  const formJob = {
    ...existing,
    title: (req.body.title || '').trim(),
    description: (req.body.description || '').trim(),
    requirements: (req.body.requirements || '').trim(),
    location: (req.body.location || '').trim(),
    job_type: (req.body.job_type || '').trim(),
    salary_range: (req.body.salary_range || '').trim(),
    application_deadline: (req.body.application_deadline || '').trim(),
  };

  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).render('jobs/form', {
      mode: 'edit',
      job: formJob,
      jobTypes: VALID_JOB_TYPES,
      errors: errors.array().map((e) => e.msg),
      today: todayIsoDate(),
    });
  }

  updateJob(db, jobId, req.session.user.id, {
    title: formJob.title,
    description: formJob.description,
    requirements: formJob.requirements,
    location: formJob.location,
    jobType: formJob.job_type,
    salaryRange: formJob.salary_range,
    applicationDeadline: formJob.application_deadline,
  });

  setFlash(req, 'success', 'Job listing updated.');
  return res.redirect('/dashboard/employer');
}

function handleToggleFilled(req, res) {
  const db = req.app.locals.db;
  const jobId = Number(req.params.id);
  const existing = Number.isInteger(jobId) ? findJobById(db, jobId) : null;

  if (!existing) {
    return res.status(404).render('error', {
      statusCode: 404,
      title: 'Job Not Found',
      message: 'The requested job listing could not be found.',
    });
  }

  if (existing.employer_id !== req.session.user.id) {
    return res.status(403).render('error', {
      statusCode: 403,
      title: 'Access Denied',
      message: 'You can only modify your own job listings.',
    });
  }

  toggleJobFilled(db, jobId, req.session.user.id);
  setFlash(
    req,
    'success',
    existing.is_filled ? 'Job listing reopened.' : 'Job listing marked as filled.'
  );
  return res.redirect('/dashboard/employer');
}

function handleDeleteJob(req, res) {
  const db = req.app.locals.db;
  const jobId = Number(req.params.id);
  const existing = Number.isInteger(jobId) ? findJobById(db, jobId) : null;

  if (!existing) {
    return res.status(404).render('error', {
      statusCode: 404,
      title: 'Job Not Found',
      message: 'The requested job listing could not be found.',
    });
  }

  if (existing.employer_id !== req.session.user.id) {
    return res.status(403).render('error', {
      statusCode: 403,
      title: 'Access Denied',
      message: 'You can only delete your own job listings.',
    });
  }

  deleteJob(db, jobId, req.session.user.id);
  setFlash(req, 'success', 'Job listing deleted.');
  return res.redirect('/dashboard/employer');
}

module.exports = {
  listJobs,
  showJobDetail,
  showCreateJob,
  handleCreateJob,
  showEditJob,
  handleUpdateJob,
  handleToggleFilled,
  handleDeleteJob,
};

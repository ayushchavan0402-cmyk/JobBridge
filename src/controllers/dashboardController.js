const { findJobsByEmployer, findJobById, todayIsoDate } = require('../models/jobModel');
const {
  VALID_APPLICATION_STATUSES,
  findApplicationsBySeeker,
  findApplicationsByJob,
} = require('../models/applicationModel');

function showSeekerDashboard(req, res) {
  const db = req.app.locals.db;
  const applications = findApplicationsBySeeker(db, req.session.user.id);

  res.render('dashboard/seeker', {
    applications,
  });
}

function showEmployerDashboard(req, res) {
  const db = req.app.locals.db;
  const jobs = findJobsByEmployer(db, req.session.user.id);
  const today = todayIsoDate();

  res.render('dashboard/employer', {
    jobs,
    today,
  });
}

function showJobApplicants(req, res) {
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
      message: 'You can only view applicants for your own job listings.',
    });
  }

  const applicants = findApplicationsByJob(db, job.id);
  return res.render('dashboard/applicants', {
    job,
    applicants,
    statuses: VALID_APPLICATION_STATUSES,
  });
}

module.exports = {
  showSeekerDashboard,
  showEmployerDashboard,
  showJobApplicants,
};

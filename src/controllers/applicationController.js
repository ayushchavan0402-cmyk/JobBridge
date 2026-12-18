const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { findJobById, todayIsoDate } = require('../models/jobModel');
const { getSeekerProfile } = require('../models/profileModel');
const {
  VALID_APPLICATION_STATUSES,
  findApplicationById,
  findApplicationByJobAndSeeker,
  createApplication,
  withdrawApplication,
  updateApplicationStatus,
} = require('../models/applicationModel');
const { getUploadDir, removeStoredResume } = require('../middleware/upload');
const { setFlash } = require('../middleware/locals');

function handleApply(req, res) {
  const db = req.app.locals.db;
  const jobId = Number(req.params.jobId);
  const seekerId = req.session.user.id;
  const coverLetter = (req.body.cover_letter || '').trim();

  const job = Number.isInteger(jobId) ? findJobById(db, jobId) : null;
  if (!job) {
    if (req.file) removeStoredResume(req.file.filename);
    return res.status(404).render('error', {
      statusCode: 404,
      title: 'Job Not Found',
      message: 'The job you are trying to apply for does not exist.',
    });
  }

  const today = todayIsoDate();
  const isExpired = job.application_deadline < today;
  const isClosed = job.is_filled === 1 || isExpired;
  const seekerProfile = getSeekerProfile(db, seekerId);

  const renderApplyError = (statusCode, errorMsg, existingApplication = null) => {
    if (req.file) removeStoredResume(req.file.filename);
    return res.status(statusCode).render('jobs/detail', {
      job,
      isExpired,
      isClosed,
      existingApplication,
      seekerProfile,
      applyErrors: [errorMsg],
      coverLetter,
    });
  };

  if (isClosed) {
    return renderApplyError(
      400,
      job.is_filled === 1
        ? 'This position has already been marked as filled and is no longer accepting applications.'
        : 'The application deadline for this job has passed.'
    );
  }

  const existingApplication = findApplicationByJobAndSeeker(db, job.id, seekerId);
  if (existingApplication) {
    return renderApplyError(
      409,
      'You have already applied to this job.',
      existingApplication
    );
  }

  if (req.uploadError) {
    return renderApplyError(400, req.uploadError);
  }

  if (coverLetter.length > 4000) {
    return renderApplyError(400, 'Cover letter must be 4000 characters or fewer.');
  }

  let resumeFilename = null;
  let resumeOriginalName = null;

  if (req.file) {
    resumeFilename = req.file.filename;
    resumeOriginalName = req.file.originalname;
  } else if (seekerProfile && seekerProfile.resume_filename) {
    // Copy the seeker's profile PDF to an independent file for this application snapshot
    const sourcePath = path.join(getUploadDir(), path.basename(seekerProfile.resume_filename));
    if (fs.existsSync(sourcePath)) {
      resumeFilename = `${crypto.randomUUID()}.pdf`;
      resumeOriginalName = seekerProfile.resume_original_name || 'resume.pdf';
      fs.copyFileSync(sourcePath, path.join(getUploadDir(), resumeFilename));
    }
  }

  if (!resumeFilename) {
    return renderApplyError(
      400,
      'Please upload a PDF resume (or upload one on your profile first).'
    );
  }

  createApplication(db, {
    jobId: job.id,
    seekerId,
    coverLetter,
    resumeFilename,
    resumeOriginalName,
  });

  setFlash(req, 'success', `Application submitted for "${job.title}".`);
  return res.redirect('/dashboard/seeker');
}

function handleWithdraw(req, res) {
  const db = req.app.locals.db;
  const applicationId = Number(req.params.id);
  const existing = Number.isInteger(applicationId)
    ? findApplicationById(db, applicationId)
    : null;

  if (!existing) {
    return res.status(404).render('error', {
      statusCode: 404,
      title: 'Application Not Found',
      message: 'The application you tried to withdraw was not found.',
    });
  }

  if (existing.seeker_id !== req.session.user.id) {
    return res.status(403).render('error', {
      statusCode: 403,
      title: 'Access Denied',
      message: 'You can only withdraw your own applications.',
    });
  }

  const deleted = withdrawApplication(db, applicationId, req.session.user.id);
  if (deleted) {
    removeStoredResume(deleted.resume_filename);
  }

  setFlash(req, 'success', 'Application withdrawn.');
  return res.redirect('/dashboard/seeker');
}

function handleUpdateStatus(req, res) {
  const db = req.app.locals.db;
  const applicationId = Number(req.params.id);
  const status = (req.body.status || '').trim();

  const existing = Number.isInteger(applicationId)
    ? findApplicationById(db, applicationId)
    : null;

  if (!existing) {
    return res.status(404).render('error', {
      statusCode: 404,
      title: 'Application Not Found',
      message: 'The requested application could not be found.',
    });
  }

  if (existing.employer_id !== req.session.user.id) {
    return res.status(403).render('error', {
      statusCode: 403,
      title: 'Access Denied',
      message: 'You can only update applications for your own job listings.',
    });
  }

  if (!VALID_APPLICATION_STATUSES.includes(status)) {
    setFlash(req, 'error', 'Invalid application status selected.');
    return res.redirect(`/dashboard/employer/jobs/${existing.job_id}/applicants`);
  }

  updateApplicationStatus(db, applicationId, req.session.user.id, status);
  setFlash(req, 'success', `Applicant status updated to "${status}".`);
  return res.redirect(`/dashboard/employer/jobs/${existing.job_id}/applicants`);
}

module.exports = {
  handleApply,
  handleWithdraw,
  handleUpdateStatus,
};

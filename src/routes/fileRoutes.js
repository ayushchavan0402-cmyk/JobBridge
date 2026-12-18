const fs = require('fs');
const path = require('path');
const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { findApplicationById } = require('../models/applicationModel');
const {
  getSeekerProfile,
  canEmployerAccessSeekerProfileResume,
} = require('../models/profileModel');
const { getUploadDir } = require('../middleware/upload');

const router = express.Router();

function sendResumeFile(res, storedFilename, downloadName) {
  const safeFilename = path.basename(storedFilename);
  const filePath = path.join(getUploadDir(), safeFilename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).render('error', {
      statusCode: 404,
      title: 'File Not Found',
      message: 'The requested resume file is no longer available.',
    });
  }

  const safeDownloadName = path.basename(downloadName || 'resume.pdf').replace(/["\r\n]/g, '');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.download(filePath, safeDownloadName);
}

/**
 * Download an application's resume PDF.
 * Allowed ONLY for the applying seeker OR the employer who owns the job.
 */
router.get('/resumes/application/:id', requireAuth, (req, res) => {
  const db = req.app.locals.db;
  const applicationId = Number(req.params.id);
  const application = Number.isInteger(applicationId)
    ? findApplicationById(db, applicationId)
    : null;

  if (!application || !application.resume_filename) {
    return res.status(404).render('error', {
      statusCode: 404,
      title: 'Resume Not Found',
      message: 'The requested application resume does not exist.',
    });
  }

  const user = req.session.user;
  const isOwnerSeeker = user.role === 'seeker' && application.seeker_id === user.id;
  const isJobEmployer = user.role === 'employer' && application.employer_id === user.id;

  if (!isOwnerSeeker && !isJobEmployer) {
    return res.status(403).render('error', {
      statusCode: 403,
      title: 'Access Denied',
      message: 'You are not authorized to download this resume.',
    });
  }

  return sendResumeFile(res, application.resume_filename, application.resume_original_name);
});

/**
 * Download a seeker's profile resume PDF.
 * Allowed ONLY for the owning seeker OR an employer who received an application from that seeker.
 */
router.get('/resumes/profile/:userId', requireAuth, (req, res) => {
  const db = req.app.locals.db;
  const seekerId = Number(req.params.userId);
  const profile = Number.isInteger(seekerId) ? getSeekerProfile(db, seekerId) : null;

  if (!profile || !profile.resume_filename) {
    return res.status(404).render('error', {
      statusCode: 404,
      title: 'Resume Not Found',
      message: 'No profile resume is available for this user.',
    });
  }

  const user = req.session.user;
  const isOwner = user.id === seekerId;
  const isAuthorizedEmployer =
    user.role === 'employer' && canEmployerAccessSeekerProfileResume(db, user.id, seekerId);

  if (!isOwner && !isAuthorizedEmployer) {
    return res.status(403).render('error', {
      statusCode: 403,
      title: 'Access Denied',
      message: 'You are not authorized to download this resume.',
    });
  }

  return sendResumeFile(res, profile.resume_filename, profile.resume_original_name);
});

module.exports = router;

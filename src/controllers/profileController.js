const { validationResult } = require('express-validator');
const {
  getSeekerProfile,
  updateSeekerProfile,
  getEmployerProfile,
  updateEmployerProfile,
} = require('../models/profileModel');
const { findOpenJobsByEmployer } = require('../models/jobModel');
const { removeStoredResume } = require('../middleware/upload');
const { setFlash } = require('../middleware/locals');

function showProfile(req, res) {
  const db = req.app.locals.db;
  const user = req.session.user;

  if (user.role === 'seeker') {
    const profile = getSeekerProfile(db, user.id);
    return res.render('profiles/seeker', {
      profile,
      errors: [],
    });
  }

  const profile = getEmployerProfile(db, user.id);
  return res.render('profiles/employer', {
    profile,
    errors: [],
  });
}

function saveSeekerProfile(req, res) {
  const db = req.app.locals.db;
  const userId = req.session.user.id;
  const existing = getSeekerProfile(db, userId);

  const formProfile = {
    ...existing,
    full_name: (req.body.full_name || '').trim(),
    phone: (req.body.phone || '').trim(),
    location: (req.body.location || '').trim(),
    headline: (req.body.headline || '').trim(),
    skills: (req.body.skills || '').trim(),
    education: (req.body.education || '').trim(),
    work_history: (req.body.work_history || '').trim(),
  };

  const errors = validationResult(req)
    .array()
    .map((e) => e.msg);

  if (req.uploadError) {
    errors.push(req.uploadError);
  }

  if (errors.length > 0) {
    if (req.file) {
      removeStoredResume(req.file.filename);
    }
    return res.status(400).render('profiles/seeker', {
      profile: formProfile,
      errors,
    });
  }

  const updatePayload = {
    fullName: formProfile.full_name,
    phone: formProfile.phone,
    location: formProfile.location,
    headline: formProfile.headline,
    skills: formProfile.skills,
    education: formProfile.education,
    workHistory: formProfile.work_history,
  };

  if (req.file) {
    updatePayload.resumeFilename = req.file.filename;
    updatePayload.resumeOriginalName = req.file.originalname;
    if (existing && existing.resume_filename) {
      removeStoredResume(existing.resume_filename);
    }
  }

  updateSeekerProfile(db, userId, updatePayload);
  setFlash(req, 'success', 'Your seeker profile has been updated.');
  return res.redirect('/profile');
}

function saveEmployerProfile(req, res) {
  const db = req.app.locals.db;
  const userId = req.session.user.id;
  const existing = getEmployerProfile(db, userId);

  const formProfile = {
    ...existing,
    company_name: (req.body.company_name || '').trim(),
    description: (req.body.description || '').trim(),
    website: (req.body.website || '').trim(),
    contact_email: (req.body.contact_email || '').trim(),
    contact_phone: (req.body.contact_phone || '').trim(),
    location: (req.body.location || '').trim(),
  };

  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).render('profiles/employer', {
      profile: formProfile,
      errors: errors.array().map((e) => e.msg),
    });
  }

  updateEmployerProfile(db, userId, {
    companyName: formProfile.company_name,
    description: formProfile.description,
    website: formProfile.website,
    contactEmail: formProfile.contact_email,
    contactPhone: formProfile.contact_phone,
    location: formProfile.location,
  });

  setFlash(req, 'success', 'Company profile has been updated.');
  return res.redirect('/profile');
}

function showPublicEmployer(req, res) {
  const db = req.app.locals.db;
  const employerId = Number(req.params.id);

  if (!Number.isInteger(employerId) || employerId <= 0) {
    return res.status(404).render('error', {
      statusCode: 404,
      title: 'Employer Not Found',
      message: 'The requested company profile does not exist.',
    });
  }

  const profile = getEmployerProfile(db, employerId);
  if (!profile) {
    return res.status(404).render('error', {
      statusCode: 404,
      title: 'Employer Not Found',
      message: 'The requested company profile does not exist.',
    });
  }

  const jobs = findOpenJobsByEmployer(db, employerId);
  return res.render('profiles/publicEmployer', {
    profile,
    jobs,
  });
}

module.exports = {
  showProfile,
  saveSeekerProfile,
  saveEmployerProfile,
  showPublicEmployer,
};

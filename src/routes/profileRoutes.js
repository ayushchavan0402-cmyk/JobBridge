const express = require('express');
const { body } = require('express-validator');
const profileController = require('../controllers/profileController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { verifyCsrfToken } = require('../middleware/csrf');
const { handleResumeUpload } = require('../middleware/upload');

const router = express.Router();

const seekerValidation = [
  body('full_name').trim().notEmpty().withMessage('Full name is required.').isLength({ max: 120 }),
  body('phone').trim().isLength({ max: 40 }).withMessage('Phone number is too long.'),
  body('location').trim().isLength({ max: 120 }).withMessage('Location is too long.'),
  body('headline').trim().isLength({ max: 160 }).withMessage('Headline must be 160 characters or fewer.'),
  body('skills').trim().isLength({ max: 1000 }).withMessage('Skills must be 1000 characters or fewer.'),
  body('education').trim().isLength({ max: 2000 }).withMessage('Education must be 2000 characters or fewer.'),
  body('work_history').trim().isLength({ max: 3000 }).withMessage('Work history must be 3000 characters or fewer.'),
];

const employerValidation = [
  body('company_name')
    .trim()
    .notEmpty()
    .withMessage('Company name is required.')
    .isLength({ max: 140 }),
  body('description')
    .trim()
    .isLength({ max: 3000 })
    .withMessage('Company description must be 3000 characters or fewer.'),
  body('website')
    .trim()
    .optional({ values: 'falsy' })
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('Website must start with http:// or https://.'),
  body('contact_email')
    .trim()
    .optional({ values: 'falsy' })
    .isEmail()
    .withMessage('Contact email must be a valid email address.'),
  body('contact_phone').trim().isLength({ max: 40 }),
  body('location').trim().isLength({ max: 120 }),
];

router.get('/profile', requireAuth, profileController.showProfile);

// Parse multipart form data first so req.body._csrf is available for verifyCsrfToken
router.post(
  '/profile/seeker',
  requireRole('seeker'),
  handleResumeUpload,
  verifyCsrfToken,
  seekerValidation,
  profileController.saveSeekerProfile
);

router.post(
  '/profile/employer',
  requireRole('employer'),
  verifyCsrfToken,
  employerValidation,
  profileController.saveEmployerProfile
);

router.get('/employers/:id', profileController.showPublicEmployer);

module.exports = router;

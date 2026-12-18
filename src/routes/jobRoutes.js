const express = require('express');
const { body } = require('express-validator');
const jobController = require('../controllers/jobController');
const { VALID_JOB_TYPES } = require('../models/jobModel');
const { requireRole } = require('../middleware/auth');
const { verifyCsrfToken } = require('../middleware/csrf');

const router = express.Router();

const jobValidation = [
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Job title is required.')
    .isLength({ max: 140 })
    .withMessage('Job title must be 140 characters or fewer.'),
  body('description')
    .trim()
    .notEmpty()
    .withMessage('Job description is required.')
    .isLength({ max: 6000 }),
  body('requirements')
    .trim()
    .notEmpty()
    .withMessage('Requirements are required.')
    .isLength({ max: 4000 }),
  body('location')
    .trim()
    .notEmpty()
    .withMessage('Location is required.')
    .isLength({ max: 120 }),
  body('job_type')
    .isIn(VALID_JOB_TYPES)
    .withMessage('Please choose a valid job type.'),
  body('salary_range')
    .trim()
    .isLength({ max: 100 })
    .withMessage('Salary range must be 100 characters or fewer.'),
  body('application_deadline')
    .trim()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('Application deadline must be a valid YYYY-MM-DD date.')
    .custom((val) => {
      const parsed = new Date(`${val}T00:00:00Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === val;
    })
    .withMessage('Please provide a valid calendar date for the deadline.'),
];

router.get('/', jobController.listJobs);
router.get('/jobs/new', requireRole('employer'), jobController.showCreateJob);
router.post('/jobs', requireRole('employer'), verifyCsrfToken, jobValidation, jobController.handleCreateJob);

router.get('/jobs/:id', jobController.showJobDetail);
router.get('/jobs/:id/edit', requireRole('employer'), jobController.showEditJob);
router.post('/jobs/:id', requireRole('employer'), verifyCsrfToken, jobValidation, jobController.handleUpdateJob);
router.post('/jobs/:id/toggle-filled', requireRole('employer'), verifyCsrfToken, jobController.handleToggleFilled);
router.post('/jobs/:id/delete', requireRole('employer'), verifyCsrfToken, jobController.handleDeleteJob);

module.exports = router;

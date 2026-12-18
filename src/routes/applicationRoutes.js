const express = require('express');
const applicationController = require('../controllers/applicationController');
const { requireRole } = require('../middleware/auth');
const { verifyCsrfToken } = require('../middleware/csrf');
const { handleResumeUpload } = require('../middleware/upload');

const router = express.Router();

// Parse multipart form data first so req.body._csrf is available for verifyCsrfToken
router.post(
  '/jobs/:jobId/apply',
  requireRole('seeker'),
  handleResumeUpload,
  verifyCsrfToken,
  applicationController.handleApply
);

router.post(
  '/applications/:id/withdraw',
  requireRole('seeker'),
  verifyCsrfToken,
  applicationController.handleWithdraw
);

router.post(
  '/applications/:id/status',
  requireRole('employer'),
  verifyCsrfToken,
  applicationController.handleUpdateStatus
);

module.exports = router;

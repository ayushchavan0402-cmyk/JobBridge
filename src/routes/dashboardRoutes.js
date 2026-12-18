const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/dashboard/seeker', requireRole('seeker'), dashboardController.showSeekerDashboard);
router.get('/dashboard/employer', requireRole('employer'), dashboardController.showEmployerDashboard);
router.get(
  '/dashboard/employer/jobs/:id/applicants',
  requireRole('employer'),
  dashboardController.showJobApplicants
);

module.exports = router;

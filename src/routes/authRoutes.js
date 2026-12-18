const express = require('express');
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const { requireAuth, requireGuest } = require('../middleware/auth');
const { verifyCsrfToken } = require('../middleware/csrf');
const { authRateLimiter } = require('../middleware/rateLimit');

const router = express.Router();

const registerValidation = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('Please enter a valid email address.')
    .normalizeEmail(),
  body('role')
    .isIn(['seeker', 'employer'])
    .withMessage('Please select whether you are registering as a job seeker or employer.'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long.'),
  body('confirm_password')
    .custom((value, { req }) => value === req.body.password)
    .withMessage('Passwords do not match.'),
];

const loginValidation = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('Please enter a valid email address.')
    .normalizeEmail(),
  body('password')
    .notEmpty()
    .withMessage('Please enter your password.'),
];

router.get('/register', requireGuest, authController.showRegister);
router.post(
  '/register',
  requireGuest,
  authRateLimiter,
  verifyCsrfToken,
  registerValidation,
  authController.register
);

router.get('/login', requireGuest, authController.showLogin);
router.post(
  '/login',
  requireGuest,
  authRateLimiter,
  verifyCsrfToken,
  loginValidation,
  authController.login
);

router.post('/logout', requireAuth, verifyCsrfToken, authController.logout);

module.exports = router;

const rateLimit = require('express-rate-limit');

/**
 * General rate limiter applied across requests to protect against basic abuse.
 * Uses a generous threshold and skips rate-limiting in automated tests unless overridden.
 */
const generalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
});

/**
 * Stricter rate limiter for authentication endpoints (login / registration).
 */
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many authentication attempts. Please try again in 15 minutes.',
  skip: () => process.env.NODE_ENV === 'test',
});

module.exports = {
  generalRateLimiter,
  authRateLimiter,
};

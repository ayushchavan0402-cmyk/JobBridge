const crypto = require('crypto');
const fs = require('fs');

/**
 * Generates or reuses a per-session CSRF synchronizer token and exposes it to EJS views.
 * Assigning req.session.csrfToken on GET pages ensures the session cookie is persisted
 * before any POST form submission.
 */
function attachCsrfToken(req, res, next) {
  if (req.session) {
    if (!req.session.csrfToken) {
      req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    }
    res.locals.csrfToken = req.session.csrfToken;
  } else {
    res.locals.csrfToken = '';
  }
  next();
}

/**
 * Verifies the submitted CSRF token against the token stored in the user's session.
 * Uses constant-time comparison to avoid timing leaks.
 */
function verifyCsrfToken(req, res, next) {
  const sessionToken = req.session ? req.session.csrfToken : null;
  const submittedToken =
    (req.body && req.body._csrf) || req.get('x-csrf-token') || '';

  const isValid =
    typeof sessionToken === 'string' &&
    typeof submittedToken === 'string' &&
    sessionToken.length > 0 &&
    submittedToken.length === sessionToken.length &&
    crypto.timingSafeEqual(
      Buffer.from(sessionToken, 'utf8'),
      Buffer.from(submittedToken, 'utf8')
    );

  if (isValid) {
    return next();
  }

  // Remove any file uploaded in the same multipart request before rejecting
  if (req.file && req.file.path) {
    fs.unlink(req.file.path, () => {});
  }

  if (process.env.NODE_ENV !== 'test' && !process.env.JEST_WORKER_ID) {
    console.warn(
      `[CSRF] Token mismatch on ${req.method} ${req.originalUrl} (hasSession=${Boolean(
        req.session
      )}, hasSessionToken=${Boolean(sessionToken)})`
    );
  }

  return res.status(403).render('error', {
    statusCode: 403,
    title: 'Invalid or Expired Form Session',
    message:
      'Your form session expired or could not be verified (cookies must be enabled). Please go back, refresh the page, and try again.',
  });
}

module.exports = {
  attachCsrfToken,
  verifyCsrfToken,
};

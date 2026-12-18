/**
 * Stores a one-time flash message in the session so it survives redirects.
 *
 * @param {import('express').Request} req
 * @param {'success' | 'error'} type
 * @param {string} message
 */
function setFlash(req, type, message) {
  if (!req.session) return;
  req.session.flash = req.session.flash || {};
  req.session.flash[type] = message;
}

/**
 * Exposes currentUser, flash messages, and current path to all EJS templates.
 */
function exposeLocals(req, res, next) {
  res.locals.currentUser = req.session ? req.session.user || null : null;
  res.locals.flash = req.session ? req.session.flash || null : null;
  res.locals.currentPath = req.path;
  if (req.session && req.session.flash) {
    delete req.session.flash;
  }
  next();
}

module.exports = {
  setFlash,
  exposeLocals,
};

const { setFlash } = require('./locals');

/**
 * Ensures the request has an authenticated user in the session.
 */
function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    setFlash(req, 'error', 'Please log in to access that page.');
    return res.redirect('/auth/login');
  }
  return next();
}

/**
 * Enforces role-based access control on the server.
 *
 * @param {'seeker' | 'employer'} role
 */
function requireRole(role) {
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      setFlash(req, 'error', 'Please log in to access that page.');
      return res.redirect('/auth/login');
    }

    if (req.session.user.role !== role) {
      return res.status(403).render('error', {
        statusCode: 403,
        title: 'Access Denied',
        message: `This action is restricted to ${role} accounts.`,
      });
    }

    return next();
  };
}

/**
 * Redirects already-authenticated users away from login/register pages.
 */
function requireGuest(req, res, next) {
  if (req.session && req.session.user) {
    const dest =
      req.session.user.role === 'employer'
        ? '/dashboard/employer'
        : '/dashboard/seeker';
    return res.redirect(dest);
  }
  return next();
}

module.exports = {
  requireAuth,
  requireRole,
  requireGuest,
};

const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { validationResult } = require('express-validator');
const { findUserByEmail, createUserWithProfile } = require('../models/userModel');
const { setFlash } = require('../middleware/locals');

const SALT_ROUNDS = 10;

/**
 * Regenerates the session to prevent session-fixation attacks, stores the authenticated user,
 * issues a fresh CSRF token, and awaits session persistence before redirecting.
 */
function establishUserSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((regenErr) => {
      if (regenErr) {
        return reject(regenErr);
      }
      req.session.user = {
        id: user.id,
        email: user.email,
        role: user.role,
      };
      req.session.csrfToken = crypto.randomBytes(32).toString('hex');
      req.session.save((saveErr) => {
        if (saveErr) {
          return reject(saveErr);
        }
        return resolve();
      });
    });
  });
}

function showRegister(req, res) {
  res.render('auth/register', {
    errors: [],
    formData: { email: '', role: 'seeker' },
  });
}

async function register(req, res) {
  const db = req.app.locals.db;
  const email = (req.body.email || '').toLowerCase().trim();
  const role = req.body.role === 'employer' ? 'employer' : req.body.role === 'seeker' ? 'seeker' : '';
  const password = req.body.password || '';

  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const messages = errors.array().map((e) => e.msg);
    if (process.env.NODE_ENV !== 'test' && !process.env.JEST_WORKER_ID) {
      console.warn(`[Auth] Registration validation failed for email="${email}" role="${role}": ${messages.join('; ')}`);
    }
    return res.status(400).render('auth/register', {
      errors: messages,
      formData: { email, role: role || 'seeker' },
    });
  }

  try {
    const existing = findUserByEmail(db, email);
    if (existing) {
      if (process.env.NODE_ENV !== 'test' && !process.env.JEST_WORKER_ID) {
        console.warn(`[Auth] Registration rejected: duplicate email="${email}"`);
      }
      return res.status(409).render('auth/register', {
        errors: ['An account with that email address already exists. Please log in instead.'],
        formData: { email, role },
      });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = createUserWithProfile(db, { email, passwordHash, role });

    await establishUserSession(req, user);
    setFlash(
      req,
      'success',
      `Welcome to JobBridge! Complete your ${role === 'employer' ? 'company' : 'seeker'} profile to get started.`
    );

    return req.session.save((err) => {
      if (err) {
        console.error(`[Auth] Session save error after registration for userId=${user.id}:`, err.message);
      }
      return res.redirect('/profile');
    });
  } catch (err) {
    // Log detailed server context without ever logging plaintext passwords
    console.error(
      `[Auth] Registration failed for email="${email}" role="${role}":`,
      err && err.message ? err.message : err
    );
    return res.status(500).render('auth/register', {
      errors: ['We could not create your account right now. Please try again in a moment.'],
      formData: { email, role: role || 'seeker' },
    });
  }
}

function showLogin(req, res) {
  res.render('auth/login', {
    errors: [],
    formData: { email: '' },
  });
}

async function login(req, res) {
  const db = req.app.locals.db;
  const email = (req.body.email || '').toLowerCase().trim();
  const password = req.body.password || '';

  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).render('auth/login', {
      errors: errors.array().map((e) => e.msg),
      formData: { email },
    });
  }

  try {
    const user = findUserByEmail(db, email);
    if (!user) {
      return res.status(401).render('auth/login', {
        errors: ['Invalid email or password.'],
        formData: { email },
      });
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatches) {
      return res.status(401).render('auth/login', {
        errors: ['Invalid email or password.'],
        formData: { email },
      });
    }

    await establishUserSession(req, user);
    setFlash(req, 'success', 'You are now logged in.');

    const destination =
      user.role === 'employer' ? '/dashboard/employer' : '/dashboard/seeker';

    return req.session.save((err) => {
      if (err) {
        console.error(`[Auth] Session save error after login for userId=${user.id}:`, err.message);
      }
      return res.redirect(destination);
    });
  } catch (err) {
    console.error(`[Auth] Login error for email="${email}":`, err && err.message ? err.message : err);
    return res.status(500).render('auth/login', {
      errors: ['Unable to log in right now. Please try again.'],
      formData: { email },
    });
  }
}

function logout(req, res) {
  if (!req.session) {
    return res.redirect('/');
  }

  req.session.destroy((err) => {
    if (err && process.env.NODE_ENV !== 'test') {
      console.error('[Auth] Logout session destroy error:', err.message);
    }
    res.clearCookie('jobbridge.sid');
    return res.redirect('/');
  });
}

module.exports = {
  showRegister,
  register,
  showLogin,
  login,
  logout,
};

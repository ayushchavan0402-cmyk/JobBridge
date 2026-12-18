const fs = require('fs');
const path = require('path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const env = require('./config/env');
const { getDb } = require('./config/db');
const { SqliteSessionStore } = require('./config/sessionStore');
const { generalRateLimiter } = require('./middleware/rateLimit');
const { exposeLocals } = require('./middleware/locals');
const { attachCsrfToken } = require('./middleware/csrf');
const { getUploadDir } = require('./middleware/upload');

const authRoutes = require('./routes/authRoutes');
const profileRoutes = require('./routes/profileRoutes');
const jobRoutes = require('./routes/jobRoutes');
const applicationRoutes = require('./routes/applicationRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const fileRoutes = require('./routes/fileRoutes');

/**
 * Creates and configures the Express application.
 * Accepting optional `db` and `sessionDb` lets tests inject isolated SQLite databases.
 *
 * @param {import('better-sqlite3').Database} [db]
 * @param {{ sessionDb?: import('better-sqlite3').Database }} [options]
 * @returns {import('express').Express}
 */
function createApp(db = getDb(), options = {}) {
  const isProduction = process.env.NODE_ENV === 'production';
  const isTest = process.env.NODE_ENV === 'test';
  env.validateProductionConfig(process.env);

  const sessionDb = options.sessionDb || db;

  // Ensure the private resume upload folder exists before any request arrives
  fs.mkdirSync(getUploadDir(), { recursive: true });

  const app = express();
  app.locals.db = db;

  // Trust the first reverse proxy (e.g., Render, Nginx, Fly.io) in production so
  // req.secure and client IP detection work accurately for cookies and rate limiting.
  if (isProduction) {
    app.set('trust proxy', 1);
  }

  // View engine setup (EJS auto-escapes <%= %> output to prevent XSS)
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));

  // Security headers with CSP configured to allow our own external CSS and JS assets
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'"],
          scriptSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          formAction: ["'self'"],
          upgradeInsecureRequests: null,
        },
      },
    })
  );

  // Body parsers and static public assets (private resumes live outside public/)
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());
  app.use(express.static(path.join(env.rootDir, 'public')));

  // Health check endpoint (mounted before rate limiting so platform probes always succeed)
  app.get('/health', (req, res) => {
    const row = db.prepare('SELECT COUNT(*) AS count FROM jobs').get();
    res.status(200).json({ status: 'ok', jobsCount: row.count });
  });

  // General rate limiting across requests
  app.use(generalRateLimiter);

  // Persistent SQLite-backed session middleware
  app.use(
    session({
      store: new SqliteSessionStore({
        db: sessionDb,
        // Disable background cleanup interval during tests so Jest exits cleanly
        cleanupIntervalMs: isTest ? 0 : 15 * 60 * 1000,
      }),
      name: 'jobbridge.sid',
      secret: process.env.SESSION_SECRET || env.sessionSecret,
      resave: false,
      saveUninitialized: false,
      proxy: isProduction,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: isProduction,
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      },
    })
  );

  app.use(exposeLocals);
  app.use(attachCsrfToken);

  // Application routes
  app.use('/auth', authRoutes);
  app.use('/', profileRoutes);
  app.use('/', jobRoutes);
  app.use('/', applicationRoutes);
  app.use('/', dashboardRoutes);
  app.use('/files', fileRoutes);

  // 404 handler
  app.use((req, res) => {
    res.status(404).render('error', {
      statusCode: 404,
      title: 'Page Not Found',
      message: 'The page you requested could not be found.',
    });
  });

  // Central error handler (never leaks stack traces or internal details in production)
  app.use((err, req, res, next) => {
    if (!isTest && !process.env.JEST_WORKER_ID) {
      console.error('[Server Error]', err);
    }
    const statusCode = err.statusCode || 500;
    const safeMessage =
      isProduction && statusCode >= 500
        ? 'Something went wrong on our side. Please try again.'
        : isProduction
          ? 'Unable to process your request.'
          : err.message || 'An unexpected error occurred.';

    res.status(statusCode).render('error', {
      statusCode,
      title: statusCode >= 500 ? 'Server Error' : 'Request Error',
      message: safeMessage,
    });
  });

  return app;
}

module.exports = { createApp };

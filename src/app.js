const path = require('path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const env = require('./config/env');
const { getDb } = require('./config/db');
const { SqliteSessionStore } = require('./config/sessionStore');

/**
 * Creates and configures the Express application.
 * Accepting an optional `db` allows tests to inject an isolated in-memory SQLite database.
 *
 * @param {import('better-sqlite3').Database} [db]
 * @returns {import('express').Express}
 */
function createApp(db = getDb()) {
  const app = express();

  // View engine setup (EJS auto-escapes <%= %> output to help prevent XSS)
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));

  // Security headers via Helmet
  app.use(helmet());

  // Body parsers and static public assets (resumes are stored outside public/)
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());
  app.use(express.static(path.join(env.rootDir, 'public')));

  // Persistent SQLite-backed session middleware
  app.use(
    session({
      store: new SqliteSessionStore({
        db,
        cleanupIntervalMs: env.isTest ? 0 : 15 * 60 * 1000,
      }),
      name: 'jobbridge.sid',
      secret: env.sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.isProduction,
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      },
    })
  );

  // Expose common template locals so partials render safely
  app.use((req, res, next) => {
    res.locals.currentUser = req.session.user || null;
    res.locals.flash = req.session.flash || null;
    delete req.session.flash;
    next();
  });

  // Health check endpoint (useful for monitoring and CI smoke tests)
  app.get('/health', (req, res) => {
    const row = db.prepare('SELECT COUNT(*) AS count FROM jobs').get();
    res.json({ status: 'ok', jobsCount: row.count });
  });

  // Phase 1 Home Page (preview of open non-expired seeded jobs)
  app.get('/', (req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    const jobs = db
      .prepare(
        `
        SELECT j.id, j.title, j.location, j.job_type, j.application_deadline, ep.company_name
        FROM jobs j
        LEFT JOIN employer_profiles ep ON ep.user_id = j.employer_id
        WHERE j.is_filled = 0 AND j.application_deadline >= ?
        ORDER BY j.created_at DESC
        LIMIT 10
      `
      )
      .all(today);

    res.render('home', {
      jobs,
      openJobCount: jobs.length,
    });
  });

  // 404 handler
  app.use((req, res) => {
    res.status(404).render('error', {
      statusCode: 404,
      title: 'Page Not Found',
      message: 'The page you requested could not be found.',
    });
  });

  // Central error handler
  app.use((err, req, res, next) => {
    if (!env.isTest) {
      console.error(err);
    }
    const statusCode = err.statusCode || 500;
    res.status(statusCode).render('error', {
      statusCode,
      title: statusCode === 500 ? 'Server Error' : 'Request Error',
      message:
        env.isProduction && statusCode === 500
          ? 'Something went wrong on our side. Please try again.'
          : err.message || 'An unexpected error occurred.',
    });
  });

  return app;
}

module.exports = { createApp };

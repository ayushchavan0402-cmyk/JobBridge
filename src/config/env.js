const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from .env when present (ignored/overridden by host env vars)
dotenv.config({ quiet: true });

const rootDir = path.resolve(__dirname, '../..');
const PLACEHOLDER_SECRET = 'change-me-to-a-long-random-secret';

/**
 * Validates required environment variables for production deployments.
 * Fails fast on startup if SESSION_SECRET is missing or left as a placeholder.
 *
 * @param {NodeJS.ProcessEnv} [processEnv]
 */
function validateProductionConfig(processEnv = process.env) {
  if (processEnv.NODE_ENV !== 'production') {
    return;
  }

  const secret = processEnv.SESSION_SECRET;
  if (!secret || !secret.trim() || secret.trim() === PLACEHOLDER_SECRET) {
    throw new Error(
      'FATAL: SESSION_SECRET must be set to a strong, non-placeholder value when NODE_ENV=production.'
    );
  }
}

const resolvedDbPath = process.env.DB_PATH
  ? path.resolve(rootDir, process.env.DB_PATH)
  : path.join(rootDir, 'data', 'jobbridge.db');

const resolvedSessionDbPath = process.env.SESSION_DB_PATH
  ? path.resolve(rootDir, process.env.SESSION_DB_PATH)
  : resolvedDbPath;

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isTest: process.env.NODE_ENV === 'test',
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT) || 3000,
  sessionSecret: process.env.SESSION_SECRET || 'dev-only-fallback-secret-change-me',
  dbPath: resolvedDbPath,
  sessionDbPath: resolvedSessionDbPath,
  uploadDir: process.env.UPLOAD_DIR
    ? path.resolve(rootDir, process.env.UPLOAD_DIR)
    : path.join(rootDir, 'uploads', 'resumes'),
  seedOnStart: process.env.SEED_ON_START === 'true',
  rootDir,
};

module.exports = env;
module.exports.validateProductionConfig = validateProductionConfig;

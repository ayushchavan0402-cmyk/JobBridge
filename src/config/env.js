const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from .env when present (skipped/overridden by process.env in CI/tests)
dotenv.config({ quiet: true });

const rootDir = path.resolve(__dirname, '../..');

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isTest: process.env.NODE_ENV === 'test',
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT) || 3000,
  sessionSecret: process.env.SESSION_SECRET || 'dev-only-fallback-secret-change-me',
  dbPath: process.env.DB_PATH
    ? path.resolve(rootDir, process.env.DB_PATH)
    : path.join(rootDir, 'data', 'jobbridge.db'),
  uploadDir: process.env.UPLOAD_DIR
    ? path.resolve(rootDir, process.env.UPLOAD_DIR)
    : path.join(rootDir, 'uploads', 'resumes'),
  rootDir,
};

module.exports = env;

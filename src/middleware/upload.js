const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const env = require('../config/env');

const MAX_RESUME_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Resolves the active resume upload directory (allows test overrides via process.env.UPLOAD_DIR).
 */
function getUploadDir() {
  const dir = process.env.UPLOAD_DIR
    ? path.resolve(env.rootDir, process.env.UPLOAD_DIR)
    : env.uploadDir;
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, getUploadDir());
  },
  filename: (req, file, cb) => {
    // Use an unpredictable UUID filename so user-supplied filenames never reach disk
    cb(null, `${crypto.randomUUID()}.pdf`);
  },
});

function pdfFileFilter(req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const isPdfMime = file.mimetype === 'application/pdf';

  if (ext !== '.pdf' || !isPdfMime) {
    const err = new Error('Only PDF files (.pdf) are allowed.');
    err.code = 'INVALID_FILE_TYPE';
    return cb(err);
  }
  return cb(null, true);
}

const resumeUpload = multer({
  storage,
  limits: { fileSize: MAX_RESUME_SIZE_BYTES },
  fileFilter: pdfFileFilter,
});

/**
 * Checks that the uploaded file starts with the "%PDF-" magic signature.
 * Deletes the file and returns false if the contents are not a real PDF.
 *
 * @param {string} filePath
 * @returns {boolean}
 */
function verifyPdfMagicBytes(filePath) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buffer = Buffer.alloc(5);
    const bytesRead = fs.readSync(fd, buffer, 0, 5, 0);
    fs.closeSync(fd);

    if (bytesRead === 5 && buffer.toString('ascii') === '%PDF-') {
      return true;
    }
  } catch {
    // Treat unreadable files as invalid
  }

  fs.unlink(filePath, () => {});
  return false;
}

/**
 * Safely deletes a stored resume file inside UPLOAD_DIR using basename to block path traversal.
 *
 * @param {string | null | undefined} filename
 */
function removeStoredResume(filename) {
  if (!filename) return;
  const safeName = path.basename(filename);
  const fullPath = path.join(getUploadDir(), safeName);
  fs.unlink(fullPath, () => {});
}

/**
 * Wraps multer's single('resume') middleware so file size/type errors attach a user-friendly
 * req.uploadError instead of crashing the request with an unhandled error.
 */
function handleResumeUpload(req, res, next) {
  resumeUpload.single('resume')(req, res, (err) => {
    if (!err) {
      if (req.file && !verifyPdfMagicBytes(req.file.path)) {
        req.file = null;
        req.uploadError = 'The uploaded file is not a valid PDF document.';
      }
      return next();
    }

    if (err.code === 'LIMIT_FILE_SIZE') {
      req.uploadError = 'Resume PDF must be 5 MB or smaller.';
      return next();
    }

    if (err.code === 'INVALID_FILE_TYPE') {
      req.uploadError = err.message;
      return next();
    }

    return next(err);
  });
}

module.exports = {
  MAX_RESUME_SIZE_BYTES,
  getUploadDir,
  handleResumeUpload,
  verifyPdfMagicBytes,
  removeStoredResume,
};

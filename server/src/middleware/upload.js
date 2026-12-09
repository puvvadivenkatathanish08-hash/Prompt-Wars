import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/logger.js';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const MAX_FILES_PER_REPORT = 5;

const storage = multer.memoryStorage();

const uploader = multer({
  storage,
  limits: {
    fileSize: env.MAX_UPLOAD_MB * 1024 * 1024,
    files: MAX_FILES_PER_REPORT,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
      return cb(
        new AppError(
          'Only JPEG, PNG, and WebP images with matching extensions are allowed.',
          400,
          'INVALID_FILE_TYPE'
        )
      );
    }
    return cb(null, true);
  },
});

export function uploadItemImages(req, res, next) {
  const middleware = uploader.array('images', MAX_FILES_PER_REPORT);
  middleware(req, res, (err) => {
    if (!err) return next();

    if (err instanceof AppError) return next(err);

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError(
            `Each image must be ${env.MAX_UPLOAD_MB} MB or smaller.`,
            400,
            'FILE_TOO_LARGE'
          )
        );
      }
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
        return next(
          new AppError(
            `A maximum of ${MAX_FILES_PER_REPORT} images can be uploaded per report.`,
            400,
            'TOO_MANY_FILES'
          )
        );
      }
      return next(new AppError(err.message, 400, 'UPLOAD_ERROR'));
    }

    return next(err);
  });
}

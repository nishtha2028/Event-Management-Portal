const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const config = require('../config');
const { badRequest } = require('../utils/errors');

fs.mkdirSync(config.upload.dir, { recursive: true });

const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp' };

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, config.upload.dir),
  filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}${ALLOWED[file.mimetype]}`),
});

const uploader = multer({
  storage,
  limits: { files: config.upload.maxFiles, fileSize: config.upload.maxFileSizeBytes },
  fileFilter: (req, file, cb) =>
    ALLOWED[file.mimetype]
      ? cb(null, true)
      : cb(badRequest('Only JPEG, PNG, GIF or WebP images are allowed')),
});

const removeFiles = (files = []) =>
  Promise.all(
    files.map((f) => fs.promises.unlink(path.join(config.upload.dir, f.filename || f)).catch(() => {})),
  );

/** `photos` is the multipart field name; multer errors are mapped to 400s. */
const uploadPhotos = (req, res, next) =>
  uploader.array('photos', config.upload.maxFiles)(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      const msg =
        err.code === 'LIMIT_FILE_SIZE'
          ? `Each photo must be under ${config.upload.maxFileSizeBytes / 1024 / 1024} MB`
          : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE'
            ? `You can upload at most ${config.upload.maxFiles} photos`
            : err.message;
      return next(badRequest(msg));
    }
    return next(err);
  });

module.exports = { uploadPhotos, removeFiles };

const multer = require('multer');
const AppError = require('../utils/AppError');

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

// Keeps the file in memory; the controller streams it to Cloudinary.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE, files: 1 },
  fileFilter(req, file, cb) {
    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      return cb(
        new AppError(400, 'VALIDATION_ERROR', 'Please check the fields and try again.', {
          image: 'Upload a JPG, PNG, WebP or GIF image.',
        })
      );
    }
    return cb(null, true);
  },
});

module.exports = upload;

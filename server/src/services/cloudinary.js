const { v2: cloudinary } = require('cloudinary');
const env = require('../config/env');
const AppError = require('../utils/AppError');

if (env.cloudinary.configured) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

// Uploads an image buffer and resolves with its https URL.
function uploadImage(buffer, folder = 'kolekt/groups') {
  if (!env.cloudinary.configured) {
    return Promise.reject(
      new AppError(503, 'UPLOAD_UNAVAILABLE', 'Image uploads are not set up on the server.')
    );
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: 'image' },
      (error, result) => {
        if (error || !result) {
          console.error('Cloudinary upload failed:', error);
          return reject(
            new AppError(502, 'UPLOAD_FAILED', 'Could not upload the image. Try again.')
          );
        }
        return resolve(result.secure_url);
      }
    );
    stream.end(buffer);
  });
}

module.exports = { uploadImage };

const AppError = require('../utils/AppError');

function notFound(req, res, next) {
  next(
    new AppError(404, 'NOT_FOUND', `Route not found: ${req.method} ${req.originalUrl}`)
  );
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Something went wrong on our side.';
  let fields;

  if (err instanceof AppError) {
    ({ status, code, message, fields } = err);
  } else if (err.code === 11000) {
    // MongoDB duplicate key (unique index)
    status = 409;
    code = 'CONFLICT';
    message = 'An account with these details already exists.';
    fields = {};
    Object.keys(err.keyPattern || {}).forEach((key) => {
      fields[key] = `This ${key} is already in use.`;
    });
  } else if (err.name === 'ValidationError' && err.errors) {
    // Mongoose schema validation
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Please check the fields and try again.';
    fields = {};
    Object.keys(err.errors).forEach((key) => {
      fields[key] = err.errors[key].message;
    });
  } else if (err.name === 'MulterError') {
    // File upload problems (size, too many files, unexpected field)
    const tooLarge = err.code === 'LIMIT_FILE_SIZE';
    status = tooLarge ? 413 : 400;
    code = tooLarge ? 'PAYLOAD_TOO_LARGE' : 'VALIDATION_ERROR';
    message = tooLarge ? 'The image must be 5 MB or smaller.' : 'The upload was not valid.';
    fields = { image: message };
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'The request body is not valid JSON.';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'The request body is too large.';
  } else {
    console.error(err);
  }

  const body = { success: false, error: { code, message } };
  if (fields && Object.keys(fields).length) body.error.fields = fields;
  res.status(status).json(body);
}

module.exports = { notFound, errorHandler };

const AppError = require('../utils/AppError');

// validate(validatorFn) runs a validator on req.body.
// On success the cleaned values are on req.validated.
function validate(validator) {
  return (req, res, next) => {
    const { values, errors } = validator(req.body || {});
    if (Object.keys(errors).length) {
      return next(
        new AppError(
          400,
          'VALIDATION_ERROR',
          'Please check the fields and try again.',
          errors
        )
      );
    }
    req.validated = values;
    return next();
  };
}

module.exports = validate;

const AppError = require('../utils/AppError');
const { isObjectId } = require('../validators/common');

// validateObjectId('id', 'memberId'): 404 when a route param isn't a valid id,
// instead of letting MongoDB throw a cast error.
const validateObjectId = (...names) => (req, res, next) => {
  const bad = names.some((name) => !isObjectId(req.params[name]));
  if (bad) return next(new AppError(404, 'NOT_FOUND', 'Not found.'));
  return next();
};

module.exports = validateObjectId;

const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { COOKIE_NAME, verifyToken } = require('../utils/session');

const requireAuth = asyncHandler(async (req, res, next) => {
  const token = req.cookies && req.cookies[COOKIE_NAME];
  if (!token) {
    throw new AppError(401, 'UNAUTHORIZED', 'Please log in to continue.');
  }

  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw new AppError(
      401,
      'UNAUTHORIZED',
      'Your session has expired. Please log in again.'
    );
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Please log in to continue.');
  }

  req.user = user;
  next();
});

module.exports = { requireAuth };

const bcrypt = require('bcryptjs');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const {
  signToken,
  setSessionCookie,
  clearSessionCookie,
} = require('../utils/session');
const { normalizePhone } = require('../validators/common');
const { BCRYPT_COST } = require('../config/constants');

// Compared against when no user is found, so a wrong identifier takes
// about as long to reject as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_COST);

const signup = asyncHandler(async (req, res) => {
  const { name, email, phone, password } = req.validated;

  const existing = await User.find({ $or: [{ email }, { phone }] }).select(
    'email phone'
  );
  if (existing.length) {
    const fields = {};
    existing.forEach((user) => {
      if (user.email === email) fields.email = 'This email is already in use.';
      if (user.phone === phone) fields.phone = 'This phone number is already in use.';
    });
    throw new AppError(
      409,
      'CONFLICT',
      'An account with these details already exists.',
      fields
    );
  }

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({ name, email, phone, passwordHash });

  setSessionCookie(res, signToken(user.id));
  sendSuccess(res, { user }, 201);
});

const login = asyncHandler(async (req, res) => {
  const { identifier, password } = req.validated;

  const query = identifier.includes('@')
    ? { email: identifier.toLowerCase() }
    : { phone: normalizePhone(identifier) };

  const user = await User.findOne(query).select('+passwordHash');
  const passwordMatches = await bcrypt.compare(
    password,
    user ? user.passwordHash : DUMMY_HASH
  );

  if (!user || !passwordMatches) {
    throw new AppError(
      401,
      'INVALID_CREDENTIALS',
      'Incorrect email, phone number or password.'
    );
  }

  setSessionCookie(res, signToken(user.id));
  sendSuccess(res, { user });
});

const logout = (req, res) => {
  clearSessionCookie(res);
  sendSuccess(res, {});
};

const me = (req, res) => {
  sendSuccess(res, { user: req.user });
};

module.exports = { signup, login, logout, me };

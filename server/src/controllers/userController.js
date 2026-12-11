const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

const getMe = (req, res) => {
  sendSuccess(res, { user: req.user });
};

const updateMe = asyncHandler(async (req, res) => {
  const updates = req.validated;

  // Email and phone must stay unique across users
  const clashes = [];
  if (updates.email) clashes.push({ email: updates.email });
  if (updates.phone) clashes.push({ phone: updates.phone });

  if (clashes.length) {
    const others = await User.find({
      _id: { $ne: req.user._id },
      $or: clashes,
    }).select('email phone');

    if (others.length) {
      const fields = {};
      others.forEach((other) => {
        if (updates.email && other.email === updates.email) {
          fields.email = 'This email is already in use.';
        }
        if (updates.phone && other.phone === updates.phone) {
          fields.phone = 'This phone number is already in use.';
        }
      });
      throw new AppError(409, 'CONFLICT', 'Those details are already in use.', fields);
    }
  }

  Object.assign(req.user, updates);
  await req.user.save();
  sendSuccess(res, { user: req.user });
});

const updatePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.validated;

  const user = await User.findById(req.user._id).select('+passwordHash');
  const matches = await user.verifyPassword(currentPassword);
  if (!matches) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check the fields and try again.', {
      currentPassword: 'Current password is incorrect.',
    });
  }

  user.passwordHash = await User.hashPassword(newPassword);
  await user.save();
  sendSuccess(res, {});
});

module.exports = { getMe, updateMe, updatePassword };

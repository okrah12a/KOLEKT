const { CURRENCIES } = require('../config/constants');
const {
  EMAIL_RE,
  PHONE_RE,
  str,
  normalizePhone,
  passwordError,
} = require('./common');
const { PHONE_MESSAGE } = require('./auth');

// Any subset of the profile fields may be sent.
function validateProfileUpdate(body) {
  const errors = {};
  const values = {};

  if (body.name !== undefined) {
    const name = str(body.name);
    if (name.length < 2 || name.length > 100) {
      errors.name = 'Enter your full name (2 to 100 characters).';
    } else {
      values.name = name;
    }
  }

  if (body.email !== undefined) {
    const email = str(body.email).toLowerCase();
    if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email address.';
    else values.email = email;
  }

  if (body.phone !== undefined) {
    const phone = normalizePhone(body.phone);
    if (!PHONE_RE.test(phone)) errors.phone = PHONE_MESSAGE;
    else values.phone = phone;
  }

  if (body.preferredCurrency !== undefined) {
    if (!CURRENCIES.includes(body.preferredCurrency)) {
      errors.preferredCurrency = `Choose one of: ${CURRENCIES.join(', ')}.`;
    } else {
      values.preferredCurrency = body.preferredCurrency;
    }
  }

  if (!Object.keys(values).length && !Object.keys(errors).length) {
    errors.body = 'Send at least one field to update.';
  }

  return { values, errors };
}

function validatePasswordChange(body) {
  const errors = {};
  const { currentPassword, newPassword, confirmPassword } = body;

  if (typeof currentPassword !== 'string' || !currentPassword) {
    errors.currentPassword = 'Enter your current password.';
  }

  const pwError = passwordError(newPassword);
  if (pwError) {
    errors.newPassword = pwError;
  } else if (newPassword !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return { values: { currentPassword, newPassword }, errors };
}

module.exports = { validateProfileUpdate, validatePasswordChange };

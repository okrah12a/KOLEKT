const {
  EMAIL_RE,
  PHONE_RE,
  str,
  normalizePhone,
  passwordError,
} = require('./common');

const PHONE_MESSAGE =
  'Enter your phone number in international format, e.g. +2348031234567.';

function validateSignup(body) {
  const errors = {};
  const name = str(body.name);
  const email = str(body.email).toLowerCase();
  const phone = normalizePhone(body.phone);
  const { password, confirmPassword } = body;

  if (name.length < 2 || name.length > 100) {
    errors.name = 'Enter your full name (2 to 100 characters).';
  }
  if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email address.';
  if (!PHONE_RE.test(phone)) errors.phone = PHONE_MESSAGE;

  const pwError = passwordError(password);
  if (pwError) {
    errors.password = pwError;
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  if (body.acceptedTerms !== true) {
    errors.acceptedTerms = 'You must accept the Terms of Service.';
  }

  return { values: { name, email, phone, password }, errors };
}

function validateLogin(body) {
  const errors = {};
  const identifier = str(body.identifier);
  const { password } = body;

  if (!identifier) errors.identifier = 'Enter your email or phone number.';
  if (typeof password !== 'string' || !password) {
    errors.password = 'Enter your password.';
  }

  return { values: { identifier, password }, errors };
}

module.exports = { validateSignup, validateLogin, PHONE_MESSAGE };

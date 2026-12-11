const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// International format, e.g. +2348031234567
const PHONE_RE = /^\+[1-9]\d{7,14}$/;

const str = (value) => (typeof value === 'string' ? value.trim() : '');

// "+234 803 123 4567" -> "+2348031234567"
const normalizePhone = (value) => str(value).replace(/[\s()-]/g, '');

function passwordError(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  // bcrypt only uses the first 72 bytes
  if (Buffer.byteLength(password) > 72) {
    return 'Password is too long (72 bytes at most).';
  }
  return null;
}

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;
const isObjectId = (value) => typeof value === 'string' && OBJECT_ID_RE.test(value);

// Whole numbers only. Accepts 5000 or "5000" (multipart fields arrive as strings).
function toInt(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : null;
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const n = Number(value.trim());
    return Number.isSafeInteger(n) ? n : null;
  }
  return null;
}

// true/false or "true"/"false". Missing or empty gives the default. Anything else gives null.
function toBool(value, defaultValue) {
  if (value === undefined || value === null || value === '') return defaultValue;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return null;
}

// "2026-12-31" -> Date at 00:00 UTC, or null if it isn't a real calendar date.
function toDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return null;
  const date = new Date(`${value.trim()}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10) === value.trim() ? date : null;
}

module.exports = {
  EMAIL_RE,
  PHONE_RE,
  str,
  normalizePhone,
  passwordError,
  isObjectId,
  toInt,
  toBool,
  toDateOnly,
};

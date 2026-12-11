const jwt = require('jsonwebtoken');
const env = require('../config/env');

const COOKIE_NAME = 'kolekt_token';

function cookieOptions() {
  return {
    httpOnly: true,
    // Browsers require Secure when SameSite=None
    secure: env.isProduction || env.cookieSameSite === 'none',
    sameSite: env.cookieSameSite,
    path: '/',
  };
}

function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.jwtSecret, {
    expiresIn: `${env.sessionDays}d`,
  });
}

function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

function setSessionCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    ...cookieOptions(),
    maxAge: env.sessionDays * 24 * 60 * 60 * 1000,
  });
}

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions());
}

module.exports = {
  COOKIE_NAME,
  signToken,
  verifyToken,
  setSessionCookie,
  clearSessionCookie,
};

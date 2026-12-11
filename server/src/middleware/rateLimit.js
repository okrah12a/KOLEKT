const rateLimit = require('express-rate-limit');
const AppError = require('../utils/AppError');

const handler = (req, res, next) =>
  next(
    new AppError(429, 'RATE_LIMITED', 'Too many attempts. Try again later.')
  );

// Signup and login
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler,
});

// Joining by code (stops people guessing codes)
const joinLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler,
});

// Starting a payment and checking its status (each can call Paystack)
const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  handler,
});

// Chat messages sent over HTTP
const messageLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler,
});

module.exports = { authLimiter, joinLimiter, paymentLimiter, messageLimiter };

const { PAYMENT_METHODS, TRANSACTION_STATUSES } = require('../config/constants');
const { toInt } = require('./common');

const MAX_PAYMENT = 10_000_000_000_000;

function validatePayment(body) {
  const errors = {};
  const values = {};

  const amount = toInt(body.amount);
  if (amount === null || amount < 1 || amount > MAX_PAYMENT) {
    errors.amount = 'Enter the amount as a whole number in minor units (e.g. kobo).';
  } else values.amount = amount;

  if (!PAYMENT_METHODS.includes(body.method)) {
    errors.method = `Choose one of: ${PAYMENT_METHODS.join(', ')}.`;
  } else values.method = body.method;

  return { values, errors };
}

const REFERENCE_RE = /^[A-Za-z0-9.=-]{1,100}$/;

module.exports = { validatePayment, REFERENCE_RE, TRANSACTION_STATUSES };

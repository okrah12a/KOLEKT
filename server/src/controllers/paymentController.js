const crypto = require('crypto');
const env = require('../config/env');
const Transaction = require('../models/Transaction');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { serializeTransaction } = require('../utils/serializers');
const { initializeTransaction } = require('../services/paystack');
const { settleTransaction } = require('../services/paymentService');
const { METHOD_CHANNELS, TRANSACTION_STATUSES } = require('../config/constants');
const { REFERENCE_RE } = require('../validators/payment');
const { isObjectId, str, toInt } = require('../validators/common');

// A checkout that was started but not finished still "reserves" its amount for this long,
// so two open checkouts can't together pay more than the member owes.
const RESERVE_MINUTES = 30;

const newReference = () => `KLK-TX-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;

// POST /groups/:id/payments  { amount, method }  (approved members)
const initializePayment = asyncHandler(async (req, res) => {
  const { amount, method } = req.validated;
  const { group, membership, user } = req;

  if (membership.amountDue <= 0) {
    throw new AppError(
      409,
      'CONFLICT',
      group.splitMode === 'custom'
        ? 'The owner has not set your amount yet.'
        : 'No amount is due for this group.'
    );
  }

  // What this member has already paid, plus checkouts still open
  const cutoff = new Date(Date.now() - RESERVE_MINUTES * 60 * 1000);
  const rows = await Transaction.aggregate([
    {
      $match: {
        groupId: group._id,
        userId: user._id,
        $or: [{ status: 'success' }, { status: 'pending', createdAt: { $gte: cutoff } }],
      },
    },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const committed = rows.length ? rows[0].total : 0;
  const remaining = membership.amountDue - committed;

  if (remaining <= 0) {
    throw new AppError(409, 'CONFLICT', 'You have already paid your full share, or have a payment in progress.');
  }
  if (amount > remaining) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check the fields and try again.', {
      amount: `You can pay at most ${remaining} (minor units) right now.`,
    });
  }

  const tx = await Transaction.create({
    reference: newReference(),
    userId: user._id,
    groupId: group._id,
    groupName: group.name,
    amount,
    currency: group.currency,
    method,
  });

  let checkout;
  try {
    checkout = await initializeTransaction({
      email: user.email,
      amount,
      currency: group.currency,
      reference: tx.reference,
      callbackUrl: env.paystack.callbackUrl,
      channels: METHOD_CHANNELS[method],
      metadata: { groupId: String(group._id), userId: String(user._id) },
    });
  } catch (err) {
    await Transaction.updateOne(
      { _id: tx._id },
      { $set: { status: 'failed', failureReason: 'initialize_failed' } }
    );
    throw err;
  }

  sendSuccess(
    res,
    {
      transaction: serializeTransaction(tx),
      reference: tx.reference,
      checkoutUrl: checkout.authorization_url,
    },
    201
  );
});

// GET /payments/:reference  (the person who made it)
// Asks Paystack if the payment is still pending, so it works even if the webhook is late.
const getPayment = asyncHandler(async (req, res) => {
  const { reference } = req.params;
  if (!REFERENCE_RE.test(reference)) throw new AppError(404, 'NOT_FOUND', 'Payment not found.');

  const tx = await Transaction.findOne({ reference, userId: req.user._id });
  if (!tx) throw new AppError(404, 'NOT_FOUND', 'Payment not found.');

  // Ask Paystack while it is still open. A payment Paystack reported as failed can still
  // succeed on a retry, so those are re-checked too. Ones we never started are not.
  const canStillChange =
    tx.status === 'pending' || (tx.status === 'failed' && tx.failureReason === 'failed');
  const latest = canStillChange ? await settleTransaction(tx) : tx;
  sendSuccess(res, { transaction: serializeTransaction(latest) });
});

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /transactions  Query: status, q, groupId, page, limit  (mine)
const listTransactions = asyncHandler(async (req, res) => {
  const { status, groupId } = req.query;
  const q = str(req.query.q);
  const errors = {};

  if (status !== undefined && !TRANSACTION_STATUSES.includes(status)) {
    errors.status = `Use one of: ${TRANSACTION_STATUSES.join(', ')}.`;
  }
  if (groupId !== undefined && !isObjectId(groupId)) errors.groupId = 'Not a valid group id.';
  if (q.length > 100) errors.q = 'Search text is too long.';

  const page = req.query.page === undefined ? 1 : toInt(req.query.page);
  const limit = req.query.limit === undefined ? 20 : toInt(req.query.limit);
  if (page === null || page < 1) errors.page = 'Page must be 1 or higher.';
  if (limit === null || limit < 1 || limit > 50) errors.limit = 'Limit must be between 1 and 50.';

  if (Object.keys(errors).length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check the fields and try again.', errors);
  }

  const filter = { userId: req.user._id };
  if (status) filter.status = status;
  if (groupId) filter.groupId = groupId;
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ reference: pattern }, { groupName: pattern }];
  }

  const [rows, total] = await Promise.all([
    Transaction.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Transaction.countDocuments(filter),
  ]);

  sendSuccess(res, {
    transactions: rows.map(serializeTransaction),
    pagination: { page, limit, total },
  });
});

module.exports = { initializePayment, getPayment, listTransactions };

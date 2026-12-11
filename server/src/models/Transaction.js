const mongoose = require('mongoose');
const {
  CURRENCIES,
  PAYMENT_METHODS,
  TRANSACTION_STATUSES,
} = require('../config/constants');

const transactionSchema = new mongoose.Schema(
  {
    // Our reference. Also sent to Paystack as the transaction reference.
    reference: { type: String, required: true, unique: true },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
    },
    // Copied at payment time so the transactions list needs no join
    groupName: { type: String, required: true },
    // Integer, minor units
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, enum: CURRENCIES, required: true },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    status: { type: String, enum: TRANSACTION_STATUSES, default: 'pending' },
    gatewayTransactionId: { type: String, default: null },
    channel: { type: String, default: null },
    paidAt: { type: Date, default: null },
    failureReason: { type: String, default: null },
  },
  { timestamps: true }
);

transactionSchema.index({ userId: 1, createdAt: -1 });
transactionSchema.index({ groupId: 1, userId: 1, status: 1 });

module.exports = mongoose.model('Transaction', transactionSchema);

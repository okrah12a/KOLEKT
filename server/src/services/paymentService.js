const Transaction = require('../models/Transaction');
const Group = require('../models/Group');
const Membership = require('../models/Membership');
const { verifyTransaction, classifyGatewayResult } = require('./paystack');
const { notify, formatMoney } = require('./notificationService');

// Totals are recalculated from successful transactions instead of incremented,
// so running this twice (webhook plus verify call, or a retry) is always safe
// and repairs the numbers if an earlier run stopped halfway.
async function recalculateTotals(groupId, userId) {
  const sum = async (match) => {
    const rows = await Transaction.aggregate([
      { $match: { ...match, status: 'success' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]);
    return rows.length ? rows[0].total : 0;
  };

  const [groupTotal, memberTotal] = await Promise.all([
    sum({ groupId }),
    sum({ groupId, userId }),
  ]);

  await Promise.all([
    Group.updateOne({ _id: groupId }, { $set: { collectedAmount: groupTotal } }),
    Membership.updateOne({ groupId, userId }, { $set: { amountPaid: memberTotal } }),
  ]);
}

// Applies Paystack's verified record to our transaction. Safe to call any number of times.
// Returns the up-to-date transaction.
async function applyGatewayResult(tx, data) {
  const result = classifyGatewayResult(tx, data);

  if (result.outcome === 'success') {
    const { modifiedCount } = await Transaction.updateOne(
      { _id: tx._id, status: { $ne: 'success' } },
      {
        $set: {
          status: 'success',
          paidAt: data.paid_at ? new Date(data.paid_at) : new Date(),
          gatewayTransactionId: data.id !== undefined ? String(data.id) : null,
          channel: data.channel || null,
          failureReason: null,
        },
      }
    );
    await recalculateTotals(tx.groupId, tx.userId);

    if (modifiedCount === 1) {
      await notify(tx.userId, {
        type: 'payment_success',
        title: 'Payment received',
        body: `Your payment of ${formatMoney(tx.amount, tx.currency)} to ${tx.groupName} was successful.`,
        groupId: tx.groupId,
      });
    }
  } else if (result.outcome === 'mismatch') {
    // Money moved but not the amount we expected. Never credit it; a person must look.
    console.error(
      `PAYMENT MISMATCH for ${tx.reference}: expected ${tx.amount} ${tx.currency}, ` +
        `Paystack reports ${data.amount} ${data.currency}`
    );
    await Transaction.updateOne(
      { _id: tx._id, status: 'pending' },
      { $set: { status: 'failed', failureReason: result.reason } }
    );
  } else if (result.outcome === 'failed') {
    const { modifiedCount } = await Transaction.updateOne(
      { _id: tx._id, status: 'pending' },
      { $set: { status: 'failed', failureReason: result.reason } }
    );
    if (modifiedCount === 1) {
      await notify(tx.userId, {
        type: 'payment_failed',
        title: 'Payment failed',
        body: `Your payment of ${formatMoney(tx.amount, tx.currency)} to ${tx.groupName} did not go through.`,
        groupId: tx.groupId,
      });
    }
  }

  return Transaction.findById(tx._id);
}

// Asks Paystack about a transaction and applies the answer.
async function settleTransaction(tx) {
  if (tx.status === 'success') return tx;
  const data = await verifyTransaction(tx.reference);
  return applyGatewayResult(tx, data);
}

module.exports = { applyGatewayResult, settleTransaction, recalculateTotals };

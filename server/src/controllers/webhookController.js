const env = require('../config/env');
const Transaction = require('../models/Transaction');
const { verifyWebhook } = require('../services/paystack');
const { settleTransaction } = require('../services/paymentService');

// POST /webhooks/payments  (called by Paystack, not by the frontend)
//
// req.body is the raw Buffer here, because the route is mounted before express.json().
// We only trust a payment after (1) the signature checks out and (2) Paystack's own
// verify endpoint confirms it, so a forged or replayed body can't credit anyone.
//
// We answer 200 once the event is handled. If something goes wrong we answer with an
// error status, so Paystack retries; handling the same event twice is harmless.
async function handlePaystackWebhook(req, res, next) {
  try {
    if (!verifyWebhook(req.body, req.headers, env.paystack)) {
      return res.sendStatus(401);
    }

    let event;
    try {
      event = JSON.parse(req.body.toString('utf8'));
    } catch {
      return res.sendStatus(400);
    }

    if (event.event === 'charge.success' && event.data && typeof event.data.reference === 'string') {
      const tx = await Transaction.findOne({ reference: event.data.reference });
      // Unknown references belong to something else on the same Paystack account
      if (tx) await settleTransaction(tx);
    }

    return res.sendStatus(200);
  } catch (err) {
    return next(err);
  }
}

module.exports = { handlePaystackWebhook };

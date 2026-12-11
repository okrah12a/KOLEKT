const crypto = require('crypto');
const env = require('../config/env');
const AppError = require('../utils/AppError');

const TOLERANCE_SECONDS = 300;

// ---------------------------------------------------------------------------
// Calling Paystack
// ---------------------------------------------------------------------------

async function request(method, path, body) {
  if (!env.paystack.secretKey) {
    throw new AppError(503, 'PAYMENTS_UNAVAILABLE', 'Payments are not set up on the server.');
  }

  let response;
  try {
    response = await fetch(`${env.paystack.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${env.paystack.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    console.error('Paystack request failed:', err.message);
    throw new AppError(502, 'PAYMENT_PROVIDER_ERROR', 'Could not reach the payment provider. Try again.');
  }

  let json = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }

  if (!response.ok || !json || json.status !== true) {
    console.error('Paystack error:', response.status, json && json.message);
    throw new AppError(
      502,
      'PAYMENT_PROVIDER_ERROR',
      'The payment provider could not process the request.'
    );
  }

  return json.data;
}

// Amounts are integers in minor units (kobo for NGN), which is what Paystack expects.
// Returns { authorization_url, access_code, reference }.
function initializeTransaction({ email, amount, currency, reference, callbackUrl, channels, metadata }) {
  return request('POST', '/transaction/initialize', {
    email,
    amount: String(amount),
    currency,
    reference,
    callback_url: callbackUrl,
    channels,
    metadata,
  });
}

// Returns the transaction object (status, amount, currency, paid_at, channel, id, ...).
function verifyTransaction(reference) {
  return request('GET', `/transaction/verify/${encodeURIComponent(reference)}`);
}

// ---------------------------------------------------------------------------
// Webhook signatures
// ---------------------------------------------------------------------------

// Paystack-Signature: t=<unix>,v1=<kid>:<hex HMAC-SHA512 of "<t>.<raw body">
// `secrets` is a list so an old and a new signing secret can both be accepted
// while rotating. Returns the matching key id, or null.
function verifyPaystackSignature(rawBody, header, secrets, now = Math.floor(Date.now() / 1000)) {
  if (!Buffer.isBuffer(rawBody) || typeof header !== 'string') return null;

  let t = null;
  const entries = [];
  for (const part of header.split(',')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    if (key === 't') {
      if (t !== null || !/^[0-9]+$/.test(value)) return null;
      t = Number(value);
    } else if (key === 'v1') {
      const j = value.indexOf(':');
      if (j !== -1) entries.push({ kid: value.slice(0, j), hex: value.slice(j + 1) });
    }
  }
  if (t === null || entries.length === 0) return null;
  if (Math.abs(now - t) > TOLERANCE_SECONDS) return null;

  for (const secret of secrets) {
    const expected = crypto.createHmac('sha512', secret).update(`${t}.`).update(rawBody).digest();
    for (const { kid, hex } of entries) {
      if (!/^[0-9a-f]{128}$/.test(hex)) continue;
      if (crypto.timingSafeEqual(expected, Buffer.from(hex, 'hex'))) return kid;
    }
  }
  return null;
}

// X-Paystack-Signature (deprecated by Paystack, still sent while a secret key exists):
// hex HMAC-SHA512 of the raw body, keyed with the secret key. No timestamp.
function verifyLegacySignature(rawBody, header, secretKey) {
  if (!Buffer.isBuffer(rawBody) || typeof header !== 'string' || !secretKey) return false;
  if (!/^[0-9a-f]{128}$/.test(header)) return false;

  const expected = crypto.createHmac('sha512', secretKey).update(rawBody).digest();
  return crypto.timingSafeEqual(expected, Buffer.from(header, 'hex'));
}

// Uses the newer header when it is present and a signing secret is configured,
// otherwise the older one. `headers` are Node's lower-cased request headers.
function verifyWebhook(rawBody, headers, config = env.paystack, now) {
  if (!Buffer.isBuffer(rawBody)) return false;

  const modern = headers['paystack-signature'];
  if (modern && config.webhookSecrets.length) {
    return verifyPaystackSignature(rawBody, modern, config.webhookSecrets, now) !== null;
  }
  return verifyLegacySignature(rawBody, headers['x-paystack-signature'], config.secretKey);
}

// ---------------------------------------------------------------------------
// Reading Paystack's answer
// ---------------------------------------------------------------------------

// What should we do with our transaction, given Paystack's verified record of it?
//   success  - paid, amount and currency match: credit it
//   mismatch - paid, but amount or currency differs from what we asked for: do NOT credit
//   failed   - Paystack says the payment failed
//   pending  - not finished (still ongoing, or the customer hasn't paid yet)
function classifyGatewayResult(tx, data) {
  if (!data) return { outcome: 'pending' };

  if (data.status === 'success') {
    const sameAmount = data.amount === tx.amount;
    const sameCurrency = String(data.currency || '').toUpperCase() === tx.currency;
    if (!sameAmount || !sameCurrency) {
      return { outcome: 'mismatch', reason: 'amount_or_currency_mismatch' };
    }
    return { outcome: 'success' };
  }

  if (data.status === 'failed') return { outcome: 'failed', reason: 'failed' };

  // "abandoned", "ongoing", "pending" and the like: the customer may still pay
  return { outcome: 'pending' };
}

module.exports = {
  initializeTransaction,
  verifyTransaction,
  verifyPaystackSignature,
  verifyLegacySignature,
  verifyWebhook,
  classifyGatewayResult,
};

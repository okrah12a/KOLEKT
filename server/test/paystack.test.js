// Run with: npm test   (no database or Paystack account needed)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');

const SECRET_KEY = 'sk_test_unit';
const WHSEC_1 = 'whsec_first';
const WHSEC_2 = 'whsec_second';

let mock;
let requests = [];
let nextResponse;
let paystack;

before(async () => {
  mock = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      requests.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });
      res.statusCode = nextResponse.status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(nextResponse.json));
    });
  });
  await new Promise((resolve) => mock.listen(0, resolve));

  process.env.MONGODB_URI = 'mongodb://unused';
  process.env.JWT_SECRET = 'unused';
  process.env.CLIENT_ORIGIN = 'http://localhost:5173';
  process.env.PAYSTACK_SECRET_KEY = SECRET_KEY;
  process.env.PAYSTACK_WEBHOOK_SECRET = `${WHSEC_1},${WHSEC_2}`;
  process.env.PAYSTACK_BASE_URL = `http://127.0.0.1:${mock.address().port}`;

  paystack = require('../src/services/paystack');
});

after(() => mock.close());

const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'KLK-TX-1' } }));

function modernHeader(raw, secret, t, kid = 'whk_abc') {
  const sig = crypto.createHmac('sha512', secret).update(`${t}.`).update(raw).digest('hex');
  return `t=${t},v1=${kid}:${sig}`;
}
const legacyHeader = (raw, key) => crypto.createHmac('sha512', key).update(raw).digest('hex');
const now = () => Math.floor(Date.now() / 1000);

// --- Paystack-Signature -----------------------------------------------------

test('accepts a correctly signed webhook', () => {
  const t = now();
  const kid = paystack.verifyPaystackSignature(body, modernHeader(body, WHSEC_1, t), [WHSEC_1]);
  assert.equal(kid, 'whk_abc');
});

test('rejects a wrong secret, a changed body and a bad header', () => {
  const t = now();
  const header = modernHeader(body, WHSEC_1, t);
  assert.equal(paystack.verifyPaystackSignature(body, header, ['whsec_other']), null);
  assert.equal(paystack.verifyPaystackSignature(Buffer.from('{"event":"x"}'), header, [WHSEC_1]), null);
  assert.equal(paystack.verifyPaystackSignature(body, 'garbage', [WHSEC_1]), null);
  assert.equal(paystack.verifyPaystackSignature(body, undefined, [WHSEC_1]), null);
  assert.equal(paystack.verifyPaystackSignature(body.toString(), header, [WHSEC_1]), null); // must be raw bytes
});

test('rejects a timestamp more than 5 minutes off, accepts one just inside', () => {
  const t = now() - 301;
  assert.equal(paystack.verifyPaystackSignature(body, modernHeader(body, WHSEC_1, t), [WHSEC_1]), null);
  const ok = now() - 299;
  assert.ok(paystack.verifyPaystackSignature(body, modernHeader(body, WHSEC_1, ok), [WHSEC_1]));
});

test('accepts either signature while a secret is being rotated', () => {
  const t = now();
  const a = crypto.createHmac('sha512', WHSEC_1).update(`${t}.`).update(body).digest('hex');
  const b = crypto.createHmac('sha512', WHSEC_2).update(`${t}.`).update(body).digest('hex');
  const header = `t=${t},v1=whk_old:${a},v1=whk_new:${b}`;
  assert.equal(paystack.verifyPaystackSignature(body, header, [WHSEC_2]), 'whk_new');
  assert.equal(paystack.verifyPaystackSignature(body, header, [WHSEC_1]), 'whk_old');
});

// --- X-Paystack-Signature (older) -------------------------------------------

test('older header: valid, tampered and malformed', () => {
  const header = legacyHeader(body, SECRET_KEY);
  assert.equal(paystack.verifyLegacySignature(body, header, SECRET_KEY), true);
  assert.equal(paystack.verifyLegacySignature(Buffer.from('{}'), header, SECRET_KEY), false);
  assert.equal(paystack.verifyLegacySignature(body, header, 'sk_test_other'), false);
  assert.equal(paystack.verifyLegacySignature(body, 'abc', SECRET_KEY), false);
  assert.equal(paystack.verifyLegacySignature(body, undefined, SECRET_KEY), false);
});

test('verifyWebhook picks the right header', () => {
  const t = now();
  const config = { webhookSecrets: [WHSEC_1], secretKey: SECRET_KEY };

  // new header present and valid
  assert.equal(paystack.verifyWebhook(body, { 'paystack-signature': modernHeader(body, WHSEC_1, t) }, config), true);
  // new header present but wrong: the older header is not consulted
  assert.equal(
    paystack.verifyWebhook(
      body,
      { 'paystack-signature': modernHeader(body, 'whsec_bad', t), 'x-paystack-signature': legacyHeader(body, SECRET_KEY) },
      config
    ),
    false
  );
  // only the older header, signed with the secret key
  assert.equal(paystack.verifyWebhook(body, { 'x-paystack-signature': legacyHeader(body, SECRET_KEY) }, config), true);
  // no signing secret configured: the older header is used even if the new one is sent
  assert.equal(
    paystack.verifyWebhook(
      body,
      { 'paystack-signature': 'whatever', 'x-paystack-signature': legacyHeader(body, SECRET_KEY) },
      { webhookSecrets: [], secretKey: SECRET_KEY }
    ),
    true
  );
  // nothing configured, or no headers at all
  assert.equal(paystack.verifyWebhook(body, {}, config), false);
  assert.equal(paystack.verifyWebhook(body, { 'x-paystack-signature': legacyHeader(body, SECRET_KEY) }, { webhookSecrets: [], secretKey: '' }), false);
  // parsed (non-raw) body is refused
  assert.equal(paystack.verifyWebhook({ event: 'x' }, { 'x-paystack-signature': legacyHeader(body, SECRET_KEY) }, config), false);
});

// --- Reading Paystack's answer ----------------------------------------------

test('classifyGatewayResult', () => {
  const tx = { amount: 250000, currency: 'NGN' };
  const c = paystack.classifyGatewayResult;

  assert.deepEqual(c(tx, { status: 'success', amount: 250000, currency: 'NGN' }), { outcome: 'success' });
  assert.equal(c(tx, { status: 'success', amount: 250000, currency: 'ngn' }).outcome, 'success');
  assert.equal(c(tx, { status: 'success', amount: 100, currency: 'NGN' }).outcome, 'mismatch');
  assert.equal(c(tx, { status: 'success', amount: 250000, currency: 'GHS' }).outcome, 'mismatch');
  assert.equal(c(tx, { status: 'failed', amount: 250000, currency: 'NGN' }).outcome, 'failed');
  assert.equal(c(tx, { status: 'abandoned' }).outcome, 'pending');
  assert.equal(c(tx, { status: 'ongoing' }).outcome, 'pending');
  assert.equal(c(tx, null).outcome, 'pending');
});

// --- Talking to Paystack ----------------------------------------------------

test('initializeTransaction sends the right request and returns the checkout data', async () => {
  requests = [];
  nextResponse = {
    status: 200,
    json: { status: true, message: 'ok', data: { authorization_url: 'https://checkout.paystack.com/abc', access_code: 'abc', reference: 'KLK-TX-1' } },
  };

  const data = await paystack.initializeTransaction({
    email: 'a@b.com',
    amount: 250000,
    currency: 'NGN',
    reference: 'KLK-TX-1',
    callbackUrl: 'http://localhost:5173/payment/PaymentCheckout.html',
    channels: ['bank_transfer'],
    metadata: { groupId: 'g1' },
  });

  assert.equal(data.authorization_url, 'https://checkout.paystack.com/abc');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, 'POST');
  assert.equal(requests[0].url, '/transaction/initialize');
  assert.equal(requests[0].auth, `Bearer ${SECRET_KEY}`);
  assert.deepEqual(JSON.parse(requests[0].body), {
    email: 'a@b.com',
    amount: '250000',
    currency: 'NGN',
    reference: 'KLK-TX-1',
    callback_url: 'http://localhost:5173/payment/PaymentCheckout.html',
    channels: ['bank_transfer'],
    metadata: { groupId: 'g1' },
  });
});

test('verifyTransaction calls the verify endpoint', async () => {
  requests = [];
  nextResponse = { status: 200, json: { status: true, message: 'Verification successful', data: { status: 'success', amount: 250000, currency: 'NGN', id: 99 } } };

  const data = await paystack.verifyTransaction('KLK-TX-1');
  assert.equal(data.status, 'success');
  assert.equal(requests[0].method, 'GET');
  assert.equal(requests[0].url, '/transaction/verify/KLK-TX-1');
});

test('a Paystack error becomes a 502 without leaking details', async () => {
  nextResponse = { status: 401, json: { status: false, message: 'Invalid key' } };
  await assert.rejects(
    () => paystack.verifyTransaction('KLK-TX-1'),
    (err) => err.status === 502 && err.code === 'PAYMENT_PROVIDER_ERROR' && !/Invalid key/.test(err.message)
  );
});

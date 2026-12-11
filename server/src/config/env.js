require('dotenv').config();

const required = ['MONGODB_URI', 'JWT_SECRET', 'CLIENT_ORIGIN'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}

const nodeEnv = process.env.NODE_ENV || 'development';
const list = (value) =>
  (value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const clientOrigins = list(process.env.CLIENT_ORIGIN);

module.exports = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  sessionDays: Number(process.env.SESSION_DAYS) || 7,
  clientOrigins,
  cookieSameSite: process.env.COOKIE_SAME_SITE || 'lax',
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
    configured: Boolean(
      process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_API_KEY &&
        process.env.CLOUDINARY_API_SECRET
    ),
  },
  paystack: {
    // sk_test_... or sk_live_... Payments return 503 until this is set.
    secretKey: process.env.PAYSTACK_SECRET_KEY || '',
    // whsec_... webhook signing secret(s). Comma-separate two while rotating.
    webhookSecrets: list(process.env.PAYSTACK_WEBHOOK_SECRET),
    baseUrl: process.env.PAYSTACK_BASE_URL || 'https://api.paystack.co',
    // Where Paystack sends the customer after checkout (?reference=... is added)
    callbackUrl:
      process.env.PAYMENT_CALLBACK_URL ||
      `${clientOrigins[0]}/payment/PaymentCheckout.html`,
  },
};

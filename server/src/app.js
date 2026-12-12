const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const routes = require('./routes');
const webhookRoutes = require('./routes/webhookRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

// Needed so rate limiting and secure cookies work behind Render's proxy
if (env.isProduction) app.set('trust proxy', 1);

// The pages load Tailwind and icons from CDNs and use inline scripts.
// Helmet's default policy blocks all of that, so it is switched off for now.
app.use(helmet({ contentSecurityPolicy: false }));

// Webhooks need the raw body, so they stay ABOVE express.json()
app.use('/api/v1/webhooks', express.raw({ type: 'application/json', limit: '1mb' }), webhookRoutes);

app.use(cors({ origin: env.clientOrigins, credentials: true }));
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

app.use('/api/v1', routes);

// The built frontend lives in server/client (one folder above src)
app.use(express.static(path.join(__dirname, '..', 'client')));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
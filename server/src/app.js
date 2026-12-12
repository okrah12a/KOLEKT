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

app.use(helmet());

// Webhooks need the exact bytes Paystack sent to check the signature, so they are
// mounted BEFORE express.json() and get a raw Buffer body. Keep this above json().
app.use('/api/v1/webhooks', express.raw({ type: 'application/json', limit: '1mb' }), webhookRoutes);

app.use(cors({ origin: env.clientOrigins, credentials: true }));
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

app.use('/api/v1', routes);
const path = require('path');
app.use(express.static(path.join(__dirname, 'client')));git 

app.use(notFound);
app.use(errorHandler);

module.exports = app;

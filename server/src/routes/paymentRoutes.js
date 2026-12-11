const express = require('express');
const payments = require('../controllers/paymentController');
const { requireAuth } = require('../middleware/auth');
const { paymentLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.get('/:reference', requireAuth, paymentLimiter, payments.getPayment);

module.exports = router;

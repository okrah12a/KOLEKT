const express = require('express');
const payments = require('../controllers/paymentController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, payments.listTransactions);

module.exports = router;

const express = require('express');
const { handlePaystackWebhook } = require('../controllers/webhookController');

const router = express.Router();

router.post('/payments', handlePaystackWebhook);

module.exports = router;

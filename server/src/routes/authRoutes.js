const express = require('express');
const auth = require('../controllers/authController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const { validateSignup, validateLogin } = require('../validators/auth');

const router = express.Router();

router.post('/signup', authLimiter, validate(validateSignup), auth.signup);
router.post('/login', authLimiter, validate(validateLogin), auth.login);
router.post('/logout', auth.logout);
router.get('/me', requireAuth, auth.me);

module.exports = router;

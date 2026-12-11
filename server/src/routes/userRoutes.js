const express = require('express');
const users = require('../controllers/userController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const {
  validateProfileUpdate,
  validatePasswordChange,
} = require('../validators/user');

const router = express.Router();

router.use(requireAuth);

router.get('/me', users.getMe);
router.patch('/me', validate(validateProfileUpdate), users.updateMe);
router.patch('/me/password', validate(validatePasswordChange), users.updatePassword);

module.exports = router;

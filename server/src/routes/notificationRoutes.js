const express = require('express');
const notifications = require('../controllers/notificationController');
const validateObjectId = require('../middleware/objectId');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

router.get('/', notifications.list);
router.post('/read-all', notifications.markAllRead);
router.patch('/:id/read', validateObjectId('id'), notifications.markRead);

module.exports = router;
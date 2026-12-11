const express = require('express');
const groups = require('../controllers/groupController');
const membership = require('../controllers/membershipController');
const validate = require('../middleware/validate');
const upload = require('../middleware/upload');
const validateObjectId = require('../middleware/objectId');
const { requireAuth } = require('../middleware/auth');
const { joinLimiter, paymentLimiter, messageLimiter } = require('../middleware/rateLimit');
const payments = require('../controllers/paymentController');
const { validatePayment } = require('../validators/payment');
const { loadGroup, requireMember, requireOwner } = require('../middleware/groupAccess');
const {
  validateCreateGroup,
  validateGroupUpdate,
  validateJoin,
  validateMemberStatus,
  validateSplit,
} = require('../validators/group');
const chat = require('../controllers/chatController');


const router = express.Router();

router.use(requireAuth);

router.post('/', upload.single('image'), validate(validateCreateGroup), groups.createGroup);
router.get('/', groups.listGroups);
router.post('/join', joinLimiter, validate(validateJoin), membership.joinGroup);

router.get('/:id', validateObjectId('id'), loadGroup, requireMember, groups.getGroup);
router.patch(
  '/:id',
  validateObjectId('id'),
  loadGroup,
  requireOwner,
  validate(validateGroupUpdate),
  groups.updateGroup
);

router.get('/:id/join-requests', validateObjectId('id'), loadGroup, requireOwner, membership.listJoinRequests);
router.get('/:id/members', validateObjectId('id'), loadGroup, requireMember, membership.listMembers);
router.delete('/:id/members/me', validateObjectId('id'), loadGroup, membership.leaveGroup);
router.patch(
  '/:id/members/:memberId',
  validateObjectId('id', 'memberId'),
  loadGroup,
  requireOwner,
  validate(validateMemberStatus),
  membership.updateMemberStatus
);
router.put(
  '/:id/split',
  validateObjectId('id'),
  loadGroup,
  requireOwner,
  validate(validateSplit),
  membership.setSplit
);

router.post(
  '/:id/payments',
  validateObjectId('id'),
  loadGroup,
  requireMember,
  paymentLimiter,
  validate(validatePayment),
  payments.initializePayment
);

router.get('/:id/messages', validateObjectId('id'), chat.listMessages);
router.post('/:id/messages', validateObjectId('id'), messageLimiter, chat.postMessage);

module.exports = router;

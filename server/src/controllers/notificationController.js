const Notification = require('../models/Notification');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { toInt } = require('../validators/common');

const serialize = (n) => ({
  id: n.id,
  type: n.type,
  title: n.title,
  body: n.body,
  groupId: n.groupId ? String(n.groupId) : null,
  read: Boolean(n.readAt),
  readAt: n.readAt,
  createdAt: n.createdAt,
});

// GET /notifications?unread=true|false&page=&limit=
const list = asyncHandler(async (req, res) => {
  const { unread } = req.query;
  const errors = {};

  if (unread !== undefined && unread !== 'true' && unread !== 'false') {
    errors.unread = 'Use true or false.';
  }
  const page = req.query.page === undefined ? 1 : toInt(req.query.page);
  const limit = req.query.limit === undefined ? 20 : toInt(req.query.limit);
  if (page === null || page < 1) errors.page = 'Page must be 1 or higher.';
  if (limit === null || limit < 1 || limit > 50) errors.limit = 'Limit must be between 1 and 50.';

  if (Object.keys(errors).length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check the fields and try again.', errors);
  }

  const filter = { userId: req.user._id };
  if (unread === 'true') filter.readAt = null;
  if (unread === 'false') filter.readAt = { $ne: null };

  const [rows, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId: req.user._id, readAt: null }), // for the badge
  ]);

  sendSuccess(res, {
    notifications: rows.map(serialize),
    unreadCount,
    pagination: { page, limit, total },
  });
});

// PATCH /notifications/:id/read
const markRead = asyncHandler(async (req, res) => {
  const n = await Notification.findOne({ _id: req.params.id, userId: req.user._id });
  if (!n) throw new AppError(404, 'NOT_FOUND', 'Notification not found.');

  if (!n.readAt) {
    n.readAt = new Date();
    await n.save();
  }
  sendSuccess(res, { notification: serialize(n) });
});

// POST /notifications/read-all
const markAllRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany(
    { userId: req.user._id, readAt: null },
    { $set: { readAt: new Date() } }
  );
  sendSuccess(res, { updated: result.modifiedCount });
});

module.exports = { list, markRead, markAllRead };
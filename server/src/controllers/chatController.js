const Message = require('../models/Message');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { loadChatGroup, sendMessage, serializeMessage } = require('../services/chatService');
const { broadcastMessage } = require('../sockets');
const { isObjectId, toInt } = require('../validators/common');

// GET /groups/:id/messages?before=<messageId>&limit=30
// Each page is oldest to newest. Pass nextBefore as `before` to load older messages.
const listMessages = asyncHandler(async (req, res) => {
  const { before } = req.query;
  const errors = {};

  if (before !== undefined && !isObjectId(before)) errors.before = 'Not a valid message id.';
  const limit = req.query.limit === undefined ? 30 : toInt(req.query.limit);
  if (limit === null || limit < 1 || limit > 100) errors.limit = 'Limit must be between 1 and 100.';

  if (Object.keys(errors).length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check the fields and try again.', errors);
  }

  const group = await loadChatGroup(req.params.id, req.user._id);

  const filter = { groupId: group._id };
  if (before) filter._id = { $lt: before };

  // One extra row tells us whether older messages exist
  const rows = await Message.find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .populate('userId', 'name');

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit).reverse();

  sendSuccess(res, {
    messages: page
      .filter((message) => message.userId)
      .map((message) => serializeMessage(message, message.userId)),
    nextBefore: hasMore && page.length ? page[0].id : null,
  });
});

// POST /groups/:id/messages  { text }   (fallback when the socket isn't connected)
const postMessage = asyncHandler(async (req, res) => {
  const message = await sendMessage(req.params.id, req.user, req.body.text);
  broadcastMessage(message);
  sendSuccess(res, { message }, 201);
});

module.exports = { listMessages, postMessage };
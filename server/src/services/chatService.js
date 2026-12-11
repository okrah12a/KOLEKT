const Group = require('../models/Group');
const Membership = require('../models/Membership');
const Message = require('../models/Message');
const AppError = require('../utils/AppError');
const { isObjectId } = require('../validators/common');
const { validateMessage } = require('../validators/chat');

// The group, if this user may chat in it. Throws otherwise.
async function loadChatGroup(groupId, userId) {
  if (!isObjectId(String(groupId))) throw new AppError(404, 'NOT_FOUND', 'Group not found.');

  const group = await Group.findById(groupId);
  if (!group) throw new AppError(404, 'NOT_FOUND', 'Group not found.');

  const membership = await Membership.findOne({ groupId: group._id, userId, status: 'approved' });
  if (!membership) {
    throw new AppError(403, 'FORBIDDEN', 'Only approved members of this group can do that.');
  }
  if (!group.chatEnabled) {
    throw new AppError(403, 'CHAT_DISABLED', 'Chat is turned off for this group.');
  }
  return group;
}

// sender: any user document (needs .id and .name)
const serializeMessage = (message, sender) => ({
  id: message.id,
  groupId: String(message.groupId),
  user: { id: sender.id, name: sender.name },
  text: message.text,
  createdAt: message.createdAt,
});

async function sendMessage(groupId, user, text) {
  const { values, errors } = validateMessage({ text });
  if (Object.keys(errors).length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check the fields and try again.', errors);
  }

  const group = await loadChatGroup(groupId, user._id);
  const message = await Message.create({ groupId: group._id, userId: user._id, text: values.text });
  return serializeMessage(message, user);
}

module.exports = { loadChatGroup, sendMessage, serializeMessage };
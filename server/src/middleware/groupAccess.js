const Group = require('../models/Group');
const Membership = require('../models/Membership');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

// Loads :id into req.group and the caller's membership (or null) into req.membership.
const loadGroup = asyncHandler(async (req, res, next) => {
  const group = await Group.findById(req.params.id);
  if (!group) throw new AppError(404, 'NOT_FOUND', 'Group not found.');

  req.group = group;
  req.membership = await Membership.findOne({
    groupId: group._id,
    userId: req.user._id,
  });
  next();
});

function requireMember(req, res, next) {
  if (!req.membership || req.membership.status !== 'approved') {
    return next(
      new AppError(403, 'FORBIDDEN', 'Only approved members of this group can do that.')
    );
  }
  return next();
}

function requireOwner(req, res, next) {
  const isOwner =
    req.membership &&
    req.membership.status === 'approved' &&
    req.membership.role === 'owner' &&
    req.group.ownerId.equals(req.user._id);

  if (!isOwner) {
    return next(new AppError(403, 'FORBIDDEN', 'Only the group owner can do that.'));
  }
  return next();
}

module.exports = { loadGroup, requireMember, requireOwner };

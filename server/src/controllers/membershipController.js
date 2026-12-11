const Group = require('../models/Group');
const Membership = require('../models/Membership');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const {
  perMemberAmount,
  serializeGroupPreview,
  serializeMembership,
} = require('../utils/serializers');
const { notify } = require('../services/notificationService');
const { removeUserFromGroup } = require('../sockets');

const countApproved = (groupId) =>
  Membership.countDocuments({ groupId, status: 'approved' });

// POST /groups/join  { code }  -> pending membership, owner decides
const joinGroup = asyncHandler(async (req, res) => {
  const { code } = req.validated;

  const group = await Group.findOne({ code });
  if (!group) throw new AppError(404, 'NOT_FOUND', 'No group matches that code.');

  const existing = await Membership.findOne({ groupId: group._id, userId: req.user._id });
  if (existing) {
    if (existing.status === 'approved') {
      throw new AppError(409, 'CONFLICT', 'You are already a member of this group.');
    }
    if (existing.status === 'pending') {
      throw new AppError(409, 'CONFLICT', 'You already have a pending request for this group.');
    }
    throw new AppError(403, 'FORBIDDEN', 'The owner declined your request to join this group.');
  }

  let membership;
  try {
    membership = await Membership.create({
      groupId: group._id,
      userId: req.user._id,
      role: 'member',
      status: 'pending',
    });
  } catch (err) {
    // Two requests at once: the unique index stops the second
    if (err.code === 11000) {
      throw new AppError(409, 'CONFLICT', 'You already have a request for this group.');
    }
    throw err;
  }

  await notify(group.ownerId, {
    type: 'join_request',
    title: 'New join request',
    body: `${req.user.name} wants to join ${group.name}.`,
    groupId: group._id,
  });

  sendSuccess(
    res,
    {
      group: serializeGroupPreview(group, { memberCount: await countApproved(group._id) }),
      membership: serializeMembership(membership),
    },
    201
  );
});

// GET /groups/:id/join-requests  (owner)
const listJoinRequests = asyncHandler(async (req, res) => {
  const pending = await Membership.find({ groupId: req.group._id, status: 'pending' })
    .sort({ createdAt: 1 })
    .populate('userId', 'name email');

  const requests = pending
    .filter((membership) => membership.userId)
    .map((membership) => ({
      id: membership.id,
      user: {
        id: membership.userId.id,
        name: membership.userId.name,
        email: membership.userId.email,
      },
      requestedAt: membership.createdAt,
    }));

  sendSuccess(res, { requests });
});

// PATCH /groups/:id/members/:memberId  { status: "approved" | "rejected" }  (owner)
const updateMemberStatus = asyncHandler(async (req, res) => {
  const { status } = req.validated;
  const { group } = req;

  const target = await Membership.findOne({ _id: req.params.memberId, groupId: group._id });
  if (!target) throw new AppError(404, 'NOT_FOUND', 'Membership not found.');

  if (target.role === 'owner') {
    throw new AppError(409, 'CONFLICT', "The owner's membership cannot be changed.");
  }

  // Sending the same status again is fine and changes nothing
  if (target.status === status) {
    return sendSuccess(res, { membership: serializeMembership(target) });
  }

  // Pending can go either way, a rejected request can still be approved later.
  // Removing an approved member is not supported yet.
  if (target.status === 'approved') {
    throw new AppError(409, 'CONFLICT', 'Approved members cannot be rejected.');
  }

  if (status === 'approved') {
    if (group.splitMode === 'equal' && group.plannedMembers) {
      const approved = await countApproved(group._id);
      if (approved >= group.plannedMembers) {
        throw new AppError(409, 'GROUP_FULL', 'This group already has its planned number of members.');
      }
    }
    // Custom split: stays 0 until the owner submits the split
    target.amountDue = perMemberAmount(group) || 0;
    target.joinedAt = new Date();
  }

  target.status = status;
  await target.save();

  await notify(
    target.userId,
    status === 'approved'
      ? {
          type: 'join_approved',
          title: 'Request approved',
          body: `You are now a member of ${group.name}.`,
          groupId: group._id,
        }
      : {
          type: 'join_rejected',
          title: 'Request declined',
          body: `The owner declined your request to join ${group.name}.`,
          groupId: group._id,
        }
  );

  return sendSuccess(res, { membership: serializeMembership(target) });
});

const memberList = async (groupId) => {
  const rows = await Membership.find({ groupId, status: 'approved' })
    .sort({ joinedAt: 1 })
    .populate('userId', 'name');

  return rows
    .filter((membership) => membership.userId)
    .map((membership) => ({
      id: membership.id,
      user: { id: membership.userId.id, name: membership.userId.name },
      role: membership.role,
      amountDue: membership.amountDue,
      amountPaid: membership.amountPaid,
      joinedAt: membership.joinedAt,
    }));
};

// GET /groups/:id/members  (approved members)
const listMembers = asyncHandler(async (req, res) => {
  sendSuccess(res, { members: await memberList(req.group._id) });
});

// DELETE /groups/:id/members/me  (leave, or cancel a pending request)
const leaveGroup = asyncHandler(async (req, res) => {
  if (!req.membership) {
    throw new AppError(404, 'NOT_FOUND', 'You are not part of this group.');
  }
  if (req.membership.role === 'owner') {
    throw new AppError(409, 'CONFLICT', 'The owner cannot leave the group.');
  }

  await req.membership.deleteOne();
    await removeUserFromGroup(req.group._id, req.user._id);
  sendSuccess(res, {});
});

// PUT /groups/:id/split  { memberAmounts: [{ userId, amount }] }  (owner, custom split)
const setSplit = asyncHandler(async (req, res) => {
  const { group } = req;
  const { memberAmounts } = req.validated;

  if (group.splitMode !== 'custom') {
    throw new AppError(409, 'CONFLICT', 'This group uses an equal split.');
  }

  const approved = await Membership.find({ groupId: group._id, status: 'approved' }).select('userId');
  const approvedIds = new Set(approved.map((membership) => String(membership.userId)));
  const sentIds = new Set(memberAmounts.map((item) => item.userId));

  const unknown = [...sentIds].filter((id) => !approvedIds.has(id));
  const missing = [...approvedIds].filter((id) => !sentIds.has(id));
  const total = memberAmounts.reduce((sum, item) => sum + item.amount, 0);

  const problems = [];
  if (unknown.length) problems.push('some users are not approved members of this group');
  if (missing.length) problems.push('every approved member needs an amount');
  if (total !== group.targetAmount) {
    problems.push(`amounts add up to ${total} but the target is ${group.targetAmount}`);
  }
  if (problems.length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check the fields and try again.', {
      memberAmounts: `Invalid split: ${problems.join('; ')}.`,
    });
  }

  await Membership.bulkWrite(
    memberAmounts.map((item) => ({
      updateOne: {
        filter: { groupId: group._id, userId: item.userId },
        update: { $set: { amountDue: item.amount } },
      },
    }))
  );

  sendSuccess(res, { members: await memberList(group._id) });
});

module.exports = {
  joinGroup,
  listJoinRequests,
  updateMemberStatus,
  listMembers,
  leaveGroup,
  setSplit,
};

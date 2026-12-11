const Group = require('../models/Group');
const Membership = require('../models/Membership');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { generateGroupCode } = require('../utils/codeGenerator');
const { uploadImage } = require('../services/cloudinary');
const { serializeGroup, perMemberAmount } = require('../utils/serializers');
const { toInt } = require('../validators/common');

// { groupId -> number of approved members } for a list of groups
async function approvedCounts(groupIds) {
  if (!groupIds.length) return new Map();
  const rows = await Membership.aggregate([
    { $match: { groupId: { $in: groupIds }, status: 'approved' } },
    { $group: { _id: '$groupId', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

const createGroup = asyncHandler(async (req, res) => {
  const values = req.validated;

  const imageUrl = req.file ? await uploadImage(req.file.buffer) : null;

  // Group codes are random, so a clash is rare. Retry a few times if one happens.
  let group = null;
  for (let attempt = 0; attempt < 5 && !group; attempt += 1) {
    try {
      group = await Group.create({
        ...values,
        code: generateGroupCode(),
        imageUrl,
        ownerId: req.user._id,
      });
    } catch (err) {
      const codeClash = err.code === 11000 && err.keyPattern && err.keyPattern.code;
      if (!codeClash) throw err;
    }
  }
  if (!group) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Could not create a group code. Please try again.');
  }

  try {
    await Membership.create({
      groupId: group._id,
      userId: req.user._id,
      role: 'owner',
      status: 'approved',
      amountDue: perMemberAmount(group) || 0,
      joinedAt: new Date(),
    });
  } catch (err) {
    await Group.deleteOne({ _id: group._id }); // don't leave a group with no owner membership
    throw err;
  }

  sendSuccess(
    res,
    {
      group: serializeGroup(group, {
        role: 'owner',
        membershipStatus: 'approved',
        memberCount: 1,
      }),
    },
    201
  );
});

// My groups. Query: role=owner|member, status=approved|pending, page, limit
const listGroups = asyncHandler(async (req, res) => {
  const { role, status = 'approved' } = req.query;
  const errors = {};

  if (role !== undefined && role !== 'owner' && role !== 'member') {
    errors.role = 'Use "owner" or "member".';
  }
  if (status !== 'approved' && status !== 'pending') {
    errors.status = 'Use "approved" or "pending".';
  }

  const page = req.query.page === undefined ? 1 : toInt(req.query.page);
  const limit = req.query.limit === undefined ? 20 : toInt(req.query.limit);
  if (page === null || page < 1) errors.page = 'Page must be 1 or higher.';
  if (limit === null || limit < 1 || limit > 50) errors.limit = 'Limit must be between 1 and 50.';

  if (Object.keys(errors).length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check the fields and try again.', errors);
  }

  const filter = { userId: req.user._id, status };
  if (role) filter.role = role;

  const [memberships, total] = await Promise.all([
    Membership.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('groupId'),
    Membership.countDocuments(filter),
  ]);

  const rows = memberships.filter((membership) => membership.groupId);
  const counts = await approvedCounts(rows.map((membership) => membership.groupId._id));

  const groups = rows.map((membership) =>
    serializeGroup(membership.groupId, {
      role: membership.role,
      membershipStatus: membership.status,
      memberCount: counts.get(String(membership.groupId._id)) || 0,
    })
  );

  sendSuccess(res, { groups, pagination: { page, limit, total } });
});

const getGroup = asyncHandler(async (req, res) => {
  const memberCount = await Membership.countDocuments({
    groupId: req.group._id,
    status: 'approved',
  });

  sendSuccess(res, {
    group: serializeGroup(req.group, {
      role: req.membership.role,
      membershipStatus: req.membership.status,
      memberCount,
    }),
  });
});

const updateGroup = asyncHandler(async (req, res) => {
  const updates = req.validated;
  const { group } = req;

  const nextStart = updates.startDate !== undefined ? updates.startDate : group.startDate;
  const nextDeadline = updates.deadline !== undefined ? updates.deadline : group.deadline;
  if (nextStart && nextDeadline < nextStart) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check the fields and try again.', {
      deadline: 'The payment deadline cannot be earlier than the start date.',
    });
  }

  group.set(updates);
  await group.save();

  const memberCount = await Membership.countDocuments({
    groupId: group._id,
    status: 'approved',
  });

  sendSuccess(res, {
    group: serializeGroup(group, {
      role: req.membership.role,
      membershipStatus: req.membership.status,
      memberCount,
    }),
  });
});

module.exports = { createGroup, listGroups, getGroup, updateGroup, approvedCounts };

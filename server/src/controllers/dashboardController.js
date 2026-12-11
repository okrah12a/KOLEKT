const Group = require('../models/Group');
const Membership = require('../models/Membership');
const Transaction = require('../models/Transaction');
const Notification = require('../models/Notification');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { serializeGroup, serializeTransaction } = require('../utils/serializers');
const { approvedCounts } = require('./groupController');

const RECENT = 5;

// GET /dashboard
const getDashboard = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  const [memberships, activeGroups, ownedGroups, contributed, recent, unreadNotifications] =
    await Promise.all([
      Membership.find({ userId, status: 'approved' })
        .sort({ createdAt: -1 })
        .limit(RECENT)
        .populate('groupId'),
      Membership.countDocuments({ userId, status: 'approved' }),
      Group.find({ ownerId: userId }).select('_id'),
      // Totals are per currency, because NGN and GHS can't be added together
      Transaction.aggregate([
        { $match: { userId, status: 'success' } },
        { $group: { _id: '$currency', amount: { $sum: '$amount' } } },
        { $sort: { _id: 1 } },
      ]),
      Transaction.find({ userId }).sort({ createdAt: -1 }).limit(RECENT),
      Notification.countDocuments({ userId, readAt: null }),
    ]);

  // Join requests waiting on this user, across the groups they own
  const pendingJoinRequests = ownedGroups.length
    ? await Membership.countDocuments({
        groupId: { $in: ownedGroups.map((group) => group._id) },
        status: 'pending',
      })
    : 0;

  const rows = memberships.filter((membership) => membership.groupId);
  const counts = await approvedCounts(rows.map((membership) => membership.groupId._id));

  sendSuccess(res, {
    user: { id: req.user.id, name: req.user.name },
    totals: {
      activeGroups,
      ownedGroups: ownedGroups.length,
      pendingJoinRequests,
      unreadNotifications,
      contributed: contributed.map((row) => ({ currency: row._id, amount: row.amount })),
    },
    groups: rows.map((membership) =>
      serializeGroup(membership.groupId, {
        role: membership.role,
        membershipStatus: membership.status,
        memberCount: counts.get(String(membership.groupId._id)) || 0,
      })
    ),
    recentTransactions: recent.map(serializeTransaction),
  });
});

module.exports = { getDashboard };
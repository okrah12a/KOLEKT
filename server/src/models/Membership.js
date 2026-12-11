const mongoose = require('mongoose');
const { MEMBER_ROLES, MEMBERSHIP_STATUSES } = require('../config/constants');

const membershipSchema = new mongoose.Schema(
  {
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: { type: String, enum: MEMBER_ROLES, default: 'member' },
    status: { type: String, enum: MEMBERSHIP_STATUSES, default: 'pending' },
    // What this member owes, in minor units. Set on approval (equal split)
    // or by the owner (custom split).
    amountDue: { type: Number, default: 0, min: 0 },
    // Sum of this member's successful payments. Recalculated from transactions.
    amountPaid: { type: Number, default: 0, min: 0 },
    joinedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// One membership per user per group
membershipSchema.index({ groupId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ userId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('Membership', membershipSchema);

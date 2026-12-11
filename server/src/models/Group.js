const mongoose = require('mongoose');
const {
  CURRENCIES,
  CATEGORIES,
  FREQUENCIES,
  SPLIT_MODES,
} = require('../config/constants');

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    category: { type: String, enum: CATEGORIES, required: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    currency: { type: String, enum: CURRENCIES, required: true },
    // Integer, minor units (kobo for NGN)
    targetAmount: { type: Number, required: true, min: 1 },
    // Updated by the payments step when a transaction succeeds
    collectedAmount: { type: Number, default: 0, min: 0 },
    splitMode: { type: String, enum: SPLIT_MODES, required: true },
    plannedMembers: { type: Number, min: 2 },
    startDate: { type: Date, default: null },
    deadline: { type: Date, required: true },
    frequency: { type: String, enum: FREQUENCIES, required: true },
    isPublic: { type: Boolean, default: true },
    chatEnabled: { type: Boolean, default: true },
    remindersEnabled: { type: Boolean, default: true },
    imageUrl: { type: String, default: null },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Group', groupSchema);

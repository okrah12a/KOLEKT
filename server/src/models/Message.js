const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    groupId: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, maxlength: 2000 },
  },
  { timestamps: true }
);

// History is read newest first, one page at a time
messageSchema.index({ groupId: 1, _id: -1 });

module.exports = mongoose.model('Message', messageSchema);
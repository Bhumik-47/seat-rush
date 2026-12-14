import mongoose from 'mongoose';

const lockAuditSchema = new mongoose.Schema({
  eventId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true,
    index: true,
  },
  seatCode: { type: String, required: true, index: true },
  userId: { type: String, required: true },
  mode: { type: String, default: 'baseline' },
  createdAt: { type: Date, default: Date.now },
});

export const LockAudit = mongoose.model('LockAudit', lockAuditSchema);

import mongoose from 'mongoose';

const seatSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    seatCode: { type: String, required: true },
    status: {
      type: String,
      enum: ['AVAILABLE', 'LOCKED', 'BOOKED'],
      default: 'AVAILABLE',
    },
    lockedBy: { type: String, default: null },
    lockExpiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

seatSchema.index({ eventId: 1, seatCode: 1 }, { unique: true });

export const Seat = mongoose.model('Seat', seatSchema);

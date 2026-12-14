import mongoose from 'mongoose';

const eventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    venue: { type: String, required: true, trim: true },
    startTime: { type: Date, required: true },
    totalSeats: { type: Number, default: 100 },
  },
  { timestamps: true }
);

export const Event = mongoose.model('Event', eventSchema);

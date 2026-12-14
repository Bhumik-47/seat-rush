import mongoose from 'mongoose';

const eventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    venue: { type: String, required: true, trim: true },
    city: { type: String, default: 'San Francisco', trim: true },
    category: {
      type: String,
      enum: ['Concert', 'Cinema', 'Sports', 'Comedy'],
      default: 'Concert',
    },
    description: { type: String, default: '' },
    accentColor: { type: String, default: 'sky' },
    pricing: {
      vip: { type: Number, default: 149 },
      prime: { type: Number, default: 89 },
      standard: { type: Number, default: 49 },
    },
    startTime: { type: Date, required: true },
    totalSeats: { type: Number, default: 100 },
  },
  { timestamps: true }
);

export const Event = mongoose.model('Event', eventSchema);

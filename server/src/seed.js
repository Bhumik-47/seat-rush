import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { Event } from './models/Event.js';
import { Seat } from './models/Seat.js';
import { Booking } from './models/Booking.js';
import { LockAudit } from './models/LockAudit.js';

const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
const COLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function generateSeatCodes() {
  const codes = [];
  for (const row of ROWS) {
    for (const col of COLS) {
      codes.push(`${row}${col}`);
    }
  }
  return codes;
}

export async function ensureSeeded() {
  let event = await Event.findOne({ title: 'Neon Horizons World Tour — IMAX & Live Arena' });
  if (!event) {
    event = await Event.create({
      title: 'Neon Horizons World Tour — IMAX & Live Arena',
      venue: 'Apex Sphere Dome, Hall A',
      startTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      totalSeats: 100,
    });
  }

  const existingCount = await Seat.countDocuments({ eventId: event._id });
  if (existingCount === 0) {
    const seats = generateSeatCodes().map((seatCode) => ({
      eventId: event._id,
      seatCode,
      status: 'AVAILABLE',
      lockedBy: null,
      lockExpiresAt: null,
    }));
    await Seat.insertMany(seats);
  }

  return event;
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  try {
    await connectDB();
    await Event.deleteMany({});
    await Seat.deleteMany({});
    await Booking.deleteMany({});
    await LockAudit.deleteMany({});
    const event = await ensureSeeded();
    console.log(`Seeded event "${event.title}" (${event._id}) with 100 seats (A1-J10).`);
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exit(1);
  }
}

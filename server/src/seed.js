import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { connectRedis, getRedis } from './config/redis.js';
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

const CATALOG = [
  {
    title: 'Neon Horizons World Tour — Live Arena',
    venue: 'Apex Sphere Dome, Hall A',
    city: 'San Francisco, CA',
    category: 'Concert',
    description:
      '360-degree immersive audiovisual stadium concert featuring spatial Dolby Atmos acoustics and custom laser choreography.',
    accentColor: 'sky',
    pricing: { vip: 189, prime: 119, standard: 69 },
    daysFromNow: 7,
  },
  {
    title: 'Interstellar: IMAX 70mm Special Screening',
    venue: 'Metreon Laser IMAX Theatre',
    city: 'San Francisco, CA',
    category: 'Cinema',
    description:
      'Rare 70mm celluloid projection with remastered theatrical sound in a curved flagship auditorium.',
    accentColor: 'amber',
    pricing: { vip: 42, prime: 28, standard: 18 },
    daysFromNow: 3,
  },
  {
    title: 'Apex Pro Finals — Championship Night',
    venue: 'Chase Pavilion Arena',
    city: 'San Jose, CA',
    category: 'Sports',
    description:
      'Winner-takes-all championship match under the spotlight with courtside VIP hospitality access.',
    accentColor: 'emerald',
    pricing: { vip: 249, prime: 139, standard: 75 },
    daysFromNow: 12,
  },
  {
    title: 'Midnight Laughs: Stand-Up Gala',
    venue: 'The Velvet Comedy Club',
    city: 'Oakland, CA',
    category: 'Comedy',
    description:
      'An intimate late-night showcase featuring five nationally touring headliners in one unscripted set.',
    accentColor: 'violet',
    pricing: { vip: 79, prime: 55, standard: 35 },
    daysFromNow: 5,
  },
];

export async function ensureSeeded() {
  const seededEvents = [];

  for (const item of CATALOG) {
    let event = await Event.findOne({ title: item.title });
    if (!event) {
      event = await Event.create({
        title: item.title,
        venue: item.venue,
        city: item.city,
        category: item.category,
        description: item.description,
        accentColor: item.accentColor,
        pricing: item.pricing,
        startTime: new Date(Date.now() + item.daysFromNow * 24 * 60 * 60 * 1000),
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

    seededEvents.push(event);
  }

  return seededEvents[0];
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  try {
    await connectDB();
    await Event.deleteMany({});
    await Seat.deleteMany({});
    await Booking.deleteMany({});
    await LockAudit.deleteMany({});

    try {
      await connectRedis();
      await getRedis().flushdb();
    } catch {
      // Redis optional during standalone seed
    }

    await ensureSeeded();
    const count = await Event.countDocuments();
    console.log(`Seeded ${count} events with 100 seats (A1-J10) each.`);
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exit(1);
  }
}

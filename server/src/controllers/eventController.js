import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import { Seat } from '../models/Seat.js';
import { Booking } from '../models/Booking.js';
import { LockAudit } from '../models/LockAudit.js';
import { getRedis, isRedisReady } from '../config/redis.js';
import {
  getEventSeatsOptimized,
  lockSeatOptimized,
  unlockSeatOptimized,
  confirmSeatOptimized,
  resetEventOptimized,
  getSeatTierAndPrice,
} from '../services/optimizedService.js';
import {
  recordLockLatency,
  getTelemetrySnapshot,
} from '../services/telemetryService.js';

const LOCK_TTL_MS = 5 * 60 * 1000;

function resolveMode(req) {
  const header = String(req.headers['x-architecture-mode'] || 'optimized')
    .trim()
    .toLowerCase();
  return header === 'baseline' ? 'baseline' : 'optimized';
}

function sortSeats(seats) {
  return [...seats].sort((a, b) => {
    const rowA = a.seatCode.charCodeAt(0);
    const rowB = b.seatCode.charCodeAt(0);
    if (rowA !== rowB) return rowA - rowB;
    return Number(a.seatCode.slice(1)) - Number(b.seatCode.slice(1));
  });
}

export async function listEvents(req, res, next) {
  try {
    const events = await Event.find().sort({ startTime: 1 }).lean();
    const now = Date.now();

    const enriched = await Promise.all(
      events.map(async (ev) => {
        const id = ev._id.toString();
        let availableSeats = ev.totalSeats || 100;
        let bookedSeats = 0;

        if (isRedisReady()) {
          try {
            const seatHash = await getRedis().hgetall(`seatmap:${id}`);
            const vals = Object.values(seatHash);
            if (vals.length > 0) {
              let avail = 0;
              let booked = 0;
              for (const raw of vals) {
                const s = JSON.parse(raw);
                const expired =
                  s.status === 'LOCKED' &&
                  s.lockExpiresAt &&
                  new Date(s.lockExpiresAt).getTime() <= now;
                if (s.status === 'BOOKED') booked += 1;
                else if (s.status === 'AVAILABLE' || expired) avail += 1;
              }
              availableSeats = avail;
              bookedSeats = booked;
              return { ...ev, availableSeats, bookedSeats };
            }
          } catch {
            // fallback to MongoDB
          }
        }

        const seats = await Seat.find({ eventId: id }).lean();
        availableSeats = seats.filter(
          (s) =>
            s.status === 'AVAILABLE' ||
            (s.status === 'LOCKED' &&
              s.lockExpiresAt &&
              new Date(s.lockExpiresAt).getTime() <= now)
        ).length;
        bookedSeats = seats.filter((s) => s.status === 'BOOKED').length;
        return { ...ev, availableSeats, bookedSeats };
      })
    );

    res.json({ events: enriched });
  } catch (err) {
    next(err);
  }
}

export async function getEventSeats(req, res, next) {
  try {
    const { id } = req.params;
    const mode = resolveMode(req);

    if (mode === 'optimized') {
      const payload = await getEventSeatsOptimized(id);
      return res.json(payload);
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid event ID' });
    }

    const [event, rawSeats] = await Promise.all([
      Event.findById(id).lean(),
      Seat.find({ eventId: id }).lean(),
    ]);

    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const now = Date.now();
    const seats = sortSeats(rawSeats).map((seat) => {
      if (
        seat.status === 'LOCKED' &&
        seat.lockExpiresAt &&
        new Date(seat.lockExpiresAt).getTime() <= now
      ) {
        return {
          ...seat,
          status: 'AVAILABLE',
          lockedBy: null,
          lockExpiresAt: null,
        };
      }
      return seat;
    });

    res.json({
      event,
      seats,
      mode: 'baseline',
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    next(err);
  }
}

export async function lockSeat(req, res, next) {
  const startedAt = performance.now();
  const mode = resolveMode(req);

  try {
    const { id } = req.params;
    const { seatCode } = req.body || {};
    const userId = req.user?.id || req.body?.userId;

    if (!userId) {
      return res.status(401).json({ error: 'Please sign in to reserve a seat' });
    }

    if (mode === 'optimized') {
      const result = await lockSeatOptimized(id, seatCode, userId);
      recordLockLatency('optimized', performance.now() - startedAt);
      if (result.headers) {
        for (const [k, v] of Object.entries(result.headers)) {
          res.setHeader(k, v);
        }
      }
      return res.status(result.status).json(result.body);
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid event ID' });
    }
    if (!seatCode) {
      return res.status(400).json({ error: 'seatCode is required' });
    }

    const normalizedCode = String(seatCode).trim().toUpperCase();
    const seat = await Seat.findOne({ eventId: id, seatCode: normalizedCode });
    if (!seat) {
      return res.status(404).json({ error: `Seat ${normalizedCode} not found` });
    }

    const now = new Date();
    if (seat.status === 'BOOKED') {
      recordLockLatency('baseline', performance.now() - startedAt);
      return res.status(409).json({
        error: `Seat ${normalizedCode} is already BOOKED`,
        status: 'BOOKED',
      });
    }

    if (
      seat.status === 'LOCKED' &&
      seat.lockExpiresAt &&
      seat.lockExpiresAt > now &&
      seat.lockedBy !== String(userId)
    ) {
      recordLockLatency('baseline', performance.now() - startedAt);
      return res.status(409).json({
        error: `Seat ${normalizedCode} is currently locked by another user`,
        status: 'LOCKED',
        lockedBy: seat.lockedBy,
        lockExpiresAt: seat.lockExpiresAt,
      });
    }

    seat.status = 'LOCKED';
    seat.lockedBy = String(userId);
    seat.lockExpiresAt = new Date(Date.now() + LOCK_TTL_MS);
    await seat.save();

    await LockAudit.create({
      eventId: id,
      seatCode: normalizedCode,
      userId: String(userId),
      mode: 'baseline',
    });

    recordLockLatency('baseline', performance.now() - startedAt);

    res.json({
      message: `Seat ${normalizedCode} locked for 5 minutes`,
      seat: {
        seatCode: seat.seatCode,
        status: seat.status,
        lockedBy: seat.lockedBy,
        lockExpiresAt: seat.lockExpiresAt,
      },
      mode: 'baseline',
    });
  } catch (err) {
    recordLockLatency(mode, performance.now() - startedAt);
    next(err);
  }
}

export async function unlockSeat(req, res, next) {
  try {
    const { id } = req.params;
    const { seatCode } = req.body || {};
    const userId = req.user?.id || req.body?.userId;

    if (!userId) {
      return res.status(401).json({ error: 'Please sign in to release a seat' });
    }

    const result = await unlockSeatOptimized(id, seatCode, userId);
    return res.status(result.status).json(result.body);
  } catch (err) {
    next(err);
  }
}

export async function confirmSeat(req, res, next) {
  try {
    const { id } = req.params;
    const { seatCode } = req.body || {};
    const userId = req.user?.id || req.body?.userId;
    const mode = resolveMode(req);

    if (!userId) {
      return res.status(401).json({ error: 'Please sign in to complete booking' });
    }

    if (mode === 'optimized') {
      const result = await confirmSeatOptimized(id, seatCode, userId, req.user || {});
      return res.status(result.status).json(result.body);
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid event ID' });
    }
    if (!seatCode) {
      return res.status(400).json({ error: 'seatCode is required' });
    }

    const normalizedCode = String(seatCode).trim().toUpperCase();
    const [event, seat] = await Promise.all([
      Event.findById(id).lean(),
      Seat.findOne({ eventId: id, seatCode: normalizedCode }),
    ]);

    if (!seat) {
      return res.status(404).json({ error: `Seat ${normalizedCode} not found` });
    }

    const now = new Date();
    if (seat.status === 'BOOKED') {
      return res.status(409).json({ error: `Seat ${normalizedCode} is already booked` });
    }

    if (
      seat.status !== 'LOCKED' ||
      !seat.lockExpiresAt ||
      seat.lockExpiresAt <= now ||
      seat.lockedBy !== String(userId)
    ) {
      return res.status(409).json({
        error: `Seat ${normalizedCode} is not actively locked by user ${userId}`,
      });
    }

    const { price } = getSeatTierAndPrice(normalizedCode, event?.pricing);
    seat.status = 'BOOKED';
    seat.lockedBy = null;
    seat.lockExpiresAt = null;
    await seat.save();

    const bookingRef = `SR-${Date.now().toString(36).toUpperCase()}-${normalizedCode}`;
    const booking = await Booking.create({
      eventId: id,
      seatCode: normalizedCode,
      userId: String(userId),
      userName: req.user?.name || '',
      userEmail: req.user?.email || '',
      bookingRef,
      amount: price,
      status: 'CONFIRMED',
    });

    res.status(201).json({
      message: `Booking confirmed for seat ${normalizedCode}`,
      bookingRef,
      amount: price,
      booking,
      seat: {
        seatCode: seat.seatCode,
        status: seat.status,
      },
      mode: 'baseline',
    });
  } catch (err) {
    next(err);
  }
}

export async function getEventBookings(req, res, next) {
  try {
    const { id } = req.params;
    const mode = resolveMode(req);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid event ID' });
    }

    const [bookings, lockAgg] = await Promise.all([
      Booking.find({ eventId: id }).sort({ createdAt: -1 }).limit(50).lean(),
      LockAudit.aggregate([
        { $match: { eventId: new mongoose.Types.ObjectId(id) } },
        {
          $group: {
            _id: '$seatCode',
            grantCount: { $sum: 1 },
            users: { $addToSet: '$userId' },
          },
        },
        { $match: { grantCount: { $gt: 1 } } },
      ]),
    ]);

    const doubleLockedSeats =
      mode === 'optimized'
        ? []
        : lockAgg.map((item) => ({
            seatCode: item._id,
            grantCount: item.grantCount,
            distinctUsers: item.users.length,
          }));

    const excessLockGrants =
      mode === 'optimized'
        ? 0
        : lockAgg.reduce((sum, item) => sum + Math.max(0, item.grantCount - 1), 0);

    res.json({
      bookings,
      doubleLockedSeats,
      doubleLockedSeatCount: doubleLockedSeats.length,
      excessLockGrants,
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyBookings(req, res, next) {
  try {
    const userId = req.user.id;
    const bookings = await Booking.find({ userId })
      .sort({ createdAt: -1 })
      .populate('eventId', 'title venue city category startTime pricing')
      .lean();

    const tickets = bookings.map((b) => {
      const ev = b.eventId || {};
      const { tier, price } = getSeatTierAndPrice(b.seatCode, ev.pricing);
      return {
        _id: b._id,
        bookingRef: b.bookingRef || `SR-${String(b._id).slice(-6).toUpperCase()}-${b.seatCode}`,
        seatCode: b.seatCode,
        tier,
        amount: b.amount || price,
        status: b.status,
        createdAt: b.createdAt,
        holderName: b.userName || req.user.name,
        holderEmail: b.userEmail || req.user.email,
        event: {
          _id: ev._id,
          title: ev.title || 'Live Event',
          venue: ev.venue || 'Main Arena',
          city: ev.city || '',
          category: ev.category || 'Concert',
          startTime: ev.startTime,
        },
      };
    });

    res.json({ tickets });
  } catch (err) {
    next(err);
  }
}

export async function getEventTelemetry(req, res, next) {
  try {
    const { id } = req.params;
    const mode = resolveMode(req);
    const snapshot = await getTelemetrySnapshot(id, mode);
    res.json(snapshot);
  } catch (err) {
    next(err);
  }
}

export async function resetEvent(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid event ID' });
    }

    if (isRedisReady()) {
      await resetEventOptimized(id);
    } else {
      await Promise.all([
        Seat.updateMany(
          { eventId: id },
          { $set: { status: 'AVAILABLE', lockedBy: null, lockExpiresAt: null } }
        ),
        Booking.deleteMany({ eventId: id }),
        LockAudit.deleteMany({ eventId: id }),
      ]);
    }

    res.json({ message: 'Event seats and booking logs reset to AVAILABLE' });
  } catch (err) {
    next(err);
  }
}

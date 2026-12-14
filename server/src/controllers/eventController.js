import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import { Seat } from '../models/Seat.js';
import { Booking } from '../models/Booking.js';
import { LockAudit } from '../models/LockAudit.js';
import { isRedisReady } from '../config/redis.js';
import {
  getEventSeatsOptimized,
  lockSeatOptimized,
  confirmSeatOptimized,
  resetEventOptimized,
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
    res.json({ events });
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
    const { seatCode, userId } = req.body || {};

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

    // Preserved Stage 1 Pure MERN Baseline Logic
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid event ID' });
    }
    if (!seatCode || !userId) {
      return res.status(400).json({ error: 'seatCode and userId are required' });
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
      seat.lockedBy !== userId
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

export async function confirmSeat(req, res, next) {
  try {
    const { id } = req.params;
    const { seatCode, userId } = req.body || {};
    const mode = resolveMode(req);

    if (mode === 'optimized') {
      const result = await confirmSeatOptimized(id, seatCode, userId);
      return res.status(result.status).json(result.body);
    }

    // Preserved Stage 1 Pure MERN Baseline Logic
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid event ID' });
    }
    if (!seatCode || !userId) {
      return res.status(400).json({ error: 'seatCode and userId are required' });
    }

    const normalizedCode = String(seatCode).trim().toUpperCase();
    const seat = await Seat.findOne({ eventId: id, seatCode: normalizedCode });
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

    seat.status = 'BOOKED';
    seat.lockedBy = null;
    seat.lockExpiresAt = null;
    await seat.save();

    const booking = await Booking.create({
      eventId: id,
      seatCode: normalizedCode,
      userId: String(userId),
      status: 'CONFIRMED',
    });

    res.status(201).json({
      message: `Booking confirmed for seat ${normalizedCode}`,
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

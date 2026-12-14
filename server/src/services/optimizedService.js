import mongoose from 'mongoose';
import { getRedis } from '../config/redis.js';
import { getProducer, TOPICS } from '../config/kafka.js';
import { Event } from '../models/Event.js';
import { Seat } from '../models/Seat.js';
import { Booking } from '../models/Booking.js';
import { LockAudit } from '../models/LockAudit.js';
import { checkRateLimit } from './rateLimiter.js';
import {
  recordCacheHit,
  recordCacheMiss,
  recordRateLimitBlock,
} from './telemetryService.js';

const LOCK_TTL_SEC = 300;
const CACHE_TTL_SEC = 3600;
const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
const COLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const warmingInFlight = new Map();

export function getSeatTierAndPrice(seatCode, pricing = {}) {
  const row = String(seatCode || '')[0]?.toUpperCase();
  if (row === 'A' || row === 'B') {
    return { tier: 'VIP Front', price: pricing.vip ?? 149 };
  }
  if (row === 'C' || row === 'D' || row === 'E') {
    return { tier: 'Prime Center', price: pricing.prime ?? 89 };
  }
  return { tier: 'Standard', price: pricing.standard ?? 49 };
}

function sortSeats(seats) {
  return [...seats].sort((a, b) => {
    const rowA = a.seatCode.charCodeAt(0);
    const rowB = b.seatCode.charCodeAt(0);
    if (rowA !== rowB) return rowA - rowB;
    return Number(a.seatCode.slice(1)) - Number(b.seatCode.slice(1));
  });
}

function normalizeSeat(seat, nowMs) {
  if (
    seat.status === 'LOCKED' &&
    seat.lockExpiresAt &&
    new Date(seat.lockExpiresAt).getTime() <= nowMs
  ) {
    return {
      ...seat,
      status: 'AVAILABLE',
      lockedBy: null,
      lockExpiresAt: null,
    };
  }
  return seat;
}

async function warmCacheFromMongo(eventId) {
  if (warmingInFlight.has(eventId)) {
    return warmingInFlight.get(eventId);
  }

  const promise = (async () => {
    const [event, rawSeats] = await Promise.all([
      Event.findById(eventId).lean(),
      Seat.find({ eventId }).lean(),
    ]);

    if (!event) {
      return null;
    }

    const redis = getRedis();
    const sorted = sortSeats(rawSeats);
    const hashPayload = {};
    for (const s of sorted) {
      hashPayload[s.seatCode] = JSON.stringify({
        seatCode: s.seatCode,
        status: s.status,
        lockedBy: s.lockedBy,
        lockExpiresAt: s.lockExpiresAt,
      });
    }

    const eventKey = `event:${eventId}`;
    const seatMapKey = `seatmap:${eventId}`;

    const pipeline = redis.multi();
    pipeline.set(eventKey, JSON.stringify(event), 'EX', CACHE_TTL_SEC);
    if (Object.keys(hashPayload).length > 0) {
      pipeline.hset(seatMapKey, hashPayload);
      pipeline.expire(seatMapKey, CACHE_TTL_SEC);
    }
    await pipeline.exec();

    return { event, seats: sorted };
  })();

  warmingInFlight.set(eventId, promise);
  try {
    return await promise;
  } finally {
    warmingInFlight.delete(eventId);
  }
}

export async function getEventSeatsOptimized(eventId) {
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    const err = new Error('Invalid event ID');
    err.status = 400;
    throw err;
  }

  const redis = getRedis();
  const eventKey = `event:${eventId}`;
  const seatMapKey = `seatmap:${eventId}`;

  const [eventRaw, seatHash] = await Promise.all([
    redis.get(eventKey),
    redis.hgetall(seatMapKey),
  ]);

  const nowMs = Date.now();

  if (eventRaw && seatHash && Object.keys(seatHash).length >= 100) {
    recordCacheHit();
    const event = JSON.parse(eventRaw);
    const seats = sortSeats(
      Object.values(seatHash).map((json) => normalizeSeat(JSON.parse(json), nowMs))
    );
    return {
      event,
      seats,
      mode: 'optimized',
      cacheHit: true,
      fetchedAt: new Date(nowMs).toISOString(),
    };
  }

  recordCacheMiss();
  const warmed = await warmCacheFromMongo(eventId);
  if (!warmed) {
    const err = new Error('Event not found');
    err.status = 404;
    throw err;
  }

  return {
    event: warmed.event,
    seats: warmed.seats.map((s) => normalizeSeat(s, nowMs)),
    mode: 'optimized',
    cacheHit: false,
    fetchedAt: new Date(nowMs).toISOString(),
  };
}

export async function lockSeatOptimized(eventId, seatCode, userId) {
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    return { status: 400, body: { error: 'Invalid event ID' } };
  }
  if (!seatCode || !userId) {
    return { status: 400, body: { error: 'seatCode and userId are required' } };
  }

  const normalizedCode = String(seatCode).trim().toUpperCase();
  const normalizedUser = String(userId);

  const rate = await checkRateLimit(normalizedUser);
  if (!rate.allowed) {
    recordRateLimitBlock();
    return {
      status: 429,
      headers: { 'Retry-After': String(rate.retryAfterSec) },
      body: {
        error: 'Too many requests. Please wait a moment and try again.',
        limit: rate.limit,
        currentCount: rate.currentCount,
        mode: 'optimized',
      },
    };
  }

  const redis = getRedis();
  const seatMapKey = `seatmap:${eventId}`;
  let cachedSeatRaw = await redis.hget(seatMapKey, normalizedCode);

  if (!cachedSeatRaw) {
    const warmed = await warmCacheFromMongo(eventId);
    if (!warmed) {
      return { status: 404, body: { error: 'Event not found' } };
    }
    cachedSeatRaw = await redis.hget(seatMapKey, normalizedCode);
    if (!cachedSeatRaw) {
      return { status: 404, body: { error: `Seat ${normalizedCode} not found` } };
    }
  }

  const cachedSeat = JSON.parse(cachedSeatRaw);
  if (cachedSeat.status === 'BOOKED') {
    return {
      status: 409,
      body: {
        error: `Seat ${normalizedCode} is already sold`,
        status: 'BOOKED',
        mode: 'optimized',
      },
    };
  }

  const lockKey = `seat:${eventId}:${normalizedCode}`;
  const acquired = await redis.set(lockKey, normalizedUser, 'NX', 'EX', LOCK_TTL_SEC);

  if (acquired !== 'OK') {
    return {
      status: 409,
      body: {
        error: `Seat ${normalizedCode} is currently held by another guest`,
        status: 'LOCKED',
        mode: 'optimized',
      },
    };
  }

  const lockExpiresAt = new Date(Date.now() + LOCK_TTL_SEC * 1000).toISOString();
  const updatedSeat = {
    seatCode: normalizedCode,
    status: 'LOCKED',
    lockedBy: normalizedUser,
    lockExpiresAt,
  };

  await redis.hset(seatMapKey, normalizedCode, JSON.stringify(updatedSeat));

  return {
    status: 200,
    body: {
      message: `Seat ${normalizedCode} reserved for 5 minutes`,
      seat: updatedSeat,
      mode: 'optimized',
    },
  };
}

export async function unlockSeatOptimized(eventId, seatCode, userId) {
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    return { status: 400, body: { error: 'Invalid event ID' } };
  }
  if (!seatCode || !userId) {
    return { status: 400, body: { error: 'seatCode and userId are required' } };
  }

  const normalizedCode = String(seatCode).trim().toUpperCase();
  const normalizedUser = String(userId);
  const redis = getRedis();
  const lockKey = `seat:${eventId}:${normalizedCode}`;
  const seatMapKey = `seatmap:${eventId}`;

  const lockOwner = await redis.get(lockKey);
  if (!lockOwner || lockOwner !== normalizedUser) {
    return {
      status: 409,
      body: { error: `You do not hold an active reservation on seat ${normalizedCode}` },
    };
  }

  const availableSeat = {
    seatCode: normalizedCode,
    status: 'AVAILABLE',
    lockedBy: null,
    lockExpiresAt: null,
  };

  await redis
    .multi()
    .del(lockKey)
    .hset(seatMapKey, normalizedCode, JSON.stringify(availableSeat))
    .exec();

  return {
    status: 200,
    body: {
      message: `Released hold on seat ${normalizedCode}`,
      seat: availableSeat,
    },
  };
}

export async function confirmSeatOptimized(eventId, seatCode, userId, userMeta = {}) {
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    return { status: 400, body: { error: 'Invalid event ID' } };
  }
  if (!seatCode || !userId) {
    return { status: 400, body: { error: 'seatCode and userId are required' } };
  }

  const normalizedCode = String(seatCode).trim().toUpperCase();
  const normalizedUser = String(userId);
  const redis = getRedis();
  const seatMapKey = `seatmap:${eventId}`;
  const lockKey = `seat:${eventId}:${normalizedCode}`;

  const [cachedSeatRaw, eventRaw] = await Promise.all([
    redis.hget(seatMapKey, normalizedCode),
    redis.get(`event:${eventId}`),
  ]);

  if (cachedSeatRaw) {
    const cachedSeat = JSON.parse(cachedSeatRaw);
    if (cachedSeat.status === 'BOOKED') {
      return {
        status: 409,
        body: { error: `Seat ${normalizedCode} is already booked`, mode: 'optimized' },
      };
    }
  }

  const lockOwner = await redis.get(lockKey);
  if (!lockOwner || lockOwner !== normalizedUser) {
    return {
      status: 409,
      body: {
        error: `Seat ${normalizedCode} hold expired or belongs to another guest`,
        mode: 'optimized',
      },
    };
  }

  const eventObj = eventRaw ? JSON.parse(eventRaw) : await Event.findById(eventId).lean();
  const { price } = getSeatTierAndPrice(normalizedCode, eventObj?.pricing);

  const bookedSeat = {
    seatCode: normalizedCode,
    status: 'BOOKED',
    lockedBy: null,
    lockExpiresAt: null,
  };

  await redis
    .multi()
    .del(lockKey)
    .hset(seatMapKey, normalizedCode, JSON.stringify(bookedSeat))
    .exec();

  const bookingRef = `SR-${Date.now().toString(36).toUpperCase()}-${normalizedCode}`;
  const confirmedAt = new Date().toISOString();

  const producer = await getProducer();
  await producer.send({
    topic: TOPICS.BOOKINGS,
    messages: [
      {
        key: `${eventId}:${normalizedCode}`,
        value: JSON.stringify({
          bookingRef,
          eventId,
          seatCode: normalizedCode,
          userId: normalizedUser,
          userName: userMeta.name || '',
          userEmail: userMeta.email || '',
          amount: price,
          confirmedAt,
        }),
      },
    ],
  });

  return {
    status: 202,
    body: {
      status: 'ACCEPTED',
      message: `Ticket confirmed for seat ${normalizedCode}`,
      bookingRef,
      amount: price,
      seat: bookedSeat,
      confirmedAt,
      mode: 'optimized',
    },
  };
}

export async function resetEventOptimized(eventId) {
  await Promise.all([
    Seat.updateMany(
      { eventId },
      { $set: { status: 'AVAILABLE', lockedBy: null, lockExpiresAt: null } }
    ),
    Booking.deleteMany({ eventId }),
    LockAudit.deleteMany({ eventId }),
  ]);

  const redis = getRedis();
  const lockKeys = [];
  for (const r of ROWS) {
    for (const c of COLS) {
      lockKeys.push(`seat:${eventId}:${r}${c}`);
    }
  }

  const pipeline = redis.multi();
  pipeline.del(`seatmap:${eventId}`, `event:${eventId}`);
  pipeline.del(...lockKeys);
  await pipeline.exec();
}

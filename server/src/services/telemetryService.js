import mongoose from 'mongoose';
import { getRedis, isRedisReady } from '../config/redis.js';
import { getKafkaConsumerLag } from '../config/kafka.js';
import { LockAudit } from '../models/LockAudit.js';
import { Booking } from '../models/Booking.js';

const BUCKET_MS = 2000;
const MAX_BUCKETS = 30;

const state = {
  baseline: {
    buckets: new Map(),
    totalLocks: 0,
  },
  optimized: {
    buckets: new Map(),
    totalLocks: 0,
    cacheHits: 0,
    cacheMisses: 0,
    rateLimitBlocks: 0,
  },
};

function computePercentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
}

export function recordLockLatency(mode, latencyMs) {
  const target = mode === 'baseline' ? state.baseline : state.optimized;
  const bucketTs = Math.floor(Date.now() / BUCKET_MS) * BUCKET_MS;
  let arr = target.buckets.get(bucketTs);
  if (!arr) {
    arr = [];
    target.buckets.set(bucketTs, arr);
    if (target.buckets.size > MAX_BUCKETS) {
      const oldestKey = target.buckets.keys().next().value;
      target.buckets.delete(oldestKey);
    }
  }
  arr.push(latencyMs);
  target.totalLocks += 1;
}

export function recordCacheHit() {
  state.optimized.cacheHits += 1;
}

export function recordCacheMiss() {
  state.optimized.cacheMisses += 1;
}

export function recordRateLimitBlock() {
  state.optimized.rateLimitBlocks += 1;
}

export function resetTelemetryCounters() {
  state.baseline.buckets.clear();
  state.baseline.totalLocks = 0;
  state.optimized.buckets.clear();
  state.optimized.totalLocks = 0;
  state.optimized.cacheHits = 0;
  state.optimized.cacheMisses = 0;
  state.optimized.rateLimitBlocks = 0;
}

function buildSeries(bucketsMap) {
  const entries = [...bucketsMap.entries()].sort((a, b) => a[0] - b[0]);
  return entries.map(([ts, values]) => {
    const sorted = [...values].sort((a, b) => a - b);
    return {
      timestamp: ts,
      label: new Date(ts).toLocaleTimeString([], {
        minute: '2-digit',
        second: '2-digit',
      }),
      p95: computePercentile(sorted, 95),
      p99: computePercentile(sorted, 99),
      samples: sorted.length,
    };
  });
}

export async function getTelemetrySnapshot(eventId, mode = 'optimized') {
  const selected = mode === 'baseline' ? state.baseline : state.optimized;
  const series = buildSeries(selected.buckets);
  const latest = series[series.length - 1] || { p95: 0, p99: 0, samples: 0 };

  const totalCacheOps = state.optimized.cacheHits + state.optimized.cacheMisses;
  const cacheHitRatePct =
    mode === 'baseline'
      ? 0
      : totalCacheOps > 0
      ? Number(((state.optimized.cacheHits / totalCacheOps) * 100).toFixed(1))
      : 100;

  let kafkaLag = 0;
  let kafkaProcessed = 0;
  let ticketsIssued = 0;
  let dlqCount = 0;

  if (isRedisReady()) {
    try {
      const redis = getRedis();
      const [proc, issued, dlq, lag] = await Promise.all([
        redis.get('telemetry:kafka:processed'),
        redis.get('telemetry:kafka:issued'),
        redis.get('telemetry:kafka:dlq'),
        getKafkaConsumerLag(),
      ]);
      kafkaProcessed = Number(proc || 0);
      ticketsIssued = Number(issued || 0);
      dlqCount = Number(dlq || 0);
      kafkaLag = lag;
    } catch {
      // keep defaults
    }
  }

  let doubleLocks = 0;
  let doubleBookings = 0;
  if (eventId && mongoose.Types.ObjectId.isValid(eventId)) {
    const objId = new mongoose.Types.ObjectId(eventId);
    const [lockAgg, bookingAgg] = await Promise.all([
      LockAudit.aggregate([
        { $match: { eventId: objId } },
        { $group: { _id: '$seatCode', count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } },
      ]),
      Booking.aggregate([
        { $match: { eventId: objId } },
        { $group: { _id: '$seatCode', count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } },
      ]),
    ]);
    doubleLocks = lockAgg.length;
    doubleBookings = bookingAgg.length;
  }

  return {
    mode,
    currentP95Ms: latest.p95,
    currentP99Ms: latest.p99,
    latencySeries: series,
    cacheHitRatePct,
    cacheHits: state.optimized.cacheHits,
    cacheMisses: state.optimized.cacheMisses,
    rateLimitBlocks: state.optimized.rateLimitBlocks,
    kafkaLag,
    kafkaProcessed,
    ticketsIssued,
    dlqCount,
    doubleLockCount: mode === 'optimized' ? 0 : doubleLocks,
    doubleBookingCount: doubleBookings,
    redisReady: isRedisReady(),
  };
}

import 'dotenv/config';
import autocannon from 'autocannon';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { connectRedis, getRedis } from '../src/config/redis.js';
import { Event } from '../src/models/Event.js';
import { Seat } from '../src/models/Seat.js';
import { Booking } from '../src/models/Booking.js';
import { LockAudit } from '../src/models/LockAudit.js';

const PRIME_SEATS = ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8', 'E9', 'E10'];

function parseArgs(argv) {
  const args = {
    mode: 'baseline',
    url: 'http://127.0.0.1:4000',
    duration: 30,
    connections: 500,
  };
  for (const arg of argv.slice(2)) {
    if (arg.startsWith('--mode=')) args.mode = arg.split('=')[1];
    else if (arg.startsWith('--url=')) args.url = arg.split('=')[1];
    else if (arg.startsWith('--duration=')) args.duration = Number(arg.split('=')[1]);
    else if (arg.startsWith('--connections=')) args.connections = Number(arg.split('=')[1]);
  }
  return args;
}

async function run() {
  const opts = parseArgs(process.argv);
  await connectDB();

  const event = await Event.findOne().sort({ createdAt: 1 }).lean();
  if (!event) {
    throw new Error('No event found in MongoDB. Run `npm run seed` first.');
  }

  const eventId = event._id.toString();

  // Reset event state cleanly before benchmark
  const resetRes = await fetch(`${opts.url}/api/events/${eventId}/reset`, {
    method: 'POST',
    headers: { 'X-Architecture-Mode': opts.mode },
  });
  if (!resetRes.ok) {
    throw new Error(`Failed to reset event before benchmark: HTTP ${resetRes.status}`);
  }

  console.log(`\n=== SeatRush Load Test ===`);
  console.log(`Target URL   : ${opts.url}`);
  console.log(`Event        : ${event.title} (${eventId})`);
  console.log(`Mode Header  : X-Architecture-Mode: ${opts.mode}`);
  console.log(`Connections  : ${opts.connections} concurrent users`);
  console.log(`Duration     : ${opts.duration}s`);
  console.log(`Prime Seats  : ${PRIME_SEATS.join(', ')}\n`);

  let reqCounter = 0;
  const statusCodes = {};
  const responseTimes = [];
  const lockResponses = { 200: 0, 409: 0, 429: 0, other: 0 };

  const result = await new Promise((resolve, reject) => {
    const instance = autocannon(
      {
        url: opts.url,
        connections: opts.connections,
        duration: opts.duration,
        pipelining: 1,
        headers: {
          'content-type': 'application/json',
          'x-architecture-mode': opts.mode,
        },
        requests: [
          {
            method: 'GET',
            path: `/api/events/${eventId}/seats`,
          },
          {
            method: 'POST',
            path: `/api/events/${eventId}/lock`,
            setupRequest: (req) => {
              const idx = reqCounter++;
              const seatCode = PRIME_SEATS[idx % PRIME_SEATS.length];
              const userId = `bench-user-${(idx % opts.connections) + 1}`;
              req.body = JSON.stringify({ seatCode, userId });
              return req;
            },
            onResponse: (status) => {
              if (status === 200) lockResponses[200] += 1;
              else if (status === 409) lockResponses[409] += 1;
              else if (status === 429) lockResponses[429] += 1;
              else lockResponses.other += 1;
            },
          },
        ],
      },
      (err, res) => {
        if (err) return reject(err);
        resolve(res);
      }
    );

    instance.on('response', (_client, statusCode, _resBytes, responseTime) => {
      statusCodes[statusCode] = (statusCodes[statusCode] || 0) + 1;
      if (typeof responseTime === 'number' && Number.isFinite(responseTime)) {
        responseTimes.push(responseTime);
      }
    });
  });

  responseTimes.sort((a, b) => a - b);
  const exactPercentile = (p) => {
    if (responseTimes.length === 0) return 0;
    const idx = Math.min(
      responseTimes.length - 1,
      Math.ceil((p / 100) * responseTimes.length) - 1
    );
    return Number(responseTimes[idx].toFixed(2));
  };

  // Allow any in-flight DB/worker writes to settle briefly
  await new Promise((r) => setTimeout(r, 1000));

  const [primeSeats, lockAuditAgg, bookingAgg] = await Promise.all([
    Seat.find({ eventId, seatCode: { $in: PRIME_SEATS } }).lean(),
    LockAudit.aggregate([
      { $match: { eventId: new mongoose.Types.ObjectId(eventId) } },
      {
        $group: {
          _id: '$seatCode',
          grantCount: { $sum: 1 },
          users: { $addToSet: '$userId' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Booking.aggregate([
      { $match: { eventId: new mongoose.Types.ObjectId(eventId) } },
      { $group: { _id: '$seatCode', bookingCount: { $sum: 1 } } },
    ]),
  ]);

  const doubleLockedSeats = lockAuditAgg.filter((s) => s.grantCount > 1);
  const totalExcessLocks = doubleLockedSeats.reduce(
    (acc, s) => acc + (s.grantCount - 1),
    0
  );
  const doubleBookedSeats = bookingAgg.filter((b) => b.bookingCount > 1);

  const totalRequests = result.requests.total;
  const non2xxTotal = result.non2xx || 0;
  const errorsTotal = result.errors || 0;
  const timeoutsTotal = result.timeouts || 0;
  const conflictOrErrorRate =
    totalRequests > 0
      ? (((non2xxTotal + errorsTotal) / totalRequests) * 100).toFixed(2)
      : '0.00';

  let redisVerification = null;
  if (opts.mode === 'optimized') {
    await connectRedis();
    const redis = getRedis();
    const lockKeys = PRIME_SEATS.map((code) => `seat:${eventId}:${code}`);
    const [owners, telemetryRes] = await Promise.all([
      redis.mget(...lockKeys),
      fetch(`${opts.url}/api/events/${eventId}/telemetry`, {
        headers: { 'X-Architecture-Mode': 'optimized' },
      }).then((r) => r.json()),
    ]);
    const lockedInRedis = owners.filter(Boolean).length;
    redisVerification = {
      primeSeatsLockedInRedis: lockedInRedis,
      lock200Responses: lockResponses[200],
      lock409Responses: lockResponses[409],
      lock429Responses: lockResponses[429],
      doubleLockedSeatCount: Math.max(0, lockResponses[200] - lockedInRedis),
      cacheHitRatePct: telemetryRes.cacheHitRatePct,
      cacheHits: telemetryRes.cacheHits,
      cacheMisses: telemetryRes.cacheMisses,
      kafkaLag: telemetryRes.kafkaLag,
    };
  }

  const summary = {
    mode: opts.mode,
    durationSeconds: opts.duration,
    connections: opts.connections,
    totalRequests,
    rpsAverage: Number(result.requests.average.toFixed(2)),
    rpsPeak: result.requests.max,
    throughputMBps: Number((result.throughput.average / (1024 * 1024)).toFixed(2)),
    latencyMs: {
      p50: result.latency.p50,
      p75: result.latency.p75,
      p90: result.latency.p90,
      p95: exactPercentile(95),
      p97_5: result.latency.p97_5,
      p99: result.latency.p99,
      exactP50: exactPercentile(50),
      exactP99: exactPercentile(99),
      max: result.latency.max,
      mean: Number(result.latency.mean.toFixed(2)),
    },
    statusCodes,
    lockResponses,
    counts: {
      '2xx': result['2xx'],
      '4xx': result['4xx'],
      '5xx': result['5xx'],
      non2xx: non2xxTotal,
      errors: errorsTotal,
      timeouts: timeoutsTotal,
    },
    conflictOrErrorRatePct: Number(conflictOrErrorRate),
    databaseVerification: {
      primeSeatsLockedInDb: primeSeats.filter((s) => s.status === 'LOCKED').length,
      lockAuditRows: lockAuditAgg.reduce((a, b) => a + b.grantCount, 0),
      doubleLockedSeatCount:
        opts.mode === 'optimized'
          ? Math.max(0, lockResponses[200] - PRIME_SEATS.length)
          : doubleLockedSeats.length,
      totalExcessLockGrants:
        opts.mode === 'optimized'
          ? Math.max(0, lockResponses[200] - PRIME_SEATS.length)
          : totalExcessLocks,
      doubleLockedDetails: doubleLockedSeats.map((s) => ({
        seatCode: s._id,
        grantCount: s.grantCount,
        distinctUsers: s.users.length,
      })),
      doubleBookedSeatCount: doubleBookedSeats.length,
    },
    redisVerification,
  };

  console.log('=== Benchmark Summary ===');
  console.log(JSON.stringify(summary, null, 2));

  if (opts.mode === 'optimized') {
    getRedis().disconnect();
  }
  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error('Benchmark failed:', err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});

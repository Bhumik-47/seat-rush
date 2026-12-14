import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectDB } from './config/db.js';
import { connectRedis, isRedisReady } from './config/redis.js';
import { ensureKafkaTopics, getProducer } from './config/kafka.js';
import { ensureSeeded } from './seed.js';
import eventRoutes from './routes/eventRoutes.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  const mode =
    String(req.headers['x-architecture-mode'] || 'optimized').toLowerCase() ===
    'baseline'
      ? 'baseline'
      : 'optimized';
  res.json({
    status: 'ok',
    mode,
    redisReady: isRedisReady(),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/events', eventRoutes);

app.use((err, req, res, _next) => {
  console.error('[Server Error]', err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

async function start() {
  await connectDB();
  const seeded = await ensureSeeded();
  console.log(`MongoDB connected. Active event: ${seeded.title} (${seeded._id})`);

  try {
    await connectRedis();
    console.log('Redis connected (atomic locks, seatmap cache, sliding-window rate limiter).');
  } catch (err) {
    console.warn('Redis unavailable at startup (optimized mode degraded):', err.message);
  }

  try {
    await ensureKafkaTopics();
    await getProducer();
    console.log('Apache Kafka KRaft producer ready (ticket-bookings, ticket-issued, bookings-dlq).');
  } catch (err) {
    console.warn('Kafka unavailable at startup (async confirm degraded):', err.message);
  }

  app.listen(PORT, () => {
    console.log(`SeatRush API listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start SeatRush server:', err);
  process.exit(1);
});

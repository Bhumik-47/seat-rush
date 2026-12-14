import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectDB } from './config/db.js';
import { connectRedis, isRedisReady } from './config/redis.js';
import { ensureKafkaTopics, getProducer } from './config/kafka.js';
import { ensureSeeded } from './seed.js';
import { requireAuth } from './middleware/auth.js';
import { getMyBookings } from './controllers/eventController.js';
import eventRoutes from './routes/eventRoutes.js';
import authRoutes from './routes/authRoutes.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    redisReady: isRedisReady(),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/events', eventRoutes);
app.get('/api/bookings/mine', requireAuth, getMyBookings);

app.use((err, req, res, _next) => {
  console.error('[Server Error]', err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

async function start() {
  await connectDB();
  const seeded = await ensureSeeded();
  console.log(`MongoDB connected. Primary event: ${seeded.title} (${seeded._id})`);

  try {
    await connectRedis();
    console.log('Redis connected.');
  } catch (err) {
    console.warn('Redis unavailable at startup:', err.message);
  }

  try {
    await ensureKafkaTopics();
    await getProducer();
    console.log('Kafka producer ready.');
  } catch (err) {
    console.warn('Kafka unavailable at startup:', err.message);
  }

  app.listen(PORT, () => {
    console.log(`SeatRush API listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start SeatRush server:', err);
  process.exit(1);
});

import Redis from 'ioredis';

let redisClient = null;
let redisReady = false;

export function getRedis() {
  if (!redisClient) {
    const url = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
    redisClient = new Redis(url, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: true,
      retryStrategy: (times) => Math.min(times * 200, 2000),
    });

    redisClient.on('ready', () => {
      redisReady = true;
    });
    redisClient.on('close', () => {
      redisReady = false;
    });
    redisClient.on('error', (err) => {
      redisReady = false;
      if (process.env.NODE_ENV !== 'test') {
        console.warn('[Redis]', err.message);
      }
    });
  }
  return redisClient;
}

export async function connectRedis() {
  const client = getRedis();
  if (client.status === 'wait') {
    await client.connect();
  }
  await client.ping();
  redisReady = true;
  return client;
}

export function isRedisReady() {
  return redisReady;
}

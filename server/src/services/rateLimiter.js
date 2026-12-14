import { getRedis } from '../config/redis.js';

const WINDOW_SEC = 10;
const DEFAULT_LIMIT = 100;

/**
 * Sliding-window counter using Redis INCR + EXPIRE across adjacent 10s buckets.
 * Blocks scalper bots bursting > limit requests per window for a single userId.
 */
export async function checkRateLimit(userId, limit = DEFAULT_LIMIT) {
  const redis = getRedis();
  const nowSec = Math.floor(Date.now() / 1000);
  const currentBucket = Math.floor(nowSec / WINDOW_SEC);
  const prevBucket = currentBucket - 1;
  const elapsedInWindow = nowSec % WINDOW_SEC;
  const prevWeight = (WINDOW_SEC - elapsedInWindow) / WINDOW_SEC;

  const currKey = `rl:${userId}:${currentBucket}`;
  const prevKey = `rl:${userId}:${prevBucket}`;

  const results = await redis
    .multi()
    .incr(currKey)
    .expire(currKey, WINDOW_SEC * 2)
    .get(prevKey)
    .exec();

  const currCount = Number(results[0][1] || 0);
  const prevCount = Number(results[2][1] || 0);
  const slidingCount = currCount + Math.floor(prevCount * prevWeight);

  return {
    allowed: slidingCount <= limit,
    currentCount: slidingCount,
    limit,
    retryAfterSec: Math.max(1, WINDOW_SEC - elapsedInWindow),
  };
}

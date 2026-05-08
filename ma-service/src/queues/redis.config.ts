import { Redis } from 'ioredis';

export const redisConnection = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

export async function checkRedisHealth(): Promise<boolean> {
  try {
    const reply = await redisConnection.ping();
    return reply === 'PONG';
  } catch {
    return false;
  }
}

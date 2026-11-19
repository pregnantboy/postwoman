import type { Redis } from 'ioredis';
import { AppError } from '../errors.js';

// Fixed-window counter. INCR and the TTL are set in one script, so no key ever lives without a
// TTL (Redis runs noeviction, infra.md §1).
const HIT = `
local n = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); ttl = tonumber(ARGV[1]) end
return {n, ttl}`;

/** `limiter` (ip | email | global) is the metric dimension for the infra §7 alarms; not sent to the client. */
export function rateLimited(retryAfterMs: number, limiter: string): AppError & { limiter: string } {
  const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
  return Object.assign(new AppError(429, 'rate_limited', 'Too many requests', undefined, { retryAfterSeconds }), { limiter });
}
// Never the IP or the email hash itself.
const limiterOf = (key: string) => (key.includes(':ip:') ? 'ip' : key.includes(':email:') ? 'email' : 'global');

/** Counts one request in a fixed window; returns the count so far and the ms left in the window. */
export const count = async (redis: Redis, key: string, windowMs: number) => (await redis.eval(HIT, 1, key, windowMs)) as [number, number];

/** Counts one request; throws 429 once the window holds more than `limit`. */
export async function hit(redis: Redis, key: string, limit: number, windowMs: number): Promise<void> {
  const [n, ttl] = await count(redis, key, windowMs);
  if (n > limit) throw rateLimited(ttl, limiterOf(key));
}

/** Throws 429 if the window already holds `limit` (checked before counting a failure). */
export async function check(redis: Redis, key: string, limit: number): Promise<void> {
  const [n, ttl] = await Promise.all([redis.get(key), redis.pttl(key)]);
  if (Number(n) >= limit) throw rateLimited(ttl, limiterOf(key));
}

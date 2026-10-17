import type { Redis } from 'ioredis';
import { AppError } from '../errors.js';

// Fixed-window counter. INCR and the TTL are set in one script, so no key ever lives without a
// TTL (Redis runs noeviction, infra.md §1).
const HIT = `
local n = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); ttl = tonumber(ARGV[1]) end
return {n, ttl}`;

/** `limiter` names the key's bucket for logs (infra §7 alarms); it is not sent to the client. */
export function rateLimited(retryAfterMs: number, limiter: string): AppError & { limiter: string } {
  const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
  return Object.assign(new AppError(429, 'rate_limited', 'Too many requests', undefined, { retryAfterSeconds }), { limiter });
}
// rl:otp:send:ip:1.2.3.4 -> otp:send:ip; never the IP or email hash.
const limiterOf = (key: string) => key.split(':').slice(1, 4).join(':');

/** Counts one request; throws 429 once the window holds more than `limit`. */
export async function hit(redis: Redis, key: string, limit: number, windowMs: number): Promise<void> {
  const [n, ttl] = (await redis.eval(HIT, 1, key, windowMs)) as [number, number];
  if (n > limit) throw rateLimited(ttl, limiterOf(key));
}

/** Throws 429 if the window already holds `limit` (checked before counting a failure). */
export async function check(redis: Redis, key: string, limit: number): Promise<void> {
  const [n, ttl] = await Promise.all([redis.get(key), redis.pttl(key)]);
  if (Number(n) >= limit) throw rateLimited(ttl, limiterOf(key));
}

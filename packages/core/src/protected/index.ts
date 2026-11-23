import { createHash, timingSafeEqual } from 'node:crypto';
import type { Redis } from 'ioredis';
import { sql } from 'drizzle-orm';
import { ALG, fromB64url, type KdfParams } from '@postwoman/crypto-protected';
import type { DbWriter } from '../db/index.js';
import { AppError } from '../errors.js';
import { check, count } from '../identity/index.js';

// The citizen unlock (S-044, D-023, D-164; SA-66 §6). The server holds a verifier and a payload it can't read; an unlock
// proves the password with K_auth (which can't decrypt) and gets the payload back. Legacy had no limit on
// /protect/:id (legacy/backend/src/core/routes/protected.routes.ts, protected.service.ts).

export const TRIES = 5;
export const LOCK_MS = 15 * 60_000;
export const IP_FAILURES = 300;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KEY = /^[A-Za-z0-9_-]{43}$/; // 32 bytes, base64url

// Spends a try before the compare, so 100 parallel guesses still get 5 compares (arch §5.1). A live lock answers -1
// and its ms left; otherwise the try count, the first try starting a 15-minute window. One script, so no key lives
// without a TTL (noeviction).
const SPEND = `
local left = redis.call('PTTL', KEYS[2])
if left > 0 then return {-1, left} end
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
if n > tonumber(ARGV[2]) then
  redis.call('SET', KEYS[2], '1', 'PX', ARGV[1])
  redis.call('DEL', KEYS[1])
  return {-1, tonumber(ARGV[1])}
end
return {n, 0}`;
// The last allowed try was wrong: lock now, so the next one is refused even if right.
const LOCK = `redis.call('SET', KEYS[2], '1', 'PX', ARGV[1]); redis.call('DEL', KEYS[1]); return 1`;

// Never the id itself in Redis (SA-66 §6.1: no id in any log or key someone might dump).
const keysOf = (id: string) => {
  const h = createHash('sha256').update(id).digest('hex');
  return [`rl:unlock:msg:${h}`, `rl:unlock:lock:${h}`] as const;
};
const ipKey = (ip: string) => `rl:unlock:fail:ip:${ip}`;

const notFound = () => new AppError(404, 'not_found', "This link doesn't work");
const locked = (ms: number) =>
  new AppError(429, 'locked', 'Too many wrong tries', undefined, { retryAt: Date.now() + ms, retryAfterSeconds: Math.ceil(ms / 1000) });

export type UnlockResult = 'ok' | 'wrong' | 'locked' | 'rate_limited' | 'not_found';
interface Deps {
  db: DbWriter;
  redis: Redis;
}

/** Refuses an IP over its failures (429 rate_limited), before any work. */
const ipWithin = (redis: Redis, ip: string) => check(redis, ipKey(ip), IP_FAILURES);
/** Counts a failure against the IP (fixed 15-minute window); successes never do, so a shared NAT isn't blocked. */
const ipFailed = (redis: Redis, ip: string) => count(redis, ipKey(ip), LOCK_MS);

async function find(db: DbWriter, id: string) {
  if (!ID.test(id)) return null;
  const { rows } = await db.execute(sql`SELECT payload, password_hash, kdf_params FROM protected_messages WHERE id = ${id}`);
  const row = rows[0] as { payload: string; password_hash: string; kdf_params: KdfParams } | undefined;
  return row && { payload: row.payload, passwordHash: row.password_hash, kdfParams: row.kdf_params };
}

/** POST /api/protected/kdf: what the page derives the key with. A malformed or unknown id is 404 and a failure for the IP. */
export async function kdf({ db, redis }: Deps, input: { id: string; ip: string }): Promise<KdfParams> {
  await ipWithin(redis, input.ip);
  const row = await find(db, input.id);
  if (!row) {
    await ipFailed(redis, input.ip);
    throw notFound();
  }
  const { iterations, salt } = row.kdfParams;
  return { alg: ALG, iterations, salt };
}

/**
 * POST /api/protected/unlock: the payload for the right key. 403 wrong_password with triesLeft; 429 locked with retryAt
 * (the 5th wrong try locks for 15 minutes, D-023; a right key then is refused too); 429 rate_limited for the IP; 404.
 * `onResult` is for the metric, never with the id.
 */
export async function unlock({ db, redis }: Deps, input: { id: string; key: string; ip: string }, onResult?: (r: UnlockResult) => void): Promise<{ payload: string }> {
  const done = (r: UnlockResult) => onResult?.(r);
  try {
    await ipWithin(redis, input.ip);
  } catch (err) {
    done('rate_limited');
    throw err;
  }
  const row = await find(db, input.id);
  if (!row) {
    await ipFailed(redis, input.ip);
    done('not_found');
    throw notFound();
  }
  const [tries, lock] = keysOf(input.id);
  const [n, left] = (await redis.eval(SPEND, 2, tries, lock, LOCK_MS, TRIES)) as [number, number];
  if (n === -1) {
    done('locked');
    throw locked(left);
  }
  // A malformed key is a wrong try like any other (it spent one above).
  const stored = Buffer.from(fromB64url(row.passwordHash));
  if (KEY.test(input.key) && stored.length === 32 && timingSafeEqual(createHash('sha256').update(fromB64url(input.key)).digest(), stored)) {
    await redis.del(tries);
    done('ok');
    return { payload: row.payload };
  }
  await ipFailed(redis, input.ip);
  if (n >= TRIES) {
    await redis.eval(LOCK, 2, tries, lock, LOCK_MS);
    done('locked');
    throw locked(LOCK_MS);
  }
  done('wrong');
  throw new AppError(403, 'wrong_password', "That password didn't work", undefined, { triesLeft: TRIES - n });
}

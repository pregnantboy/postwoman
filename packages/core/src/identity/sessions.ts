import { createHash, randomBytes } from 'node:crypto';
import type { Redis } from 'ioredis';

// D-034, arch §5.1: 30 minutes idle, 12 hours absolute. Redis holds sha256(id), so a dump has no
// live tokens. No per-user index: there is no "sign out everywhere" (D-076).
export const IDLE_MS = 30 * 60_000;
export const ABSOLUTE_MS = 12 * 60 * 60_000;

export interface Session {
  userId: number;
  createdAt: number;
  idleExpiresAt: number;
  absoluteExpiresAt: number;
}

const hashId = (id: string) => createHash('sha256').update(id).digest('hex');
const sessKey = (hash: string) => `sess:${hash}`;

function times(createdAt: number, lastSeen: number) {
  const absoluteExpiresAt = createdAt + ABSOLUTE_MS;
  return { idleExpiresAt: Math.min(lastSeen + IDLE_MS, absoluteExpiresAt), absoluteExpiresAt };
}

/** New random id (256 bits). The caller deletes any session the browser had before (fixation). */
export async function createSession(redis: Redis, userId: number): Promise<{ id: string; session: Session }> {
  const id = randomBytes(32).toString('base64url');
  const hash = hashId(id);
  const now = Date.now();
  const session = { userId, createdAt: now, ...times(now, now) };
  await redis.multi().hset(sessKey(hash), { u: userId, c: now, s: now }).pexpire(sessKey(hash), IDLE_MS).exec();
  return { id, session };
}

/** Reads a session; `touch` slides the idle timeout (not for polling, D-054 (3)). */
export async function getSession(redis: Redis, id: string, { touch }: { touch: boolean }): Promise<Session | null> {
  const key = sessKey(hashId(id));
  const raw = await redis.hgetall(key);
  if (!raw.u) return null;
  const now = Date.now();
  const createdAt = Number(raw.c);
  const lastSeen = touch ? now : Number(raw.s);
  const t = times(createdAt, lastSeen);
  if (now >= t.idleExpiresAt) {
    await redis.del(key);
    return null;
  }
  if (touch) await redis.multi().hset(key, 's', now).pexpire(key, t.idleExpiresAt - now).exec();
  return { userId: Number(raw.u), createdAt, ...t };
}

export async function deleteSession(redis: Redis, id: string): Promise<void> {
  await redis.del(sessKey(hashId(id)));
}

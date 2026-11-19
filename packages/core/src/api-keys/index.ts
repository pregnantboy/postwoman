// Public interface of the api-keys module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import * as admin from '../admin/index.js';
import { type DbWriter, withTx } from '../db/index.js';
import { count, type User } from '../identity/index.js';

// API keys (S-080, SA-61 §3, D-155 (4)). Legacy: legacy/backend/src/core/routes/api-key.routes.ts,
// core/services/api-key.service.ts, credential.service.ts. Legacy keys don't carry over (D-045): the new key is
// `pw_<16 hex client id>_<64 hex secret>`, still three `_` parts like legacy's `<name>_v1_<base64>`. Only the
// secret's SHA-256 is stored: a 256-bit random secret can't be brute-forced from it, so no pepper (SA-61 §3.1).
// The key is returned once, by create, and never logged or audited (L19).

export const KEY_PATTERN = /^pw_([0-9a-f]{16})_([0-9a-f]{64})$/;
const VALID_FOR = "interval '6 months'"; // legacy api-key.service.ts:41-48
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
// drizzle's sql`` spreads a JS array into a list of params, so pass it as one jsonb param.
const textArray = (list: string[]) => sql`ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(list)}::jsonb))`;

export interface ApiKeyRow {
  id: number;
  label: string;
  lastFive: string;
  createdAt: Date;
  validUntil: Date;
  lastUsedAt: Date | null;
  notificationContacts: string[];
}

const COLUMNS = sql`id::int AS "id", label, last_five AS "lastFive", created_at AS "createdAt", valid_until AS "validUntil",
  last_used_at AS "lastUsedAt", notification_contacts AS "notificationContacts"`;

/** The officer's keys that aren't deleted, newest first; expired ones stay listed with their badge (legacy :51-58). */
export async function list(db: DbWriter, userId: number): Promise<ApiKeyRow[]> {
  const { rows } = await db.execute(sql`
    SELECT ${COLUMNS} FROM api_keys WHERE user_id = ${userId} AND deleted_at IS NULL ORDER BY created_at DESC, id DESC`);
  return rows as unknown as ApiKeyRow[];
}

/** A new key for the officer, valid 6 months. The plain key is in the result only. */
export function create(
  db: DbWriter,
  { userId, label, contacts, ip }: { userId: number; label: string; contacts: string[]; ip: string | null },
): Promise<ApiKeyRow & { key: string }> {
  const clientId = randomBytes(8).toString('hex');
  const secret = randomBytes(32).toString('hex');
  const key = `pw_${clientId}_${secret}`;
  return withTx(db, async (tx) => {
    const { rows } = await tx.execute(sql`
      INSERT INTO api_keys (user_id, label, client_id, secret_hash, last_five, valid_until, notification_contacts)
      VALUES (${userId}, ${label}, ${clientId}, ${sha256(secret)}, ${key.slice(-5)}, now() + ${sql.raw(VALID_FOR)}, ${textArray(contacts)})
      RETURNING ${COLUMNS}`);
    const row = rows[0] as unknown as ApiKeyRow;
    await admin.audit(tx, {
      action: 'api_key.created', actorUserId: userId, actorIp: ip, resourceType: 'api_key', resourceId: row.id,
      details: { keyId: row.id, label, contacts: contacts.length },
    });
    return { ...row, key };
  });
}

/** Replaces the contacts of the officer's key (the owner policy has checked it); null if it's gone meanwhile. */
export function setContacts(
  db: DbWriter,
  { userId, keyId, contacts, ip }: { userId: number; keyId: number; contacts: string[]; ip: string | null },
): Promise<ApiKeyRow | null> {
  return withTx(db, async (tx) => {
    const { rows } = await tx.execute(sql`
      UPDATE api_keys SET notification_contacts = ${textArray(contacts)}
      WHERE id = ${keyId} AND user_id = ${userId} AND deleted_at IS NULL RETURNING ${COLUMNS}`);
    const row = rows[0] as unknown as ApiKeyRow | undefined;
    if (row) {
      await admin.audit(tx, {
        action: 'api_key.contacts_changed', actorUserId: userId, actorIp: ip, resourceType: 'api_key', resourceId: keyId,
        details: { keyId, contacts: contacts.length },
      });
    }
    return row ?? null;
  });
}

/** Soft delete, so audit rows and transactional_emails.api_key_id keep their meaning; fails on the next request. */
export function remove(db: DbWriter, { userId, keyId, ip }: { userId: number; keyId: number; ip: string | null }): Promise<boolean> {
  return withTx(db, async (tx) => {
    const { rows } = await tx.execute(sql`
      UPDATE api_keys SET deleted_at = now() WHERE id = ${keyId} AND user_id = ${userId} AND deleted_at IS NULL RETURNING id`);
    if (!rows.length) return false;
    await admin.audit(tx, { action: 'api_key.deleted', actorUserId: userId, actorIp: ip, resourceType: 'api_key', resourceId: keyId, details: { keyId } });
    return true;
  });
}

export type AuthResult = 'ok' | 'malformed' | 'unknown' | 'bad_secret' | 'deleted' | 'expired' | 'disabled';

/**
 * Checks `Authorization: Bearer <key>` (SA-61 §3.1). A malformed header costs no database read; otherwise one
 * read on the writer, so a delete, expiry or disabled officer fails on the very next request (L20). Every
 * failure is the same 401 to the caller; `result` says which, for logs and the api_key_auth metric.
 */
export async function authenticate(
  db: DbWriter,
  header: string | undefined,
): Promise<{ result: 'ok'; keyId: number; user: User } | { result: Exclude<AuthResult, 'ok'>; keyId?: number }> {
  const match = /^Bearer (\S+)$/.exec(header ?? '');
  const parts = match && KEY_PATTERN.exec(match[1]!);
  if (!parts) return { result: 'malformed' };
  const [, clientId, secret] = parts as unknown as [string, string, string];
  const { rows } = await db.execute(sql`
    SELECT k.id::int AS "keyId", k.secret_hash AS "secretHash", k.deleted_at IS NOT NULL AS "deleted",
      k.valid_until <= now() AS "expired", u.id::int AS "userId", u.email, u.disabled_at IS NOT NULL AS "disabled"
    FROM api_keys k JOIN users u ON u.id = k.user_id WHERE k.client_id = ${clientId}`);
  const row = rows[0] as
    | { keyId: number; secretHash: string; deleted: boolean; expired: boolean; userId: number; email: string; disabled: boolean }
    | undefined;
  if (!row) return { result: 'unknown' };
  const { keyId } = row;
  if (!timingSafeEqual(Buffer.from(sha256(secret), 'hex'), Buffer.from(row.secretHash, 'hex'))) return { result: 'bad_secret', keyId };
  if (row.deleted) return { result: 'deleted', keyId };
  if (row.expired) return { result: 'expired', keyId };
  if (row.disabled) return { result: 'disabled', keyId };
  return { result: 'ok', keyId, user: { id: row.userId, email: row.email } };
}

// Failed well-formed keys, per IP and client id (SA-61 §3.1, IE-56): one system retrying an expired key behind a
// shared government egress IP can't lock out the other keys on that IP. Malformed keys cost no read and aren't counted.
const BAD_LIMIT = 30;
const badKey = (ip: string, clientId: string) => `rl:apikey:bad:${ip}:${clientId}`;
/** The client id of a well-formed bearer key, or null. */
export const clientIdOf = (header: string | undefined) => KEY_PATTERN.exec(/^Bearer (\S+)$/.exec(header ?? '')?.[1] ?? '')?.[1] ?? null;
/** Counts one failed key for this IP and client id (15 min window). */
export const countBadKey = (redis: Redis, ip: string, clientId: string) => count(redis, badKey(ip, clientId), 15 * 60_000);
/** True once this IP and client id have failed 30 times in the window: the caller answers 401 without a read. */
export const overBadKeyLimit = async (redis: Redis, ip: string, clientId: string) => Number(await redis.get(badKey(ip, clientId))) >= BAD_LIMIT;

/**
 * After a good key: `last_used_at` at most once a minute, outside any transaction; and the first use from
 * an IP each SGT day writes `api_key.first_use_new_ip`, where a leaked-key investigation starts (arch §8.3).
 */
export async function recordUse(db: DbWriter, redis: Redis, { keyId, userId, ip }: { keyId: number; userId: number; ip: string }): Promise<void> {
  await db.execute(sql`
    UPDATE api_keys SET last_used_at = now() WHERE id = ${keyId} AND (last_used_at IS NULL OR last_used_at < now() - interval '1 minute')`);
  const day = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10); // SGT, UTC+8 all year
  const first = await redis.set(`apikey:ip:${keyId}:${sha256(ip)}:${day}`, '1', 'EX', 172_800, 'NX');
  if (first) {
    await withTx(db, (tx) =>
      admin.audit(tx, { action: 'api_key.first_use_new_ip', actorUserId: userId, actorApiKeyId: keyId, actorIp: ip, resourceType: 'api_key', resourceId: keyId, details: { keyId } }),
    );
  }
}

// Public interface of the transactional module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { createHash } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import { emailTemplateClient } from '@postwoman/templating';
import type { Redis } from 'ioredis';
import { allows, type Allowlist } from '../allowlist.js';
import { type DbWriter, withTx } from '../db/index.js';
import { classifySendError } from '../delivery/index.js';
import { count } from '../identity/index.js';
import { AppError } from '../errors.js';
import type { Mailer } from '../providers/index.js';
import * as recipients from '../recipients/index.js';

// The transactional email API (S-082, SA-61 §4, D-155 (4)). Legacy: legacy/backend/src/email/routes/
// email-transactional.routes.ts, middlewares/email-transactional.middleware.ts, services/email-transactional.service.ts.
// Same order as legacy so the stored row matches its tests: the row is saved UNSENT first, and a failure after
// that writes `error_code` on it. Synchronous: 201 only after SES took it. Nothing here logs an address, subject or body.

export const STATUSES = ['UNSENT', 'ACCEPTED', 'SENT', 'BOUNCED', 'DELIVERED', 'OPENED', 'COMPLAINT'] as const;
export const CLASSIFICATIONS = ['URGENT', 'FOR_ACTION', 'FOR_INFO'] as const;
/** The default `from`; donotreply@ was legacy's old default and is still accepted (legacy core/utils/from-address.ts). */
export const DEFAULT_FROM = 'Postman <info@mail.postman.gov.sg>';
const SENDER_ADDRESSES = ['info@mail.postman.gov.sg', 'donotreply@mail.postman.gov.sg'];

/** A validated send request (the api parses it with legacy's rules). */
export interface SendRequest {
  recipient: string;
  subject: string;
  body: string;
  /** `Name <address>` or a bare address, address lower-cased (legacy formatFromAddress). */
  from: string;
  replyTo: string | null;
  classification: (typeof CLASSIFICATIONS)[number] | null;
  tag: string | null;
  cc: string[];
  bcc: string[];
  disableTracking: boolean;
}

interface Failure {
  status: number;
  code: string;
  message: string;
  /** What the row's error_code says (legacy's codes, so the tests' stored rows match). */
  errorCode: string;
  retryAfterSeconds?: number;
}
// legacy/backend/src/email/middlewares/email.middleware.ts:32-33
const INVALID_FROM =
  "Invalid 'from' email address, which must be either the default info@mail.postman.gov.sg or the user's email (which requires setup with Postman team). Contact us to learn more.";
// legacy core/errors/transactional.errors.ts
const EMPTY = 'Email subject and/or body empty after removing invalid HTML tags';
const NOT_ALLOWLISTED = "This environment can't send to this address. Use an address on its allowlist."; // D-101; Postwoman only
const FAILURES = {
  from: { status: 400, code: 'invalid_from_address', message: INVALID_FROM, errorCode: `Error 400: ${INVALID_FROM}` },
  // legacy email-transactional.middleware.ts:259-271, email-transactional.service.ts:32-34
  blacklisted: { status: 400, code: 'invalid_template', message: 'Recipient email is blacklisted', errorCode: 'Error 400: Blacklisted recipient' },
  empty: { status: 400, code: 'invalid_template', message: EMPTY, errorCode: `Error 400: ${EMPTY}` },
  allowlist: { status: 400, code: 'invalid_recipient', message: NOT_ALLOWLISTED, errorCode: `Error 400: ${NOT_ALLOWLISTED}` },
  // SES definitely didn't take it: safe to retry, and an Idempotency-Key replay sends it again (§4.5).
  notSent: { status: 503, code: 'service_unavailable', message: 'Email sending is busy. Try again in a moment.', errorCode: 'Error 503: Not sent', retryAfterSeconds: 1 },
} satisfies Record<string, Failure>;
const UNCONFIRMED = 'Error 500: Unconfirmed';
const BLACKLISTED_CODE = FAILURES.blacklisted.errorCode;

export interface Row {
  id: string;
  from: string | null;
  recipient: string;
  params: Record<string, unknown>;
  attachmentsMetadata: unknown[] | null;
  status: string;
  errorCode: string | null;
  errorSubType: string | null;
  acceptedAt: Date | null;
  sentAt: Date | null;
  deliveredAt: Date | null;
  openedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  classification: string | null;
  tag: string | null;
  cc: string[];
  bcc: string[];
}
const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

/** legacy convertMessageModelToResponse: `id` a string (legacy's bigint), timestamps ISO or null. */
export function toResponse(r: Row, excludeParams = false) {
  return {
    id: String(r.id),
    from: r.from,
    recipient: r.recipient,
    ...(!excludeParams && { params: r.params }),
    attachments_metadata: r.attachmentsMetadata,
    status: r.status,
    error_code: r.errorCode,
    error_sub_type: r.errorSubType,
    accepted_at: iso(r.acceptedAt),
    sent_at: iso(r.sentAt),
    delivered_at: iso(r.deliveredAt),
    opened_at: iso(r.openedAt),
    created_at: iso(r.createdAt)!,
    updated_at: iso(r.updatedAt)!,
    classification: r.classification,
    tag: r.tag,
    cc: r.cc,
    bcc: r.bcc,
  };
}
export type EmailResponse = ReturnType<typeof toResponse>;

// cc/bcc not refused by the blacklist (legacy returns only those).
const SELECT = sql`
  SELECT e.id::text AS "id", e."from", e.recipient, e.params, e.attachments_metadata AS "attachmentsMetadata", e.status,
    e.error_code AS "errorCode", e.error_sub_type AS "errorSubType", e.accepted_at AS "acceptedAt", e.sent_at AS "sentAt",
    e.delivered_at AS "deliveredAt", e.opened_at AS "openedAt", e.created_at AS "createdAt", e.updated_at AS "updatedAt",
    e.classification, e.tag, e.request_hash AS "requestHash",
    coalesce((SELECT array_agg(r.email ORDER BY r.email) FROM transactional_email_recipients r WHERE r.email_id = e.id AND r.kind = 'cc' AND r.error_code IS NULL), '{}') AS "cc",
    coalesce((SELECT array_agg(r.email ORDER BY r.email) FROM transactional_email_recipients r WHERE r.email_id = e.id AND r.kind = 'bcc' AND r.error_code IS NULL), '{}') AS "bcc"
  FROM transactional_emails e`;
async function one(db: DbWriter, where: SQL): Promise<(Row & { requestHash: string | null }) | undefined> {
  const { rows } = await db.execute(sql`${SELECT} WHERE ${where}`);
  return rows[0] as (Row & { requestHash: string | null }) | undefined;
}

/** Writes the row's error_code, unless a late SES answer already settled it (§4.7). */
const mark = (db: DbWriter, id: string, errorCode: string) =>
  db.execute(sql`
    UPDATE transactional_emails SET error_code = ${errorCode}, updated_at = now()
    WHERE id = ${id} AND status = 'UNSENT' AND (error_code IS NULL OR error_code = ${UNCONFIRMED})`);
/** Ends the request with `f`, its code written on the row. */
async function fail(db: DbWriter, id: string, f: Failure): Promise<never> {
  await mark(db, id, f.errorCode);
  throw toError(f);
}
const toError = (f: Failure) => new AppError(f.status, f.code, f.message, undefined, f.retryAfterSeconds ? { retryAfterSeconds: f.retryAfterSeconds } : undefined);
/** A 500 like legacy's (the api adds the tracking id); the row keeps what happened. */
const serverError = () => new Error('transactional send failed');

export interface SendDeps {
  db: DbWriter;
  mailer: Mailer;
  allowlist: Allowlist | null;
}

/**
 * Steps 4-11 of SA-61 §4.2, after auth, the rate limit and validation. With an Idempotency-Key, one key never
 * gives two accepted SES calls (L24): the row insert is the claim, and a replay reads that row (§4.5).
 */
export async function send(
  deps: SendDeps,
  { userId, userEmail, apiKeyId, idempotencyKey, request }: { userId: number; userEmail: string; apiKeyId: number; idempotencyKey: string | null; request: SendRequest },
): Promise<EmailResponse> {
  const { db } = deps;
  const requestHash = createHash('sha256').update(JSON.stringify(request)).digest('hex');
  // Stored as given, before sanitising, as legacy (saveMessage).
  const params = { subject: request.subject, body: request.body, from: request.from, reply_to: request.replyTo ?? undefined };
  const id = await withTx(db, async (tx) => {
    const { rows } = await tx.execute(sql`
      INSERT INTO transactional_emails (user_id, "from", recipient, params, status, classification, tag, api_key_id, idempotency_key, request_hash)
      VALUES (${userId}, ${request.from}, ${request.recipient}, ${JSON.stringify(params)}::jsonb, 'UNSENT', ${request.classification}, ${request.tag},
        ${apiKeyId}, ${idempotencyKey}, ${requestHash})
      ON CONFLICT (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
      RETURNING id::text AS id`);
    const inserted = (rows[0] as { id: string } | undefined)?.id;
    if (inserted) {
      const cc = [...request.cc.map((email) => ({ email, kind: 'cc' })), ...request.bcc.map((email) => ({ email, kind: 'bcc' }))];
      if (cc.length) {
        await tx.execute(sql`
          INSERT INTO transactional_email_recipients (email_id, email, kind)
          SELECT ${inserted}, x->>'email', x->>'kind' FROM jsonb_array_elements(${JSON.stringify(cc)}::jsonb) x`);
      }
    }
    return inserted;
  });
  if (id) return deliver(deps, id, userEmail, request);
  return replay(deps, { userId, userEmail, idempotencyKey: idempotencyKey!, requestHash, request });
}

async function replay(
  deps: SendDeps,
  { userId, userEmail, idempotencyKey, requestHash, request }: { userId: number; userEmail: string; idempotencyKey: string; requestHash: string; request: SendRequest },
): Promise<EmailResponse> {
  const { db } = deps;
  const row = (await one(db, sql`e.user_id = ${userId} AND e.idempotency_key = ${idempotencyKey}`))!;
  if (row.requestHash !== requestHash) {
    throw new AppError(409, 'idempotency_key_reused', 'This Idempotency-Key was already used with a different request.');
  }
  if (row.status !== 'UNSENT') return toResponse(row);
  const inProgress = () =>
    new AppError(409, 'idempotency_in_progress', 'A request with this Idempotency-Key is still being sent. Try again in a moment.', undefined, { retryAfterSeconds: 1 });
  if (row.errorCode === null) {
    // Another request is sending it. After 60 s the api that held it is gone (L26a): it reads as Unconfirmed.
    const { rows } = await db.execute(sql`
      UPDATE transactional_emails SET error_code = ${UNCONFIRMED}, updated_at = now()
      WHERE id = ${row.id} AND status = 'UNSENT' AND error_code IS NULL AND updated_at < now() - interval '60 seconds' RETURNING id`);
    if (!rows.length) throw inProgress();
    throw serverError();
  }
  if (row.errorCode === FAILURES.notSent.errorCode) {
    // Claimed in one statement, so two concurrent replays can't both send.
    const { rows } = await db.execute(sql`
      UPDATE transactional_emails SET error_code = NULL, updated_at = now() WHERE id = ${row.id} AND error_code = ${FAILURES.notSent.errorCode} RETURNING id`);
    if (!rows.length) throw inProgress();
    return deliver(deps, row.id, userEmail, request);
  }
  const known = Object.values(FAILURES).find((f) => f.errorCode === row.errorCode);
  throw known ? toError(known) : serverError(); // Unconfirmed, or SES refused it for good
}

/** Steps 6-11: the checks that write on the row, then SES. */
async function deliver({ db, mailer, allowlist }: SendDeps, id: string, userEmail: string, r: SendRequest): Promise<EmailResponse> {
  const address = r.from.replace(/^.*<([^>]+)>$/, '$1');
  // D-052: the shared sender is the only sender; the officer's own address too is refused (fixture 5, D-155 Q-A6).
  if (!SENDER_ADDRESSES.includes(address)) return fail(db, id, FAILURES.from);

  // S-063 carried (D-146 (c)): never to a blacklisted main recipient; blacklisted cc and bcc are dropped silently.
  const black = await recipients.blacklisted(db, [r.recipient, ...r.cc, ...r.bcc]);
  if (black.has(r.recipient)) return fail(db, id, FAILURES.blacklisted);
  if (black.size) {
    await db.execute(sql`
      UPDATE transactional_email_recipients SET error_code = ${BLACKLISTED_CODE}
      WHERE email_id = ${id} AND email IN (SELECT jsonb_array_elements_text(${JSON.stringify([...black])}::jsonb))`);
  }
  const cc = r.cc.filter((e) => !black.has(e));
  const bcc = r.bcc.filter((e) => !black.has(e));

  const subject = emailTemplateClient.replaceNewLinesAndSanitize(r.subject);
  const html = emailTemplateClient.filterXSS(r.body);
  if (!subject || !html) return fail(db, id, FAILURES.empty);

  if (![r.recipient, ...cc, ...bcc].every((e) => allows(allowlist, e))) return fail(db, id, FAILURES.allowlist);

  const name = /^(.*)<[^>]+>$/.exec(r.from)?.[1]?.trim() ?? '';
  try {
    await mailer.send({
      to: r.recipient,
      cc,
      bcc,
      subject,
      html,
      displayName: name, // as given, no "via Postman" (legacy sent `from` as is)
      replyTo: r.replyTo ?? userEmail,
      // No List-Unsubscribe: this is service mail (L26).
      tags: { kind: 'transactional', transactional_id: id },
      transactional: { disableTracking: r.disableTracking },
    });
  } catch (err) {
    if (err instanceof AppError && err.code === 'ses_busy') {
      await mark(db, id, FAILURES.notSent.errorCode);
      // Keeps the bucket's name for the ses_busy{limiter} metric (infra.md §1.4 item 6).
      throw Object.assign(toError(FAILURES.notSent), { limiter: (err as { limiter?: unknown }).limiter });
    }
    const kind = classifySendError(err);
    if (kind === 'throttled' || kind === 'not_sent_transient' || kind === 'account_blocked') return fail(db, id, FAILURES.notSent);
    // rejected_permanent: SES's error name, as legacy's 500; ambiguous: never retried, a later SES event settles it.
    const errorCode = kind === 'ambiguous' ? UNCONFIRMED : `Error 500: ${String((err as { name?: unknown })?.name ?? 'Error')}`;
    await mark(db, id, errorCode);
    throw Object.assign(serverError(), { sendClass: kind, sesError: (err as { name?: unknown })?.name });
  }
  // A late result wins over the 60 s takeover (§4.7): Unconfirmed is replaced.
  await db.execute(sql`
    UPDATE transactional_emails SET status = 'ACCEPTED', accepted_at = now(), error_code = NULL, updated_at = now()
    WHERE id = ${id} AND status = 'UNSENT' AND (error_code IS NULL OR error_code = ${UNCONFIRMED})`);
  return toResponse((await one(db, sql`e.id = ${id}`))!);
}

export interface ListQuery {
  limit: number;
  offset: number;
  status?: string;
  tag?: string;
  createdAt: { gt?: Date; gte?: Date; lt?: Date; lte?: Date };
  sortBy: 'created_at' | 'updated_at';
  ascending: boolean;
  excludeParams: boolean;
}

/** The officer's emails, from any of their keys (legacy listMessages); on the writer, as integrators poll right after a send. */
export async function list(db: DbWriter, userId: number, q: ListQuery): Promise<{ has_more: boolean; data: EmailResponse[] }> {
  const where = [sql`e.user_id = ${userId}`];
  if (q.status) where.push(sql`e.status = ${q.status}`);
  if (q.tag) where.push(sql`e.tag = ${q.tag}`);
  const ops = { gt: '>', gte: '>=', lt: '<', lte: '<=' } as const;
  for (const [op, at] of Object.entries(q.createdAt)) if (at) where.push(sql`e.created_at ${sql.raw(ops[op as keyof typeof ops])} ${at.toISOString()}`);
  const cond = sql.join(where, sql` AND `);
  const order = sql.raw(`e.${q.sortBy} ${q.ascending ? 'ASC' : 'DESC'}, e.id ${q.ascending ? 'ASC' : 'DESC'}`);
  const [{ rows }, { rows: counted }] = await Promise.all([
    db.execute(sql`${SELECT} WHERE ${cond} ORDER BY ${order} LIMIT ${q.limit} OFFSET ${q.offset}`),
    db.execute(sql`SELECT count(*)::int AS n FROM transactional_emails e WHERE ${cond}`),
  ]);
  const n = (counted[0] as { n: number }).n;
  return { has_more: n > q.offset + q.limit, data: (rows as unknown as Row[]).map((r) => toResponse(r, q.excludeParams)) };
}

/** One of the officer's emails, or null (another officer's is the same as missing, L21). */
export async function get(db: DbWriter, userId: number, id: number): Promise<EmailResponse | null> {
  const row = await one(db, sql`e.id = ${id} AND e.user_id = ${userId}`);
  return row ? toResponse(row) : null;
}

/** Counts one send against the officer's `users.rate_limit_per_s` in a fixed 1 s window (legacy, per officer not per key). */
export async function countSend(db: DbWriter, redis: Redis, userId: number): Promise<{ limit: number; n: number; ttl: number }> {
  const { rows } = await db.execute(sql`SELECT rate_limit_per_s AS "limit" FROM users WHERE id = ${userId}`);
  const [n, ttl] = await count(redis, `rl:tx:user:${userId}`, 1000);
  return { limit: (rows[0] as { limit: number }).limit, n, ttl };
}

/**
 * Bodies kept 30 days (D-022, SA-61 §4.10, L27): subject and body leave `params`; addresses stay (Q-A3). For the
 * nightly redaction job, in 10k-row transactions through an id subselect, so no one statement takes it all.
 */
export async function redactBodies(db: DbWriter, batch = 10_000): Promise<number> {
  let total = 0;
  for (;;) {
    const { rows } = await db.execute(sql`
      UPDATE transactional_emails SET params = params - 'subject' - 'body', body_deleted_at = now()
      WHERE id IN (SELECT id FROM transactional_emails WHERE created_at < now() - interval '30 days' AND body_deleted_at IS NULL LIMIT ${batch})
      RETURNING id`);
    total += rows.length;
    if (rows.length < batch) return total;
  }
}

/** What the SES ingest passes for an event tagged `transactional_id` (delivery/events.ts parseSesEvent). */
export interface TxEvent {
  type: string;
  transactionalId: number;
  providerEventId: string;
  occurredAt: Date;
  raw: Record<string, unknown>;
  /** The addresses the event is about (normalised): delivered, bounced or complained. */
  recipients: string[];
  /** Bounce: bounceType `Permanent` or not; Complaint: the feedback type. */
  bounceType?: string | null;
  feedbackType?: string | null;
  subType?: string | null;
}

// Forward only, as campaign rows (arch §6.4): a late Delivery can't undo a Bounce (legacy could).
const TX_RANK: Record<string, number> = { UNSENT: 0, ACCEPTED: 1, SENT: 2, DELIVERED: 3, OPENED: 4, BOUNCED: 5, COMPLAINT: 6 };

/**
 * SES events for transactional rows (SA-61 §4.9, legacy email-transactional.service.ts:131-235), in one transaction,
 * deduped through delivery_events like campaign events. Delivery, Bounce and Complaint count only for the main
 * recipient; Open and Send can't tell, so they count while the row has no error. An event for an Unconfirmed row
 * is proof SES took it: it sets the real status and clears that code. The blacklist is the campaign path's.
 */
/** Who sent a row that hard-bounced or drew a complaint, for the tx_hard_bounce and tx_complaint metrics (SA-61 §4.7). */
export interface TxSender {
  userId: number;
  apiKeyId: number | null;
}

export function applyEvents(db: DbWriter, events: TxEvent[]): Promise<{ unmatched: number; hardBounced: TxSender[]; complained: TxSender[] }> {
  return withTx(db, async (tx) => {
    const hardBounced: TxSender[] = [];
    const complained: TxSender[] = [];
    if (!events.length) return { unmatched: 0, hardBounced, complained };
    const data = events.map((e) => ({ pid: e.providerEventId, at: e.occurredAt.toISOString(), id: e.transactionalId, type: e.type, raw: e.raw }));
    const inserted = await tx.execute(sql`
      INSERT INTO delivery_events (provider_event_id, occurred_at, transactional_id, type, raw)
      SELECT pid, at, id, type, raw FROM jsonb_to_recordset(${JSON.stringify(data)}::jsonb) AS x(pid text, at timestamptz, id bigint, type text, raw jsonb)
      ON CONFLICT (provider_event_id, occurred_at) DO NOTHING
      RETURNING provider_event_id`);
    const fresh = new Set((inserted.rows as { provider_event_id: string }[]).map((r) => r.provider_event_id));
    const ids = [...new Set(events.map((e) => e.transactionalId))].sort((a, b) => a - b);
    const { rows } = await tx.execute(sql`
      SELECT id::int AS id, recipient, status, error_code AS "errorCode", user_id::int AS "userId", api_key_id::int AS "apiKeyId" FROM transactional_emails
      WHERE id IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb)::bigint) ORDER BY id FOR UPDATE`);
    type Locked = { id: number; recipient: string; status: string; errorCode: string | null; userId: number; apiKeyId: number | null };
    const byId = new Map((rows as Locked[]).map((r) => [r.id, r]));
    let unmatched = 0;
    for (const e of events.filter((x) => fresh.has(x.providerEventId)).sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())) {
      const row = byId.get(e.transactionalId);
      // Never sent (a 400 code) or gone: nothing for an event to say. Unconfirmed is the one UNSENT an event settles.
      if (!row || (row.status === 'UNSENT' && row.errorCode !== null && row.errorCode !== UNCONFIRMED)) {
        unmatched++;
        continue;
      }
      const at = e.occurredAt.toISOString();
      const main = e.recipients.includes(row.recipient);
      const clean = row.errorCode === null || row.errorCode === UNCONFIRMED;
      let next: { status: string; set: SQL } | null = null;
      if (e.type === 'Delivery' && main) next = { status: 'DELIVERED', set: sql`delivered_at = ${at}` };
      if (e.type === 'Bounce' && main) {
        next = { status: 'BOUNCED', set: sql`error_code = ${e.bounceType === 'Permanent' ? 'Hard bounce' : 'Soft bounce'}, error_sub_type = ${e.subType ?? null}` };
      }
      if (e.type === 'Complaint' && main) next = { status: 'COMPLAINT', set: sql`error_code = ${e.feedbackType ?? null}, error_sub_type = ${e.subType ?? null}` };
      if (e.type === 'Open' && clean) next = { status: 'OPENED', set: sql`opened_at = ${at}` };
      if (e.type === 'Send' && clean) next = { status: 'SENT', set: sql`sent_at = ${at}` };
      if (!next || TX_RANK[next.status]! <= TX_RANK[row.status]!) {
        // Proof SES took it, even when the status doesn't move: an Unconfirmed row becomes ACCEPTED.
        if (row.errorCode === UNCONFIRMED) {
          await tx.execute(sql`UPDATE transactional_emails SET status = 'ACCEPTED', accepted_at = coalesce(accepted_at, ${at}), error_code = NULL, updated_at = now() WHERE id = ${row.id}`);
          Object.assign(row, { status: 'ACCEPTED', errorCode: null });
        }
        continue;
      }
      // Bounce and Complaint write their own error_code over Unconfirmed.
      const clearing = row.errorCode === UNCONFIRMED && next.status !== 'BOUNCED' && next.status !== 'COMPLAINT';
      await tx.execute(sql`
        UPDATE transactional_emails SET status = ${next.status}, ${next.set}${clearing ? sql`, error_code = NULL` : sql``}, updated_at = now() WHERE id = ${row.id}`);
      row.status = next.status;
      if (clearing) row.errorCode = null;
      const sender = { userId: row.userId, apiKeyId: row.apiKeyId };
      if (next.status === 'BOUNCED' && e.bounceType === 'Permanent') hardBounced.push(sender);
      if (next.status === 'COMPLAINT') complained.push(sender);
    }
    return { unmatched, hardBounced, complained };
  });
}

// Per-officer recipient cap (SA-61 §4.7, IE-56): 30 recipients/s with a burst of 50, beside the 10 requests/s, so one
// integrator can't take the whole transactional SES share. A token bucket on Redis's clock; takes n or nothing and
// returns the ms until n would be due (0 when taken). PEXPIRE on every call: no key without a TTL.
const RCPT_RATE = 30;
const RCPT_BURST = 50;
const TAKE_RECIPIENTS = `
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local n, rate, burst = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])
local h = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = math.min(burst, (tonumber(h[1]) or burst) + (now - (tonumber(h[2]) or now)) * rate / 1000)
local wait = 0
if tokens >= n then tokens = tokens - n else wait = math.ceil((n - tokens) * 1000 / rate) end
redis.call('HSET', KEYS[1], 'tokens', tostring(tokens), 'ts', now)
redis.call('PEXPIRE', KEYS[1], 10000)
return wait`;

/** Takes 1 + cc + bcc from the officer's recipient bucket; the wait in ms if it can't (the caller answers 429, no row). */
export async function takeRecipients(redis: Redis, userId: number, n: number): Promise<number> {
  return (await redis.eval(TAKE_RECIPIENTS, 1, `rl:tx:rcpt:${userId}`, Math.min(n, RCPT_BURST), RCPT_RATE, RCPT_BURST)) as number;
}

import { sql } from 'drizzle-orm';
import { type DbWriter, type Tx, withTx } from '../db/index.js';
import { normaliseEmail } from '../identity/index.js';
import { applyStatusDeltas, type StatusChange } from './stats.js';

// SES event ingest (S-060; arch §6.4; SA-30 P-8, P-13; infra.md §6.1, §6.2). One SQS receive is
// parsed here and applied in one transaction: dedupe on the event's identity, forward-only status
// moves by rank, counters (P-9) and the blacklist. Legacy parsed the same events in
// legacy/backend/src/email/utils/callback/parsers/ses.ts and guarded order by timestamp instead
// (legacy/backend/src/email/utils/callback/query.ts).

// Send comes only from the transactional configuration sets (D-155 (4) Q-A2); campaign rows treat it as no change.
export const EVENT_TYPES = ['Delivery', 'Bounce', 'Complaint', 'Reject', 'Open', 'DeliveryDelay', 'Send'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** What the ingest keeps from one SES event (infra.md §6.1 "Fields the ingest reads"). */
export interface SesEvent {
  type: EventType | 'other';
  /** `campaign` with a delivery_id tag, else the `kind` tag (otp, test). */
  kind: string;
  messageId: string;
  deliveryId: number | null;
  runId: number | null;
  /** P-13: `<eventType>:<mail.messageId>:<feedbackId, or the type's timestamp>`. */
  providerEventId: string;
  /** The type's own timestamp (Reject: mail.timestamp); never receipt time, or replays don't dedupe. */
  occurredAt: Date;
  mailTimestamp: Date;
  errorCode: string | null;
  errorDetail: string | null;
  /** Addresses to blacklist (normalised): hard-bounced, or complained about unless `not-spam`. */
  blacklist: { address: string; reason: 'hard_bounce' | 'complaint' }[];
  /** The `transactional_id` tag: an S-082 email (SA-61 §4.9), applied by transactional.applyEvents. */
  transactionalId: number | null;
  /** Delivery, Bounce, Complaint: the addresses the event is about (normalised), so a transactional row checks its main recipient. */
  recipients: string[];
  /** Bounce: bounceType; Complaint: complaintFeedbackType; with the sub type (legacy's error_code and error_sub_type). */
  bounceType: string | null;
  feedbackType: string | null;
  subType: string | null;
  /** Stored in delivery_events.raw: the event minus mail.headers, commonHeaders, source and destination (the subject and every address but the one the event is about). */
  raw: Record<string, unknown>;
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : undefined);
const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
const date = (v: unknown) => {
  const d = new Date(str(v) ?? NaN);
  return Number.isNaN(d.getTime()) ? undefined : d;
};
const tag = (tags: Json | undefined, name: string) => str((tags?.[name] as unknown[] | undefined)?.[0]);
const BLOCK: Record<EventType, string> = {
  Delivery: 'delivery',
  Bounce: 'bounce',
  Complaint: 'complaint',
  Reject: 'reject',
  Open: 'open',
  DeliveryDelay: 'deliveryDelay',
  Send: 'send',
};

/**
 * One SQS body (raw SNS delivery: the bare SES event). Throws on a body the ingest can't trust
 * (malformed JSON, no eventType, no mail.messageId, no timestamp): the message stays on the queue
 * and reaches the DLQ (P-13). An unknown eventType parses as `other`.
 */
export function parseSesEvent(body: string): SesEvent {
  const e = obj(JSON.parse(body));
  const eventType = str(e?.eventType);
  const mail = obj(e?.mail);
  const messageId = str(mail?.messageId);
  const mailTimestamp = date(mail?.timestamp);
  if (!e || !eventType || !mail || !messageId || !mailTimestamp) throw new Error('not an SES event');
  const type: SesEvent['type'] = (EVENT_TYPES as readonly string[]).includes(eventType) ? (eventType as EventType) : 'other';
  const block = type === 'other' ? undefined : obj(e[BLOCK[type]]);
  const occurredAt = type === 'Reject' || type === 'Send' || type === 'other' ? mailTimestamp : date(block?.timestamp);
  if (!occurredAt) throw new Error(`${eventType} without a timestamp`);
  const feedbackId = type === 'Bounce' || type === 'Complaint' ? str(block?.feedbackId) : undefined;

  const tags = obj(mail.tags);
  const deliveryId = Number(tag(tags, 'delivery_id'));
  const runId = Number(tag(tags, 'run_id'));
  const hasDelivery = Number.isSafeInteger(deliveryId) && deliveryId > 0;
  const transactionalId = Number(tag(tags, 'transactional_id'));

  const addresses = (list: unknown) =>
    (Array.isArray(list) ? list : []).map((r) => normaliseEmail(str(obj(r)?.emailAddress) ?? '')).filter((a): a is string => !!a);
  let errorCode: string | null = null;
  let errorDetail: string | null = null;
  let blacklist: SesEvent['blacklist'] = [];
  if (type === 'Bounce') {
    const permanent = str(block?.bounceType) === 'Permanent';
    errorCode = permanent ? 'hard_bounce' : 'soft_bounce';
    errorDetail = [str(block?.bounceType), str(block?.bounceSubType)].filter(Boolean).join('/') || null;
    if (permanent) blacklist = addresses(block?.bouncedRecipients).map((address) => ({ address, reason: 'hard_bounce' }));
  }
  if (type === 'Complaint') {
    const feedbackType = str(block?.complaintFeedbackType);
    errorCode = 'complaint';
    errorDetail = feedbackType ?? null;
    // From complainedRecipients (legacy read bouncedRecipients, so never blacklisted a complaint:
    // parsers/ses.ts:221-229). No feedback type still blacklists; only not-spam is exempt (D-101 (4)).
    if (feedbackType !== 'not-spam') blacklist = addresses(block?.complainedRecipients).map((address) => ({ address, reason: 'complaint' }));
  }
  if (type === 'Reject') errorDetail = str(block?.reason) ?? null;
  const about =
    type === 'Delivery'
      ? (Array.isArray(block?.recipients) ? block.recipients : []).map((r) => normaliseEmail(str(r) ?? '')).filter((a): a is string => !!a)
      : addresses(type === 'Bounce' ? block?.bouncedRecipients : type === 'Complaint' ? block?.complainedRecipients : []);

  const mailKept = Object.fromEntries(Object.entries(mail).filter(([k]) => !['headers', 'commonHeaders', 'source', 'destination'].includes(k)));
  return {
    type,
    kind: hasDelivery ? 'campaign' : (tag(tags, 'kind') ?? 'unknown'),
    messageId,
    deliveryId: hasDelivery ? deliveryId : null,
    runId: Number.isSafeInteger(runId) && runId > 0 ? runId : null,
    providerEventId: `${eventType}:${messageId}:${feedbackId ?? occurredAt.toISOString()}`,
    occurredAt,
    mailTimestamp,
    errorCode,
    errorDetail,
    blacklist,
    transactionalId: !hasDelivery && Number.isSafeInteger(transactionalId) && transactionalId > 0 ? transactionalId : null,
    recipients: about,
    bounceType: type === 'Bounce' ? (str(block?.bounceType) ?? null) : null,
    feedbackType: type === 'Complaint' ? (str(block?.complaintFeedbackType) ?? null) : null,
    subType: (type === 'Bounce' ? str(block?.bounceSubType) : type === 'Complaint' ? str(block?.complaintSubType) : undefined) ?? null,
    raw: { ...e, mail: mailKept },
  };
}

// P-13 precedence: an event only moves a row up this rank. `sending` (P-8) and `unconfirmed` rank
// with `accepted`: an event is proof SES took the message.
const RANK: Record<string, number> = { sending: 1, unconfirmed: 1, accepted: 1, delivered: 2, opened: 3, bounced: 4, rejected: 4, complained: 5 };
const TARGET: Partial<Record<EventType, string>> = { Delivery: 'delivered', Open: 'opened', Bounce: 'bounced', Complaint: 'complained', Reject: 'rejected' };

/**
 * The P-13 table as one function: the row's next status, `same` (no-op or record only), or
 * `unexpected` for a row SES never accepted from us (`queued`, `failed`, `unsent`: log + metric).
 */
export function nextStatus(current: string, type: SesEvent['type']): string | 'same' | 'unexpected' {
  const from = RANK[current];
  if (from === undefined) return 'unexpected';
  const target = type === 'other' ? undefined : TARGET[type];
  if (!target || RANK[target]! <= from) return 'same';
  if (type === 'Reject' && from > RANK.accepted!) return 'same'; // a Reject after a Delivery or Open changes nothing
  return target;
}

export interface ApplyResult {
  /** Campaign events whose delivery_id (with run_id) matches no row: redacted, or a bad tag. */
  unmatched: number;
  /** Events for a row SES never accepted from us (E18). */
  unexpectedState: number;
  /** Campaigns with a hard bounce in this batch, for the halt check (S-057). */
  hardBounced: number[];
}

interface Row {
  id: number;
  queued_at: Date;
  campaign_id: number;
  status: string;
  provider_message_id: string | null;
  sent_at: Date | null;
}

/**
 * Applies one receive batch in one transaction. Every event that parsed is handled, so the caller
 * deletes it: unmatched ones too, with a count (P-13). If this throws, the caller retries the batch
 * one event at a time, so one bad event doesn't hold back nine.
 */
export function applyEvents(db: DbWriter, events: SesEvent[]): Promise<ApplyResult> {
  return withTx(db, (tx) => applyInTx(tx, events));
}

async function applyInTx(tx: Tx, events: SesEvent[]): Promise<ApplyResult> {
  const result: ApplyResult = { unmatched: 0, unexpectedState: 0, hardBounced: [] };

  // Blacklist first, for every event, campaign or not (OTP and test mail too, D-101 (3)); first reason wins.
  const black = events.flatMap((e) => e.blacklist.map((b) => ({ ...b, source: e.providerEventId })));
  if (black.length) {
    await tx.execute(sql`
      INSERT INTO email_blacklist (recipient_normalised, reason, source_event_id)
      SELECT address, reason, source FROM jsonb_to_recordset(${JSON.stringify(black)}::jsonb) AS x(address text, reason text, source text)
      ON CONFLICT (recipient_normalised) DO NOTHING`);
  }

  const campaign = events.filter((e) => e.deliveryId !== null && e.type !== 'other');
  if (!campaign.length) return result;

  // Each run tag names its campaign, whose first run's created_at is every delivery's queued_at (P-4).
  // Resolved first, so the row lookup carries queued_at as a value and prunes to its partition at plan time.
  const key = (id: number, run: number | null) => `${id}:${run ?? 0}`;
  const runIds = [...new Set(campaign.map((e) => e.runId ?? 0))];
  const runs = new Map(
    (
      (
        await tx.execute(sql`
          SELECT r.id, r.campaign_id, (SELECT min(created_at) FROM campaign_runs f WHERE f.campaign_id = r.campaign_id) AS queued_at
          FROM campaign_runs r WHERE r.id IN (${sql.join(runIds.map((id) => sql`${id}`), sql`, `)})`)
      ).rows as { id: number; campaign_id: number; queued_at: string }[]
    ).map((r) => [Number(r.id), { campaignId: Number(r.campaign_id), queuedAt: r.queued_at }]),
  );
  const ids = [...new Set(campaign.filter((e) => runs.has(e.runId ?? 0)).map((e) => e.deliveryId!))];
  const queuedAts = [...new Set([...runs.values()].map((r) => r.queuedAt))];
  // Locked in id order: four receive loops run at once.
  const { rows } = ids.length
    ? await tx.execute(sql`
        SELECT id, queued_at, campaign_id, status, provider_message_id, sent_at FROM deliveries
        WHERE queued_at IN (${sql.join(queuedAts.map((q) => sql`${q}::timestamptz`), sql`, `)}) AND id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
        ORDER BY id FOR UPDATE`)
    : { rows: [] };
  // A row is one object however many events name it, so its in-memory status stays current. An event
  // matches only through its own run's campaign and queued_at.
  const rowById = new Map<string, Row>();
  for (const r of rows as unknown as Row[]) rowById.set(`${r.id}:${r.campaign_id}`, { ...r, id: Number(r.id), campaign_id: Number(r.campaign_id) });
  const byKey = new Map<string, Row>();
  for (const e of campaign) {
    const run = runs.get(e.runId ?? 0);
    const row = run && rowById.get(`${e.deliveryId}:${run.campaignId}`);
    if (row && new Date(row.queued_at).getTime() === new Date(run.queuedAt).getTime()) byKey.set(key(e.deliveryId!, e.runId), row);
  }

  const known = campaign.filter((e) => byKey.has(key(e.deliveryId!, e.runId)));
  result.unmatched = campaign.length - known.length;
  if (!known.length) return result;

  // Dedupe: only events that weren't stored before apply, so a replay changes nothing.
  const data = known.map((e) => ({ pid: e.providerEventId, at: e.occurredAt.toISOString(), id: e.deliveryId, type: e.type, raw: e.raw }));
  const inserted = await tx.execute(sql`
    INSERT INTO delivery_events (provider_event_id, occurred_at, delivery_id, type, raw)
    SELECT pid, at, id, type, raw FROM jsonb_to_recordset(${JSON.stringify(data)}::jsonb) AS x(pid text, at timestamptz, id bigint, type text, raw jsonb)
    ON CONFLICT (provider_event_id, occurred_at) DO NOTHING
    RETURNING provider_event_id`);
  const fresh = new Set((inserted.rows as { provider_event_id: string }[]).map((r) => r.provider_event_id));

  // In memory per row, in the order the events happened; one UPDATE per changed row.
  const changed = new Map<number, { row: Row; old: string; patch: Record<string, unknown> }>();
  const hard = new Map<number, number>();
  for (const e of known.filter((k) => fresh.has(k.providerEventId)).sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())) {
    const row = byKey.get(key(e.deliveryId!, e.runId))!;
    const c = changed.get(row.id) ?? { row, old: row.status, patch: {} };
    const next = nextStatus(row.status, e.type);
    if (next === 'unexpected') {
      result.unexpectedState++;
      continue;
    }
    // Proof SES accepted it: a `sending` row (P-8) or an `unconfirmed` one (reconciled) gets the message id.
    if (!row.provider_message_id) c.patch.provider_message_id = row.provider_message_id = e.messageId;
    if (!row.sent_at) c.patch.sent_at = row.sent_at = e.mailTimestamp;
    if (next !== 'same') {
      c.patch.status = row.status = next;
      c.patch.status_at = e.occurredAt;
      // The halt counts hard bounces, less those from SES's account-level suppression list (D-147 (5)): they blacklist only.
      if (next === 'bounced' && e.errorCode === 'hard_bounce' && e.errorDetail !== 'Permanent/OnAccountSuppressionList') hard.set(row.campaign_id, (hard.get(row.campaign_id) ?? 0) + 1);
      if (next === 'delivered') c.patch.delivered_at = e.occurredAt;
      if (next === 'opened') c.patch.opened_at = e.occurredAt;
      if (e.errorCode) c.patch.error_code = e.errorCode;
      if (e.errorDetail) c.patch.error_detail = e.errorDetail;
    }
    if (Object.keys(c.patch).length) changed.set(row.id, c);
  }

  const counted = new Map<number, StatusChange[]>();
  for (const { row, old, patch } of changed.values()) {
    const sets = sql.join(Object.entries(patch).map(([k, v]) => sql`${sql.identifier(k)} = ${v instanceof Date ? v.toISOString() : v}`), sql`, `);
    await tx.execute(sql`UPDATE deliveries SET ${sets} WHERE id = ${row.id} AND queued_at = ${row.queued_at}`);
    if (patch.status) counted.set(row.campaign_id, [...(counted.get(row.campaign_id) ?? []), { old, new: row.status }]);
  }
  for (const [campaignId, changes] of counted) await applyStatusDeltas(tx, campaignId, changes, hard.get(campaignId));
  result.hardBounced = [...hard.keys()];
  return result;
}

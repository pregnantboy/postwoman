import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
} from 'drizzle-orm/pg-core';
import { createdAt, id, isIn, ref, tstz } from '../db/index.js';
import { campaigns } from '../campaigns/schema.js';
import { imports } from '../recipients/schema.js';

// architecture.md §5.1 Sending.
export const campaignRuns = pgTable(
  'campaign_runs',
  {
    id: id(),
    campaignId: ref().notNull().references(() => campaigns.id),
    kind: text().notNull(),
    status: text().notNull().default('materialising'),
    // The import the run sends, chosen by the send route; materialise reads only this (SA-30 P-1).
    importId: ref().notNull().references(() => imports.id),
    chunkCount: integer().notNull().default(0),
    recipientCount: integer().notNull().default(0), // rows materialised, skipped_* included: the denominator for counts (P-9)
    queuedCount: integer().notNull().default(0), // rows materialised to send: chunk_no continuity and chunk_count (SA-53 §8)
    // The last progress the reconciler saw and when it moved; a run that stops moving is stalled (P-10).
    progress: bigint({ mode: 'number' }).notNull().default(0),
    progressAt: tstz(),
    materialisedAt: tstz(),
    finishedAt: tstz(),
    // When Stop was confirmed or the run halted (S-055, S-057; SA-54 §2).
    stoppedAt: tstz(),
    // The campaign's hard bounces and accepted rows when the run began: the halt counts from here (SA-54 §5).
    haltBaseHard: integer().notNull().default(0),
    haltBaseSent: integer().notNull().default(0),
    // A retry run that also re-sends unconfirmed rows, as the officer asked (S-056, SA-68 §6).
    includeUnconfirmed: boolean().notNull().default(false),
    // When the owner's completion email went (S-058, SA-68 §7) and the BCC me copy (S-035, D-164 Q-A1).
    notifiedAt: tstz(),
    bccCopySentAt: tstz(),
    createdAt: createdAt(),
  },
  (t) => [
    check('campaign_runs_kind_check', isIn(t.kind, ['initial', 'retry'])),
    check('campaign_runs_status_check', isIn(t.status, ['materialising', 'running', 'stopped', 'halted', 'done'])),
    // The latest-run lookup (ORDER BY id DESC LIMIT 1) of the status poll (FE-56) and problemsSql (SA-44 P1): with id in the
    // index it is one probe; on campaign_id alone the planner walked campaign_runs_pkey backwards.
    index('campaign_runs_campaign_idx').on(t.campaignId, t.id),
    index('campaign_runs_notify_idx').on(t.id).where(sql`${t.notifiedAt} IS NULL`),
  ],
);

export const DELIVERY_STATUSES = [
  'queued',
  'sending',
  'accepted',
  'delivered',
  'opened',
  'bounced',
  'complained',
  'rejected',
  'failed',
  'unsent',
  'skipped_blacklisted',
  'skipped_unsubscribed',
  'invalid',
  'unconfirmed',
] as const;

// One row per recipient for the life of the campaign. At most 3 indexes (PK, chunk lookup, unique
// key); status is not indexed so updates can be HOT (IE-4 #5, FE-2 C1/C2).
export const deliveries = pgTable(
  'deliveries',
  {
    id: bigint({ mode: 'number' }).generatedByDefaultAsIdentity(),
    campaignId: ref().notNull().references(() => campaigns.id),
    firstRunId: ref().notNull().references(() => campaignRuns.id),
    activeRunId: ref().notNull().references(() => campaignRuns.id),
    chunkNo: integer().notNull(),
    importRowNo: integer().notNull(),
    recipient: text().notNull(),
    params: jsonb().notNull().default({}),
    status: text().notNull().default('queued'),
    attempt: integer().notNull().default(0),
    leaseUntil: tstz(),
    providerMessageId: text(),
    errorClass: text(),
    errorCode: text(),
    errorDetail: text(),
    queuedAt: tstz().notNull(), // set once at materialise, never changes
    sentAt: tstz(),
    deliveredAt: tstz(),
    openedAt: tstz(),
    // When status last changed, for the report's Time column (S-062). Not indexed, so updates stay HOT.
    statusAt: tstz(),
  },
  (t) => [
    primaryKey({ columns: [t.id, t.queuedAt] }),
    index('deliveries_active_run_chunk_idx').on(t.activeRunId, t.chunkNo),
    unique('deliveries_first_run_row_key').on(t.firstRunId, t.importRowNo, t.queuedAt),
    check('deliveries_status_check', isIn(t.status, DELIVERY_STATUSES)),
  ],
);

// No FKs on delivery_id/transactional_id: deliveries is partitioned, events can outlive redacted
// rows, and weekly partition drops must not cascade (architecture.md §5.1).
export const deliveryEvents = pgTable(
  'delivery_events',
  {
    providerEventId: text().notNull(),
    occurredAt: tstz().notNull(),
    deliveryId: bigint({ mode: 'number' }),
    transactionalId: bigint({ mode: 'number' }),
    type: text().notNull(),
    raw: jsonb().notNull(),
  },
  (t) => [unique('delivery_events_provider_event_key').on(t.providerEventId, t.occurredAt)],
);

const counter = () => bigint({ mode: 'number' }).notNull().default(0);

// 16 shards per campaign, summed on read: no hot stats row (IE-4 #3, FE-2 C3).
export const campaignStatsShards = pgTable(
  'campaign_stats_shards',
  {
    campaignId: ref().notNull().references(() => campaigns.id),
    shard: smallint().notNull(),
    accepted: counter(),
    delivered: counter(),
    opened: counter(),
    bounced: counter(),
    complained: counter(),
    rejected: counter(),
    failed: counter(),
    unsent: counter(),
    skippedBlacklisted: counter(),
    skippedUnsubscribed: counter(),
    invalid: counter(),
    unconfirmed: counter(),
    // Hard bounces as events, less SES account-suppression-list ones: the auto-halt's H (S-057, SA-54 §5).
    hardBounced: counter(),
  },
  (t) => [
    primaryKey({ columns: [t.campaignId, t.shard] }),
    check('campaign_stats_shards_shard_check', sql`${t.shard} BETWEEN 0 AND 15`),
  ],
);

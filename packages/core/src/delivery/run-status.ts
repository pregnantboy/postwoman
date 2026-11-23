import { sql, type SQL } from 'drizzle-orm';
import { FAILED_STATUSES, type CampaignRunStatus, type RunCounts, type RunState } from '@postwoman/contracts';
import type { DbWriter } from '../db/index.js';

const COUNTED = ['accepted', 'delivered', 'opened', 'bounced', 'complained', 'rejected', 'failed', 'unsent', 'skipped_blacklisted', 'skipped_unsubscribed', 'invalid', 'unconfirmed'] as const;
const camel = (s: string) => s.replace(/_(\w)/g, (_, c: string) => c.toUpperCase()) as keyof RunCounts;
const sums = sql.join(COUNTED.map((c) => sql`coalesce(sum(${sql.identifier(c)}), 0)::bigint AS ${sql.identifier(c)}`), sql`, `);

// "Sent with problems" (D-110 (3a), D-117 (1)), one rule for the status page and the list. The TS and
// SQL forms share BOUNCE_ONE_IN and PROBLEM_STATUSES (from contracts' FAILED_STATUSES); run-status.int.test.ts runs both on the same cases (SA-40 P2).
/** Bounced ≥ 1 in 50 recipients (2%) is a problem, in whole numbers so SQL and TS can't round apart. */
const BOUNCE_ONE_IN = 50;
/** The Failed row less skipped rows: a recipient blacklisted or unsubscribed after review is no problem on its own (D-124 (9)). */
const PROBLEM_STATUSES = FAILED_STATUSES.filter((f) => !f.startsWith('skipped'));

/** Null until the run is done; then true if anything failed (skipped rows aside) or is unconfirmed, bounces reach 2%, or anyone complained. */
export function runHasProblems(run: { status: RunState; recipientCount: number; counts: RunCounts }): boolean | null {
  if (run.status !== 'done') return null;
  const { bounced, complained, unconfirmed } = run.counts;
  return PROBLEM_STATUSES.reduce((sum, f) => sum + run.counts[f], 0) + unconfirmed > 0 || (bounced > 0 && bounced * BOUNCE_ONE_IN >= run.recipientCount) || complained > 0;
}

/** runHasProblems() for a campaign's latest run, as a SQL expression (null with no run or not done). Pass a qualified id: a bare column would resolve to the run's. */
export function problemsSql(campaignId: SQL | number): SQL<boolean | null> {
  const failed = sql.join(PROBLEM_STATUSES.map((f) => sql`s.${sql.identifier(f.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`))}`), sql` + `);
  return sql<boolean | null>`(
    SELECT CASE WHEN r.status <> 'done' THEN NULL
      ELSE ${failed} + s.unconfirmed > 0 OR (s.bounced > 0 AND s.bounced * ${BOUNCE_ONE_IN} >= r.recipient_count) OR s.complained > 0 END
    FROM campaign_runs r
    CROSS JOIN LATERAL (SELECT ${sums} FROM campaign_stats_shards WHERE campaign_id = r.campaign_id) s
    WHERE r.campaign_id = ${campaignId} ORDER BY r.id DESC LIMIT 1)`;
}

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

/**
 * The campaign's latest run and its counts (SA-30 P-9, E15): one run row, the 16 shard rows and the import's
 * invalid count (S-061), on the writer, so it never touches `deliveries` and costs the same at any size. The caller has checked ownership.
 */
export async function runStatus(db: DbWriter, campaignId: number): Promise<CampaignRunStatus | null> {
  const { rows } = await db.execute(sql`
    SELECT r.id, r.status, r.recipient_count, r.created_at, r.finished_at, r.stopped_at, now() AS as_of, s.*,
      s.hard_bounced - r.halt_base_hard AS halt_hard, s.accepted + s.delivered + s.opened + s.bounced + s.complained + s.rejected - r.halt_base_sent AS halt_sent,
      r.finished_at + interval '30 days' AS report_until, (SELECT redacted_at FROM campaigns WHERE id = r.campaign_id) AS redacted_at,
      (SELECT invalid_count FROM imports WHERE id = r.import_id) AS invalid_addresses
    FROM campaign_runs r
    CROSS JOIN LATERAL (SELECT ${sums}, coalesce(sum(hard_bounced), 0)::bigint AS hard_bounced FROM campaign_stats_shards WHERE campaign_id = r.campaign_id) s
    WHERE r.campaign_id = ${campaignId} ORDER BY r.id DESC LIMIT 1`);
  const r = rows[0] as Record<string, unknown> | undefined;
  if (!r) return null;
  const counts = Object.fromEntries(COUNTED.map((c) => [camel(c), Number(r[c])])) as unknown as RunCounts;
  const counted = Object.values(counts).reduce((a, b) => a + b, 0);
  const recipientCount = Number(r.recipient_count);
  const status = r.status as RunState;
  const stopped = status === 'stopped' || status === 'halted';
  const retryable = { failedOrUnsent: counts.failed + counts.unsent, unconfirmed: counts.unconfirmed };
  return {
    runId: Number(r.id),
    status: status === 'stopped' && !r.finished_at ? 'stopping' : status,
    recipientCount,
    counts,
    problems: runHasProblems({ status, recipientCount, counts }),
    notFinished: Math.max(0, recipientCount - counted),
    invalidAddresses: Number(r.invalid_addresses ?? 0),
    startedAt: new Date(r.created_at as string).toISOString(),
    finishedAt: r.finished_at ? new Date(r.finished_at as string).toISOString() : null,
    stoppedAt: r.stopped_at ? new Date(r.stopped_at as string).toISOString() : null,
    canResume: stopped && !!r.finished_at && !r.redacted_at && retryable.failedOrUnsent > 0, // else Resume is nothing_to_retry
    canRetry: (stopped || status === 'done') && !!r.finished_at && !r.redacted_at && retryable.failedOrUnsent + retryable.unconfirmed > 0,
    retryable,
    report: { until: iso(r.report_until), deletedAt: iso(r.redacted_at) },
    halt: status === 'halted' ? { hardBounces: Number(r.halt_hard), sent: Number(r.halt_sent) } : null,
    asOf: new Date(r.as_of as string).toISOString(),
  };
}

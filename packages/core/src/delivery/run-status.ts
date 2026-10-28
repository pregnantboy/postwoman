import { sql } from 'drizzle-orm';
import type { CampaignRunStatus, RunCounts, RunState } from '@postwoman/contracts';
import type { DbWriter } from '../db/index.js';

const COUNTED = ['accepted', 'delivered', 'opened', 'bounced', 'complained', 'rejected', 'failed', 'unsent', 'skipped_blacklisted', 'skipped_unsubscribed', 'invalid', 'unconfirmed'] as const;
const camel = (s: string) => s.replace(/_(\w)/g, (_, c: string) => c.toUpperCase()) as keyof RunCounts;

/**
 * The campaign's latest run and its counts (SA-30 P-9, E15): one run row and the 16 shard rows, on the
 * writer, so it never touches `deliveries` and costs the same at any size. The caller has checked ownership.
 */
export async function runStatus(db: DbWriter, campaignId: number): Promise<CampaignRunStatus | null> {
  const sums = sql.join(COUNTED.map((c) => sql`coalesce(sum(${sql.identifier(c)}), 0)::bigint AS ${sql.identifier(c)}`), sql`, `);
  const { rows } = await db.execute(sql`
    SELECT r.id, r.status, r.recipient_count, r.created_at, r.finished_at, now() AS as_of, s.*
    FROM campaign_runs r
    CROSS JOIN LATERAL (SELECT ${sums} FROM campaign_stats_shards WHERE campaign_id = r.campaign_id) s
    WHERE r.campaign_id = ${campaignId} ORDER BY r.id DESC LIMIT 1`);
  const r = rows[0] as Record<string, unknown> | undefined;
  if (!r) return null;
  const counts = Object.fromEntries(COUNTED.map((c) => [camel(c), Number(r[c])])) as unknown as RunCounts;
  const counted = Object.values(counts).reduce((a, b) => a + b, 0);
  const recipientCount = Number(r.recipient_count);
  return {
    runId: Number(r.id),
    status: r.status as RunState,
    recipientCount,
    counts,
    notFinished: Math.max(0, recipientCount - counted),
    startedAt: new Date(r.created_at as string).toISOString(),
    finishedAt: r.finished_at ? new Date(r.finished_at as string).toISOString() : null,
    asOf: new Date(r.as_of as string).toISOString(),
  };
}

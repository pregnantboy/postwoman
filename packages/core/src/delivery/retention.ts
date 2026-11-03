import { sql } from 'drizzle-orm';
import type { DbWriter } from '../db/index.js';

// Retention (S-062, D-022; SA-54 §7, D-147 (6)): recipient data is deleted 30 days after a campaign's last
// run finished (for a stopped or halted run, from the stop job's finished_at). Legacy: isCampaignRedacted
// (legacy/backend/src/core/middlewares/campaign.middleware.ts:163).

export const REDACTION_JOB = 'redaction';
const KEEP_DAYS = 30;
const BATCH = 10_000;

/** Campaigns whose recipient data is due for deletion `within` days from now. */
export const due = (within: number) => sql`
  SELECT c.id, c.owner_user_id, c.name, r.finished_at + make_interval(days => ${KEEP_DAYS}) AS deletes_at
  FROM campaigns c
  CROSS JOIN LATERAL (SELECT finished_at FROM campaign_runs WHERE campaign_id = c.id ORDER BY id DESC LIMIT 1) r
  WHERE c.status IN ('sent', 'stopped', 'halted') AND c.redacted_at IS NULL AND c.deleted_at IS NULL
    AND r.finished_at < now() - make_interval(days => ${KEEP_DAYS - within})`;

/**
 * jobs:redaction, nightly: deletes each due campaign's `deliveries` and `import_rows` in 10k-row
 * transactions, then sets `redacted_at`. Counts, suppressions, the blacklist and the audit log stay.
 * Resumable: a crash leaves the rest for the next night. Returns the campaigns redacted.
 */
export async function redact(db: DbWriter): Promise<number[]> {
  const campaigns = (await db.execute(due(0))).rows as { id: string }[];
  const done: number[] = [];
  for (const { id } of campaigns) {
    const campaignId = Number(id);
    const first = (await db.execute(sql`SELECT id, created_at::text AS q FROM campaign_runs WHERE campaign_id = ${campaignId} AND kind = 'initial'`)).rows[0] as
      | { id: string; q: string }
      | undefined;
    // On the unique key (first_run_id, import_row_no, queued_at), so each batch is an index range in one partition.
    if (first) {
      for (;;) {
        const { rowCount } = await db.execute(sql`
          DELETE FROM deliveries WHERE first_run_id = ${first.id} AND queued_at = ${first.q}::timestamptz AND import_row_no IN (
            SELECT import_row_no FROM deliveries WHERE first_run_id = ${first.id} AND queued_at = ${first.q}::timestamptz ORDER BY import_row_no LIMIT ${BATCH})`);
        if (!rowCount) break;
      }
    }
    const imports = (await db.execute(sql`SELECT id FROM imports WHERE campaign_id = ${campaignId}`)).rows as { id: string }[];
    for (const imp of imports) {
      for (;;) {
        const { rowCount } = await db.execute(sql`
          DELETE FROM import_rows WHERE import_id = ${imp.id} AND row_no IN (SELECT row_no FROM import_rows WHERE import_id = ${imp.id} ORDER BY row_no LIMIT ${BATCH})`);
        if (!rowCount) break;
      }
    }
    await db.execute(sql`UPDATE campaigns SET redacted_at = now() WHERE id = ${campaignId}`);
    done.push(campaignId);
  }
  return done;
}

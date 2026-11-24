import { sql } from 'drizzle-orm';
import { type DbWriter, withTx } from '../db/index.js';

// Retention (S-062, D-022; SA-54 §7, D-147 (6)): recipient data is deleted 30 days after a campaign's last
// run finished (for a stopped or halted run, from the stop job's finished_at). Legacy: isCampaignRedacted
// (legacy/backend/src/core/middlewares/campaign.middleware.ts:163).

export const REDACTION_JOB = 'redaction';
const KEEP_DAYS = 30;
const BATCH = 10_000;

/**
 * Campaigns whose recipient data is due for deletion `within` days from now, deleted ones included: the 30 days
 * hold whatever the officer did (D-022, SA-68 §3). The digest leaves deleted campaigns out itself.
 */
export const due = (within: number) => sql`
  SELECT c.id, c.owner_user_id, c.name, r.finished_at + make_interval(days => ${KEEP_DAYS}) AS deletes_at
  FROM campaigns c
  CROSS JOIN LATERAL (SELECT finished_at FROM campaign_runs WHERE campaign_id = c.id ORDER BY id DESC LIMIT 1) r
  WHERE c.status IN ('sent', 'stopped', 'halted') AND c.redacted_at IS NULL
    AND r.finished_at < now() - make_interval(days => ${KEEP_DAYS - within})`;

/** Due tonight: the above, plus deleted drafts, which never sent, so nothing waits for (SA-68 §3). */
const dueTonight = sql`
  SELECT id FROM (${due(0)}) d
  UNION ALL SELECT id FROM campaigns WHERE status = 'draft' AND deleted_at IS NOT NULL AND redacted_at IS NULL`;

const STOP_HOUR_SGT = 5; // D-147 (9): no new campaign after 05:00 SGT; the rest wait for the next night
const sgtHour = (d: Date) => Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Singapore' }).format(d));

/**
 * jobs:redaction, nightly (SA-54 §7). Per campaign: lock it, re-check it's still due (a Resume in the meantime
 * makes it `sending`), set `redacted_at` and commit, so Resume answers 409 and the report 410 from then on;
 * then delete its `deliveries` and `import_rows` in 10k-row statements. A deleted draft goes the night after.
 * Campaigns marked on an earlier night with rows left (a crash, or the time budget mid-way) are finished first.
 * Starts no campaign at or after 05:00 SGT. Counts, suppressions, the blacklist and the audit log stay. Returns
 * the campaigns finished.
 */
export async function redact(db: DbWriter, now: () => Date = () => new Date()): Promise<number[]> {
  // import_rows go last, so a campaign with any left may still have deliveries too.
  const halfDone = sql`
    SELECT c.id FROM campaigns c WHERE c.redacted_at IS NOT NULL
      AND EXISTS (SELECT 1 FROM imports i JOIN import_rows r ON r.import_id = i.id WHERE i.campaign_id = c.id)`;
  const campaigns = (await db.execute(sql`${halfDone} UNION ALL ${dueTonight}`)).rows as { id: string }[];
  const done: number[] = [];
  for (const { id } of campaigns) {
    if (sgtHour(now()) >= STOP_HOUR_SGT) break;
    const campaignId = Number(id);
    const marked = await withTx(db, async (tx) => {
      const { rows } = await tx.execute(sql`SELECT redacted_at FROM campaigns WHERE id = ${campaignId} FOR NO KEY UPDATE`);
      if ((rows[0] as { redacted_at: Date | null } | undefined)?.redacted_at) return true;
      const still = await tx.execute(sql`SELECT 1 FROM (${dueTonight}) d WHERE d.id = ${campaignId}`);
      if (!still.rows.length) return false;
      await tx.execute(sql`UPDATE campaigns SET redacted_at = now() WHERE id = ${campaignId}`);
      return true;
    });
    if (!marked) continue;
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
    // A deleted draft never sent, so its Singpass messages back no link: they go too, before the rows they join (ADR 0006
    // §7). A sent campaign's stay for their links until they expire (singpass/expiry.ts).
    if (!first && (await db.execute(sql`SELECT 1 FROM campaigns WHERE id = ${campaignId} AND status = 'draft'`)).rows.length) {
      for (;;) {
        const { rowCount } = await db.execute(sql`
          DELETE FROM singpass_messages WHERE id IN (SELECT id FROM singpass_messages WHERE campaign_id = ${campaignId} LIMIT ${BATCH})`);
        if (!rowCount) break;
      }
    }
    for (const imp of imports) {
      for (;;) {
        const { rowCount } = await db.execute(sql`
          DELETE FROM import_rows WHERE import_id = ${imp.id} AND row_no IN (SELECT row_no FROM import_rows WHERE import_id = ${imp.id} ORDER BY row_no LIMIT ${BATCH})`);
        if (!rowCount) break;
      }
    }
    done.push(campaignId);
  }
  return done;
}

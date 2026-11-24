import { sql } from 'drizzle-orm';
import type { DbWriter } from '../db/index.js';

// Expiry and tombstones (S-148, ADR 0006 §7, D-186). A Singpass-verified message can be opened for the campaign's
// singpass_retention_days, counted from when sending started (campaigns.sent_at), through the last full day in SGT: sent
// on 24 Nov 2026 with 1 year, it opens until the end of 24 Nov 2027 and expires from 25 Nov 2027 00:00 SGT (UX-73 copy).
// Expiry drops the ciphertext and wrapped key and keeps the row as a tombstone (id, MAC, first open), so the person it
// was for sees "expired" and anyone else "not sent to this Singpass account". Tombstones go a year after expiry.
// No audit row per open or per expiry (CloudTrail has the decrypts).

const BATCH = 10_000;
const TOMBSTONE_DAYS = 365;

/** When a campaign's messages stop opening: 00:00 SGT the day after its last full day. Also used for the page's date. */
const expiresAt = sql`((((c.sent_at AT TIME ZONE 'Asia/Singapore')::date + c.singpass_retention_days + 1)::timestamp) AT TIME ZONE 'Asia/Singapore')`;

/**
 * Nightly, in jobs:redaction. Per due campaign, in 10k-row statements: expire messages still openable, then delete
 * tombstones expired more than a year ago. `now` is for tests. Returns row counts for the job's log line.
 */
export async function expireMessages(db: DbWriter, now: Date = new Date()): Promise<{ expired: number; deleted: number }> {
  const at = now.toISOString();
  let expired = 0;
  let deleted = 0;
  const due = (await db.execute(sql`
    SELECT c.id FROM campaigns c WHERE c.kind = 'singpass' AND c.sent_at IS NOT NULL AND ${expiresAt} <= ${at}::timestamptz
      AND EXISTS (SELECT 1 FROM singpass_messages m WHERE m.campaign_id = c.id AND m.ciphertext IS NOT NULL)`)).rows as { id: string }[];
  for (const { id } of due) {
    for (;;) {
      const { rowCount } = await db.execute(sql`
        UPDATE singpass_messages SET ciphertext = NULL, wrapped_key = NULL, expired_at = ${at}::timestamptz
        WHERE id IN (SELECT id FROM singpass_messages WHERE campaign_id = ${id} AND ciphertext IS NOT NULL LIMIT ${BATCH})`);
      expired += rowCount ?? 0;
      if (!rowCount) break;
    }
  }
  // A campaign's messages all expire the same night, so campaigns pick the tombstones (the campaign_id index, no scan).
  const old = (await db.execute(sql`
    SELECT c.id FROM campaigns c WHERE c.kind = 'singpass' AND c.sent_at IS NOT NULL
      AND ${expiresAt} + make_interval(days => ${TOMBSTONE_DAYS}) <= ${at}::timestamptz
      AND EXISTS (SELECT 1 FROM singpass_messages m WHERE m.campaign_id = c.id)`)).rows as { id: string }[];
  for (const { id } of old) {
    // The count first, so "N of M opened" outlives the tombstones (§6a): the messages the initial run sent.
    await db.execute(sql`
      UPDATE campaigns SET singpass_opened_count = (SELECT count(*) FROM singpass_messages m
        WHERE m.import_id = (SELECT import_id FROM campaign_runs WHERE campaign_id = ${id} AND kind = 'initial') AND m.first_opened_at IS NOT NULL)
      WHERE id = ${id} AND singpass_opened_count IS NULL`);
    for (;;) {
      const { rowCount } = await db.execute(sql`
        DELETE FROM singpass_messages WHERE id IN (SELECT id FROM singpass_messages WHERE campaign_id = ${id}
          AND expired_at <= ${at}::timestamptz - make_interval(days => ${TOMBSTONE_DAYS}) LIMIT ${BATCH})`);
      deleted += rowCount ?? 0;
      if (!rowCount) break;
    }
  }
  return { expired, deleted };
}

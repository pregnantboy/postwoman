import { sql } from 'drizzle-orm';
import type { ListDiff } from '@postwoman/contracts';
import { type DbWriter, type Tx, withTx } from '../db/index.js';
import type { CheckResult } from './import.js';

// The end of jobs:import for a mailing-list upload (S-042, SA-59 §6.2-§6.3): the diff, then `ready`.
// Here rather than in lists/ because the import job calls it, and lists depends on recipients.

const textArray = (values: string[]) => sql`ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(values)}::jsonb))`;
const one = async <T>(db: DbWriter | Tx, q: ReturnType<typeof sql>) => (await db.execute(q)).rows[0] as T | undefined;

type DiffCounts = Omit<ListDiff, 'invalid' | 'duplicate' | 'newColumns' | 'droppedColumns'>;
/** The diff of an import against the list now (SA-59 §6.3): the file's valid first rows full-joined to the members. */
async function computeDiff(tx: Tx, importId: number, listId: number): Promise<DiffCounts> {
  // As markDuplicates: a fresh import has no statistics, and a nested loop over 1M rows takes minutes.
  await tx.execute(sql`SET LOCAL enable_nestloop = off`);
  const r = (await one<Omit<DiffCounts, 'resultAdd' | 'resultReplace' | 'resultRemove'> & { members: number }>(
    tx,
    sql`WITH f AS (SELECT recipient_normalised AS a, params FROM import_rows WHERE import_id = ${importId} AND problem IS NULL),
          m AS (SELECT recipient_normalised AS a, params FROM mailing_list_members WHERE list_id = ${listId}),
          j AS (SELECT f.a AS fa, m.a AS ma, coalesce(f.a, m.a) AS a, (m.params || f.params) IS DISTINCT FROM m.params AS differs FROM f FULL JOIN m ON m.a = f.a)
        SELECT count(*) FILTER (WHERE fa IS NOT NULL)::int AS "inFile",
          count(*) FILTER (WHERE fa IS NOT NULL AND ma IS NULL)::int AS "new",
          count(*) FILTER (WHERE fa IS NOT NULL AND ma IS NOT NULL AND differs)::int AS "changed",
          count(*) FILTER (WHERE fa IS NOT NULL AND ma IS NOT NULL AND NOT differs)::int AS "unchanged",
          count(*) FILTER (WHERE fa IS NULL)::int AS "notInFile",
          count(*) FILTER (WHERE ma IS NOT NULL)::int AS members,
          count(*) FILTER (WHERE fa IS NOT NULL AND EXISTS (SELECT 1 FROM email_blacklist b WHERE b.recipient_normalised = j.a))::int AS "blacklisted",
          count(*) FILTER (WHERE fa IS NOT NULL AND EXISTS (SELECT 1 FROM suppressions s WHERE s.scope_type = 'list' AND s.scope_id = ${listId}
            AND s.lifted_at IS NULL AND s.recipient_normalised = j.a))::int AS "unsubscribed"
        FROM j`,
  ))!;
  const { members: n, ...counts } = r;
  return { ...counts, resultAdd: n + r.new, resultReplace: r.inFile, resultRemove: n - r.changed - r.unchanged };
}

/**
 * The end of jobs:import for a list upload, instead of the campaign flip: in one transaction, the diff
 * against the list's current version, then `ready`. No supersede: several uploads may be ready at once,
 * and the first applied wins (L7). A deleted list fails the import.
 */
export async function finishListImport(db: DbWriter, importId: number, r: CheckResult): Promise<void> {
  await withTx(db, async (tx) => {
    const imp = await one<{ status: string; mailing_list_id: string }>(tx, sql`SELECT status, mailing_list_id FROM imports WHERE id = ${importId} FOR UPDATE`);
    if (imp?.status !== 'processing') return;
    const listId = Number(imp.mailing_list_id);
    const list = await one<{ version: number; columns: string[]; deleted_at: Date | null }>(tx, sql`SELECT version, columns, deleted_at FROM mailing_lists WHERE id = ${listId}`);
    if (!list || list.deleted_at) {
      await tx.execute(sql`UPDATE imports SET status = 'failed', error = 'list_changed', row_count = 0 WHERE id = ${importId}`);
      return;
    }
    const counts = await computeDiff(tx, importId, listId);
    const named = (cols: string[]) => cols.filter((c) => c !== 'recipient');
    const diff: ListDiff = {
      ...counts,
      invalid: r.invalid,
      duplicate: r.duplicates,
      newColumns: named(r.columns).filter((c) => !list.columns.includes(c)),
      droppedColumns: list.columns.length ? named(list.columns).filter((c) => !r.columns.includes(c)) : [],
    };
    await tx.execute(sql`
      UPDATE imports SET status = 'ready', row_count = ${r.dataRows}, invalid_count = ${r.invalid}, duplicate_count = ${r.duplicates},
        columns = ${textArray(r.columns)}, empty_counts = ${JSON.stringify(r.emptyCounts)}::jsonb, etag = ${r.etag},
        list_version = ${list.version}, list_diff = ${JSON.stringify(diff)}::jsonb
      WHERE id = ${importId}`);
  });
}


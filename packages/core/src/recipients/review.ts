import { sql, type SQL } from 'drizzle-orm';
import type { DownloadKind, FieldCheck, InvalidReason, RecipientRow, RecipientsReview, ReviewCounts, RowStatus } from '@postwoman/contracts';
import type { Allowlist } from '../allowlist.js';
import type { DbWriter } from '../db/index.js';

// Recipient review (S-041, D-008, D-083, SA-23 P-3, R16-R21). One classification over the campaign's
// ready import feeds the tiles, the lists, the downloads and, at send, eligible_recipients() (S-052a):
// invalid > blacklisted > unsubscribed > duplicate > ok. Blacklist and unsubscribes are joined live,
// because they change after upload. Callers pass the writer: the officer reads this seconds after
// the flip (arch §5.4).

/**
 * Who is left out of a send, in one place, so Review, the send (materialise) and Resume (the retry run)
 * can't drift apart (SA-57): the global blacklist (S-063), then the unsubscribes in the scope the
 * suppression policy enforces for one-off imports (ADR-0003: the officer's own, D-022). Join these to
 * a query with the normalised address in `address`; SKIP_STATUS is then 'blacklisted', 'unsubscribed'
 * or NULL. Aliases `sb` and `ss` are taken.
 */
export const suppressionJoins = (address: SQL, ownerId: number | string): SQL => sql`
  LEFT JOIN email_blacklist sb ON sb.recipient_normalised = ${address}
  LEFT JOIN suppressions ss ON ss.scope_type = 'officer' AND ss.scope_id = ${ownerId} AND ss.lifted_at IS NULL
    AND ss.recipient_normalised = ${address}
    AND EXISTS (SELECT 1 FROM suppression_policy p WHERE p.campaign_target_type = 'import' AND p.records_scope = 'officer' AND p.enforced)`;
export const SKIP_STATUS: SQL = sql`CASE WHEN sb.recipient_normalised IS NOT NULL THEN 'blacklisted' WHEN ss.id IS NOT NULL THEN 'unsubscribed' END`;

/** `import_rows` of one import with a `status` column: invalid, then the skip rule (suppressionJoins), then duplicate. */
export const classifiedRows = (importId: number, ownerId: number): SQL => sql`
  SELECT r.row_no, r.recipient_normalised, r.params, r.reason,
    CASE WHEN r.problem = 'invalid' THEN 'invalid'
         ELSE coalesce(${SKIP_STATUS}, CASE WHEN r.problem = 'duplicate' THEN 'duplicate' ELSE 'ok' END) END AS status
  FROM import_rows r ${suppressionJoins(sql`r.recipient_normalised`, ownerId)}
  WHERE r.import_id = ${importId}`;

/** Statuses that get the email. */
const receives = (keepDuplicates: boolean) => (keepDuplicates ? sql`('ok', 'duplicate')` : sql`('ok')`);

/**
 * eligible_recipients() (arch §6.1 step 3): the rows of the import that get the email, by the same
 * classification as Review, so the send matches the tiles. Columns `row_no`, `recipient_normalised`,
 * `params`. Materialise selects from it; `delivery` never names import_rows (FE-2 C6).
 */
export const eligibleRecipients = (importId: number, ownerId: number, keepDuplicates: boolean): SQL =>
  sql`SELECT row_no, recipient_normalised, params FROM (${classifiedRows(importId, ownerId)}) c WHERE status IN ${receives(keepDuplicates)}`;

/**
 * The rows materialise writes (S-053, SA-53 §8): those that get the email (`queued`) and those Review
 * left out as blacklisted or unsubscribed (`skipped_*`), so the report shows them. Invalid rows and
 * unsent repeats are not recipients and get no row. Columns as eligibleRecipients plus `status`.
 */
export const materialisedRecipients = (importId: number, ownerId: number, keepDuplicates: boolean): SQL => sql`
  SELECT row_no, recipient_normalised, params,
    CASE status WHEN 'blacklisted' THEN 'skipped_blacklisted' WHEN 'unsubscribed' THEN 'skipped_unsubscribed' ELSE 'queued' END AS status
  FROM (${classifiedRows(importId, ownerId)}) c WHERE status IN ('blacklisted', 'unsubscribed') OR status IN ${receives(keepDuplicates)}`;

/**
 * How many rows of the import get the email now (the send's will-receive, D-009), and how many of
 * those are outside the allowlist (D-101 (2); 0 when everyone is allowed).
 */
export async function eligibleCount(
  db: DbWriter,
  input: { importId: number; ownerId: number; keepDuplicates: boolean; allowlist?: Allowlist | null },
): Promise<{ eligible: number; notAllowlisted: number }> {
  const list = input.allowlist;
  const arr = (values: string[]) => sql`ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(values)}::jsonb))`;
  const outside = list
    ? sql`count(*) FILTER (WHERE NOT (recipient_normalised = ANY(${arr(list.exact)}) OR split_part(recipient_normalised, '@', 2) = ANY(${arr(list.domains)})))::int`
    : sql`0`;
  const { rows } = await db.execute(sql`
    SELECT count(*)::int AS eligible, ${outside} AS outside FROM (${eligibleRecipients(input.importId, input.ownerId, input.keepDuplicates)}) e`);
  const r = rows[0] as { eligible: number; outside: number };
  return { eligible: r.eligible, notAllowlisted: r.outside };
}

/** Which of these normalised addresses are on the global blacklist (S-063). */
export async function blacklisted(db: DbWriter, addresses: string[]): Promise<Set<string>> {
  const { rows } = await db.execute(sql`
    SELECT recipient_normalised FROM email_blacklist WHERE recipient_normalised IN (SELECT jsonb_array_elements_text(${JSON.stringify(addresses)}::jsonb))`);
  return new Set((rows as { recipient_normalised: string }[]).map((r) => r.recipient_normalised));
}

interface ReadyImport {
  id: number;
  filename: string;
  rowCount: number;
  columns: string[];
  emptyCounts: Record<string, number>;
}

async function readyImport(db: DbWriter, campaignId: number): Promise<ReadyImport | null> {
  const [row] = (
    await db.execute(sql`
      SELECT id, filename, row_count, columns, empty_counts FROM imports WHERE campaign_id = ${campaignId} AND status = 'ready'`)
  ).rows as { id: string; filename: string; row_count: number; columns: string[]; empty_counts: Record<string, number> }[];
  return row ? { id: Number(row.id), filename: row.filename, rowCount: row.row_count, columns: row.columns, emptyCounts: row.empty_counts } : null;
}

type Raw = { row_no: number; recipient_normalised: string; params: Record<string, string>; reason: InvalidReason | null; status: RowStatus };
const toRow =
  (keepDuplicates: boolean) =>
  (r: Raw): RecipientRow => ({
    rowNo: r.row_no,
    recipient: r.recipient_normalised,
    params: r.params,
    reason: r.reason,
    status: r.status,
    receives: r.status === 'ok' || (keepDuplicates && r.status === 'duplicate'),
  });

/** The review for the campaign's ready import, or null if there is none yet. */
export async function review(
  db: DbWriter,
  input: { campaignId: number; ownerId: number; keepDuplicates: boolean; messageFields: string[] },
): Promise<RecipientsReview | null> {
  const imp = await readyImport(db, input.campaignId);
  if (!imp) return null;
  const rows = classifiedRows(imp.id, input.ownerId);
  const counted = (await db.execute(sql`SELECT status, count(*)::int AS n FROM (${rows}) c GROUP BY status`)).rows as { status: string; n: number }[];
  const count = (s: string) => counted.find((c) => c.status === s)?.n ?? 0;
  const counts: ReviewCounts = {
    willReceive: count('ok') + (input.keepDuplicates ? count('duplicate') : 0),
    invalid: count('invalid'),
    duplicate: count('duplicate'),
    unsubscribed: count('unsubscribed'),
    blacklisted: count('blacklisted'),
  };
  const sample = async (where: SQL, limit: number) =>
    ((await db.execute(sql`SELECT * FROM (${rows}) c WHERE ${where} ORDER BY row_no LIMIT ${limit}`)).rows as Raw[]).map(toRow(input.keepDuplicates));
  // Recomputed from the current message on every read, so editing it after upload needs no re-import (R19).
  const fields: FieldCheck[] = input.messageFields
    .filter((f) => f !== 'recipient')
    .map((field) => ({ field, found: imp.columns.includes(field), empty: imp.emptyCounts[field] ?? 0 }));
  return {
    importId: imp.id,
    filename: imp.filename,
    rowCount: imp.rowCount,
    keepDuplicates: input.keepDuplicates,
    counts,
    fields,
    otherColumns: imp.columns.filter((c) => c !== 'recipient' && !input.messageFields.includes(c)),
    invalidRows: await sample(sql`status = 'invalid'`, 20),
    firstRows: await sample(sql`status IN ${receives(input.keepDuplicates)}`, 5),
  };
}

export const ROWS_LIMIT = 20;

/**
 * Rows in row order (FE-32): the first page, or the page after or before a row number (Previous/Next
 * in the test-send picker), of rows that get the email; or a search ("Find a recipient", J3: an exact
 * address or a spreadsheet row number, no partial match, D-087) over every row, with its status, so
 * "no match" means it really isn't in the file (D-088). Null when there is no ready import.
 */
export async function recipientRows(
  db: DbWriter,
  input: { campaignId: number; ownerId: number; keepDuplicates: boolean; q?: string; after?: number; before?: number; limit?: number },
): Promise<{ importId: number; rows: RecipientRow[] } | null> {
  const imp = await readyImport(db, input.campaignId);
  if (!imp) return null;
  const limit = input.limit ?? ROWS_LIMIT;
  const q = input.q?.trim();
  const where = q
    ? /^\d{1,9}$/.test(q)
      ? sql`row_no = ${Number(q)}`
      : sql`recipient_normalised = ${q.toLowerCase()}`
    : input.before !== undefined
      ? sql`row_no < ${input.before}`
      : sql`row_no > ${input.after ?? 0}`;
  const order = input.before !== undefined && !q ? sql`DESC` : sql`ASC`;
  const found = await db.execute(sql`
    SELECT * FROM (${classifiedRows(imp.id, input.ownerId)}) c WHERE ${where} ${q ? sql`` : sql`AND status IN ${receives(input.keepDuplicates)}`}
    ORDER BY row_no ${order} LIMIT ${limit}`);
  const rows = (found.rows as Raw[]).map(toRow(input.keepDuplicates));
  return { importId: imp.id, rows: input.before !== undefined && !q ? rows.reverse() : rows };
}

/** One row that will receive the email, for a test send's fields (FE-38: params come from the server, never the client). */
export async function recipientRow(db: DbWriter, input: { campaignId: number; ownerId: number; keepDuplicates: boolean; rowNo: number }) {
  const found = await recipientRows(db, { ...input, q: String(input.rowNo), limit: 1 });
  const row = found?.rows[0];
  return row?.receives ? { importId: found!.importId, row } : null;
}

const DOWNLOAD_PAGE = 10_000;

/**
 * One download's rows in keyset pages of 10k (arch §5.2), so a 1M-row file is never built in memory.
 * `empty` is the usable rows with nothing in `field`. Returns null when there is no ready import.
 */
export async function downloadRows(
  db: DbWriter,
  input: { campaignId: number; ownerId: number; kind: DownloadKind; field?: string },
): Promise<{ filename: string; columns: string[]; pages: AsyncGenerator<RecipientRow[]> } | null> {
  const imp = await readyImport(db, input.campaignId);
  if (!imp) return null;
  const where =
    input.kind === 'empty'
      ? sql`status <> 'invalid' AND trim(coalesce(params ->> ${input.field ?? ''}, '')) = ''`
      : sql`status = ${input.kind}`;
  const rows = classifiedRows(imp.id, input.ownerId);
  async function* pages() {
    for (let after = 0; ; ) {
      const page = ((await db.execute(sql`SELECT * FROM (${rows}) c WHERE ${where} AND row_no > ${after} ORDER BY row_no LIMIT ${DOWNLOAD_PAGE}`)).rows as Raw[]).map(toRow(false));
      if (!page.length) return;
      yield page;
      after = page.at(-1)!.rowNo;
    }
  }
  return { filename: imp.filename, columns: imp.columns, pages: pages() };
}

/**
 * One CSV cell. Cells are citizen-supplied and officers open these files in Excel, so anything that
 * starts like a formula (= + - @ tab CR) gets a leading ' (SA-23 R20, CSV injection).
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

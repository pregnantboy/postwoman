import { sql, type SQL } from 'drizzle-orm';
import type { DownloadKind, FieldCheck, InvalidReason, RecipientRow, RecipientsReview, ReviewCounts, RowStatus } from '@postwoman/contracts';
import type { Allowlist } from '../allowlist.js';
import type { DbWriter } from '../db/index.js';

// Recipient review (S-041, D-008, D-083, SA-23 P-3, R16-R21). One classification over the campaign's
// ready import, or a list campaign's members (S-043), feeds the tiles, the lists, the downloads and, at send, eligible_recipients() (S-052a):
// invalid > blacklisted > unsubscribed > duplicate > ok. Blacklist and unsubscribes are joined live,
// because they change after upload. Callers pass the writer: the officer reads this seconds after
// the flip (arch §5.4).

/**
 * Whose unsubscribes a campaign honours (ADR 0003, D-153 (b)): a one-off CSV campaign the officer's
 * (`officer`, owner id), a list campaign the list's (`list`, list id). Each scope is enforced only while
 * its suppression_policy row says so.
 */
export type SkipScope = { type: 'officer' | 'list'; id: number | string };
const POLICY_TARGET = { officer: 'import', list: 'list' } as const;

/**
 * The scope for a campaign row (`target_type`, `mailing_list_id`, `owner_user_id`). This mirrors the seeded
 * suppression_policy (list → list, import → officer): a migration that changes a policy row must change this too.
 */
export const scopeOf = (c: { target_type: string; mailing_list_id: number | string | null; owner_user_id: number | string }): SkipScope =>
  c.target_type === 'list' ? { type: 'list', id: c.mailing_list_id! } : { type: 'officer', id: c.owner_user_id };

/**
 * Who is left out of a send, in one place, so Review, the send (materialise) and Resume (the retry run)
 * can't drift apart (SA-57): the global blacklist (S-063), then the unsubscribes in the campaign's scope
 * (SkipScope). Join these to a query with the normalised address in `address`; SKIP_STATUS is then
 * 'blacklisted', 'unsubscribed' or NULL. Aliases `sb` and `ss` are taken.
 */
export const suppressionJoins = (address: SQL, scope: SkipScope): SQL => sql`
  LEFT JOIN email_blacklist sb ON sb.recipient_normalised = ${address}
  LEFT JOIN suppressions ss ON ss.scope_type = ${scope.type} AND ss.scope_id = ${scope.id} AND ss.lifted_at IS NULL
    AND ss.recipient_normalised = ${address}
    AND EXISTS (SELECT 1 FROM suppression_policy p WHERE p.campaign_target_type = ${POLICY_TARGET[scope.type]} AND p.records_scope = ${scope.type} AND p.enforced)`;
export const SKIP_STATUS: SQL = sql`CASE WHEN sb.recipient_normalised IS NOT NULL THEN 'blacklisted' WHEN ss.id IS NOT NULL THEN 'unsubscribed' END`;

/** `import_rows` of one import with a `status` column: invalid, then the skip rule (suppressionJoins), then duplicate. */
export const classifiedRows = (importId: number, scope: SkipScope): SQL => sql`
  SELECT r.row_no, r.recipient_normalised, r.params, r.reason,
    CASE WHEN r.problem = 'invalid' THEN 'invalid'
         ELSE coalesce(${SKIP_STATUS}, CASE WHEN r.problem = 'duplicate' THEN 'duplicate' ELSE 'ok' END) END AS status
  FROM import_rows r ${suppressionJoins(sql`r.recipient_normalised`, scope)}
  WHERE r.import_id = ${importId}`;

/**
 * A list's members, live, as classifiedRows' columns for a list campaign before it starts (SA-59 §7): no
 * invalid or repeated rows exist in a list, so only the skip rule applies. `row_no` is the position in
 * address order, the numbering the send's snapshot gives them. ponytail: the window numbers the whole
 * list on every read, O(members) per page; a stored position if the test-send picker is slow at 1M.
 */
export const memberRows = (listId: number): SQL => sql`
  SELECT m.row_no, m.recipient_normalised, m.params, NULL::text AS reason, coalesce(${SKIP_STATUS}, 'ok') AS status
  FROM (SELECT row_number() OVER (ORDER BY recipient_normalised)::int AS row_no, recipient_normalised, params
        FROM mailing_list_members WHERE list_id = ${listId}) m
  ${suppressionJoins(sql`m.recipient_normalised`, { type: 'list', id: listId })}`;

/** Statuses that get the email. */
const receives = (keepDuplicates: boolean) => (keepDuplicates ? sql`('ok', 'duplicate')` : sql`('ok')`);

/**
 * The rows materialise writes (S-053, SA-53 §8): those that get the email (`queued`) and those Review
 * left out as blacklisted or unsubscribed (`skipped_*`), so the report shows them. Invalid rows and
 * unsent repeats are not recipients and get no row. Columns `row_no`, `recipient_normalised`, `params`, `status`;
 * `delivery` never names import_rows (FE-2 C6).
 */
export const materialisedRecipients = (importId: number, scope: SkipScope, keepDuplicates: boolean): SQL => sql`
  SELECT row_no, recipient_normalised, params,
    CASE status WHEN 'blacklisted' THEN 'skipped_blacklisted' WHEN 'unsubscribed' THEN 'skipped_unsubscribed' ELSE 'queued' END AS status
  FROM (${classifiedRows(importId, scope)}) c WHERE status IN ('blacklisted', 'unsubscribed') OR status IN ${receives(keepDuplicates)}`;

/**
 * How many of these classified rows (classifiedRows or memberRows) get the email now (the send's
 * will-receive, D-009), by the same classification as Review, so the send matches the tiles; and how many
 * of those are outside the allowlist (D-101 (2); 0 when everyone is allowed).
 */
export async function eligibleCountOf(
  db: DbWriter,
  input: { rows: SQL; keepDuplicates: boolean; allowlist?: Allowlist | null },
): Promise<{ eligible: number; notAllowlisted: number }> {
  const list = input.allowlist;
  const arr = (values: string[]) => sql`ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(values)}::jsonb))`;
  const outside = list
    ? sql`count(*) FILTER (WHERE NOT (recipient_normalised = ANY(${arr(list.exact)}) OR split_part(recipient_normalised, '@', 2) = ANY(${arr(list.domains)})))::int`
    : sql`0`;
  const { rows } = await db.execute(sql`
    SELECT count(*)::int AS eligible, ${outside} AS outside FROM (${input.rows}) e WHERE status IN ${receives(input.keepDuplicates)}`);
  const r = rows[0] as { eligible: number; outside: number };
  return { eligible: r.eligible, notAllowlisted: r.outside };
}

/** Which of these normalised addresses are on the global blacklist (S-063). */
export async function blacklisted(db: DbWriter, addresses: string[]): Promise<Set<string>> {
  const { rows } = await db.execute(sql`
    SELECT recipient_normalised FROM email_blacklist WHERE recipient_normalised IN (SELECT jsonb_array_elements_text(${JSON.stringify(addresses)}::jsonb))`);
  return new Set((rows as { recipient_normalised: string }[]).map((r) => r.recipient_normalised));
}

/** What a campaign sends to now, with its rows classified (classifiedRows or memberRows). */
export interface CampaignSource {
  /** The ready import; 0 for a list campaign, which has none until it starts (SA-59 §3). */
  importId: number;
  listId: number | null;
  /** The file name, or the list's name. */
  filename: string;
  rowCount: number;
  columns: string[];
  emptyCounts: Record<string, number>;
  rows: SQL;
  /** Columns officers never see (D-184): a Singpass-verified campaign's link ids. Sending and the field checks still use them. */
  hidden: string[];
}

/**
 * A list campaign's members, live, through the list scope (SA-59 §7), until it starts: then its
 * snapshot, the campaign's one ready import. A CSV campaign's ready import through the officer's scope.
 * Null when there is no ready import yet, or a draft's list is deleted (`list_missing`).
 */
export async function campaignSource(db: DbWriter, campaignId: number): Promise<CampaignSource | null> {
  const [c] = (
    await db.execute(sql`
      SELECT c.target_type, c.kind, c.mailing_list_id, c.owner_user_id, l.name, l.member_count, l.columns, l.empty_counts, l.deleted_at
      FROM campaigns c LEFT JOIN mailing_lists l ON l.id = c.mailing_list_id WHERE c.id = ${campaignId}`)
  ).rows as {
    target_type: string;
    kind: string;
    mailing_list_id: string | null;
    owner_user_id: string;
    name: string | null;
    member_count: number;
    columns: string[];
    empty_counts: Record<string, number>;
    deleted_at: Date | null;
  }[];
  if (!c) return null;
  const hidden = c.kind === 'singpass' ? ['protectedlink'] : [];
  const [row] = (
    await db.execute(sql`
      SELECT id, filename, row_count, columns, empty_counts, source_list_id FROM imports WHERE campaign_id = ${campaignId} AND status = 'ready'`)
  ).rows as { id: string; filename: string; row_count: number; columns: string[]; empty_counts: Record<string, number>; source_list_id: string | null }[];
  if (c.target_type === 'list' && !row?.source_list_id) {
    if (c.deleted_at) return null;
    const listId = Number(c.mailing_list_id);
    return { importId: 0, listId, filename: c.name!, rowCount: c.member_count, columns: c.columns, emptyCounts: c.empty_counts, rows: memberRows(listId), hidden };
  }
  if (!row) return null;
  const importId = Number(row.id);
  return {
    importId,
    listId: row.source_list_id ? Number(row.source_list_id) : null,
    filename: row.filename,
    rowCount: row.row_count,
    columns: row.columns,
    emptyCounts: row.empty_counts,
    rows: classifiedRows(importId, scopeOf(c)),
    hidden,
  };
}

type Raw = { row_no: number; recipient_normalised: string; params: Record<string, string>; reason: InvalidReason | null; status: RowStatus };
const toRow =
  (keepDuplicates: boolean, hidden: string[] = []) =>
  (r: Raw): RecipientRow => ({
    rowNo: r.row_no,
    recipient: r.recipient_normalised,
    params: hidden.length ? Object.fromEntries(Object.entries(r.params).filter(([k]) => !hidden.includes(k))) : r.params,
    reason: r.reason,
    status: r.status,
    receives: r.status === 'ok' || (keepDuplicates && r.status === 'duplicate'),
  });

/** The review of what the campaign sends to (campaignSource), or null if there is nothing yet. */
export async function review(
  db: DbWriter,
  input: { campaignId: number; keepDuplicates: boolean; messageFields: string[] },
): Promise<RecipientsReview | null> {
  const imp = await campaignSource(db, input.campaignId);
  if (!imp) return null;
  const { rows } = imp;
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
    ((await db.execute(sql`SELECT * FROM (${rows}) c WHERE ${where} ORDER BY row_no LIMIT ${limit}`)).rows as Raw[]).map(toRow(input.keepDuplicates, imp.hidden));
  // Recomputed from the current message on every read, so editing it after upload needs no re-import (R19).
  const fields: FieldCheck[] = input.messageFields
    .filter((f) => f !== 'recipient')
    .map((field) => ({ field, found: imp.columns.includes(field), empty: imp.emptyCounts[field] ?? 0 }));
  return {
    importId: imp.importId,
    listId: imp.listId,
    filename: imp.filename,
    rowCount: imp.rowCount,
    keepDuplicates: input.keepDuplicates,
    counts,
    fields,
    otherColumns: imp.columns.filter((c) => c !== 'recipient' && !input.messageFields.includes(c) && !imp.hidden.includes(c)),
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
  input: { campaignId: number; keepDuplicates: boolean; q?: string; after?: number; before?: number; limit?: number },
): Promise<{ importId: number; rows: RecipientRow[] } | null> {
  const imp = await campaignSource(db, input.campaignId);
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
    SELECT * FROM (${imp.rows}) c WHERE ${where} ${q ? sql`` : sql`AND status IN ${receives(input.keepDuplicates)}`}
    ORDER BY row_no ${order} LIMIT ${limit}`);
  // A test or preview fills a Singpass link with /p/test itself (S-147), so dropping it here loses nothing.
  const rows = (found.rows as Raw[]).map(toRow(input.keepDuplicates, imp.hidden));
  return { importId: imp.importId, rows: input.before !== undefined && !q ? rows.reverse() : rows };
}

/** One row that will receive the email, for a test send's fields (FE-38: params come from the server, never the client). */
export async function recipientRow(db: DbWriter, input: { campaignId: number; keepDuplicates: boolean; rowNo: number }) {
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
  input: { campaignId: number; kind: DownloadKind; field?: string },
): Promise<{ filename: string; columns: string[]; pages: AsyncGenerator<RecipientRow[]> } | null> {
  const imp = await campaignSource(db, input.campaignId);
  if (!imp) return null;
  // not_sent: every row that won't get the email, kept repeats aside (D-184 (1), the Singpass review's one download).
  const keep = input.kind === 'not_sent' && ((await db.execute(sql`SELECT keep_duplicates FROM campaigns WHERE id = ${input.campaignId}`)).rows[0] as { keep_duplicates: boolean } | undefined)?.keep_duplicates;
  const where =
    input.kind === 'empty'
      ? sql`status <> 'invalid' AND trim(coalesce(params ->> ${input.field ?? ''}, '')) = ''`
      : input.kind === 'not_sent'
        ? sql`status <> 'ok' ${keep ? sql`AND status <> 'duplicate'` : sql``}`
        : sql`status = ${input.kind}`;
  const { rows, hidden } = imp;
  async function* pages() {
    for (let after = 0; ; ) {
      const page = ((await db.execute(sql`SELECT * FROM (${rows}) c WHERE ${where} AND row_no > ${after} ORDER BY row_no LIMIT ${DOWNLOAD_PAGE}`)).rows as Raw[]).map(toRow(false, hidden));
      if (!page.length) return;
      yield page;
      after = page.at(-1)!.rowNo;
    }
  }
  // not_sent is row number, email and reason only (D-184 (1)): no other column, so no file value travels with it.
  const columns = input.kind === 'not_sent' ? ['recipient'] : imp.columns.filter((c) => !imp.hidden.includes(c));
  return { filename: imp.filename, columns, pages: pages() };
}

/**
 * One CSV cell. Cells are citizen-supplied and officers open these files in Excel, so anything that
 * starts like a formula (= + - @ tab CR) gets a leading ' (SA-23 R20, CSV injection).
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

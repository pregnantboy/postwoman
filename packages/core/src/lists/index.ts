// Public interface of the lists module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { randomUUID } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import {
  LIST_MAX_MEMBERS,
  LIST_PAGE_SIZE,
  type ImportError,
  type ImportStatus,
  type ListApplyMode,
  type ListDetail,
  type ListDiff,
  type ListImport,
  type ListMember,
  type ListMembersPage,
  type ListSummary,
  type ListUnsubscribesPage,
  type ListUse,
  type RecipientsTarget,
  type StartedImport,
} from '@postwoman/contracts';
import * as admin from '../admin/index.js';
import { type DbWriter, type Tx, withTx } from '../db/index.js';
import { AppError } from '../errors.js';
import type { JobsQueue } from '../queues.js';
import * as recipients from '../recipients/index.js';

// Mailing lists (S-042, S-043; SA-59, D-155). Officer-owned (Q-008a); `team_id` is never written (D-014).
// Members change only through an upload (a file, or a paste the browser turns into a one-column CSV):
// jobs:import checks it, the list finish computes the diff, and nothing changes until the officer applies
// it in one mode (SA-59 §6). No path here reads or writes `suppressions.lifted_at` (L1, ADR 0003 §8).
// Details in audit rows never hold an address (arch §8.3).

const asIso = (d: Date | string) => new Date(d).toISOString();
const textArray = (values: string[]) => sql`ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(values)}::jsonb))`;
const one = async <T>(db: DbWriter | Tx, q: SQL) => (await db.execute(q)).rows[0] as T | undefined;
const all = async <T>(db: DbWriter | Tx, q: SQL) => (await db.execute(q)).rows as T[];

// --- CRUD ------------------------------------------------------------------------------------------

export async function createList(db: DbWriter, input: { ownerId: number; name: string; ip: string | null }): Promise<{ id: number }> {
  return withTx(db, async (tx) => {
    const row = (await one<{ id: string }>(tx, sql`INSERT INTO mailing_lists (owner_user_id, name) VALUES (${input.ownerId}, ${input.name}) RETURNING id`))!;
    const id = Number(row.id);
    await admin.audit(tx, { action: 'list.created', actorUserId: input.ownerId, actorIp: input.ip, resourceType: 'list', resourceId: id, details: { name: input.name } });
    return { id };
  });
}

export async function renameList(db: DbWriter, input: { listId: number; ownerId: number; name: string; ip: string | null }): Promise<void> {
  await withTx(db, async (tx) => {
    await tx.execute(sql`UPDATE mailing_lists SET name = ${input.name}, updated_at = now() WHERE id = ${input.listId}`);
    await admin.audit(tx, { action: 'list.renamed', actorUserId: input.ownerId, actorIp: input.ip, resourceType: 'list', resourceId: input.listId, details: { name: input.name } });
  });
}

type UseRow = { list_id: string; id: string; name: string; status: ListUse['status']; scheduled_at: Date | null };
/** Campaigns using these lists: scheduled or sending ones block delete; drafts are named in its confirm (SA-59 §9). */
async function usesOf(db: DbWriter | Tx, listIds: number[]): Promise<Map<number, ListUse[]>> {
  const rows = await all<UseRow>(
    db,
    sql`SELECT mailing_list_id AS list_id, id, name, status, scheduled_at FROM campaigns
        WHERE mailing_list_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(listIds)}::jsonb)::bigint)
          AND status IN ('draft', 'scheduled', 'sending') AND deleted_at IS NULL ORDER BY id`,
  );
  const out = new Map<number, ListUse[]>();
  for (const r of rows) {
    const use: ListUse = { id: Number(r.id), name: r.name, status: r.status, scheduledAt: r.scheduled_at ? asIso(r.scheduled_at) : null };
    out.set(Number(r.list_id), [...(out.get(Number(r.list_id)) ?? []), use]);
  }
  return out;
}

type ListRow = { id: string; name: string; member_count: number; unsubscribed: number; updated_at: Date; created_at: Date; columns: string[] };
// Members with an active list-scope unsubscribe: the cost follows the unsubscribes, not the members (SA-59 §9).
const listColumns = sql`l.id, l.name, l.member_count, l.updated_at, l.created_at, l.columns,
  (SELECT count(*)::int FROM suppressions s JOIN mailing_list_members m ON m.list_id = l.id AND m.recipient_normalised = s.recipient_normalised
   WHERE s.scope_type = 'list' AND s.scope_id = l.id AND s.lifted_at IS NULL) AS unsubscribed`;
const summary = (r: ListRow, uses: Map<number, ListUse[]>): ListSummary => ({
  id: Number(r.id),
  name: r.name,
  memberCount: r.member_count,
  unsubscribedCount: r.unsubscribed,
  updatedAt: asIso(r.updated_at),
  columns: r.columns,
  usedBy: uses.get(Number(r.id)) ?? [],
});

/** The officer's lists, newest first. */
export async function listLists(db: DbWriter, ownerId: number): Promise<ListSummary[]> {
  const rows = await all<ListRow>(db, sql`SELECT ${listColumns} FROM mailing_lists l WHERE l.owner_user_id = ${ownerId} AND l.deleted_at IS NULL ORDER BY l.created_at DESC, l.id DESC`);
  const uses = await usesOf(db, rows.map((r) => Number(r.id)));
  return rows.map((r) => summary(r, uses));
}

/** One list; the caller has checked ownership (ownsList excludes deleted lists). */
export async function getList(db: DbWriter, listId: number): Promise<ListDetail | null> {
  const r = await one<ListRow>(db, sql`SELECT ${listColumns} FROM mailing_lists l WHERE l.id = ${listId} AND l.deleted_at IS NULL`);
  if (!r) return null;
  const [uses, recent, applying] = await Promise.all([
    usesOf(db, [listId]),
    all<{ id: string; name: string; sent_at: Date; recipient_count: number }>(
      db,
      sql`SELECT c.id, c.name, c.sent_at, coalesce((SELECT sum(recipient_count) FROM campaign_runs WHERE campaign_id = c.id AND kind = 'initial'), 0)::int AS recipient_count
          FROM campaigns c WHERE c.mailing_list_id = ${listId} AND c.sent_at IS NOT NULL AND c.deleted_at IS NULL ORDER BY c.sent_at DESC LIMIT 5`,
    ),
    one<{ id: string; list_mode: ListApplyMode }>(db, sql`SELECT id, list_mode FROM imports WHERE mailing_list_id = ${listId} AND status = 'applying' ORDER BY id DESC LIMIT 1`),
  ]);
  return {
    ...summary(r, uses),
    createdAt: asIso(r.created_at),
    recentCampaigns: recent.map((c) => ({ id: Number(c.id), name: c.name, sentAt: asIso(c.sent_at), recipientCount: c.recipient_count })),
    applying: applying ? { importId: Number(applying.id), mode: applying.list_mode } : null,
  };
}

// Cursor for the members page: the row's added_at as Postgres text (microseconds survive) and its address.
const cursorOf = (r: { added_at_text: string; recipient_normalised: string }) => Buffer.from(JSON.stringify([r.added_at_text, r.recipient_normalised])).toString('base64url');
function readCursor(c: string): [string, string] {
  try {
    const v = JSON.parse(Buffer.from(c, 'base64url').toString('utf8')) as unknown;
    if (Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && typeof v[1] === 'string' && !Number.isNaN(Date.parse(v[0]))) return [v[0], v[1]];
  } catch {
    /* fall through */
  }
  throw new AppError(400, 'api_validation', 'Invalid page', [{ path: 'query', message: 'Invalid cursor' }]);
}

type MemberRow = { recipient_normalised: string; params: Record<string, string>; added_at: Date; added_at_text: string; unsub: boolean; black: boolean };
/**
 * The Recipients tab: newest first, keyset on (added_at, address), Previous/Next (D-155); or one exact
 * address (`q`). Each member says whether it is unsubscribed from the list or blacklisted.
 */
export async function members(db: DbWriter, listId: number, input: { after?: string; before?: string; q?: string }): Promise<ListMembersPage> {
  const key = sql`(m.added_at, m.recipient_normalised)`;
  const where = input.q
    ? sql`m.recipient_normalised = ${input.q.trim().toLowerCase()}`
    : input.after
      ? sql`${key} < (${readCursor(input.after)[0]}::timestamptz, ${readCursor(input.after)[1]})`
      : input.before
        ? sql`${key} > (${readCursor(input.before)[0]}::timestamptz, ${readCursor(input.before)[1]})`
        : sql`true`;
  const backwards = !!input.before && !input.q;
  const rows = await all<MemberRow>(
    db,
    sql`SELECT m.recipient_normalised, m.params, m.added_at, m.added_at::text AS added_at_text,
          EXISTS (SELECT 1 FROM suppressions s WHERE s.scope_type = 'list' AND s.scope_id = ${listId} AND s.lifted_at IS NULL AND s.recipient_normalised = m.recipient_normalised) AS unsub,
          EXISTS (SELECT 1 FROM email_blacklist b WHERE b.recipient_normalised = m.recipient_normalised) AS black
        FROM mailing_list_members m WHERE m.list_id = ${listId} AND ${where}
        ORDER BY m.added_at ${backwards ? sql`ASC` : sql`DESC`}, m.recipient_normalised ${backwards ? sql`ASC` : sql`DESC`} LIMIT ${LIST_PAGE_SIZE + 1}`,
  );
  const more = rows.length > LIST_PAGE_SIZE;
  const page = rows.slice(0, LIST_PAGE_SIZE);
  if (backwards) page.reverse();
  const out: ListMember[] = page.map((r) => ({ recipient: r.recipient_normalised, params: r.params, addedAt: asIso(r.added_at), unsubscribed: r.unsub, blacklisted: r.black }));
  if (input.q || !page.length) return { members: out, next: null, prev: null };
  const first = cursorOf(page[0]!);
  const last = cursorOf(page.at(-1)!);
  return {
    members: out,
    next: backwards || more ? last : null,
    prev: backwards ? (more ? first : null) : input.after ? first : null,
  };
}

/** The Unsubscribed tab: active unsubscribes from this list, newest first, keyset on id. */
export async function unsubscribes(db: DbWriter, listId: number, after?: number): Promise<ListUnsubscribesPage> {
  const rows = await all<{ id: string; recipient_normalised: string; created_at: Date; campaign_id: string | null; campaign_name: string | null; reason: string | null; reason_detail: string | null }>(
    db,
    sql`SELECT s.id, s.recipient_normalised, s.created_at, c.id AS campaign_id, c.name AS campaign_name, s.reason, s.reason_detail
        FROM suppressions s LEFT JOIN campaigns c ON c.id = s.source_campaign_id
        WHERE s.scope_type = 'list' AND s.scope_id = ${listId} AND s.lifted_at IS NULL ${after ? sql`AND s.id < ${after}` : sql``}
        ORDER BY s.id DESC LIMIT ${LIST_PAGE_SIZE + 1}`,
  );
  const page = rows.slice(0, LIST_PAGE_SIZE);
  return {
    items: page.map((r) => ({
      id: Number(r.id),
      recipient: r.recipient_normalised,
      at: asIso(r.created_at),
      campaign: r.campaign_id ? { id: Number(r.campaign_id), name: r.campaign_name! } : null,
      reason: r.reason,
      reasonDetail: r.reason_detail,
    })),
    next: rows.length > LIST_PAGE_SIZE ? Number(page.at(-1)!.id) : null,
  };
}

const pgCode = (err: unknown): unknown =>
  typeof err === 'object' && err !== null ? ((err as { code?: unknown }).code ?? pgCode((err as { cause?: unknown }).cause)) : undefined;

/**
 * Deletes a list (SA-59 §8): 409 `list_in_use` while a scheduled or sending campaign uses it; 409
 * `list_busy` if an apply holds the list past the lock timeout. Members go later, in batches (purgeList);
 * the list's unsubscribes stay (D-155 (1)). Send and schedule take the list FOR KEY SHARE after the
 * campaign, which conflicts with this FOR UPDATE, so a racing send either waits and then sees the list
 * deleted, or commits first and this sees it sending (L6).
 */
export async function deleteList(db: DbWriter, input: { listId: number; ownerId: number; ip: string | null }): Promise<void> {
  try {
    await withTx(db, async (tx) => {
      await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
      const list = await one<{ member_count: number }>(tx, sql`SELECT member_count FROM mailing_lists WHERE id = ${input.listId} AND deleted_at IS NULL FOR UPDATE`);
      if (!list) throw new AppError(404, 'not_found', 'Not found');
      const blocking = ((await usesOf(tx, [input.listId])).get(input.listId) ?? []).filter((u) => u.status !== 'draft');
      if (blocking.length) throw new AppError(409, 'list_in_use', "You can't delete this list yet", undefined, { campaigns: blocking });
      await tx.execute(sql`UPDATE mailing_lists SET deleted_at = now(), updated_at = now() WHERE id = ${input.listId}`);
      await admin.audit(tx, { action: 'list.deleted', actorUserId: input.ownerId, actorIp: input.ip, resourceType: 'list', resourceId: input.listId, details: { memberCount: list.member_count } });
    });
  } catch (err) {
    if (pgCode(err) === '55P03') throw new AppError(409, 'list_busy', 'This list is being updated. Try again in a minute.');
    throw err;
  }
}

export const LIST_PURGE_JOB = 'list-purge';
export const LIST_APPLY_JOB = 'list-apply';
const jobOpts = { attempts: 5, backoff: { type: 'exponential', delay: 5_000 }, removeOnComplete: true, removeOnFail: { count: 1000, age: 7 * 24 * 3600 } };

export async function enqueuePurge(queue: JobsQueue, listId: number): Promise<void> {
  await queue.add(LIST_PURGE_JOB, { listId }, { jobId: `list-purge-${listId}`, ...jobOpts });
}

/** jobs:list-purge: a deleted list's members, 10k per transaction. */
export async function purgeList(db: DbWriter, listId: number): Promise<number> {
  let n = 0;
  for (;;) {
    const { rowCount } = await db.execute(sql`
      DELETE FROM mailing_list_members WHERE list_id = ${listId} AND recipient_normalised IN (
        SELECT recipient_normalised FROM mailing_list_members WHERE list_id = ${listId}
          AND EXISTS (SELECT 1 FROM mailing_lists WHERE id = ${listId} AND deleted_at IS NOT NULL) LIMIT 10000)`);
    if (!rowCount) return n;
    n += rowCount;
  }
}

// --- Uploads, the diff and apply (SA-59 §6) ---------------------------------------------------------

// List uploads live under their list, so the import route can tell from the key alone that it belongs to
// the (owner-checked) list in the path, as campaign uploads do.
const LIST_UPLOAD_KEY = /^lists\/(\d+)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.csv$/;
export const newListUploadKey = (listId: number) => `lists/${listId}/${randomUUID()}.csv`;
export const isListUploadKeyFor = (key: string, listId: number) => LIST_UPLOAD_KEY.exec(key)?.[1] === String(listId);

/** Records an uploaded CSV as a `processing` import of the list; jobs:import checks it. A key used before is a 409. */
export async function startListImport(db: DbWriter, input: { listId: number; key: string; filename: string }): Promise<StartedImport> {
  const row = await one<{ id: string; filename: string; status: ImportStatus }>(
    db,
    sql`INSERT INTO imports (mailing_list_id, s3_key, filename) VALUES (${input.listId}, ${input.key}, ${input.filename})
        ON CONFLICT (s3_key) DO NOTHING RETURNING id, filename, status`,
  );
  if (!row) throw new AppError(409, 'import_exists', 'This file has already been added');
  return { id: Number(row.id), filename: row.filename, status: row.status };
}

/** One upload of the list, as the Add/Replace/Remove dialog polls it; null if it isn't this list's. */
export async function getListImport(db: DbWriter, listId: number, importId: number): Promise<ListImport | null> {
  const r = await one<{ id: string; filename: string; status: ImportStatus; row_count: number; error: ImportError | null; columns: string[]; list_version: number | null; list_diff: ListDiff | null; list_mode: ListApplyMode | null }>(
    db,
    sql`SELECT id, filename, status, row_count, error, columns, list_version, list_diff, list_mode FROM imports WHERE id = ${importId} AND mailing_list_id = ${listId}`,
  );
  return r ? { id: Number(r.id), filename: r.filename, status: r.status, rowCount: r.row_count, error: r.error, columns: r.columns, version: r.list_version, diff: r.list_diff, mode: r.list_mode } : null;
}

/**
 * An upload's invalid rows, for the summary's download (UX-62 diff-add), in keyset pages of 10k. Null if the
 * upload isn't this list's. Its staging rows go once it is applied, so it is downloadable only before saving.
 */
export async function invalidRows(db: DbWriter, listId: number, importId: number): Promise<{ filename: string; columns: string[]; pages: AsyncGenerator<{ rowNo: number; params: Record<string, string>; reason: string }[]> } | null> {
  const imp = await one<{ filename: string; columns: string[] }>(db, sql`SELECT filename, columns FROM imports WHERE id = ${importId} AND mailing_list_id = ${listId}`);
  if (!imp) return null;
  async function* pages() {
    for (let after = 0; ; ) {
      const page = await all<{ row_no: number; params: Record<string, string>; reason: string }>(
        db,
        sql`SELECT row_no, params, reason FROM import_rows WHERE import_id = ${importId} AND problem = 'invalid' AND row_no > ${after} ORDER BY row_no LIMIT 10000`,
      );
      if (!page.length) return;
      yield page.map((r) => ({ rowNo: r.row_no, params: r.params, reason: r.reason }));
      after = page.at(-1)!.row_no;
    }
  }
  return { filename: imp.filename, columns: imp.columns, pages: pages() };
}

/**
 * Accepts an apply (SA-59 §6.4): the import must be `ready` and computed against `version`, which must
 * still be the list's (else 409 `list_changed`, and the page uploads again); the result can't pass the
 * 1M cap. Marks it `applying` with the mode and audits it, with the diff's counts. The caller enqueues
 * jobs:list-apply after the commit.
 */
export async function acceptApply(db: DbWriter, input: { listId: number; importId: number; mode: ListApplyMode; version: number; ownerId: number; ip: string | null }): Promise<void> {
  await withTx(db, async (tx) => {
    const imp = await one<{ status: string; list_version: number; list_diff: ListDiff }>(
      tx,
      sql`SELECT status, list_version, list_diff FROM imports WHERE id = ${input.importId} AND mailing_list_id = ${input.listId} FOR UPDATE`,
    );
    if (!imp) throw new AppError(404, 'not_found', 'Not found');
    if (imp.status !== 'ready') throw new AppError(409, 'not_ready', 'This upload is not ready to save', undefined, { status: imp.status });
    const list = (await one<{ version: number }>(tx, sql`SELECT version FROM mailing_lists WHERE id = ${input.listId}`))!;
    if (imp.list_version !== input.version || list.version !== input.version) throw new AppError(409, 'list_changed', 'The list changed since this file was checked. Upload it again.');
    const d = imp.list_diff;
    const result = { add: d.resultAdd, replace: d.resultReplace, remove: d.resultRemove }[input.mode];
    if (result > LIST_MAX_MEMBERS) throw new AppError(409, 'too_many_members', 'A list can have up to 1,000,000 recipients');
    await tx.execute(sql`UPDATE imports SET status = 'applying', list_mode = ${input.mode} WHERE id = ${input.importId}`);
    const counts = {
      add: { added: d.new, changed: d.changed, removed: 0 },
      replace: { added: d.new, changed: d.changed, removed: d.notInFile },
      remove: { added: 0, changed: 0, removed: d.changed + d.unchanged },
    }[input.mode];
    await admin.audit(tx, {
      action: 'list.members_imported',
      actorUserId: input.ownerId,
      actorIp: input.ip,
      resourceType: 'list',
      resourceId: input.listId,
      details: { importId: input.importId, mode: input.mode, ...counts },
    });
  });
}

export async function enqueueApply(queue: JobsQueue, importId: number): Promise<void> {
  await queue.add(LIST_APPLY_JOB, { importId }, { jobId: `list-apply-${importId}`, ...jobOpts });
}

/**
 * jobs:list-apply, in one transaction (SA-59 §6.4-§6.5), so a snapshot sees the list wholly before or
 * after (L4). The list is locked FOR NO KEY UPDATE: another apply and delete wait, a send's FOR KEY
 * SHARE doesn't. A redelivered job finds the import no longer `applying` and does nothing. Returns the
 * rows touched and the mode, for the timing metric; null if there was nothing to do.
 */
export async function applyImport(db: DbWriter, importId: number): Promise<{ mode: ListApplyMode; members: number } | null> {
  const done = await withTx(db, async (tx) => {
    const imp = await one<{ status: string; mailing_list_id: string; list_version: number; list_mode: ListApplyMode; columns: string[] }>(
      tx,
      sql`SELECT status, mailing_list_id, list_version, list_mode, columns FROM imports WHERE id = ${importId}`,
    );
    if (imp?.status !== 'applying') return null;
    const listId = Number(imp.mailing_list_id);
    const list = await one<{ version: number; columns: string[]; deleted_at: Date | null }>(
      tx,
      sql`SELECT version, columns, deleted_at FROM mailing_lists WHERE id = ${listId} FOR NO KEY UPDATE`,
    );
    // Re-read under the list lock: a second execution of this job waited for the first and finds it applied.
    const again = await one<{ status: string }>(tx, sql`SELECT status FROM imports WHERE id = ${importId} FOR UPDATE`);
    if (again?.status !== 'applying') return null;
    if (!list || list.deleted_at || list.version !== imp.list_version) {
      await tx.execute(sql`UPDATE imports SET status = 'failed', error = 'list_changed' WHERE id = ${importId}`);
      return { mode: imp.list_mode, members: 0 };
    }
    const file = sql`SELECT ${listId}::bigint, recipient_normalised, params, ${importId}::bigint FROM import_rows WHERE import_id = ${importId} AND problem IS NULL`;
    const inFile = sql`EXISTS (SELECT 1 FROM import_rows r WHERE r.import_id = ${importId} AND r.problem IS NULL AND r.recipient_normalised = m.recipient_normalised)`;
    let columns = list.columns;
    if (imp.list_mode === 'add') {
      // The file's columns update a member's, others are kept, so a paste blanks nobody (D-155 (1)); an
      // unchanged member isn't rewritten, so re-uploading the same file writes no dead rows.
      await tx.execute(sql`
        INSERT INTO mailing_list_members (list_id, recipient_normalised, params, source_import_id) ${file}
        ON CONFLICT (list_id, recipient_normalised) DO UPDATE SET params = mailing_list_members.params || EXCLUDED.params, source_import_id = EXCLUDED.source_import_id
        WHERE (mailing_list_members.params || EXCLUDED.params) IS DISTINCT FROM mailing_list_members.params`);
      columns = [...list.columns, ...imp.columns.filter((c) => !list.columns.includes(c))];
    } else if (imp.list_mode === 'replace') {
      // The list becomes the file: each member exactly their row.
      await tx.execute(sql`
        INSERT INTO mailing_list_members (list_id, recipient_normalised, params, source_import_id) ${file}
        ON CONFLICT (list_id, recipient_normalised) DO UPDATE SET params = EXCLUDED.params, source_import_id = EXCLUDED.source_import_id
        WHERE mailing_list_members.params IS DISTINCT FROM EXCLUDED.params`);
      await tx.execute(sql`DELETE FROM mailing_list_members m WHERE m.list_id = ${listId} AND NOT ${inFile}`);
      columns = imp.columns;
    } else {
      await tx.execute(sql`DELETE FROM mailing_list_members m WHERE m.list_id = ${listId} AND ${inFile}`);
    }
    // Empty counts in one pass; a member without a column (added before it existed) counts as blank.
    const stats = (await one<{ n: number; empty: Record<string, number> | null }>(
      tx,
      sql`SELECT (SELECT count(*)::int FROM mailing_list_members WHERE list_id = ${listId}) AS n,
            (SELECT jsonb_object_agg(c, e) FROM (
               SELECT c, count(*) FILTER (WHERE trim(coalesce(m.params ->> c, '')) = '')::int AS e
               FROM mailing_list_members m CROSS JOIN unnest(${textArray(columns)}) c WHERE m.list_id = ${listId} GROUP BY c) x) AS empty`,
    ))!;
    await tx.execute(sql`
      UPDATE mailing_lists SET member_count = ${stats.n}, columns = ${textArray(columns)}, empty_counts = ${JSON.stringify(stats.empty ?? {})}::jsonb,
        version = version + 1, updated_at = now()
      WHERE id = ${listId}`);
    await tx.execute(sql`UPDATE imports SET status = 'applied' WHERE id = ${importId}`);
    return { mode: imp.list_mode, members: stats.n };
  });
  // Staging rows go after the commit, in batches (arch §5.2).
  if (done) await recipients.deleteImportRows(db, importId);
  return done;
}

/** After jobs:list-apply's last attempt: the import fails `internal`; the list is untouched (one transaction). */
export async function abandonApply(db: DbWriter, importId: number): Promise<void> {
  const { rowCount } = await db.execute(sql`UPDATE imports SET status = 'failed', error = 'internal' WHERE id = ${importId} AND status = 'applying'`);
  if (rowCount) await recipients.deleteImportRows(db, importId);
}

/**
 * Uploads nobody applied, a week on (SA-59 §6.4): failed, their staging rows deleted. Their CSVs went
 * when the check finished. Run by the nightly redaction job. Returns how many.
 */
export async function expireUploads(db: DbWriter): Promise<number> {
  const rows = await all<{ id: string }>(
    db,
    sql`UPDATE imports SET status = 'failed', error = 'list_changed' WHERE mailing_list_id IS NOT NULL AND status = 'ready'
        AND created_at < now() - interval '7 days' RETURNING id`,
  );
  for (const r of rows) await recipients.deleteImportRows(db, Number(r.id));
  return rows.length;
}

// --- List campaigns (S-043, SA-59 §7) ---------------------------------------------------------------

/** What the campaign sends to, for the Recipients state. */
export async function targetOf(db: DbWriter | Tx, campaignId: number): Promise<RecipientsTarget> {
  const r = await one<{ target_type: string; id: string | null; name: string | null; member_count: number | null; deleted_at: Date | null; columns: string[] | null }>(
    db,
    sql`SELECT c.target_type, l.id, l.name, l.member_count, l.deleted_at, l.columns FROM campaigns c LEFT JOIN mailing_lists l ON l.id = c.mailing_list_id WHERE c.id = ${campaignId}`,
  );
  if (r?.target_type !== 'list') return { type: 'import' };
  return { type: 'list', listId: Number(r.id), name: r.name!, memberCount: r.member_count!, deleted: !!r.deleted_at, columns: r.columns! };
}

/**
 * Points a draft at its own CSV or at one of the officer's lists (SA-59 §7): an absolute write with no
 * version bump, like keep_duplicates. The CSV import stays, so switching back needs no re-upload. A
 * Singpass-verified campaign takes a CSV only (D-024). The caller has checked the campaign's ownership.
 */
export async function setTarget(
  db: DbWriter,
  input: { campaignId: number; ownerId: number; ip: string | null; target: { type: 'import' } | { type: 'list'; listId: number } },
): Promise<void> {
  await withTx(db, async (tx) => {
    const c = await one<{ status: string; kind: string }>(tx, sql`SELECT status, kind FROM campaigns WHERE id = ${input.campaignId} FOR NO KEY UPDATE`);
    if (!c) throw new AppError(404, 'not_found', 'Not found');
    if (c.status !== 'draft') throw new AppError(409, 'not_editable', 'Only drafts can be edited');
    const t = input.target;
    if (t.type === 'list') {
      if (c.kind === 'singpass') throw new AppError(400, 'list_not_allowed', 'Singpass-verified campaigns take a CSV file only');
      // Another officer's list is the same 404 as a missing one (L8).
      if (!(await recipients.ownsList(tx as unknown as DbWriter, t.listId, input.ownerId))) throw new AppError(404, 'not_found', 'Not found');
    }
    const listId = t.type === 'list' ? t.listId : null;
    await tx.execute(sql`UPDATE campaigns SET target_type = ${t.type}, mailing_list_id = ${listId}, updated_at = now() WHERE id = ${input.campaignId}`);
    await admin.audit(tx, { action: 'campaign.target_set', actorUserId: input.ownerId, actorIp: input.ip, resourceType: 'campaign', resourceId: input.campaignId, details: { type: t.type, listId } });
  });
}

/**
 * At send start (SA-59 §7), inside the send's transaction after the flip lock and the campaign: the
 * list FOR KEY SHARE (it waits for a delete, never for an apply), then the snapshot import, empty and
 * `processing`, which jobs:materialise fills. Null if the list is deleted (`list_missing`).
 */
export async function startSnapshot(tx: Tx, campaignId: number, listId: number): Promise<number | null> {
  const list = await one<{ name: string; deleted_at: Date | null }>(tx, sql`SELECT name, deleted_at FROM mailing_lists WHERE id = ${listId} FOR KEY SHARE`);
  if (!list || list.deleted_at) return null;
  const row = (await one<{ id: string }>(
    tx,
    sql`INSERT INTO imports (campaign_id, source_list_id, filename) VALUES (${campaignId}, ${listId}, ${list.name}) RETURNING id`,
  ))!;
  return Number(row.id);
}

/**
 * Copies the list into its snapshot import, if it is still `processing`: rows 1..n in address order,
 * then `ready` with the list's columns and empty counts, all read by the one statement, so the snapshot
 * is the list wholly before or after any apply (L4). The campaign's other imports are superseded, so it
 * keeps one ready import. The caller holds the flip lock, the campaign and the run (SA-59 §7 lock order).
 * Returns the rows copied and the imports whose rows can go, or null if there was nothing to do.
 */
export async function fillSnapshot(tx: Tx, importId: number): Promise<{ rows: number; superseded: number[] } | null> {
  const imp = await one<{ status: string; campaign_id: string; source_list_id: string | null }>(
    tx,
    sql`SELECT status, campaign_id, source_list_id FROM imports WHERE id = ${importId} FOR UPDATE`,
  );
  if (imp?.status !== 'processing' || !imp.source_list_id) return null;
  const done = (await one<{ n: number }>(
    tx,
    sql`WITH l AS (SELECT columns, empty_counts FROM mailing_lists WHERE id = ${imp.source_list_id}),
          ins AS (INSERT INTO import_rows (import_id, row_no, recipient_normalised, params)
                  SELECT ${importId}, row_number() OVER (ORDER BY recipient_normalised), recipient_normalised, params
                  FROM mailing_list_members WHERE list_id = ${imp.source_list_id} RETURNING 1),
          n AS (SELECT count(*)::int AS n FROM ins)
        UPDATE imports SET status = 'ready', row_count = n.n, columns = l.columns, empty_counts = l.empty_counts
        FROM l, n WHERE imports.id = ${importId} RETURNING n.n`,
  ))!;
  const old = await all<{ id: string }>(
    tx,
    sql`UPDATE imports SET status = 'superseded' WHERE campaign_id = ${imp.campaign_id} AND id <> ${importId} AND status IN ('processing', 'ready', 'failed') RETURNING id`,
  );
  return { rows: done.n, superseded: old.map((o) => Number(o.id)) };
}

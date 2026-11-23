import { pipeline, Transform, type Readable } from 'node:stream';
import { CsvError, parse } from 'csv-parse';
import { sql } from 'drizzle-orm';
import type pg from 'pg';
import { IMPORT_MAX_ROWS, PROTECTED_MAX_ROWS, UPLOAD_MAX_BYTES, type ImportError, type InvalidReason } from '@postwoman/contracts';
import { ALG, ITERATIONS, PAYLOAD } from '@postwoman/crypto-protected';
import { type DbWriter, type Tx, withTx } from '../db/index.js';
import * as identity from '../identity/index.js';
import type { UploadSource } from '../providers/index.js';
import type { JobsQueue } from '../queues.js';
import { finishListImport } from './list-import.js';

// jobs:import (S-040, arch §6.1 step 1, SA-23 R3-R14, IE-20 §1.1). Streams the CSV from S3 into
// import_rows in 10k-row transactions, marks duplicates in SQL, then flips the import to `ready`.
// Legacy parsed with papaparse and failed the whole file on the first bad row
// (legacy/backend/src/core/services/parse-csv.service.ts); here bad rows are kept and flagged.

export const IMPORT_CHUNK_ROWS = 10_000; // IE-21
// Two-int advisory lock namespaces (pg_advisory_lock(ns, id)), so ids of different things can't clash.
const LOCK_IMPORT = 4001; // one run per import, held for the whole job (IE-21)
const LOCK_CAMPAIGN_FLIP = 4002; // serialises the ready/superseded flip per campaign (P-4), and the flip with a send

/** Takes the campaign's flip lock in `tx`: the send route holds it so no import becomes ready mid-send (SA-30 P-2). */
export async function lockCampaignImports(tx: Tx, campaignId: number): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${LOCK_CAMPAIGN_FLIP}, ${campaignId})`);
}

// A record (one row) this long is not a recipient row: usually an unclosed quote swallowing the rest
// of the file. Stops the parser buffering up to 200 MB.
const MAX_RECORD_BYTES = 1024 * 1024;

export interface ImportDeps {
  db: DbWriter;
  /** The writer pool: the run's session lock lives on one dedicated client (IE-21). */
  pool: pg.Pool;
  uploads: UploadSource;
  /** Tests only; the cap is IMPORT_MAX_ROWS (D-022), PROTECTED_MAX_ROWS for a protected campaign (D-164). */
  maxRows?: number;
  /** APP_ORIGIN, for a protected campaign's links (`<origin>/p?id=`, SA-66 §3). */
  appOrigin?: string;
}

/** What a finished check found, for the campaign flip or the list finish. */
export interface CheckResult {
  columns: string[];
  dataRows: number;
  invalid: number;
  duplicates: number;
  emptyCounts: Record<string, number>;
  etag: string | null;
}

export const IMPORT_JOB = 'import';
const JOB_ATTEMPTS = 5;

/**
 * Adds jobs:import, after the import row committed (arch §6.5). The id is per import, no `:` and not
 * all digits (D-084 (6)): a per-campaign id would make BullMQ drop a second upload made while the
 * first runs. Data is the id only, never rows, headers or the file name (IE-21).
 */
export async function enqueueImport(queue: JobsQueue, importId: number) {
  await queue.add(
    IMPORT_JOB,
    { importId },
    {
      jobId: `import-${importId}`,
      attempts: JOB_ATTEMPTS,
      backoff: { type: 'exponential', delay: 5_000 },
      removeOnComplete: true, // a kept job would block re-adding the same id (arch §6.2)
      removeOnFail: { count: 1000, age: 7 * 24 * 3600 },
    },
  );
}

/** A failure the officer can fix; the import ends `failed` with this code (SA-23 R13). */
class ImportFailure extends Error {
  constructor(readonly code: ImportError) {
    super(code);
  }
}

/** Legacy header rule: lower-cased, zero-width spaces and BOM removed (parse-csv.service.ts:40-46). */
// Postgres text and jsonb can't hold NUL, so it goes from headers and cells, as draft saves do (arch §5.1).
const noNul = (s: string) => s.replaceAll('\u0000', '');
export const normaliseHeader = (h: string) => noNul(h).toLowerCase().replace(/[\u200B-\u200D\uFEFF]/g, '');

/**
 * Bytes to text, failing on anything that isn't UTF-8: Windows-1252 and UTF-16 (whose BOM bytes are
 * invalid UTF-8) get `not_utf8` rather than garbled names (D-084 (4)). A UTF-8 BOM is dropped.
 */
function utf8() {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const decode = (chunk?: Buffer) => {
    try {
      return chunk ? decoder.decode(chunk, { stream: true }) : decoder.decode();
    } catch {
      throw new ImportFailure('not_utf8');
    }
  };
  return new Transform({
    readableObjectMode: false,
    transform(chunk: Buffer, _enc, done) {
      try {
        done(null, decode(chunk));
      } catch (err) {
        done(err as Error);
      }
    },
    flush(done) {
      try {
        done(null, decode());
      } catch (err) {
        done(err as Error);
      }
    },
  });
}

// Column names match jsonb_to_recordset's record definition in insertChunk.
interface Row {
  row_no: number;
  recipient_normalised: string;
  params: Record<string, string>;
  problem: 'invalid' | null;
  reason: InvalidReason | null;
}

/** One CSV record (after the header) as a row; `null` for a blank line, which isn't stored. */
export function toRow(record: string[], columns: string[], rowNo: number): Row | null {
  if (record.length === 1 && record[0]!.trim() === '') return null;
  // No prototype, so a column headed __proto__ or constructor is just a column.
  const params: Record<string, string> = Object.create(null);
  columns.forEach((c, i) => (params[c] = noNul(record[i] ?? '')));
  const raw = params.recipient ?? '';
  // The one email check (SA-23 R11, FE-1 3.1), shared with login and test send: ASCII, one @, a real
  // domain. Legacy checked only at send, with validator.isEmail
  // (legacy/worker/src/core/loaders/message-worker/email.class.ts:132-134), and its transactional API
  // with Joi email({ allowUnicode: false }) (email-transactional.routes.ts:63-71); this is the stricter, ASCII one.
  const email = identity.normaliseEmail(raw);
  const reason: InvalidReason | null =
    record.length !== columns.length ? 'field_count' : raw.trim() === '' ? 'missing_recipient' : email === null ? 'invalid_email' : null;
  return {
    row_no: rowNo,
    // Legacy normal form, trim + lower case (legacy/backend/src/email/services/email.service.ts:327).
    recipient_normalised: email ?? raw.trim().toLowerCase(),
    params,
    problem: reason ? 'invalid' : null,
    reason,
  };
}

// Arrays go in as one JSON parameter: drizzle's sql`` would spread a JS array into a parameter list.
const textArray = (values: string[]) => sql`ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(values)}::jsonb))`;

// A protected campaign's file is the officer's browser's output, never the officer's own (SA-66 §4.3, §7): exactly this
// header, every value base64url without padding. Anything else is a bug or tampering, so the whole file fails
// `protected_format`, including a raw recipient,password file (M3). The server never sees a password or Message B.
const PROTECTED_HEADER = ['recipient', 'id', 'salt', 'iterations', 'verifier', 'payload'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const B64_16 = /^[A-Za-z0-9_-]{22}$/;
const B64_32 = /^[A-Za-z0-9_-]{43}$/;
const MAX_ITERATIONS = 10_000_000;

interface ProtectedMessage {
  id: string;
  payload: string;
  password_hash: string;
  kdf_params: { alg: typeof ALG; iterations: number; salt: string };
}

/** One sealed row as its link row and its message, or a format failure. */
function sealedRow(record: string[], rowNo: number, origin: string): { row: Row; message: ProtectedMessage } {
  const [recipient = '', id = '', salt = '', iterations = '', verifier = '', payload = ''] = record;
  const n = Number(iterations);
  const ok =
    record.length === PROTECTED_HEADER.length && UUID.test(id) && B64_16.test(salt) && /^\d+$/.test(iterations) &&
    n >= ITERATIONS && n <= MAX_ITERATIONS && B64_32.test(verifier) && PAYLOAD.test(payload);
  if (!ok) throw new ImportFailure('protected_format');
  // An invalid recipient stays an ordinary invalid row (toRow).
  const row = toRow([recipient, `${origin}/p?id=${id}`], ['recipient', 'protectedlink'], rowNo)!;
  return { row, message: { id, payload, password_hash: verifier, kdf_params: { alg: ALG, iterations: n, salt } } };
}

/** One chunk and the progress count in one transaction (R7); "N checked so far" reads row_count. A protected file's messages go in the same one. */
async function insertChunk(db: DbWriter, importId: number, rows: Row[], rowCount: number, emptyCounts: Record<string, number>, messages: ProtectedMessage[] = []) {
  await withTx(db, async (tx) => {
    await tx.execute(sql`
      INSERT INTO import_rows (import_id, row_no, recipient_normalised, params, problem, reason)
      SELECT ${importId}, x.* FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
        AS x(row_no int, recipient_normalised text, params jsonb, problem text, reason text)`);
    // An id already taken belongs to another import (a replayed file): format failure, mapped by the caller.
    if (messages.length) {
      await tx.execute(sql`
        INSERT INTO protected_messages (id, campaign_id, import_id, payload, password_hash, kdf_params)
        SELECT x.id, i.campaign_id, i.id, x.payload, x.password_hash, x.kdf_params
        FROM jsonb_to_recordset(${JSON.stringify(messages)}::jsonb) AS x(id uuid, payload text, password_hash text, kdf_params jsonb)
        CROSS JOIN imports i WHERE i.id = ${importId}`);
    }
    await tx.execute(sql`UPDATE imports SET row_count = ${rowCount}, empty_counts = ${JSON.stringify(emptyCounts)}::jsonb WHERE id = ${importId}`);
  });
}

/**
 * Deletes an import's rows in 10k batches, each its own transaction (no long transactions, arch §5.2), and a protected
 * file's messages with them: callers pass imports that were never sent (failed, superseded, restarted), so no mailed
 * link breaks (SA-66 §7, M5). Redaction deletes import_rows itself and never protected_messages (D-049).
 */
export async function deleteImportRows(db: DbWriter, importId: number) {
  for (;;) {
    const { rowCount } = await db.execute(sql`
      DELETE FROM protected_messages WHERE id IN (SELECT id FROM protected_messages WHERE import_id = ${importId} LIMIT ${IMPORT_CHUNK_ROWS})`);
    if (!rowCount) break;
  }
  for (;;) {
    const { rowCount } = await db.execute(sql`
      DELETE FROM import_rows WHERE import_id = ${importId}
        AND row_no IN (SELECT row_no FROM import_rows WHERE import_id = ${importId} LIMIT ${IMPORT_CHUNK_ROWS})`);
    if (!rowCount) return;
  }
}

/** Ends a `processing` import as failed and drops its rows; an import already ready or failed is left alone. */
export async function failImport(db: DbWriter, importId: number, code: ImportError) {
  const { rowCount } = await db.execute(
    sql`UPDATE imports SET status = 'failed', error = ${code}, row_count = 0 WHERE id = ${importId} AND status = 'processing'`,
  );
  if (rowCount) await deleteImportRows(db, importId);
}

/**
 * After a job's last attempt: fails the import, unless a run still holds it (a stalled-job retry
 * that kept losing the lock to a live run), which will finish it. ponytail: if that run then dies
 * with no job left, the import stays `processing` until a sweeper exists (arch §7).
 */
export async function abandonImport(deps: ImportDeps, importId: number) {
  const client = await deps.pool.connect();
  try {
    const { rows } = await client.query<{ ok: boolean }>('SELECT pg_try_advisory_lock($1, $2) AS ok', [LOCK_IMPORT, importId]);
    if (!rows[0]?.ok) return;
    try {
      await failImport(deps.db, importId, 'internal');
    } finally {
      await client.query('SELECT pg_advisory_unlock($1, $2)', [LOCK_IMPORT, importId]);
    }
  } finally {
    client.release();
  }
}

/**
 * Streams the file into import_rows; returns the header and data row counts. `alive` throws once the run's lock is gone.
 * `sealed`: a protected campaign's file (SA-66 §7), whose rows become `{ recipient, protectedlink }` plus a message each.
 */
async function load(deps: ImportDeps, importId: number, body: Readable, alive: () => void, sealed = false) {
  const parser = parse({ relax_column_count: true, relax_quotes: true, skip_empty_lines: false, max_record_size: MAX_RECORD_BYTES });
  // pipeline passes an error in any stage (not UTF-8, S3 reset) to the parser, so the loop below throws it.
  pipeline(body, utf8(), parser, () => undefined);
  let columns: string[] | null = null;
  let rowNo = 0; // spreadsheet row: the header is row 1, blank lines count, a quoted multi-line cell is one row (P-13)
  let dataRows = 0;
  let invalid = 0;
  const emptyCounts: Record<string, number> = {};
  let chunk: Row[] = [];
  let messages: ProtectedMessage[] = [];
  const maxRows = deps.maxRows ?? (sealed ? PROTECTED_MAX_ROWS : IMPORT_MAX_ROWS);
  const origin = deps.appOrigin;
  if (sealed && !origin) throw new Error('appOrigin is needed for a protected import');
  const flush = async () => {
    if (!chunk.length) return;
    alive();
    try {
      await insertChunk(deps.db, importId, chunk, dataRows, emptyCounts, messages);
    } catch (err) {
      // drizzle wraps the driver's error in `cause`.
      if ((err as { cause?: { code?: string } }).cause?.code === '23505') throw new ImportFailure('protected_format');
      throw err;
    }
    chunk = [];
    messages = [];
  };
  try {
    for await (const record of parser as AsyncIterable<string[]>) {
      rowNo++;
      if (!columns && sealed) {
        if (record.map(normaliseHeader).join(',') !== PROTECTED_HEADER.join(',')) throw new ImportFailure('protected_format');
        columns = ['recipient', 'protectedlink'];
        continue;
      }
      if (!columns) {
        columns = record.map(normaliseHeader);
        if (!columns.includes('recipient')) {
          await deps.db.execute(sql`UPDATE imports SET columns = ${textArray(columns)} WHERE id = ${importId}`);
          throw new ImportFailure('no_recipient_column');
        }
        continue;
      }
      if (record.length === 1 && record[0]!.trim() === '') continue;
      let row: Row | null;
      if (sealed) {
        const s = sealedRow(record, rowNo, origin!);
        row = s.row;
        messages.push(s.message);
      } else row = toRow(record, columns, rowNo);
      if (!row) continue;
      if (++dataRows > maxRows) throw new ImportFailure('too_many_rows');
      if (row.problem) invalid++;
      else for (const c of columns) if (row.params[c]!.trim() === '') emptyCounts[c] = (emptyCounts[c] ?? 0) + 1;
      chunk.push(row);
      if (chunk.length === IMPORT_CHUNK_ROWS) await flush(); // awaited before reading on: backpressure (R5)
    }
  } finally {
    parser.destroy();
  }
  await flush();
  if (!columns || dataRows === 0) throw new ImportFailure('no_rows');
  return { columns, dataRows, invalid, emptyCounts };
}

/**
 * Runs one import, safely under BullMQ's at-least-once delivery. A run that can't take the import's
 * session lock throws (the job retries later), so a stalled-job retry can't delete rows another run
 * is writing (IE-21). An import no longer `processing` is done: nothing is read. A `processing` one
 * starts over from row 2 (P-5).
 */
export async function runImport(deps: ImportDeps, importId: number): Promise<void> {
  const lock = await deps.pool.connect();
  let lockLost: Error | undefined;
  const onLockError = (err: Error) => (lockLost = err);
  lock.on('error', onLockError);
  try {
    const { rows: got } = await lock.query<{ ok: boolean }>('SELECT pg_try_advisory_lock($1, $2) AS ok', [LOCK_IMPORT, importId]);
    if (!got[0]?.ok) throw new Error(`import ${importId} is running elsewhere`);
    const [imp] = (
      await deps.db.execute(sql`
        SELECT i.campaign_id, i.mailing_list_id, i.s3_key, i.status, c.kind FROM imports i LEFT JOIN campaigns c ON c.id = i.campaign_id WHERE i.id = ${importId}`)
    ).rows as {
      campaign_id: string | null;
      mailing_list_id: string | null;
      s3_key: string;
      status: string;
      kind: string | null;
    }[];
    if (!imp || imp.status !== 'processing') return;
    await deleteImportRows(deps.db, importId);

    let result: Awaited<ReturnType<typeof load>>;
    let etag: string | null = null;
    try {
      const object = await deps.uploads.get(imp.s3_key);
      if (!object) throw new ImportFailure('missing_file');
      etag = object.etag;
      if (object.size > UPLOAD_MAX_BYTES) {
        object.body.destroy();
        throw new ImportFailure('file_too_large');
      }
      result = await load(
        deps,
        importId,
        object.body,
        () => {
          if (lockLost) throw lockLost;
        },
        imp.kind === 'protected',
      );
    } catch (err) {
      if (lockLost) throw lockLost;
      // A file csv-parse can't read: an unclosed quote, or a row over 1 MB (D-087).
      const code = err instanceof ImportFailure ? err.code : err instanceof CsvError ? 'malformed_csv' : null;
      if (!code) throw err;
      await failImport(deps.db, importId, code);
      await deps.uploads.delete(imp.s3_key);
      return;
    }
    if (lockLost) throw lockLost;

    const duplicates = await markDuplicates(deps.db, importId);
    // A list upload ends with its diff instead of the campaign flip (SA-59 §6.2).
    const superseded = imp.mailing_list_id
      ? (await finishListImport(deps.db, importId, { ...result, etag, duplicates }), [])
      : await flip(deps.db, Number(imp.campaign_id), importId, { ...result, etag, duplicates });
    await deps.uploads.delete(imp.s3_key); // after the commit, so a retry never finds rows without a file (IE-20)
    for (const id of superseded) await deleteImportRows(deps.db, id);
  } finally {
    lock.off('error', onLockError);
    // Unlock by ending the session if the lock connection is in doubt; Postgres frees it either way.
    if (lockLost) lock.release(lockLost);
    else {
      await lock.query('SELECT pg_advisory_unlock($1, $2)', [LOCK_IMPORT, importId]).catch(() => undefined);
      lock.release();
    }
  }
}

/**
 * Second and later rows of each address among valid rows, first kept by row number (P-6). A new
 * import id has no statistics yet, so the planner guesses one row and picks a nested loop that
 * re-runs the window per row (minutes at 100k rows); a merge join is O(n log n) whatever it guesses.
 */
function markDuplicates(db: DbWriter, importId: number): Promise<number> {
  return withTx(db, async (tx) => {
    await tx.execute(sql`SET LOCAL enable_nestloop = off`);
    const { rowCount } = await tx.execute(sql`
      UPDATE import_rows r SET problem = 'duplicate'
      FROM (SELECT row_no, row_number() OVER (PARTITION BY recipient_normalised ORDER BY row_no) AS n
            FROM import_rows WHERE import_id = ${importId} AND problem IS NULL) d
      WHERE r.import_id = ${importId} AND r.row_no = d.row_no AND d.n > 1`);
    return rowCount ?? 0;
  });
}

/**
 * The flip (P-4): under a per-campaign lock, this import becomes `ready` and older ready/failed ones
 * `superseded`, unless a newer import exists, in which case this one is `superseded` itself. So an
 * older upload finishing late never replaces a newer one. A campaign no longer a draft (sent while
 * this ran) keeps the import it was sent with, and a deleted one takes none; this one is `superseded` (SA-23, SA-30 R3). Returns
 * the imports whose rows can go.
 */
async function flip(db: DbWriter, campaignId: number, importId: number, r: CheckResult): Promise<number[]> {
  return withTx(db, async (tx) => {
    await lockCampaignImports(tx, campaignId);
    const [me] = (await tx.execute(sql`SELECT status FROM imports WHERE id = ${importId}`)).rows as { status: string }[];
    if (me?.status !== 'processing') return [];
    const [campaign] = (await tx.execute(sql`SELECT status, deleted_at FROM campaigns WHERE id = ${campaignId}`)).rows as { status: string; deleted_at: unknown }[];
    const newer = await tx.execute(sql`
      SELECT 1 FROM imports WHERE campaign_id = ${campaignId} AND id > ${importId} AND status IN ('processing', 'ready', 'failed') LIMIT 1`);
    // A campaign deleted while this ran (S-022, SA-68 §3) takes no new file either; delete holds this lock too.
    if (newer.rows.length || campaign?.status !== 'draft' || campaign.deleted_at) {
      await tx.execute(sql`UPDATE imports SET status = 'superseded' WHERE id = ${importId}`);
      return [importId];
    }
    const old = await tx.execute(sql`
      UPDATE imports SET status = 'superseded' WHERE campaign_id = ${campaignId} AND id < ${importId} AND status IN ('ready', 'failed')
      RETURNING id`);
    // A protected campaign's file is its Message B (SA-66 §8, M8): a new one makes the last test `changed`, so Send asks
    // again (D-106). The hash covers only Message A, so it's marked stale here rather than widened.
    await tx.execute(sql`
      UPDATE campaigns SET last_test_sent_hash = 'stale:import' WHERE id = ${campaignId} AND kind = 'protected' AND last_test_sent_hash IS NOT NULL`);
    await tx.execute(sql`
      UPDATE imports SET status = 'ready', row_count = ${r.dataRows}, invalid_count = ${r.invalid}, duplicate_count = ${r.duplicates},
        columns = ${textArray(r.columns)}, empty_counts = ${JSON.stringify(r.emptyCounts)}::jsonb, etag = ${r.etag}
      WHERE id = ${importId}`);
    return (old.rows as { id: string }[]).map((o) => Number(o.id));
  });
}

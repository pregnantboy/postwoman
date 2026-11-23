import { Readable } from 'node:stream';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createJobsQueue, createRedis, createWriterDb, runMigrations } from '../index.js';
import { abandonImport, enqueueImport, runImport, type ImportDeps } from './index.js';

// jobs:import as server_user (FE-29, SA-23 R3-R14, R23; IE-22 A6-A8). S3 is an in-memory fake.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let owner: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;

const files = new Map<string, Buffer>();
const deleted: string[] = [];
const reads: string[] = [];
let deps: ImportDeps;

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
  deps = {
    db: app.db,
    pool: app.pool,
    uploads: {
      get: async (key) => {
        reads.push(key);
        const file = files.get(key);
        // Small reads, so multi-byte characters and records split across chunks.
        return file ? { body: Readable.from(chunks(file, 7)), size: file.length, etag: '"e"' } : null;
      },
      delete: async (key) => void deleted.push(key),
    },
  };
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

function* chunks(buf: Buffer, n: number) {
  for (let i = 0; i < buf.length; i += n) yield buf.subarray(i, i + n);
}

let campaign: number;
beforeEach(async () => {
  files.clear();
  deleted.length = 0;
  reads.length = 0;
  await q(`DELETE FROM protected_messages`);
  await q(`DELETE FROM imports`);
  await q(`DELETE FROM campaigns`);
  [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, 'Flu') RETURNING id`, [owner]);
});

/** An uploaded file and its `processing` import. */
async function upload(content: string | Buffer, c = campaign) {
  const key = `campaigns/${c}/${crypto.randomUUID()}.csv`;
  files.set(key, Buffer.isBuffer(content) ? content : Buffer.from(content));
  const [{ id }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename) VALUES ($1, $2, 'list.csv') RETURNING id`, [c, key]);
  return { id: Number(id), key };
}
const imp = async (id: number) =>
  (await q(`SELECT status, error, row_count, invalid_count, duplicate_count, columns, empty_counts, etag FROM imports WHERE id = $1`, [id]))[0];
const rows = (id: number) => q(`SELECT row_no, recipient_normalised, params, problem, reason FROM import_rows WHERE import_id = $1 ORDER BY row_no`, [id]);

describe('jobs:import', () => {
  it('a campaign sent while its file was checked keeps the file it was sent with: the new import is superseded, never ready (SA-30 R3)', async () => {
    const sentWith = await upload('recipient\na@example.com\n');
    await runImport(deps, sentWith.id);
    await q(`UPDATE campaigns SET status = 'sending' WHERE id = $1`, [campaign]);
    const late = await upload('recipient\nb@example.com\n');
    await runImport(deps, late.id);
    expect((await imp(sentWith.id)).status).toBe('ready');
    expect((await imp(late.id)).status).toBe('superseded');
    expect(await rows(late.id)).toEqual([]); // its rows go, like any superseded import's
    expect(deleted).toContain(late.key);
  });

  it('a campaign deleted while its file was checked takes no file: the import is superseded and its rows go (SA-68 §3)', async () => {
    const { id } = await upload('recipient\na@example.com');
    await q(`UPDATE campaigns SET deleted_at = now() WHERE id = $1`, [campaign]);
    await runImport(deps, id);
    expect((await imp(id)).status).toBe('superseded');
    expect(await rows(id)).toEqual([]);
  });

  it('flags row problems, keeps spreadsheet row numbers, then flips to ready and deletes the file', async () => {
    const csv = [
      '﻿Recipient,Na​me,Clinic', // row 1: BOM, zero-width space, capitals (legacy header rule)
      'Ann@Example.com ,Ann,Bedok', //        2: kept, normalised
      '', //                                  3: blank line, not stored but counted
      'bob@example.com,"Bob',
      'Tan",', //                             4: a quoted two-line cell is one row; empty clinic
      'not-an-email,Cat,Bedok', //            5: invalid
      ',Dan,Bedok', //                        6: missing recipient
      'eve@example.com,Eve', //               7: wrong number of columns
      'ann@example.com,Ann again,Tampines', //8: duplicate of row 2
      'zoë@example.com,Zoë,Bedok', //          9: non-ASCII local part, invalid (one validator, identity.normaliseEmail)
    ].join('\r\n');
    const { id, key } = await upload(csv);
    await runImport(deps, id);

    expect(await imp(id)).toEqual({
      status: 'ready',
      error: null,
      row_count: 7,
      invalid_count: 4,
      duplicate_count: 1,
      columns: ['recipient', 'name', 'clinic'],
      empty_counts: { clinic: 1 },
      etag: '"e"',
    });
    expect((await rows(id)).map((r) => [r.row_no, r.recipient_normalised, r.problem, r.reason])).toEqual([
      [2, 'ann@example.com', null, null],
      [4, 'bob@example.com', null, null],
      [5, 'not-an-email', 'invalid', 'invalid_email'],
      [6, '', 'invalid', 'missing_recipient'],
      [7, 'eve@example.com', 'invalid', 'field_count'],
      [8, 'ann@example.com', 'duplicate', null],
      [9, 'zoë@example.com', 'invalid', 'invalid_email'],
    ]);
    expect((await rows(id))[1]!.params).toEqual({ recipient: 'bob@example.com', name: 'Bob\r\nTan', clinic: '' });
    expect(deleted).toEqual([key]);
  });

  it('drops NUL bytes from cells and headers; __proto__ is an ordinary column', async () => {
    const { id } = await upload('recipient,__proto__,na\u0000me\nann@exam\u0000ple.com,x,A\u0000nn\n');
    await runImport(deps, id);
    expect(await imp(id)).toMatchObject({ status: 'ready', row_count: 1, invalid_count: 0, columns: ['recipient', '__proto__', 'name'] });
    expect((await rows(id)).map((r) => [r.recipient_normalised, r.params])).toEqual([
      // JSON.parse, because a { __proto__: … } literal sets the prototype instead of a key.
      ['ann@example.com', JSON.parse('{"recipient":"ann@example.com","__proto__":"x","name":"Ann"}')],
    ]);
  });

  it.each<[string, string | Buffer, string, string[]]>([
    ['no recipient column', 'email,name\na@b.sg,A\n', 'no_recipient_column', ['email', 'name']],
    ['a header only', 'recipient,name\n', 'no_rows', []],
    ['an empty file', '', 'no_rows', []],
    ['Windows-1252', Buffer.from('recipient,name\na@b.sg,Ren\xe9e\n', 'latin1'), 'not_utf8', []],
    ['UTF-16 with a BOM', Buffer.from('﻿recipient\na@b.sg\n', 'utf16le'), 'not_utf8', []],
    ['an unclosed quote', 'recipient,name\na@b.sg,"Ann\n', 'malformed_csv', []],
  ])('fails %s with %s, keeps no rows, deletes the file', async (_what, content, error, columns) => {
    const { id, key } = await upload(content);
    await runImport(deps, id);
    expect(await imp(id)).toMatchObject({ status: 'failed', error, row_count: 0, columns });
    expect(await rows(id)).toEqual([]);
    expect(deleted).toEqual([key]);
  });

  it('fails a missing file and one over 200 MB (IE-20 step 3)', async () => {
    const missing = await upload('x');
    files.delete(missing.key);
    await runImport(deps, missing.id);
    expect(await imp(missing.id)).toMatchObject({ status: 'failed', error: 'missing_file' });

    const big = await upload('recipient\na@b.sg\n');
    const get = deps.uploads.get;
    deps.uploads.get = async (k) => ({ ...(await get(k))!, size: 200 * 1024 * 1024 + 1 });
    try {
      await runImport(deps, big.id);
    } finally {
      deps.uploads.get = get;
    }
    expect(await imp(big.id)).toMatchObject({ status: 'failed', error: 'file_too_large' });
  });

  it('stops past the row cap with too_many_rows and keeps nothing (R12)', async () => {
    const { id } = await upload('recipient\na@b.sg\nb@b.sg\nc@b.sg\n');
    await runImport({ ...deps, maxRows: 2 }, id);
    expect(await imp(id)).toMatchObject({ status: 'failed', error: 'too_many_rows' });
    expect(await rows(id)).toEqual([]);
  });

  it('writes in chunks across transactions, with the progress count (R7)', async () => {
    const lines = ['recipient,n', ...Array.from({ length: 25_001 }, (_, i) => `p${i}@example.com,${i}`)];
    const { id } = await upload(lines.join('\n'));
    await runImport(deps, id);
    expect(await imp(id)).toMatchObject({ status: 'ready', row_count: 25_001, invalid_count: 0, duplicate_count: 0 });
    expect(await q(`SELECT max(row_no) AS m, count(*)::int AS n FROM import_rows WHERE import_id = $1`, [id])).toEqual([{ m: 25_002, n: 25_001 }]);
  });

  it('a newer import wins whichever finishes first; old rows go (R4, P-4)', async () => {
    const a = await upload('recipient\nold@example.com\n');
    const b = await upload('recipient\nnew@example.com\n');
    await runImport(deps, b.id); // the newer one finishes first
    await runImport(deps, a.id);
    expect([(await imp(a.id)).status, (await imp(b.id)).status]).toEqual(['superseded', 'ready']);
    expect(await rows(a.id)).toEqual([]);

    const c = await upload('recipient\nnewest@example.com\n');
    await runImport(deps, c.id);
    expect([(await imp(b.id)).status, (await imp(c.id)).status]).toEqual(['superseded', 'ready']);
    expect(await rows(b.id)).toEqual([]);
    expect(await q(`SELECT count(*)::int AS n FROM imports WHERE campaign_id = $1 AND status = 'ready'`, [campaign])).toEqual([{ n: 1 }]);
  });

  it('a job for an import no longer processing does nothing, not even read S3 (R5)', async () => {
    const { id } = await upload('recipient\na@b.sg\n');
    await runImport(deps, id);
    reads.length = 0;
    await runImport(deps, id);
    expect(reads).toEqual([]);
    expect((await imp(id)).status).toBe('ready');
  });

  it('a restarted run replaces partial rows (R5, P-5)', async () => {
    const { id } = await upload('recipient\na@b.sg\nb@b.sg\n');
    await q(`INSERT INTO import_rows (import_id, row_no, recipient_normalised) VALUES ($1, 2, 'stale@x.sg'), ($1, 99, 'stale@x.sg')`, [id]);
    await runImport(deps, id);
    expect((await rows(id)).map((r) => [r.row_no, r.recipient_normalised])).toEqual([
      [2, 'a@b.sg'],
      [3, 'b@b.sg'],
    ]);
  });

  it('two runs of one import at once: one works, the other is refused (IE-21, R5)', async () => {
    const lines = ['recipient', ...Array.from({ length: 30_000 }, (_, i) => `p${i}@example.com`)];
    const { id } = await upload(lines.join('\n'));
    const results = await Promise.allSettled([runImport(deps, id), runImport(deps, id)]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(String((results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason)).toContain('running elsewhere');
    expect(await imp(id)).toMatchObject({ status: 'ready', row_count: 30_000 });
    expect(await q(`SELECT count(*)::int AS n FROM import_rows WHERE import_id = $1`, [id])).toEqual([{ n: 30_000 }]);
  });

  it('after the last attempt, fails the import unless a run still holds it', async () => {
    const { id } = await upload('recipient\na@b.sg\n');
    const holder = await app.pool.connect();
    try {
      await holder.query('SELECT pg_advisory_lock(4001, $1)', [id]);
      await abandonImport(deps, id);
      expect((await imp(id)).status).toBe('processing');
    } finally {
      await holder.query('SELECT pg_advisory_unlock(4001, $1)', [id]);
      holder.release();
    }
    await abandonImport(deps, id);
    expect(await imp(id)).toMatchObject({ status: 'failed', error: 'internal' });
  });

  it('a late abandon after the live run finished leaves the ready import and its rows alone', async () => {
    const { id } = await upload('recipient\na@b.sg\nb@b.sg\n');
    await runImport(deps, id);
    await abandonImport(deps, id);
    expect(await imp(id)).toMatchObject({ status: 'ready', row_count: 2 });
    expect(await rows(id)).toHaveLength(2);
  });
});

describe('enqueueImport (R3, D-084 (6))', () => {
  it('one job per import, id import-<id>, data the id only, removed on completion', async () => {
    const r = await startRedis();
    const redis = createRedis(r.url);
    const queue = createJobsQueue(redis);
    try {
      await enqueueImport(queue, 41);
      await enqueueImport(queue, 42); // a second upload for the same campaign isn't dropped
      const jobs = await queue.getJobs(['waiting']);
      expect(jobs.map((j) => [j.id, j.name, j.data]).sort()).toEqual([
        ['import-41', 'import', { importId: 41 }],
        ['import-42', 'import', { importId: 42 }],
      ]);
      expect(jobs[0]!.opts).toMatchObject({ removeOnComplete: true, removeOnFail: { count: 1000, age: 604800 }, attempts: 5 });
    } finally {
      await queue.close();
      redis.disconnect();
      await r.container.stop();
    }
  });
});

// SA-66 §7: a protected campaign's file is the browser's sealed output (M3, M4, M5).
describe('jobs:import, protected campaign', () => {
  const HEADER = 'recipient,id,salt,iterations,verifier,payload';
  const b64 = (n: number, c = 'A') => c.repeat(n);
  const sealedLine = (recipient: string, id: string = crypto.randomUUID(), iterations = 600000, payload = `v2.${b64(16)}.${b64(40, 'B')}`) =>
    [recipient, id, b64(22), iterations, b64(43, 'C'), payload].join(',');
  const pdeps = () => ({ ...deps, appOrigin: 'https://pw.example.gov.sg' });
  const messages = (id: number) => q(`SELECT id, campaign_id, payload, password_hash, kdf_params FROM protected_messages WHERE import_id = $1 ORDER BY id`, [id]);
  beforeEach(() => q(`UPDATE campaigns SET kind = 'protected' WHERE id = $1`, [campaign]));

  it('M4: rows carry exactly recipient and protectedlink, each link a message of this import; an invalid recipient stays an invalid row', async () => {
    const ids = [crypto.randomUUID(), crypto.randomUUID()];
    const { id, key } = await upload([HEADER, sealedLine('Ann@Example.com', ids[0]), '', sealedLine('not-an-email', ids[1])].join('\r\n'));
    await runImport(pdeps(), id);
    expect(await imp(id)).toMatchObject({ status: 'ready', error: null, row_count: 2, invalid_count: 1, columns: ['recipient', 'protectedlink'] });
    expect((await rows(id)).map((r) => [r.row_no, r.recipient_normalised, r.params, r.reason])).toEqual([
      [2, 'ann@example.com', { recipient: 'Ann@Example.com', protectedlink: `https://pw.example.gov.sg/p?id=${ids[0]}` }, null],
      [4, 'not-an-email', { recipient: 'not-an-email', protectedlink: `https://pw.example.gov.sg/p?id=${ids[1]}` }, 'invalid_email'],
    ]);
    expect((await messages(id)).map((m) => m.id).sort()).toEqual([...ids].sort());
    expect((await messages(id))[0]).toMatchObject({ campaign_id: String(campaign), password_hash: b64(43, 'C'), kdf_params: { alg: 'PBKDF2-SHA256', iterations: 600000, salt: b64(22) } });
    expect(deleted).toEqual([key]);
  });

  it.each([
    ['M3: a raw recipient,password file', 'recipient,password\na@example.com,S1234567D'],
    ['M3: an extra column beside the sealed ones', `${HEADER},name\n${sealedLine('a@example.com')},Ann`],
    ['fewer iterations than 600k', `${HEADER}\n${sealedLine('a@example.com', undefined, 4000)}`],
    ['a payload that is not v2', `${HEADER}\n${sealedLine('a@example.com', undefined, 600000, `v1.${b64(16)}.${b64(40)}`)}`],
    ['an id that is not a lower-case v4 UUID', `${HEADER}\n${sealedLine('a@example.com', crypto.randomUUID().toUpperCase())}`],
    ['a row missing a field', `${HEADER}\na@example.com,${crypto.randomUUID()}`],
  ])('%s fails the whole file protected_format, keeps nothing and deletes the file', async (_, csv) => {
    const { id, key } = await upload(csv);
    await runImport(pdeps(), id);
    expect(await imp(id)).toMatchObject({ status: 'failed', error: 'protected_format', row_count: 0 });
    expect(await rows(id)).toEqual([]);
    expect(await messages(id)).toEqual([]);
    expect(deleted).toEqual([key]);
  });

  it('an id another import already has fails protected_format (a replayed file)', async () => {
    const shared = crypto.randomUUID();
    const first = await upload(`${HEADER}\n${sealedLine('a@example.com', shared)}`);
    await runImport(pdeps(), first.id);
    const second = await upload(`${HEADER}\n${sealedLine('b@example.com', shared)}`);
    await runImport(pdeps(), second.id);
    expect(await imp(second.id)).toMatchObject({ status: 'failed', error: 'protected_format' });
    expect(await messages(first.id)).toHaveLength(1);
  });

  it('M5: a newer upload supersedes the older one and its messages go; past the cap is too_many_rows', async () => {
    const first = await upload(`${HEADER}\n${sealedLine('a@example.com')}`);
    await runImport(pdeps(), first.id);
    const second = await upload(`${HEADER}\n${sealedLine('a@example.com')}`);
    await runImport(pdeps(), second.id);
    expect((await imp(first.id)).status).toBe('superseded');
    expect(await messages(first.id)).toEqual([]);
    expect(await messages(second.id)).toHaveLength(1);
    const big = await upload([HEADER, ...['a', 'b', 'c'].map((x) => sealedLine(`${x}@example.com`))].join('\n'));
    await runImport({ ...pdeps(), maxRows: 2 }, big.id);
    expect(await imp(big.id)).toMatchObject({ status: 'failed', error: 'too_many_rows' });
    expect(await messages(big.id)).toEqual([]);
  });

  it('M8: a new upload on a tested protected campaign makes the last test stale; a standard campaign keeps its test', async () => {
    const first = await upload(`${HEADER}\n${sealedLine('a@example.com')}`);
    await runImport(pdeps(), first.id);
    await q(`UPDATE campaigns SET last_test_sent_hash = 'h' WHERE id = $1`, [campaign]);
    const second = await upload(`${HEADER}\n${sealedLine('a@example.com')}`);
    await runImport(pdeps(), second.id);
    expect((await q(`SELECT last_test_sent_hash FROM campaigns WHERE id = $1`, [campaign]))[0].last_test_sent_hash).toBe('stale:import');
    await q(`UPDATE campaigns SET kind = 'standard', last_test_sent_hash = 'h' WHERE id = $1`, [campaign]);
    const third = await upload('recipient\na@example.com');
    await runImport(pdeps(), third.id);
    expect((await q(`SELECT last_test_sent_hash FROM campaigns WHERE id = $1`, [campaign]))[0].last_test_sent_hash).toBe('h');
  });

  it('a standard campaign with the same header is just a CSV', async () => {
    await q(`UPDATE campaigns SET kind = 'standard' WHERE id = $1`, [campaign]);
    const { id } = await upload(`${HEADER}\n${sealedLine('a@example.com')}`);
    await runImport(pdeps(), id);
    expect(await imp(id)).toMatchObject({ status: 'ready', columns: HEADER.split(',') });
    expect(await messages(id)).toEqual([]);
  });
});

import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { UPLOAD_MAX_BYTES, type RecipientRowsPage, type RecipientsReview, type RecipientsState, type UploadUrl } from '@postwoman/contracts';
import { createDb, createRedis, createWriterDb, identity, loadConfig, runMigrations, type JobsQueue, type Uploads } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SESSION_COOKIE } from './auth.js';

// S-040 part 1 as server_user: presigned upload URL and the import row (FE-28). S3 is faked here;
// the signature itself is covered by providers/uploads.test.ts and the browser PUT by e2e-stack.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let db: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
let server: Server;
let base: string;
let a: number;
let b: number;
const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;

const signed: { key: string; size: number }[] = [];
const added: { name: string; data: unknown; jobId?: string }[] = [];
let queueDown = false;
const jobs = {
  add: async (name: string, data: unknown, opts: { jobId?: string }) => {
    if (queueDown) throw new Error('Redis down');
    added.push({ name, data, jobId: opts.jobId });
  },
} as unknown as JobsQueue;
const uploads: Uploads = {
  presignPut: async (key, size) => {
    signed.push({ key, size });
    return { url: `http://s3.test/uploads/${key}?X-Amz-Signature=x`, expiresAt: new Date(Date.now() + 300_000) };
  },
};

beforeAll(async () => {
  pgc = await startPostgres();
  const r = await startRedis();
  stopRedis = () => r.container.stop();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  db = createDb({ DATABASE_URL: pgc.url('server_user'), DATABASE_READ_URL: pgc.url('server_user'), DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1 });
  redis = createRedis(r.url);
  [{ id: a }, { id: b }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg'), ('b@moh.gov.sg') RETURNING id`);
  const config = loadConfig({ DATABASE_URL: pgc.url('server_user') });
  server = createApp({
    logger: pino({ level: 'silent' }),
    auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer: { send: async () => undefined } },
    uploads,
    jobs,
  }).listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server?.close();
  redis?.disconnect();
  await db?.end();
  await stopRedis?.();
  await pgc?.container.stop();
});

let campaign: number;
beforeEach(async () => {
  signed.length = 0;
  added.length = 0;
  queueDown = false;
  await q(`DELETE FROM imports`);
  await q(`DELETE FROM campaigns`);
  [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, 'Flu jab') RETURNING id`, [a]);
});

async function as(userId: number) {
  const { id } = await identity.createSession(redis, userId);
  return (method: string, path: string, body?: unknown, headers: Record<string, string> = { 'x-postwoman-csrf': '1' }) =>
    fetch(`${base}${path}`, {
      method,
      headers: { cookie: `${SESSION_COOKIE}=${id}`, 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
}

describe('upload URL (S-040)', () => {
  it('signs a PUT for exactly the declared size, under the campaign', async () => {
    const res = await (await as(a))('POST', `/api/campaigns/${campaign}/upload`, { filename: 'Flu list.CSV', size: 1234 });
    expect(res.status).toBe(200);
    const body = (await res.json()) as UploadUrl;
    expect(body.key).toMatch(new RegExp(`^campaigns/${campaign}/[0-9a-f-]{36}\\.csv$`));
    expect(body.url).toContain(body.key);
    expect(Date.parse(body.expiresAt)).toBeGreaterThan(Date.now());
    expect(signed).toEqual([{ key: body.key, size: 1234 }]);
    expect(await q(`SELECT count(*)::int AS n FROM imports`)).toEqual([{ n: 0 }]); // nothing until the file is there
  });

  it.each<[Record<string, unknown>, string]>([
    [{ filename: 'list.csv', size: UPLOAD_MAX_BYTES + 1 }, 'over 200 MB'],
    [{ filename: 'list.csv', size: 1.5 }, 'not an integer'],
    [{ filename: 'list.xlsx', size: 10 }, 'not a .csv'],
    [{ filename: 'a\u0000.csv', size: 10 }, 'NUL in the name'],
    [{ filename: `${'x'.repeat(252)}.csv`, size: 10 }, '256 characters'],
    [{ filename: 'list.csv', size: 10, bucket: 'audit' }, 'extra key'],
  ])('refuses %j (%s)', async (body) => {
    expect((await (await as(a))('POST', `/api/campaigns/${campaign}/upload`, body)).status).toBe(400);
    expect(signed).toEqual([]);
  });

  it('an empty file is empty_file, not a size error (D-082)', async () => {
    const res = await (await as(a))('POST', `/api/campaigns/${campaign}/upload`, { filename: 'list.csv', size: 0 });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'empty_file' });
    expect(signed).toEqual([]);
  });

  it('allows exactly 200 MB', async () => {
    expect((await (await as(a))('POST', `/api/campaigns/${campaign}/upload`, { filename: 'list.csv', size: UPLOAD_MAX_BYTES })).status).toBe(200);
  });

  it("another officer's campaign is a 404; no CSRF header is a 403; no session is a 401", async () => {
    const body = { filename: 'list.csv', size: 10 };
    expect((await (await as(b))('POST', `/api/campaigns/${campaign}/upload`, body)).status).toBe(404);
    expect((await (await as(a))('POST', `/api/campaigns/${campaign}/upload`, body, {})).status).toBe(403);
    const anon = await fetch(`${base}/api/campaigns/${campaign}/upload`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-postwoman-csrf': '1' },
      body: JSON.stringify(body),
    });
    expect(anon.status).toBe(401);
    expect(signed).toEqual([]);
  });

  it('only drafts take recipients (409 not_editable)', async () => {
    await q(`UPDATE campaigns SET status = 'sent' WHERE id = $1`, [campaign]);
    const res = await (await as(a))('POST', `/api/campaigns/${campaign}/upload`, { filename: 'list.csv', size: 10 });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'not_editable' });
  });
});

describe('start import (S-040)', () => {
  async function uploaded(call: Awaited<ReturnType<typeof as>>) {
    const { key } = (await (await call('POST', `/api/campaigns/${campaign}/upload`, { filename: 'list.csv', size: 42 })).json()) as UploadUrl;
    return key;
  }

  it('creates a processing import and audits it; the same upload twice is a 409', async () => {
    const call = await as(a);
    const key = await uploaded(call);
    const res = await call('POST', `/api/campaigns/${campaign}/imports`, { key, filename: 'Flu list.csv' });
    expect(res.status).toBe(201);
    const started = (await res.json()) as { id: number };
    expect(started).toEqual({ id: expect.any(Number), filename: 'Flu list.csv', status: 'processing' });
    expect(await q(`SELECT campaign_id, mailing_list_id, s3_key, filename, status FROM imports`)).toEqual([
      { campaign_id: String(campaign), mailing_list_id: null, s3_key: key, filename: 'Flu list.csv', status: 'processing' },
    ]);
    expect(await q(`SELECT actor_user_id, action, resource_type, resource_id, details FROM audit_log WHERE action = 'campaign.recipients_imported' AND resource_id = $1`, [String(campaign)])).toEqual([
      {
        actor_user_id: String(a),
        action: 'campaign.recipients_imported',
        resource_type: 'campaign',
        resource_id: String(campaign),
        details: { importId: started.id, filename: 'Flu list.csv' },
      },
    ]);
    expect(added).toEqual([{ name: 'import', data: { importId: started.id }, jobId: `import-${started.id}` }]);
    const again = await call('POST', `/api/campaigns/${campaign}/imports`, { key, filename: 'Flu list.csv' });
    expect(again.status).toBe(409);
    expect(await again.json()).toMatchObject({ code: 'import_exists' });
    expect(await q(`SELECT count(*)::int AS n FROM imports`)).toEqual([{ n: 1 }]);
  });

  it('if the job cannot be added, the import fails and the officer gets a 503 (SA-23 R2)', async () => {
    const call = await as(a);
    const key = await uploaded(call);
    queueDown = true;
    const res = await call('POST', `/api/campaigns/${campaign}/imports`, { key, filename: 'list.csv' });
    expect(res.status).toBe(503);
    expect(await q(`SELECT status, error FROM imports`)).toEqual([{ status: 'failed', error: 'internal' }]);
  });

  it("refuses a key that isn't this campaign's upload", async () => {
    const call = await as(a);
    const key = await uploaded(call);
    const [{ id: other }] = await q(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, 'Other') RETURNING id`, [a]);
    for (const k of [
      key.replace(`campaigns/${campaign}/`, `campaigns/${other}/`),
      `campaigns/${campaign}/../x.csv`,
      `campaigns/${campaign}/${key.split('/')[2]}x`,
      'uploads/x.csv',
    ]) {
      const res = await call('POST', `/api/campaigns/${campaign}/imports`, { key: k, filename: 'list.csv' });
      expect(res.status, k).toBe(400);
      expect(await res.json()).toMatchObject({ code: 'invalid_upload' });
    }
    // Another campaign of the same officer can't claim it either.
    expect((await call('POST', `/api/campaigns/${other}/imports`, { key, filename: 'list.csv' })).status).toBe(400);
    expect(await q(`SELECT count(*)::int AS n FROM imports`)).toEqual([{ n: 0 }]);
  });

  it("another officer gets a 404; a sent campaign a 409", async () => {
    const key = await uploaded(await as(a));
    expect((await (await as(b))('POST', `/api/campaigns/${campaign}/imports`, { key, filename: 'list.csv' })).status).toBe(404);
    await q(`UPDATE campaigns SET status = 'sent' WHERE id = $1`, [campaign]);
    expect((await (await as(a))('POST', `/api/campaigns/${campaign}/imports`, { key, filename: 'list.csv' })).status).toBe(409);
    expect(await q(`SELECT count(*)::int AS n FROM imports`)).toEqual([{ n: 0 }]);
  });
});

describe('recipients state (FE-30 polling, SA-23 P-14)', () => {
  const add = async (status: string, extra: Record<string, unknown> = {}) => {
    const [{ id }] = await q(
      `INSERT INTO imports (campaign_id, s3_key, filename, status, row_count, error, columns) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [campaign, `campaigns/${campaign}/${crypto.randomUUID()}.csv`, `${status}.csv`, status, extra.rowCount ?? 0, extra.error ?? null, extra.columns ?? []],
    );
    return Number(id);
  };
  const get = async (userId = a) => (await as(userId))('GET', `/api/campaigns/${campaign}/recipients`);
  const state = async () => (await (await get()).json()) as RecipientsState;

  it('nothing uploaded yet', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ target: { type: 'import' }, ready: null, pending: null, fields: [] });
    await q(`INSERT INTO email_templates (campaign_id, params) VALUES ($1, '{recipient,name,clinic}')`, [campaign]);
    expect((await state()).fields).toEqual(['name', 'clinic']);
  });

  it('the ready import stays while a newer one is checked; a failed newer one is shown with it', async () => {
    await add('superseded');
    const ready = await add('ready', { rowCount: 4812, columns: ['recipient', 'name'] });
    const checking = await add('processing', { rowCount: 7100 });
    let body = await state();
    expect(body.ready).toMatchObject({ id: ready, filename: 'ready.csv', status: 'ready', rowCount: 4812, columns: ['recipient', 'name'], error: null });
    expect(body.pending).toMatchObject({ id: checking, status: 'processing', rowCount: 7100 });

    await q(`UPDATE imports SET status = 'failed', error = 'no_recipient_column', columns = '{email,name}' WHERE id = $1`, [checking]);
    body = await state();
    expect(body.ready?.id).toBe(ready);
    expect(body.pending).toMatchObject({ id: checking, status: 'failed', error: 'no_recipient_column', columns: ['email', 'name'] });
  });

  it("another officer's campaign is a 404", async () => {
    expect((await get(b)).status).toBe(404);
  });

  it('Keep <old file> sets a failed replacement aside on the server (D-087)', async () => {
    const ready = await add('ready', { rowCount: 3 });
    const failed = await add('failed', { error: 'no_rows' });
    expect((await (await as(b))('POST', `/api/campaigns/${campaign}/imports/${failed}/dismiss`)).status).toBe(404);
    expect((await (await as(a))('POST', `/api/campaigns/${campaign}/imports/${ready}/dismiss`)).status).toBe(404); // only a failed one
    expect((await (await as(a))('POST', `/api/campaigns/${campaign}/imports/${failed}/dismiss`)).status).toBe(204);
    expect(await state()).toMatchObject({ ready: { id: ready }, pending: null });
  });
});

describe('recipient review (S-041, SA-23 P-3, R16-R20)', () => {
  /** A ready import with rows: [rowNo, address, problem, reason, params]. */
  async function readyImport(rows: [number, string, string | null, string | null, Record<string, string>][], columns = ['recipient', 'name', 'date']) {
    const [{ id }] = await q(
      `INSERT INTO imports (campaign_id, s3_key, filename, status, row_count, columns, empty_counts) VALUES ($1, $2, 'flu-oct.csv', 'ready', $3, $4, $5) RETURNING id`,
      [campaign, `campaigns/${campaign}/${crypto.randomUUID()}.csv`, rows.length, columns, { date: 1 }],
    );
    for (const [rowNo, addr, problem, reason, params] of rows) {
      await q(`INSERT INTO import_rows (import_id, row_no, recipient_normalised, params, problem, reason) VALUES ($1, $2, $3, $4, $5, $6)`, [id, rowNo, addr, params, problem, reason]);
    }
    return Number(id);
  }
  const p = (recipient: string, name = 'A', date = '24 Oct') => ({ recipient, name, date });
  const rows: [number, string, string | null, string | null, Record<string, string>][] = [
    [2, 'ann@example.com', null, null, p('ann@example.com', '=HYPERLINK("x")')],
    [3, 'bob@example.com', null, null, p('bob@example.com', 'Bob', '')],
    [5, 'not-an-email', 'invalid', 'invalid_email', p('not-an-email', '+65 9123')],
    [6, '', 'invalid', 'missing_recipient', p('')],
    [7, 'ann@example.com', 'duplicate', null, p('ann@example.com')],
    [8, 'bounced@example.com', null, null, p('bounced@example.com')],
    [9, 'bounced@example.com', 'duplicate', null, p('bounced@example.com')],
    [10, 'unsub@example.com', null, null, p('unsub@example.com')],
    [11, 'other-unsub@example.com', null, null, p('other-unsub@example.com')],
  ];
  async function seed() {
    await readyImport(rows);
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('bounced@example.com', 'hard_bounce') ON CONFLICT DO NOTHING`);
    await q(`DELETE FROM suppressions`);
    await q(`INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, via) VALUES ('officer', $1, 'unsub@example.com', 'link'), ('officer', $2, 'other-unsub@example.com', 'link')`, [a, b]);
    await q(`INSERT INTO email_templates (campaign_id, params) VALUES ($1, '{recipient,name,clinic}')`, [campaign]);
  }
  const reviewOf = async () => (await (await as(a))('GET', `/api/campaigns/${campaign}/recipients/review`)).json() as Promise<RecipientsReview>;

  it('one status per row with the precedence; every row counted once; blacklist and unsubscribes live', async () => {
    await seed();
    const r = await reviewOf();
    // ann, bob, other-unsub (another officer's unsubscribe doesn't apply, ADR-0003)
    expect(r.counts).toEqual({ willReceive: 3, invalid: 2, duplicate: 1, unsubscribed: 1, blacklisted: 2 });
    expect(r.counts.willReceive + r.counts.invalid + r.counts.duplicate + r.counts.unsubscribed + r.counts.blacklisted).toBe(rows.length);
    expect(r.invalidRows.map((x) => [x.rowNo, x.reason])).toEqual([[5, 'invalid_email'], [6, 'missing_recipient']]);
    expect(r.firstRows.map((x) => x.rowNo)).toEqual([2, 3, 11]);

    // A bounce after upload moves the row without a re-import (R16).
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('bob@example.com', 'complaint')`);
    expect((await reviewOf()).counts).toMatchObject({ willReceive: 2, blacklisted: 3 });
    await q(`DELETE FROM email_blacklist WHERE recipient_normalised = 'bob@example.com'`);
  });

  it('a lifted unsubscribe gets the email again; blacklisted outranks unsubscribed (ADR-0003, D-022)', async () => {
    await seed();
    await q(`UPDATE suppressions SET lifted_at = now() WHERE recipient_normalised = 'unsub@example.com'`);
    expect((await reviewOf()).counts).toMatchObject({ willReceive: 4, unsubscribed: 0 });
    await q(`INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, via) VALUES ('officer', $1, 'bounced@example.com', 'one_click')`, [a]);
    expect((await reviewOf()).counts).toMatchObject({ willReceive: 4, unsubscribed: 0, blacklisted: 2 });
  });

  it('keep repeated addresses: saved as an absolute value, drafts only, no version bump; counts follow', async () => {
    await seed();
    const call = await as(a);
    const [{ version }] = await q(`SELECT version FROM campaigns WHERE id = $1`, [campaign]);
    expect((await call('PUT', `/api/campaigns/${campaign}/recipients/settings`, { keepDuplicates: true })).status).toBe(200);
    const r = await reviewOf();
    expect(r.keepDuplicates).toBe(true);
    // ann's repeat now gets the email; bounced's repeat is still blacklisted, never sent (P-3).
    expect(r.counts).toMatchObject({ willReceive: 4, duplicate: 1, blacklisted: 2 });
    expect(await q(`SELECT version, keep_duplicates FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ version, keep_duplicates: true }]);
    // The message's autosave at the version it read still works (no false 409, R18).
    expect((await call('PUT', `/api/campaigns/${campaign}/message`, { version, subject: 'Hi' })).status).toBe(200);

    expect((await (await as(b))('PUT', `/api/campaigns/${campaign}/recipients/settings`, { keepDuplicates: false })).status).toBe(404);
    expect((await call('PUT', `/api/campaigns/${campaign}/recipients/settings`, { keepDuplicates: 'yes' })).status).toBe(400);
    await q(`UPDATE campaigns SET status = 'sent' WHERE id = $1`, [campaign]);
    expect((await call('PUT', `/api/campaigns/${campaign}/recipients/settings`, { keepDuplicates: false })).status).toBe(409);
  });

  it('the field check follows the current message, with no re-import (R19, D-083 (1))', async () => {
    await seed();
    let r = await reviewOf();
    expect(r.fields).toEqual([
      { field: 'name', found: true, empty: 0 },
      { field: 'clinic', found: false, empty: 0 },
    ]);
    expect(r.otherColumns).toEqual(['date']);
    await q(`UPDATE email_templates SET params = '{recipient,date}' WHERE campaign_id = $1`, [campaign]);
    r = await reviewOf();
    expect(r.fields).toEqual([{ field: 'date', found: true, empty: 1 }]);
    expect(r.otherColumns).toEqual(['name']);
  });

  it('find by exact address or row number, over every row, with its status (D-088)', async () => {
    await seed();
    const call = await as(a);
    const find = async (q: string) =>
      ((await (await call('GET', `/api/campaigns/${campaign}/recipients/rows?q=${encodeURIComponent(q)}`)).json()) as RecipientRowsPage).rows.map((r) => [r.rowNo, r.status, r.receives]);
    expect(await find(' Bob@Example.com ')).toEqual([[3, 'ok', true]]);
    expect(await find('3')).toEqual([[3, 'ok', true]]);
    expect(await find('5')).toEqual([[5, 'invalid', false]]);
    expect(await find('unsub@example.com')).toEqual([[10, 'unsubscribed', false]]);
    expect(await find('ann@example.com')).toEqual([[2, 'ok', true], [7, 'duplicate', false]]);
    expect(await find('nobody@example.com')).toEqual([]);
  });

  it('rows API pages through rows that get the email, forwards and back (FE-32, R21)', async () => {
    await seed();
    const call = await as(a);
    const page = async (query = '') => {
      const res = await call('GET', `/api/campaigns/${campaign}/recipients/rows${query}`);
      return { status: res.status, body: res.status === 200 ? ((await res.json()) as RecipientRowsPage) : null };
    };
    const nos = async (query = '') => (await page(query)).body!.rows.map((r) => r.rowNo);
    const first = await page('?limit=1');
    expect(first.body).toMatchObject({ importId: expect.any(Number), rows: [{ rowNo: 2, recipient: 'ann@example.com', params: { recipient: 'ann@example.com' } }] });
    expect(await nos()).toEqual([2, 3, 11]);
    expect(await nos('?after=2&limit=1')).toEqual([3]);
    expect(await nos('?after=3&limit=1')).toEqual([11]); // skips invalid, repeated, bounced and unsubscribed rows
    expect(await nos('?after=11&limit=1')).toEqual([]);
    expect(await nos('?before=11&limit=1')).toEqual([3]);
    expect(await nos('?before=11')).toEqual([2, 3]);
    expect(await nos('?before=2')).toEqual([]);
    await call('PUT', `/api/campaigns/${campaign}/recipients/settings`, { keepDuplicates: true });
    expect(await nos('?after=3&limit=1')).toEqual([7]); // the repeat now gets the email
    for (const bad of ['?q=a&after=2', '?limit=51', '?after=0', '?after=x', '?page=2']) expect((await page(bad)).status, bad).toBe(400);
    expect((await (await as(b))('GET', `/api/campaigns/${campaign}/recipients/rows`)).status).toBe(404);
  });

  it('rows API before a file is checked is a 404 no_recipients', async () => {
    const res = await (await as(a))('GET', `/api/campaigns/${campaign}/recipients/rows`);
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'no_recipients' });
  });

  it('downloads stream CSV with a reason column and formula cells defused (R20)', async () => {
    await seed();
    const call = await as(a);
    const res = await call('GET', `/api/campaigns/${campaign}/recipients/download?kind=invalid`);
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="flu-oct-invalid.csv"');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.text()).toBe('row,recipient,name,date,reason\r\n5,not-an-email,\'+65 9123,24 Oct,Not a valid email address\r\n6,,A,24 Oct,No email address\r\n');

    const all = await (await call('GET', `/api/campaigns/${campaign}/recipients/download?kind=blacklisted`)).text();
    expect(all.split('\r\n').slice(1, -1).map((l) => l.split(',')[0])).toEqual(['8', '9']);
    const empty = await call('GET', `/api/campaigns/${campaign}/recipients/download?kind=empty&field=date`);
    expect(empty.headers.get('content-disposition')).toBe('attachment; filename="flu-oct-empty-date.csv"');
    expect((await empty.text()).split('\r\n')[1]).toBe('3,bob@example.com,Bob,');
    const dupes = await (await call('GET', `/api/campaigns/${campaign}/recipients/download?kind=duplicate`)).text();
    expect(dupes).toBe('row,recipient,name,date\r\n7,ann@example.com,A,24 Oct\r\n');
    expect((await call('GET', `/api/campaigns/${campaign}/recipients/download?kind=empty`)).status).toBe(400);
    expect((await (await as(b))('GET', `/api/campaigns/${campaign}/recipients/download?kind=invalid`)).status).toBe(404);
  });

  it('a formula in a name is prefixed in the download', async () => {
    await seed();
    await q(`UPDATE import_rows SET problem = 'invalid', reason = 'invalid_email' WHERE row_no = 2`);
    const text = await (await (await as(a))('GET', `/api/campaigns/${campaign}/recipients/download?kind=invalid`)).text();
    expect(text.split('\r\n')[1]).toBe('2,ann@example.com,"\'=HYPERLINK(""x"")",24 Oct,Not a valid email address');
  });

  it('no checked file yet is a 404 no_recipients', async () => {
    const res = await (await as(a))('GET', `/api/campaigns/${campaign}/recipients/review`);
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'no_recipients' });
  });
});

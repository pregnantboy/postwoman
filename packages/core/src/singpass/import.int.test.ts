import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { createFakeKms, startPostgres, type FakeKmsCall, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, loadConfig, runMigrations } from '../index.js';
import { downloadRows, recipientRows, review, runImport, type ImportDeps } from '../recipients/index.js';
import { createSingpassKms, openMessage, type SingpassKms } from './crypto.js';

// S-145 (ADR 0006 §2, N1, N2, N4) as server_user over the fake KMS (S-152): the import seals each row, keeps no NRIC or
// message in clear, and a row that was moved or changed in the database doesn't open.

let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let owner: number;
let campaign: number;
let deps: ImportDeps;
let unlock: SingpassKms;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const files = new Map<string, Buffer>();
const deleted: string[] = [];
const fake = createFakeKms();
fake.server.listen(0);
const kmsUrl = `http://127.0.0.1:${(fake.server.address() as AddressInfo).port}`;
const ORIGIN = 'https://pw.example.gov.sg';
const FILES = 'https://files.example.gov.sg';

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
  const config = loadConfig({ DATABASE_URL: url, KMS_ENDPOINT: kmsUrl, AWS_REGION: 'ap-southeast-1' }, 'worker-jobs');
  unlock = createSingpassKms(config, 'unlock');
  deps = {
    db: app.db,
    pool: app.pool,
    appOrigin: ORIGIN,
    singpass: { kms: createSingpassKms(config, 'worker-jobs'), filesOrigin: FILES },
    uploads: { get: async (key) => (files.has(key) ? { body: Readable.from([files.get(key)!]), size: files.get(key)!.length, etag: '"e"' } : null), delete: async (key) => void deleted.push(key) },
  };
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
  fake.server.close();
});

beforeEach(async () => {
  files.clear();
  deleted.length = 0;
  await fetch(`${kmsUrl}/hooks/reset`, { method: 'POST' });
  for (const t of ['singpass_messages', 'import_rows', 'imports', 'campaigns']) await q(`DELETE FROM ${t}`);
  [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, kind, singpass_retention_days) VALUES ($1, 'Pay', 'singpass', 365) RETURNING id`, [owner]);
});

async function upload(csv: string) {
  const key = `singpass/${campaign}/${crypto.randomUUID()}.csv`;
  files.set(key, Buffer.from(csv));
  const [{ id }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status) VALUES ($1, $2, 'pay.csv', 'processing') RETURNING id`, [campaign, key]);
  return { id: Number(id), key };
}
const imp = async (id: number) => (await q(`SELECT status, error, row_count, invalid_count, duplicate_count, columns FROM imports WHERE id = $1`, [id]))[0];
const rows = (id: number) => q(`SELECT row_no, recipient_normalised, params, problem, reason FROM import_rows WHERE import_id = $1 ORDER BY row_no`, [id]);
const messages = (id: number) =>
  q(`SELECT id, link_id, row_no, id_mac, mac_key, ciphertext, wrapped_key FROM singpass_messages WHERE import_id = $1 ORDER BY row_no`, [id]) as Promise<
    { id: string; link_id: string; row_no: number; id_mac: Buffer; mac_key: number; ciphertext: Buffer; wrapped_key: Buffer }[]
  >;
const open = (m: Awaited<ReturnType<typeof messages>>[number]) =>
  openMessage(unlock, { id: Number(m.id), linkId: m.link_id, macKey: m.mac_key, mac: m.id_mac }, m.ciphertext, m.wrapped_key);

const big = 'x'.repeat(256 * 1024 + 1);
const CSV = [
  'Recipient,NRIC,Message',
  'Ann@Example.com,s0000000a,"<p>Your payslip: $3,360</p><script>alert(1)</script><img src=""https://evil.example/x.png"">"',
  'not-an-email,S0000001B,<p>x</p>',
  'bob@example.com,A123,<p>bad NRIC</p>',
  `cat@example.com,S0000002C,<p>${big}</p>`,
  'dan@example.com,T 000 0003 D,<p>Hi Dan</p>',
].join('\r\n');

describe('jobs:import, Singpass-verified (ADR 0006 §2)', () => {
  it('seals each valid row; import rows carry exactly recipient and a link; problems are row number and reason only; the file goes', async () => {
    const { id, key } = await upload(CSV);
    await runImport(deps, id);
    expect(await imp(id)).toMatchObject({ status: 'ready', error: null, row_count: 5, invalid_count: 3, columns: ['recipient', 'protectedlink'] });
    const r = await rows(id);
    expect(r.map((x) => [x.row_no, x.problem, x.reason])).toEqual([
      [2, null, null],
      [3, 'invalid', 'invalid_email'],
      [4, 'invalid', 'invalid_nric'],
      [5, 'invalid', 'message_too_large'],
      [6, null, null],
    ]);
    for (const x of r) expect(Object.keys(x.params).sort()).toEqual(['protectedlink', 'recipient']);
    const ms = await messages(id);
    expect(ms.map((m) => m.row_no)).toEqual([2, 6]);
    for (const m of ms) expect(r.find((x) => x.row_no === m.row_no)!.params.protectedlink).toBe(`${ORIGIN}/p?id=${m.link_id}`);
    expect(r.filter((x) => x.problem).every((x) => x.params.protectedlink === '')).toBe(true);
    // The message as the citizen will see it: sanitised again here, no script, no foreign image.
    // The script's text stays as inert text, as the email allowlist leaves it (sanitiseUnlocked, D-165).
    expect(await open(ms[0]!)).toBe('<p>Your payslip: $3,360</p>alert(1)');
    expect(await open(ms[1]!)).toBe('<p>Hi Dan</p>');
    // N1: no NRIC or message in clear anywhere in the database.
    const dump = JSON.stringify(await q(`SELECT * FROM import_rows`)) + JSON.stringify(await q(`SELECT * FROM imports`));
    for (const s of ['S0000000A', 's0000000a', 'T0000003D', 'payslip', 'Hi Dan']) expect(dump).not.toContain(s);
    expect(deleted).toEqual([key]);
  });

  it('D-184: the review, the rows and the downloads never show an officer the link; the field check still finds it', async () => {
    const { id } = await upload(CSV);
    await runImport(deps, id);
    const r = (await review(app.db, { campaignId: campaign, keepDuplicates: false, messageFields: ['protectedlink'] }))!;
    expect(r.fields).toEqual([{ field: 'protectedlink', found: true, empty: 0 }]);
    expect(r.otherColumns).toEqual([]);
    for (const row of [...r.firstRows, ...r.invalidRows]) expect(row.params).not.toHaveProperty('protectedlink');
    for (const row of (await recipientRows(app.db, { campaignId: campaign, keepDuplicates: false }))!.rows) expect(row.params).not.toHaveProperty('protectedlink');
    const dl = (await downloadRows(app.db, { campaignId: campaign, kind: 'invalid' }))!;
    expect(dl.columns).toEqual(['recipient']);
    for await (const page of dl.pages) for (const row of page) expect(JSON.stringify(row)).not.toContain('/p?id=');
  });

  it('not_sent: one download of every row that won\'t be sent, row and email only (D-184 (1))', async () => {
    const { id } = await upload(['recipient,nric,message', 'a@example.com,S0000000A,<p>A</p>', 'bad,S0000001B,<p>B</p>', 'a@example.com,S0000000A,<p>again</p>'].join('\n'));
    await runImport(deps, id);
    const dl = (await downloadRows(app.db, { campaignId: campaign, kind: 'not_sent' }))!;
    expect(dl.columns).toEqual(['recipient']);
    const got: [number, string, string | null | undefined][] = [];
    for await (const page of dl.pages) for (const r of page) got.push([r.rowNo, r.status, r.reason]);
    expect(got).toEqual([[3, 'invalid', 'invalid_email'], [4, 'duplicate', null]]);
    await q(`UPDATE campaigns SET keep_duplicates = true WHERE id = $1`, [campaign]);
    const kept = (await downloadRows(app.db, { campaignId: campaign, kind: 'not_sent' }))!;
    const rowsKept: number[] = [];
    for await (const page of kept.pages) for (const r of page) rowsKept.push(r.rowNo);
    expect(rowsKept).toEqual([3]);
  });

  it('N2: any other header fails the whole file singpass_format, keeps nothing and deletes it', async () => {
    for (const csv of ['recipient,fin,message\na@example.com,S0000000A,x', 'recipient,nric\na@example.com,S0000000A', 'recipient,nric,message,name\na@x.sg,S0000000A,x,Ann']) {
      const { id, key } = await upload(csv);
      await runImport(deps, id);
      expect(await imp(id)).toMatchObject({ status: 'failed', error: 'singpass_format', row_count: 0 });
      expect(await rows(id)).toEqual([]);
      expect(await messages(id)).toEqual([]);
      expect(deleted).toContain(key);
    }
  });

  it('N4: a changed id_mac, mac_key, link_id or id, or a ciphertext moved to another row, fails to open', async () => {
    const { id } = await upload(['recipient,nric,message', 'a@example.com,S0000000A,<p>A</p>', 'b@example.com,S0000001B,<p>B</p>'].join('\n'));
    await runImport(deps, id);
    const [a, b] = await messages(id);
    expect(await open(a!)).toBe('<p>A</p>');
    const fails = (p: Promise<unknown>) => p.then(() => 'opened', () => 'refused');
    expect(await fails(open({ ...a!, id_mac: b!.id_mac }))).toBe('refused');
    expect(await fails(open({ ...a!, mac_key: 2 }))).toBe('refused');
    expect(await fails(open({ ...a!, link_id: b!.link_id }))).toBe('refused');
    expect(await fails(open({ ...a!, id: b!.id }))).toBe('refused');
    expect(await fails(open({ ...b!, ciphertext: a!.ciphertext, wrapped_key: a!.wrapped_key }))).toBe('refused');
  });

  it('dedupes on (address, NRIC): a shared inbox keeps both people; the same person twice is a duplicate', async () => {
    const { id } = await upload(['recipient,nric,message', 'home@example.com,S0000000A,<p>1</p>', 'home@example.com,S0000001B,<p>2</p>', 'home@example.com,s0000000a,<p>3</p>'].join('\n'));
    await runImport(deps, id);
    expect((await rows(id)).map((x) => [x.row_no, x.problem])).toEqual([[2, null], [3, null], [4, 'duplicate']]);
    expect(await imp(id)).toMatchObject({ duplicate_count: 1 });
  });

  it('a newer upload supersedes the older and its messages go; a tested campaign\'s last test goes stale (M8)', async () => {
    const first = await upload('recipient,nric,message\na@example.com,S0000000A,<p>A</p>');
    await runImport(deps, first.id);
    await q(`UPDATE campaigns SET last_test_sent_hash = 'h' WHERE id = $1`, [campaign]);
    const second = await upload('recipient,nric,message\na@example.com,S0000000A,<p>A2</p>');
    await runImport(deps, second.id);
    expect((await imp(first.id)).status).toBe('superseded');
    expect(await messages(first.id)).toEqual([]);
    expect(await messages(second.id)).toHaveLength(1);
    expect((await q(`SELECT last_test_sent_hash FROM campaigns WHERE id = $1`, [campaign]))[0].last_test_sent_hash).toBe('stale:import');
  });

  it('KMS sees only {pw_purpose, pw_msg} with the internal id, never a link id; a KMS failure surfaces with no value in its message', async () => {
    const { id } = await upload('recipient,nric,message\na@example.com,S0000000A,<p>A</p>');
    await runImport(deps, id);
    const calls = (await (await fetch(`${kmsUrl}/calls`)).json()) as FakeKmsCall[];
    expect(calls.map((c) => [c.op, c.role])).toEqual([['GenerateMac', 'worker-jobs'], ['GenerateDataKey', 'worker-jobs']]);
    const [m] = await messages(id);
    expect(calls[1]!.context).toEqual({ pw_purpose: 'singpass-message', pw_msg: m!.id });

    await fetch(`${kmsUrl}/hooks/disable`, { method: 'POST', body: JSON.stringify({ keyId: 'arn:aws:kms:ap-southeast-1:000000000000:alias/pw-local-msg' }) });
    const next = await upload('recipient,nric,message\nb@example.com,S0000001B,<p>secret B</p>');
    const err = (await runImport(deps, next.id).catch((e: Error) => e)) as Error;
    expect(err.message).toBe('singpass import failed: DisabledException');
    expect(await imp(next.id)).toMatchObject({ status: 'processing' }); // the job retries; abandonImport fails it after the last try
  });
});

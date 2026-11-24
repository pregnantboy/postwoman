import { Readable } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';
import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, recipients, runMigrations, withTx } from '../index.js';
import * as lists from './index.js';

// Mailing lists as server_user (S-042, S-043; SA-59 §6, §8, §11 L1, L4, L6, L7, L10). S3 is an in-memory fake.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let other: ReturnType<typeof createDb>; // a second pool, for two-connection races
let owner: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const files = new Map<string, Buffer>();
let deps: recipients.ImportDeps;

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  other = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1 });
  [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
  owner = Number(owner);
  deps = {
    db: app.db,
    pool: app.pool,
    uploads: {
      get: async (key) => {
        const file = files.get(key);
        return file ? { body: Readable.from([file]), size: file.length, etag: '"e"' } : null;
      },
      delete: async (key) => void files.delete(key),
    },
  };
});

afterAll(async () => {
  await other?.end();
  await app?.end();
  await pgc?.container.stop();
});

beforeEach(async () => {
  for (const t of ['deliveries', 'campaign_runs', 'import_rows', 'imports', 'mailing_list_members', 'suppressions', 'email_blacklist', 'campaigns', 'mailing_lists']) await q(`DELETE FROM ${t}`);
});

const newList = async (name = 'Flu jab reminders') => (await lists.createList(app.db, { ownerId: owner, name, ip: null })).id;

/** Uploads and checks a CSV for the list; returns the ready import. */
async function check(listId: number, csv: string) {
  const key = lists.newListUploadKey(listId);
  files.set(key, Buffer.from(csv));
  const { id } = await lists.startListImport(app.db, { listId, key, filename: 'flu.csv' });
  await recipients.runImport(deps, id);
  return (await lists.getListImport(app.db, listId, id))!;
}

/** Checks, accepts and applies a CSV in one mode; returns the import as the page would read it. */
async function apply(listId: number, csv: string, mode: 'add' | 'replace' | 'remove') {
  const imp = await check(listId, csv);
  await lists.acceptApply(app.db, { listId, importId: imp.id, mode, version: imp.version!, ownerId: owner, ip: null });
  await lists.applyImport(app.db, imp.id);
  return imp;
}

const membersOf = async (listId: number) =>
  Object.fromEntries((await q(`SELECT recipient_normalised, params FROM mailing_list_members WHERE list_id = $1`, [listId])).map((r) => [r.recipient_normalised, r.params]));
const listRow = async (listId: number) => (await q(`SELECT member_count, version, columns, empty_counts FROM mailing_lists WHERE id = $1`, [listId]))[0];

describe('lists CRUD', () => {
  it('create, rename, the index with counts and campaigns using it; audit rows hold no address', async () => {
    const id = await newList();
    await lists.renameList(app.db, { listId: id, ownerId: owner, name: 'Flu 2026', ip: '203.0.113.9' });
    await apply(id, 'recipient,name\na@example.com,A\nb@example.com,B\n', 'add');
    await q(`INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, via) VALUES ('list', $1, 'a@example.com', 'link'), ('officer', $2, 'b@example.com', 'link')`, [id, owner]);
    const [{ id: draft }] = await q(`INSERT INTO campaigns (owner_user_id, name, target_type, mailing_list_id) VALUES ($1, 'Draft', 'list', $2) RETURNING id`, [owner, id]);
    const [{ id: sched }] = await q(
      `INSERT INTO campaigns (owner_user_id, name, target_type, mailing_list_id, status, scheduled_at) VALUES ($1, 'Later', 'list', $2, 'scheduled', '2026-12-01T01:00:00Z') RETURNING id`,
      [owner, id],
    );
    const [index] = await lists.listLists(app.db, owner);
    expect(index).toMatchObject({ id, name: 'Flu 2026', memberCount: 2, unsubscribedCount: 1, columns: ['recipient', 'name'] });
    expect(index!.usedBy).toEqual([
      { id: Number(draft), name: 'Draft', status: 'draft', scheduledAt: null },
      { id: Number(sched), name: 'Later', status: 'scheduled', scheduledAt: '2026-12-01T01:00:00.000Z' },
    ]);
    expect(await lists.listLists(app.db, owner + 999)).toEqual([]);
    const audits = await q(`SELECT action, details FROM audit_log WHERE resource_type = 'list' AND resource_id = $1 ORDER BY id`, [String(id)]);
    expect(audits.map((a) => a.action)).toEqual(['list.created', 'list.renamed', 'list.members_imported']);
    expect(JSON.stringify(audits)).not.toContain('@example.com');
  });

  it('a name over 100 characters or empty is refused by the database too', async () => {
    await expect(q(`INSERT INTO mailing_lists (owner_user_id, name) VALUES ($1, $2)`, [owner, 'x'.repeat(101)])).rejects.toThrow(/mailing_lists_name_check/);
    await expect(q(`INSERT INTO mailing_lists (owner_user_id, name) VALUES ($1, '')`, [owner])).rejects.toThrow(/mailing_lists_name_check/);
  });
});

describe('uploads: the diff, then add, replace or remove (SA-59 §6)', () => {
  it('the diff counts each mode, and each result is the member count after applying it (L10)', async () => {
    const csv = 'recipient,name,clinic\nb@example.com,Bee,X\nc@example.com,Cee,Y\nbad,Z,Z\nc@example.com,Again,Y\n';
    for (const mode of ['add', 'replace', 'remove'] as const) {
      const id = await newList(mode);
      await apply(id, 'recipient,name\na@example.com,A\nb@example.com,B\n', 'add');
      await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('c@example.com', 'hard_bounce') ON CONFLICT DO NOTHING`);
      const imp = await check(id, csv);
      expect(imp).toMatchObject({ status: 'ready', version: 2 });
      expect(imp.diff).toEqual({
        inFile: 2, invalid: 1, duplicate: 1, new: 1, changed: 1, unchanged: 0, notInFile: 1, blacklisted: 1, unsubscribed: 0,
        resultAdd: 3, resultReplace: 2, resultRemove: 1, newColumns: ['clinic'], droppedColumns: [],
      });
      await lists.acceptApply(app.db, { listId: id, importId: imp.id, mode, version: 2, ownerId: owner, ip: null });
      expect((await lists.getList(app.db, id))!.applying).toEqual({ importId: imp.id, mode });
      await lists.applyImport(app.db, imp.id);
      const { resultAdd, resultReplace, resultRemove } = imp.diff!;
      expect((await listRow(id)).member_count).toBe({ add: resultAdd, replace: resultReplace, remove: resultRemove }[mode]);
      expect((await q(`SELECT count(*)::int AS n FROM mailing_list_members WHERE list_id = $1`, [id]))[0].n).toBe((await listRow(id)).member_count);
      expect((await lists.getList(app.db, id))!.applying).toBeNull();
      expect((await lists.getListImport(app.db, id, imp.id))!.status).toBe('applied');
      expect(await q(`SELECT 1 FROM import_rows WHERE import_id = $1`, [imp.id])).toEqual([]); // staging rows go
    }
  });

  it('add merges: the file’s columns update a member, others are kept, a paste blanks nobody; absent counts as blank (D-155 (1))', async () => {
    const id = await newList();
    await apply(id, 'recipient,name,clinic\na@example.com,A,Bukit Batok\nb@example.com,B,\n', 'add');
    await apply(id, 'recipient\na@example.com\nnew@example.com\n', 'add'); // a paste
    await apply(id, 'recipient,date\nb@example.com,24 Oct\n', 'add'); // a new column
    expect(await membersOf(id)).toEqual({
      'a@example.com': { recipient: 'a@example.com', name: 'A', clinic: 'Bukit Batok' },
      'b@example.com': { recipient: 'b@example.com', name: 'B', clinic: '', date: '24 Oct' },
      'new@example.com': { recipient: 'new@example.com' },
    });
    expect(await listRow(id)).toMatchObject({ member_count: 3, version: 4, columns: ['recipient', 'name', 'clinic', 'date'] });
    expect((await listRow(id)).empty_counts).toEqual({ recipient: 0, name: 1, clinic: 2, date: 2 });
  });

  it('replace makes the list exactly the file; remove takes the file’s addresses off', async () => {
    const id = await newList();
    await apply(id, 'recipient,name,clinic\na@example.com,A,X\nb@example.com,B,Y\n', 'add');
    await apply(id, 'recipient,name\nb@example.com,Bee\nc@example.com,Cee\n', 'replace');
    expect(await membersOf(id)).toEqual({
      'b@example.com': { recipient: 'b@example.com', name: 'Bee' },
      'c@example.com': { recipient: 'c@example.com', name: 'Cee' },
    });
    expect((await listRow(id)).columns).toEqual(['recipient', 'name']);
    await apply(id, 'recipient\nb@example.com\nnot-on-it@example.com\n', 'remove');
    expect(Object.keys(await membersOf(id))).toEqual(['c@example.com']);
    expect((await listRow(id)).columns).toEqual(['recipient', 'name']);
  });

  it('uploads never resubscribe: suppressions are untouched, and a re-added unsubscriber is still skipped (L1)', async () => {
    const id = await newList();
    await apply(id, 'recipient\na@example.com\nb@example.com\n', 'add');
    await q(`INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, via) VALUES ('list', $1, 'a@example.com', 'one_click')`, [id]);
    const before = await q(`SELECT * FROM suppressions ORDER BY id`);
    await apply(id, 'recipient\na@example.com\n', 'remove');
    const imp = await check(id, 'recipient,name\na@example.com,A\nb@example.com,B\n');
    expect(imp.diff).toMatchObject({ unsubscribed: 1, new: 1 });
    await lists.acceptApply(app.db, { listId: id, importId: imp.id, mode: 'replace', version: imp.version!, ownerId: owner, ip: null });
    await lists.applyImport(app.db, imp.id);
    expect(await q(`SELECT * FROM suppressions ORDER BY id`)).toEqual(before);
    const status = Object.fromEntries((await app.db.execute(recipients.memberRows(id))).rows.map((r) => [r.recipient_normalised, r.status]));
    expect(status).toEqual({ 'a@example.com': 'unsubscribed', 'b@example.com': 'ok' });
  });

  it('apply refuses a diff computed against an older list (L7); a redelivered apply does nothing', async () => {
    const id = await newList();
    const first = await check(id, 'recipient\na@example.com\n');
    const second = await check(id, 'recipient\nb@example.com\n');
    await lists.acceptApply(app.db, { listId: id, importId: first.id, mode: 'add', version: 1, ownerId: owner, ip: null });
    await lists.applyImport(app.db, first.id);
    expect(await lists.applyImport(app.db, first.id)).toBeNull();
    await expect(lists.acceptApply(app.db, { listId: id, importId: second.id, mode: 'add', version: 1, ownerId: owner, ip: null })).rejects.toMatchObject({ status: 409, code: 'list_changed' });
    // The job re-checks too: an apply accepted, then overtaken before it ran, fails list_changed.
    const third = await check(id, 'recipient\nc@example.com\n');
    await q(`UPDATE imports SET status = 'applying', list_mode = 'add', list_version = 1 WHERE id = $1`, [third.id]);
    await lists.applyImport(app.db, third.id);
    expect(await lists.getListImport(app.db, id, third.id)).toMatchObject({ status: 'failed', error: 'list_changed' });
    expect(Object.keys(await membersOf(id))).toEqual(['a@example.com']);
  });

  it('a result over 1M is too_many_members; abandoning an apply fails it internal and leaves the list', async () => {
    const id = await newList();
    const imp = await check(id, 'recipient\na@example.com\n');
    await q(`UPDATE imports SET list_diff = jsonb_set(list_diff, '{resultAdd}', '1000001') WHERE id = $1`, [imp.id]);
    await expect(lists.acceptApply(app.db, { listId: id, importId: imp.id, mode: 'add', version: 1, ownerId: owner, ip: null })).rejects.toMatchObject({ code: 'too_many_members' });
    await lists.acceptApply(app.db, { listId: id, importId: imp.id, mode: 'replace', version: 1, ownerId: owner, ip: null });
    await lists.abandonApply(app.db, imp.id);
    expect(await lists.getListImport(app.db, id, imp.id)).toMatchObject({ status: 'failed', error: 'internal' });
    expect(await membersOf(id)).toEqual({});
  });

  it('a week-old upload nobody applied is failed by the nightly job, its rows gone', async () => {
    const id = await newList();
    const imp = await check(id, 'recipient\na@example.com\n');
    expect(await lists.expireUploads(app.db)).toBe(0);
    await q(`UPDATE imports SET created_at = now() - interval '8 days' WHERE id = $1`, [imp.id]);
    expect(await lists.expireUploads(app.db)).toBe(1);
    expect((await lists.getListImport(app.db, id, imp.id))!.status).toBe('failed');
    expect(await q(`SELECT 1 FROM import_rows WHERE import_id = $1`, [imp.id])).toEqual([]);
  });
});

describe('members and unsubscribes pages', () => {
  it('members newest first, Previous/Next by cursor, Find by exact address, with unsubscribed and blacklisted', async () => {
    const id = await newList();
    await q(
      `INSERT INTO mailing_list_members (list_id, recipient_normalised, params, added_at)
       SELECT $1, 'm' || lpad(g::text, 3, '0') || '@example.com', '{}', '2026-11-01'::timestamptz + g * interval '1 second' FROM generate_series(1, 120) g`,
      [id],
    );
    await q(`INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, via) VALUES ('list', $1, 'm120@example.com', 'link')`, [id]);
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('m119@example.com', 'complaint')`);
    const p1 = await lists.members(app.db, id, {});
    expect(p1.members.map((m) => m.recipient).slice(0, 2)).toEqual(['m120@example.com', 'm119@example.com']);
    expect(p1.members.slice(0, 2).map((m) => [m.unsubscribed, m.blacklisted])).toEqual([[true, false], [false, true]]);
    expect([p1.members.length, p1.prev]).toEqual([50, null]);
    const p2 = await lists.members(app.db, id, { after: p1.next! });
    expect(p2.members[0]!.recipient).toBe('m070@example.com');
    const p3 = await lists.members(app.db, id, { after: p2.next! });
    expect([p3.members.length, p3.next]).toEqual([20, null]);
    const back = await lists.members(app.db, id, { before: p3.prev! });
    expect(back.members.map((m) => m.recipient)).toEqual(p2.members.map((m) => m.recipient));
    const top = await lists.members(app.db, id, { before: back.prev! });
    expect([top.members[0]!.recipient, top.prev]).toEqual(['m120@example.com', null]);
    expect((await lists.members(app.db, id, { q: ' M007@Example.com ' })).members.map((m) => m.recipient)).toEqual(['m007@example.com']);
    await expect(lists.members(app.db, id, { after: 'nonsense' })).rejects.toMatchObject({ status: 400 });
  });

  it('unsubscribes: active ones for this list only, newest first, with the campaign and reason', async () => {
    const id = await newList();
    const [{ id: c }] = await q(`INSERT INTO campaigns (owner_user_id, name, target_type, mailing_list_id, status) VALUES ($1, 'Oct', 'list', $2, 'sent') RETURNING id`, [owner, id]);
    await q(
      `INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, via, source_campaign_id, reason, lifted_at) VALUES
        ('list', $1, 'a@example.com', 'link', $2, 'spam', NULL), ('list', $1, 'b@example.com', 'link', NULL, NULL, now()),
        ('officer', $1, 'c@example.com', 'link', NULL, NULL, NULL), ('list', $1, 'd@example.com', 'one_click', NULL, NULL, NULL)`,
      [id, c],
    );
    const page = await lists.unsubscribes(app.db, id);
    expect(page.items.map((i) => [i.recipient, i.campaign?.name ?? null, i.reason])).toEqual([
      ['d@example.com', null, null],
      ['a@example.com', 'Oct', 'spam'],
    ]);
    expect(page.next).toBeNull();
  });
});

describe('delete (SA-59 §8)', () => {
  it('blocked while scheduled or sending (409 with the campaigns); a draft doesn’t block; members purged, unsubscribes kept', async () => {
    const id = await newList();
    await apply(id, 'recipient\na@example.com\n', 'add');
    await q(`INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, via) VALUES ('list', $1, 'a@example.com', 'link')`, [id]);
    const [{ id: c }] = await q(`INSERT INTO campaigns (owner_user_id, name, target_type, mailing_list_id, status) VALUES ($1, 'Now', 'list', $2, 'sending') RETURNING id`, [owner, id]);
    await expect(lists.deleteList(app.db, { listId: id, ownerId: owner, ip: null })).rejects.toMatchObject({
      status: 409,
      code: 'list_in_use',
      extra: { campaigns: [{ id: Number(c), name: 'Now', status: 'sending', scheduledAt: null }] },
    });
    await q(`UPDATE campaigns SET status = 'draft' WHERE id = $1`, [c]);
    await lists.deleteList(app.db, { listId: id, ownerId: owner, ip: null });
    expect(await recipients.ownsList(app.db, id, owner)).toBe(false);
    expect(await lists.purgeList(app.db, id)).toBe(1);
    expect(await q(`SELECT recipient_normalised FROM suppressions WHERE scope_type = 'list'`)).toEqual([{ recipient_normalised: 'a@example.com' }]);
    expect(await lists.targetOf(app.db, Number(c))).toMatchObject({ type: 'list', deleted: true });
  });

  it('purge leaves a live list alone', async () => {
    const id = await newList();
    await apply(id, 'recipient\na@example.com\n', 'add');
    expect(await lists.purgeList(app.db, id)).toBe(0);
  });

  it('a delete racing a send never leaves a sending campaign on a deleted list (L6, two connections)', async () => {
    const id = await newList();
    await apply(id, 'recipient\na@example.com\n', 'add');
    const [{ id: c }] = await q(`INSERT INTO campaigns (owner_user_id, name, target_type, mailing_list_id) VALUES ($1, 'Race', 'list', $2) RETURNING id`, [owner, id]);
    // The send holds the list FOR KEY SHARE (startSnapshot) and is still open when the delete arrives.
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const send = withTx(app.db, async (tx) => {
      await tx.execute(sql.raw(`SELECT 1 FROM campaigns WHERE id = ${Number(c)} FOR UPDATE`));
      expect(await lists.startSnapshot(tx, Number(c), id)).toEqual(expect.any(Number));
      await tx.execute(sql.raw(`UPDATE campaigns SET status = 'sending' WHERE id = ${Number(c)}`));
      await held;
    });
    await sleep(100);
    const del = lists.deleteList(other.db, { listId: id, ownerId: owner, ip: null });
    await sleep(200);
    release();
    await send;
    await expect(del).rejects.toMatchObject({ code: 'list_in_use' });
  });

  it('a delete waiting on an apply past the lock timeout is list_busy; a send during the apply does not wait (L4)', async () => {
    const id = await newList();
    await apply(id, 'recipient\na@example.com\n', 'add');
    const [{ id: c }] = await q(`INSERT INTO campaigns (owner_user_id, name, target_type, mailing_list_id) VALUES ($1, 'During', 'list', $2) RETURNING id`, [owner, id]);
    // An apply in progress: the list locked FOR NO KEY UPDATE, a member added, not yet committed.
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let locked!: () => void;
    const isLocked = new Promise<void>((r) => (locked = r));
    const applying = withTx(other.db, async (tx) => {
      await tx.execute(sql.raw(`SELECT 1 FROM mailing_lists WHERE id = ${id} FOR NO KEY UPDATE`));
      await tx.execute(sql.raw(`INSERT INTO mailing_list_members (list_id, recipient_normalised) VALUES (${id}, 'late@example.com')`));
      locked();
      await held;
    });
    await isLocked;
    // The send's snapshot: no wait, and the copy is the list before the apply.
    const t0 = Date.now();
    const snapshot = await withTx(app.db, async (tx) => {
      const importId = (await lists.startSnapshot(tx, Number(c), id))!;
      return { importId, filled: await lists.fillSnapshot(tx, importId) };
    });
    expect(Date.now() - t0).toBeLessThan(2_000);
    expect(snapshot.filled!.rows).toBe(1);
    expect(await q(`SELECT row_no, recipient_normalised FROM import_rows WHERE import_id = $1`, [snapshot.importId])).toEqual([{ row_no: 1, recipient_normalised: 'a@example.com' }]);
    await expect(lists.deleteList(app.db, { listId: id, ownerId: owner, ip: null })).rejects.toMatchObject({ code: 'list_busy' });
    release();
    await applying;
  }, 20_000);
});

describe('list campaigns: target and snapshot (SA-59 §7)', () => {
  it('target: drafts only, own lists only, never protected; back to the CSV clears the list', async () => {
    const id = await newList();
    const [{ id: c }] = await q(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, 'Flu') RETURNING id`, [owner]);
    const [{ id: p }] = await q(`INSERT INTO campaigns (owner_user_id, name, kind, singpass_retention_days) VALUES ($1, 'Secret', 'singpass', 365) RETURNING id`, [owner]);
    const set = (campaignId: number, target: Parameters<typeof lists.setTarget>[1]['target'], who = owner) => lists.setTarget(app.db, { campaignId, ownerId: who, ip: null, target });
    await set(Number(c), { type: 'list', listId: id });
    expect(await lists.targetOf(app.db, Number(c))).toEqual({ type: 'list', listId: id, name: 'Flu jab reminders', memberCount: 0, deleted: false, columns: [] });
    await expect(set(Number(c), { type: 'list', listId: id }, owner + 999)).rejects.toMatchObject({ status: 404 });
    await expect(set(Number(p), { type: 'list', listId: id })).rejects.toMatchObject({ status: 400, code: 'list_not_allowed' });
    await set(Number(c), { type: 'import' });
    expect((await q(`SELECT target_type, mailing_list_id FROM campaigns WHERE id = $1`, [c]))[0]).toEqual({ target_type: 'import', mailing_list_id: null });
    await q(`UPDATE campaigns SET status = 'sent' WHERE id = $1`, [c]);
    await expect(set(Number(c), { type: 'list', listId: id })).rejects.toMatchObject({ status: 409, code: 'not_editable' });
    expect((await q(`SELECT details FROM audit_log WHERE action = 'campaign.target_set' ORDER BY id`)).map((a) => a.details)).toEqual([
      { type: 'list', listId: id },
      { type: 'import', listId: null },
    ]);
  });

  it('a snapshot is never a file being checked, and filling it supersedes the campaign’s CSV', async () => {
    const id = await newList();
    await apply(id, 'recipient,name\nb@example.com,B\na@example.com,A\n', 'add');
    const [{ id: c }] = await q(`INSERT INTO campaigns (owner_user_id, name, target_type, mailing_list_id, status) VALUES ($1, 'Flu', 'list', $2, 'sending') RETURNING id`, [owner, id]);
    const [{ id: csv }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status) VALUES ($1, 'k', 'old.csv', 'ready') RETURNING id`, [c]);
    const importId = (await withTx(app.db, (tx) => lists.startSnapshot(tx, Number(c), id)))!;
    expect((await recipients.importState(app.db, Number(c))).pending).toBeNull();
    const filled = await withTx(app.db, (tx) => lists.fillSnapshot(tx, importId));
    expect(filled).toEqual({ rows: 2, superseded: [Number(csv)] });
    expect(await withTx(app.db, (tx) => lists.fillSnapshot(tx, importId))).toBeNull(); // a redelivered job
    expect(await q(`SELECT row_no, recipient_normalised, params FROM import_rows WHERE import_id = $1 ORDER BY row_no`, [importId])).toEqual([
      { row_no: 1, recipient_normalised: 'a@example.com', params: { recipient: 'a@example.com', name: 'A' } },
      { row_no: 2, recipient_normalised: 'b@example.com', params: { recipient: 'b@example.com', name: 'B' } },
    ]);
    expect((await q(`SELECT status, row_count, columns, source_list_id FROM imports WHERE id = $1`, [importId]))[0]).toEqual({
      status: 'ready', row_count: 2, columns: ['recipient', 'name'], source_list_id: String(id),
    });
    expect((await recipients.importState(app.db, Number(c))).ready).toBeNull(); // the snapshot isn't shown as the file
  });

  it('a deleted list gives no snapshot', async () => {
    const id = await newList();
    await q(`UPDATE mailing_lists SET deleted_at = now() WHERE id = $1`, [id]);
    const [{ id: c }] = await q(`INSERT INTO campaigns (owner_user_id, name, target_type, mailing_list_id) VALUES ($1, 'Flu', 'list', $2) RETURNING id`, [owner, id]);
    expect(await withTx(app.db, (tx) => lists.startSnapshot(tx, Number(c), id))).toBeNull();
  });
});

// L9 and SA-59 §7: the cost at the 1M cap, under worker-jobs' and the api's timeouts (infra.md §3).
// `LISTS_1M=1 pnpm vitest run --project int packages/core/src/lists/lists.int.test.ts -t 1M`
describe.skipIf(!process.env.LISTS_1M)('1M members: timed', () => {
  it('replace with a 1M file over a 1M list, then a snapshot, a Review count and a test-send page', { timeout: 1_800_000 }, async () => {
    const url = pgc.url('server_user');
    const jobsDb = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1, DB_OPTIONS: '-c statement_timeout=5min -c transaction_timeout=10min' });
    const apiDb = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1, DB_OPTIONS: '-c statement_timeout=30s -c transaction_timeout=60s' });
    try {
      const id = await newList();
      const t = async <T>(label: string, f: () => Promise<T>) => {
        const t0 = Date.now();
        const r = await f();
        console.log(label, (Date.now() - t0) / 1000, 's');
        return r;
      };
      // A 1M list, then a file of 1M where half are on the list (half of those with a changed name) and half new.
      await q(`INSERT INTO mailing_list_members (list_id, recipient_normalised, params)
               SELECT $1, 'm' || g || '@example.com', jsonb_build_object('recipient', 'm' || g || '@example.com', 'name', 'N' || g) FROM generate_series(1, 1000000) g`, [id]);
      await q(`UPDATE mailing_lists SET member_count = 1000000, columns = '{recipient,name}' WHERE id = $1`, [id]);
      await q(`ANALYZE mailing_list_members`);
      const [{ id: imp }] = await q(`INSERT INTO imports (mailing_list_id, s3_key, filename, status) VALUES ($1, 'k1m', 'big.csv', 'processing') RETURNING id`, [id]);
      await q(`INSERT INTO import_rows (import_id, row_no, recipient_normalised, params)
               SELECT $1, g + 1, 'm' || (g + 500000) || '@example.com',
                 jsonb_build_object('recipient', 'm' || (g + 500000) || '@example.com', 'name', CASE WHEN g % 2 = 0 THEN 'X' || g ELSE 'N' || (g + 500000) END)
               FROM generate_series(1, 1000000) g`, [imp]);
      await t('diff 1M x 1M', () =>
        recipients.finishListImport(jobsDb.db, Number(imp), { columns: ['recipient', 'name'], dataRows: 1_000_000, invalid: 0, duplicates: 0, emptyCounts: {}, etag: null }),
      );
      const ready = (await lists.getListImport(app.db, id, Number(imp)))!;
      expect(ready.diff).toMatchObject({ inFile: 1_000_000, new: 500_000, notInFile: 500_000, resultReplace: 1_000_000 });
      await lists.acceptApply(app.db, { listId: id, importId: Number(imp), mode: 'replace', version: ready.version!, ownerId: owner, ip: null });
      await t('apply replace 1M', () => lists.applyImport(jobsDb.db, Number(imp)));
      expect((await listRow(id)).member_count).toBe(1_000_000);

      const [{ id: c }] = await q(`INSERT INTO campaigns (owner_user_id, name, target_type, mailing_list_id, status) VALUES ($1, 'Big', 'list', $2, 'draft') RETURNING id`, [owner, id]);
      await t('review count 1M (api)', () => recipients.review(apiDb.db, { campaignId: Number(c), keepDuplicates: false, messageFields: ['name'] }));
      await t('send-start will-receive 1M (api)', async () => {
        const src = (await recipients.campaignSource(apiDb.db, Number(c)))!;
        return recipients.eligibleCountOf(apiDb.db, { rows: src.rows, keepDuplicates: false });
      });
      await t('test-send next row at 1M (api)', () => recipients.recipientRows(apiDb.db, { campaignId: Number(c), keepDuplicates: false, after: 900_000, limit: 1 }));
      await q(`UPDATE campaigns SET status = 'sending' WHERE id = $1`, [c]);
      const snap = await withTx(jobsDb.db, (tx) => lists.startSnapshot(tx, Number(c), id));
      const filled = await t('snapshot 1M', () => withTx(jobsDb.db, (tx) => lists.fillSnapshot(tx, snap!)));
      expect(filled!.rows).toBe(1_000_000);
    } finally {
      await jobsDb.end();
      await apiDb.end();
    }
  });
});

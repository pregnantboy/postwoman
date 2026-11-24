import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { createDb, createWriterDb, runMigrations } from '../index.js';
import { redact } from '../delivery/index.js';
import { expireMessages } from './expiry.js';

// S-148 (ADR 0006 §7) against Postgres as server_user: expiry from the last full SGT day, tombstones a year on.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let owner: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1 });
  [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

beforeEach(async () => {
  for (const t of ['singpass_messages', 'import_rows', 'imports', 'campaigns']) await q(`DELETE FROM ${t}`);
});

/** A Singpass campaign with `n` openable messages; `sentAt` null for a draft. */
async function campaign(sentAt: string | null, days = 365, n = 3, status = 'sent') {
  const [{ id }] = await q(`INSERT INTO campaigns (owner_user_id, name, kind, singpass_retention_days, status, sent_at) VALUES ($1, 'Pay', 'singpass', $2, $3, $4) RETURNING id`, [owner, days, status, sentAt]);
  const [{ id: imp }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, $2, 'f.csv', 'ready', '{recipient,protectedlink}') RETURNING id`, [id, crypto.randomUUID()]);
  await q(`INSERT INTO singpass_messages (link_id, campaign_id, import_id, row_no, id_mac, mac_key, ciphertext, wrapped_key)
    SELECT gen_random_uuid(), $1, $2, g, decode(repeat('07', 32), 'hex'), 1, '\\x01', '\\x02' FROM generate_series(2, $3 + 1) g`, [id, imp, n]);
  return Number(id);
}
const state = (id: number) => q(`SELECT count(*)::int AS n, count(ciphertext)::int AS open, count(expired_at)::int AS expired FROM singpass_messages WHERE campaign_id = $1`, [id]);

it('opens through the last full SGT day, then expires to tombstones that keep the MAC and first open', async () => {
  // Sent 24 Nov 2026 10:00 SGT with 1 year: the last full day is 24 Nov 2027 SGT.
  const id = await campaign('2026-11-24T02:00:00Z');
  await q(`UPDATE singpass_messages SET first_opened_at = '2026-11-25T01:00:00Z' WHERE campaign_id = $1 AND row_no = 2`, [id]);
  expect(await expireMessages(app.db, new Date('2027-11-24T15:59:59Z'))).toEqual({ expired: 0, deleted: 0 }); // 23:59:59 SGT on the 24th
  expect(await state(id)).toEqual([{ n: 3, open: 3, expired: 0 }]);
  expect(await expireMessages(app.db, new Date('2027-11-24T16:00:00Z'))).toEqual({ expired: 3, deleted: 0 }); // 00:00 SGT on the 25th
  expect(await state(id)).toEqual([{ n: 3, open: 0, expired: 3 }]);
  expect(await q(`SELECT wrapped_key, octet_length(id_mac) AS mac, first_opened_at IS NOT NULL AS opened FROM singpass_messages WHERE campaign_id = $1 AND row_no = 2`, [id]))
    .toEqual([{ wrapped_key: null, mac: 32, opened: true }]);
  // A second night changes nothing.
  expect(await expireMessages(app.db, new Date('2027-11-25T16:00:00Z'))).toEqual({ expired: 0, deleted: 0 });
});

it('each retention choice counts from when sending started; an unsent campaign never expires here', async () => {
  const short = await campaign('2026-11-24T02:00:00Z', 30);
  const long = await campaign('2026-11-24T02:00:00Z', 730);
  const draft = await campaign(null, 30, 3, 'draft');
  expect(await expireMessages(app.db, new Date('2026-12-24T16:00:00Z'))).toEqual({ expired: 3, deleted: 0 }); // 30 days: 24 Dec is the last day
  expect((await state(short))[0].open).toBe(0);
  expect((await state(long))[0].open).toBe(3);
  expect((await state(draft))[0].open).toBe(3);
});

it('deletes tombstones a year after expiry, in batches, and nothing younger', async () => {
  const id = await campaign('2026-11-24T02:00:00Z', 30, 3);
  await expireMessages(app.db, new Date('2026-12-24T16:00:00Z'));
  expect(await expireMessages(app.db, new Date('2027-12-24T15:59:59Z'))).toEqual({ expired: 0, deleted: 0 });
  expect(await expireMessages(app.db, new Date('2027-12-24T16:00:00Z'))).toEqual({ expired: 0, deleted: 3 });
  expect(await state(id)).toEqual([{ n: 0, open: 0, expired: 0 }]);
});

it("a deleted draft's messages go with its redaction; a sent campaign's stay for their links", async () => {
  const draft = await campaign(null, 365, 2, 'draft');
  const sent = await campaign('2026-11-24T02:00:00Z');
  await q(`UPDATE campaigns SET deleted_at = now() WHERE id IN ($1, $2)`, [draft, sent]);
  expect(await redact(app.db, () => new Date('2026-11-24T18:00:00Z'))).toEqual([draft]); // 02:00 SGT, before the 05:00 stop
  expect(await state(draft)).toEqual([{ n: 0, open: 0, expired: 0 }]);
  expect((await state(sent))[0].n).toBe(3);
});

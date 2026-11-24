import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, runMigrations, type SendQueue } from '../index.js';
import { materialise, redact } from '../delivery/index.js';
import { expireMessages } from './expiry.js';
import { opens, opensRows } from './opens.js';

// S-151 (ADR 0006 §6a, D-188, D-190, D-191; UX-74) as server_user: the count, the list while the emails exist, opens after
// a stop, the final count once the tombstones go; and migration 0020's grants for a pre-existing unlock_user.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let owner: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const send = { addBulk: async () => undefined } as unknown as SendQueue;

beforeAll(async () => {
  pgc = await startPostgres();
  // unlock_user exists before the migrations, as when the human creates it first (D-050).
  const su = await pgc.client('postgres');
  await su.query(`CREATE USER unlock_user PASSWORD 'unlock_user'`);
  await su.end();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 3, DB_READ_POOL_MAX: 1 });
  [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

beforeEach(async () => {
  for (const t of ['singpass_messages', 'campaign_stats_shards', 'deliveries', 'campaign_runs', 'import_rows', 'imports', 'campaigns']) await q(`DELETE FROM ${t}`);
});

/** A sent Singpass campaign: 4 rows, 3 accepted by SES (row 5 never sent), each row with its message. */
async function sent() {
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, kind, singpass_retention_days, status, sent_at) VALUES ($1, 'Pay', 'singpass', 30, 'sending', '2026-11-24T02:00:00Z') RETURNING id`, [owner]);
  const [{ id: imp }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, $2, 'pay.csv', 'ready', '{recipient,protectedlink}') RETURNING id`, [campaign, crypto.randomUUID()]);
  await q(`INSERT INTO import_rows (import_id, row_no, recipient_normalised, params) SELECT $1, g, 'r' || g || '@example.com', jsonb_build_object('recipient', 'r' || g || '@example.com', 'protectedlink', 'https://x/p?id=' || gen_random_uuid()) FROM generate_series(2, 5) g`, [imp]);
  await q(`INSERT INTO singpass_messages (link_id, campaign_id, import_id, row_no, id_mac, mac_key, ciphertext, wrapped_key) SELECT gen_random_uuid(), $1, $2, g, decode(repeat('07', 32), 'hex'), 1, '\\x01', '\\x02' FROM generate_series(2, 5) g`, [campaign, imp]);
  const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id) VALUES ($1, 'initial', $2) RETURNING id`, [campaign, imp]);
  await materialise({ db: app.db, send, chunkSize: 50 }, Number(run));
  await q(`UPDATE deliveries SET status = CASE WHEN import_row_no = 5 THEN 'unsent' ELSE 'accepted' END WHERE campaign_id = $1`, [campaign]);
  await q(`UPDATE campaign_runs SET status = 'done', finished_at = '2026-11-24T03:00:00Z' WHERE id = $1`, [run]);
  await q(`UPDATE campaigns SET status = 'sent' WHERE id = $1`, [campaign]);
  await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, accepted, unsent) VALUES ($1, 0, 3, 1)`, [campaign]);
  return { campaign: Number(campaign), run: Number(run) };
}
const open = (campaign: number, rowNo: number, at: string) => q(`UPDATE singpass_messages SET first_opened_at = $3 WHERE campaign_id = $1 AND row_no = $2`, [campaign, rowNo, at]);

describe('opens (UX-74)', () => {
  it('the count of the people sent to, and the list with filters, find and the email-removal date', async () => {
    const { campaign } = await sent();
    await open(campaign, 3, '2026-11-25T00:14:00Z');
    const all = (await opens(app.db, campaign))!;
    expect(all).toMatchObject({ opened: 1, sent: 3, stoppedAt: null, openedAfterStop: null, emailsRemovedAt: '2026-12-24T03:00:00.000Z' });
    expect(all.list).toEqual({
      counts: { everyone: 3, opened: 1, notOpened: 2 },
      rows: [
        { rowNo: 2, email: 'r2@example.com', firstOpenedAt: null },
        { rowNo: 3, email: 'r3@example.com', firstOpenedAt: '2026-11-25T00:14:00.000Z' },
        { rowNo: 4, email: 'r4@example.com', firstOpenedAt: null },
      ],
      hasPrevious: false,
      hasNext: false,
    });
    expect((await opens(app.db, campaign, { filter: 'opened' }))!.list!.rows.map((r) => r.rowNo)).toEqual([3]);
    expect((await opens(app.db, campaign, { filter: 'not_opened' }))!.list!.rows.map((r) => r.rowNo)).toEqual([2, 4]);
    expect((await opens(app.db, campaign, { q: ' R4@example.com ' }))!.list!.rows.map((r) => r.rowNo)).toEqual([4]);
    expect(JSON.stringify(all)).not.toMatch(/protectedlink|\/p\?id=/);
    const csv: unknown[] = [];
    for await (const page of (await opensRows(app.db, campaign))!) csv.push(...page);
    expect(csv).toHaveLength(3);
  });

  it('a stopped run counts opens after the stop', async () => {
    const { campaign, run } = await sent();
    await q(`UPDATE campaign_runs SET stopped_at = '2026-11-24T02:58:00Z' WHERE id = $1`, [run]);
    await open(campaign, 2, '2026-11-24T02:30:00Z');
    await open(campaign, 3, '2026-11-24T05:00:00Z');
    expect(await opens(app.db, campaign)).toMatchObject({ opened: 2, stoppedAt: '2026-11-24T02:58:00.000Z', openedAfterStop: 1 });
  });

  it('after the 30-day redaction: the count only (D-191); after the tombstones go, the count kept on the campaign', async () => {
    const { campaign } = await sent();
    await open(campaign, 2, '2026-11-25T00:00:00Z');
    await open(campaign, 4, '2026-11-26T00:00:00Z');
    await q(`UPDATE campaign_runs SET finished_at = now() - interval '31 days' WHERE campaign_id = $1`, [campaign]); // redaction reads the database clock
    expect(await redact(app.db, () => new Date('2026-12-25T18:00:00Z'))).toEqual([campaign]); // 02:00 SGT, before the 05:00 stop
    expect(await opens(app.db, campaign)).toMatchObject({ opened: 2, sent: 3, emailsRemovedAt: null, list: null });
    expect(await opensRows(app.db, campaign)).toBeNull();
    // 30 days: expires from 25 Dec 2026; the tombstones go a year later, and the count stays.
    await expireMessages(app.db, new Date('2026-12-24T16:00:00Z'));
    expect((await opens(app.db, campaign))!.opened).toBe(2);
    expect(await expireMessages(app.db, new Date('2027-12-24T16:00:00Z'))).toEqual({ expired: 0, deleted: 4 });
    expect(await q(`SELECT singpass_opened_count FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ singpass_opened_count: 2 }]);
    expect((await opens(app.db, campaign))!.opened).toBe(2);
  });

  it('a standard campaign has no Opened section', async () => {
    const [{ id }] = await q(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, 'Flu') RETURNING id`, [owner]);
    expect(await opens(app.db, Number(id))).toBeNull();
  });
});

describe('migration 0020: unlock_user (ADR 0006 §6a)', () => {
  it('reads messages and campaigns and sets the first open once; nothing else', async () => {
    const { campaign } = await sent();
    const unlock = new pg.Client({ connectionString: pgc.url('server_user').replace(/server_user:server_user/, 'unlock_user:unlock_user') });
    await unlock.connect();
    try {
      const [m] = (await unlock.query(`SELECT id FROM singpass_messages WHERE campaign_id = $1 ORDER BY row_no LIMIT 1`, [campaign])).rows;
      expect((await unlock.query(`SELECT singpass_retention_days FROM campaigns WHERE id = $1`, [campaign])).rows).toEqual([{ singpass_retention_days: 30 }]);
      expect((await unlock.query(`UPDATE singpass_messages SET first_opened_at = now() WHERE id = $1 AND first_opened_at IS NULL`, [m.id])).rowCount).toBe(1);
      for (const bad of [
        [`UPDATE singpass_messages SET ciphertext = NULL WHERE id = $1`, [m.id]],
        [`DELETE FROM singpass_messages WHERE id = $1`, [m.id]],
        [`UPDATE campaigns SET name = 'x' WHERE id = $1`, [campaign]],
        [`SELECT * FROM import_rows LIMIT 1`, []],
        [`SELECT * FROM deliveries LIMIT 1`, []],
      ] as const) {
        await expect(unlock.query(bad[0], [...bad[1]]), bad[0]).rejects.toThrow(/permission denied/);
      }
    } finally {
      await unlock.end();
    }
  });
});

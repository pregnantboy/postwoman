import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, runMigrations, type SendQueue } from '../index.js';
import { materialise, redact } from './index.js';

// Retention (S-062; SA-54 §7, D-147 (6)) against real Postgres.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let a: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const send = { addBulk: async () => undefined } as unknown as SendQueue;

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  [{ id: a }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

beforeEach(async () => {
  for (const t of ['campaign_stats_shards', 'deliveries', 'campaign_runs', 'protected_messages', 'import_rows', 'imports', 'suppressions', 'email_blacklist', 'campaigns']) await q(`DELETE FROM ${t}`);
});

/** A campaign of `owner` whose run finished `daysAgo` days ago, in `status`, with 3 recipients materialised. */
async function finished(owner: number, name: string, daysAgo: number, status = 'sent') {
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, $2, 'sending') RETURNING id`, [owner, name]);
  const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, $2, 'f.csv', 'ready', '{recipient}') RETURNING id`, [
    campaign,
    `campaigns/${campaign}/${crypto.randomUUID()}.csv`,
  ]);
  await q(`INSERT INTO import_rows (import_id, row_no, recipient_normalised) SELECT $1, g, 'r' || g || '@example.com' FROM generate_series(2, 4) g`, [importId]);
  const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id) VALUES ($1, 'initial', $2) RETURNING id`, [campaign, importId]);
  await materialise({ db: app.db, send, chunkSize: 50 }, Number(run));
  await q(`UPDATE campaign_runs SET status = $2, finished_at = now() - make_interval(days => $3) WHERE id = $1`, [run, status === 'sent' ? 'done' : status, daysAgo]);
  await q(`UPDATE campaigns SET status = $2 WHERE id = $1`, [campaign, status]);
  await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, accepted) VALUES ($1, 0, 3)`, [campaign]);
  return Number(campaign);
}
const rowsOf = async (campaign: number) => ({
  deliveries: (await q(`SELECT count(*)::int n FROM deliveries WHERE campaign_id = $1`, [campaign]))[0].n,
  importRows: (await q(`SELECT count(*)::int n FROM import_rows WHERE import_id IN (SELECT id FROM imports WHERE campaign_id = $1)`, [campaign]))[0].n,
  redacted: (await q(`SELECT redacted_at IS NOT NULL AS r FROM campaigns WHERE id = $1`, [campaign]))[0].r,
});

const night = () => new Date('2026-11-04T03:00:00+08:00');

describe('redaction (SA-54 §7)', () => {
  it("deletes a campaign's recipient rows 30 days after its run finished, stopped and halted ones too, and keeps the counts", async () => {
    const old = await finished(a, 'Old', 31);
    const stopped = await finished(a, 'Stopped', 31, 'stopped');
    const halted = await finished(a, 'Halted', 40, 'halted');
    const recent = await finished(a, 'Recent', 29);
    const stopping = await finished(a, 'Still stopping', 31, 'stopped');
    await q(`UPDATE campaign_runs SET finished_at = NULL WHERE campaign_id = $1`, [stopping]); // the 30 days start at finished_at
    // K21 (SA-58 G3): who unsubscribed through this campaign, and who bounced, outlive its recipient data.
    await q(`INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, source_campaign_id, via, reason) VALUES ('officer', $1, 'r2@example.com', $2, 'link', 'spam')`, [a, old]);
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('r3@example.com', 'hard_bounce') ON CONFLICT DO NOTHING`);
    const kept = async () => ({
      suppressions: await q(`SELECT * FROM suppressions WHERE source_campaign_id = $1`, [old]),
      blacklist: await q(`SELECT * FROM email_blacklist WHERE recipient_normalised = 'r3@example.com'`),
    });
    const before = await kept();
    expect((await redact(app.db, night)).sort()).toEqual([old, stopped, halted].sort());
    expect(await kept()).toEqual(before);
    expect(before.suppressions).toHaveLength(1);
    expect(before.blacklist).toHaveLength(1);
    for (const c of [old, stopped, halted]) expect(await rowsOf(c)).toEqual({ deliveries: 0, importRows: 0, redacted: true });
    for (const c of [recent, stopping]) expect(await rowsOf(c)).toEqual({ deliveries: 3, importRows: 3, redacted: false });
    expect((await q(`SELECT sum(accepted)::int n FROM campaign_stats_shards WHERE campaign_id = $1`, [old]))[0].n).toBe(3);
    expect(await redact(app.db, night)).toEqual([]); // done once
  });

  it('starts no campaign at or after 05:00 SGT (D-147 (9)); the rest wait for the next night', async () => {
    const [first, second] = [await finished(a, 'One', 31), await finished(a, 'Two', 31)];
    let calls = 0;
    // 04:59 for the first campaign, 05:00 by the second.
    const clock = () => new Date(calls++ === 0 ? '2026-11-04T04:59:00+08:00' : '2026-11-04T05:00:00+08:00');
    const done = await redact(app.db, clock);
    expect(done).toHaveLength(1);
    const left = done[0] === first ? second : first;
    expect(await rowsOf(left)).toEqual({ deliveries: 3, importRows: 3, redacted: false });
    expect(await redact(app.db, night)).toEqual([left]);
  });

  it('a Resume racing the night is left alone: re-checked under the campaign lock, never marked (SA-57)', async () => {
    const resumed = await finished(a, 'Resumed', 31, 'stopped');
    // Resume holds the campaign lock (control.ts resumeCampaign) while redaction has already listed it.
    const resume = await app.pool.connect();
    await resume.query('BEGIN');
    await resume.query(`SELECT 1 FROM campaigns WHERE id = $1 FOR NO KEY UPDATE`, [resumed]);
    const night$ = redact(app.db, night);
    await new Promise((r) => setTimeout(r, 200)); // redaction is now waiting on the lock
    await resume.query(`UPDATE campaigns SET status = 'sending' WHERE id = $1`, [resumed]);
    await resume.query('COMMIT');
    resume.release();
    expect(await night$).toEqual([]);
    expect(await rowsOf(resumed)).toEqual({ deliveries: 3, importRows: 3, redacted: false });
  });

  it('finishes a campaign marked on an earlier night with rows left (a crash after the mark)', async () => {
    const half = await finished(a, 'Half', 31);
    await q(`UPDATE campaigns SET redacted_at = now() - interval '1 day' WHERE id = $1`, [half]);
    await q(`DELETE FROM deliveries WHERE campaign_id = $1 AND import_row_no = 2`, [half]);
    expect(await redact(app.db, night)).toEqual([half]);
    expect(await rowsOf(half)).toEqual({ deliveries: 0, importRows: 0, redacted: true });
  });
});

describe('deleted campaigns (SA-68 §3, M24)', () => {
  it('a deleted sent campaign is redacted 30 days after its run like any other; a deleted draft the next night, its protected messages too', async () => {
    const sent = await finished(a, 'Deleted sent', 31);
    const recent = await finished(a, 'Deleted recent', 29);
    const [{ id: draft }] = await q(`INSERT INTO campaigns (owner_user_id, name, status, deleted_at) VALUES ($1, 'Deleted draft', 'draft', now()) RETURNING id`, [a]);
    const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, $2, 'f.csv', 'ready', '{recipient}') RETURNING id`, [
      draft,
      `campaigns/${draft}/${crypto.randomUUID()}.csv`,
    ]);
    await q(`INSERT INTO import_rows (import_id, row_no, recipient_normalised) SELECT $1, g, 'r' || g || '@example.com' FROM generate_series(2, 4) g`, [importId]);
    const [{ id: kept }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, 'Live draft', 'draft') RETURNING id`, [a]);
    await q(`UPDATE campaigns SET deleted_at = now() WHERE id IN ($1, $2)`, [sent, recent]);
    // Protected messages: the draft's go with it (they back no link); a sent campaign's stay for its links (SA-66 M5).
    const kdf = JSON.stringify({ alg: 'PBKDF2-SHA256', iterations: 600000, salt: 's' });
    const sentImport = (await q(`SELECT id FROM imports WHERE campaign_id = $1`, [sent]))[0].id;
    await q(`INSERT INTO protected_messages (campaign_id, import_id, payload, password_hash, kdf_params) VALUES ($1, $2, 'v2.x', 'h', $5), ($3, $4, 'v2.y', 'h', $5)`, [
      draft, importId, sent, sentImport, kdf,
    ]);

    expect((await redact(app.db, night)).sort()).toEqual([sent, Number(draft)].sort());
    expect(await rowsOf(sent)).toEqual({ deliveries: 0, importRows: 0, redacted: true });
    expect(await rowsOf(Number(draft))).toEqual({ deliveries: 0, importRows: 0, redacted: true });
    expect(await rowsOf(recent)).toEqual({ deliveries: 3, importRows: 3, redacted: false });
    expect((await rowsOf(Number(kept))).redacted).toBe(false);
    expect(await q(`SELECT payload FROM protected_messages ORDER BY payload`)).toEqual([{ payload: 'v2.y' }]);
    expect(await redact(app.db, night)).toEqual([]);
  });
});

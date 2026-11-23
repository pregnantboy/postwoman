import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, runMigrations, type Mail, type SendQueue } from '../index.js';
import { materialise, sendReportDigest } from './index.js';

// The weekly report digest (S-062, F-95; SA-54 §7, D-147 (8)) against real Postgres.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let a: number;
let b: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const send = { addBulk: async () => undefined } as unknown as SendQueue;
let mails: Mail[];
const mailer = { send: async (m: Mail) => void mails.push(m) };

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  [{ id: a }, { id: b }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg'), ('b@other.gov.sg') RETURNING id`);
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

beforeEach(async () => {
  for (const t of ['campaign_stats_shards', 'deliveries', 'campaign_runs', 'import_rows', 'imports', 'campaigns']) await q(`DELETE FROM ${t}`);
  mails = [];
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
describe('report digest (SA-54 §7, D-147 (8))', () => {
  const deps = (allowlist: { exact: string[]; domains: string[] } | null = null) => ({ db: app.db, mailer, appOrigin: 'https://pw.example.gov.sg', allowlist });

  it('one email per officer naming reports deleted within 14 days, once each; outside the allowlist, nothing and not marked', async () => {
    const soon = await finished(a, 'Flu <jab>', 20);
    const sooner = await finished(a, 'Dengue', 25, 'halted');
    await finished(a, 'Later', 10);
    await finished(a, 'Gone', 31);
    await q(`UPDATE campaigns SET redacted_at = now() WHERE name = 'Gone'`);
    await finished(a, 'Deleted', 20);
    await q(`UPDATE campaigns SET deleted_at = now() WHERE name = 'Deleted'`); // still redacted, never named (SA-68 §3)
    const theirs = await finished(b, 'Other officer', 20);

    expect(await sendReportDigest(deps({ exact: ['a@moh.gov.sg'], domains: [] }))).toEqual({ sent: 1, failed: 0 });
    expect(mails).toHaveLength(1);
    const [mail] = mails;
    expect(mail).toMatchObject({ to: 'a@moh.gov.sg', displayName: 'Postman', subject: 'Your Postman delivery reports will be deleted soon', tags: { kind: 'report_digest' } });
    expect(mail!.html).toContain("Postman deletes a campaign's recipient data 30 days after it finishes sending.");
    expect(mail!.html).toContain(`<a href="https://pw.example.gov.sg/campaigns/${sooner}">Dengue</a>`);
    expect(mail!.html).toContain(`<a href="https://pw.example.gov.sg/campaigns/${soon}">Flu &#60;jab&#62;</a>`);
    expect(mail!.html.indexOf('Dengue')).toBeLessThan(mail!.html.indexOf('Flu')); // soonest first
    expect(mail!.html).not.toMatch(/Later|Gone|Deleted|Other officer/);
    expect(mail!.text).toContain('- Flu <jab>: deleted on');
    expect((await q(`SELECT report_expiry_notified_at IS NOT NULL AS n FROM campaigns WHERE id = $1`, [theirs]))[0].n).toBe(false);

    mails = [];
    expect(await sendReportDigest(deps())).toEqual({ sent: 1, failed: 0 }); // only the other officer is left to tell
    expect(mails.map((m) => m.to)).toEqual(['b@other.gov.sg']);
    mails = [];
    expect(await sendReportDigest(deps())).toEqual({ sent: 0, failed: 0 });
  });

  it("one officer's failed send doesn't stop the others; theirs stays unmarked for next week (SA-57)", async () => {
    const mine = await finished(a, 'Mine', 20);
    await finished(b, 'Theirs', 20);
    const flaky = { send: async (m: Mail) => (m.to === 'a@moh.gov.sg' ? Promise.reject(new Error('ses_busy')) : void mails.push(m)) };
    expect(await sendReportDigest({ ...deps(), mailer: flaky })).toEqual({ sent: 1, failed: 1 });
    expect(mails.map((m) => m.to)).toEqual(['b@other.gov.sg']);
    expect((await q(`SELECT report_expiry_notified_at IS NULL AS open FROM campaigns WHERE id = $1`, [mine]))[0].open).toBe(true);
  });
});

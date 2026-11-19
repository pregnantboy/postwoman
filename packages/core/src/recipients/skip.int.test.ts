import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, delivery, recipients, runMigrations, type SendQueue } from '../index.js';

// Review and Resume share one skip rule (recipients.suppressionJoins, SA-57 on 81a383e): the same
// file, blacklist and unsubscribes give the same answer for every address, as server_user.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const send = { addBulk: async () => undefined, deleteGroup: async () => undefined } as unknown as SendQueue;

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

describe('one skip rule for Review and Resume', () => {
  it('classifies the same fixture identically', async () => {
    const [{ id: owner }, { id: other }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg'), ('b@moh.gov.sg') RETURNING id`);
    const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, 'Flu', 'sending') RETURNING id`, [owner]);
    const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, 'k', 'f.csv', 'ready', '{recipient}') RETURNING id`, [campaign]);
    const people = ['ok', 'bounced', 'complained', 'unsub', 'lifted', 'others-unsub', 'bounced-and-unsub', 'list-unsub'].map((p) => `${p}@example.com`);
    for (const [i, address] of people.entries()) await q(`INSERT INTO import_rows (import_id, row_no, recipient_normalised) VALUES ($1, $2, $3)`, [importId, i + 2, address]);
    // Everyone is sent to at first, then the run is stopped before any email goes: all unsent.
    const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id) VALUES ($1, 'initial', $2) RETURNING id`, [campaign, importId]);
    await delivery.materialise({ db: app.db, send, chunkSize: 50 }, Number(run));
    const as = { campaignId: Number(campaign), owner: { id: Number(owner) }, ip: null };
    await delivery.stopCampaign(app.db, as);
    await delivery.stopRun({ db: app.db, send }, Number(run));

    // Since then: bounces, complaints and unsubscribes, in the officer's scope, another's, and a list's. A
    // one-off CSV campaign honours only the officer scope (D-153 (b), ADR 0003): a list unsubscribe, even
    // under a list id equal to the officer's id, still gets this email.
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('bounced@example.com', 'hard_bounce'), ('complained@example.com', 'complaint'), ('bounced-and-unsub@example.com', 'hard_bounce')`);
    await q(
      `INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, via, lifted_at) VALUES
        ('officer', $1, 'unsub@example.com', 'link', NULL), ('officer', $1, 'lifted@example.com', 'link', now()),
        ('officer', $2, 'others-unsub@example.com', 'one_click', NULL), ('officer', $1, 'bounced-and-unsub@example.com', 'link', NULL),
        ('list', $1, 'list-unsub@example.com', 'link', NULL)`,
      [owner, other],
    );

    const reviewed = Object.fromEntries(
      (await app.db.execute(recipients.classifiedRows(Number(importId), { type: 'officer', id: Number(owner) }))).rows.map((r) => [r.recipient_normalised as string, r.status as string]),
    );
    const { runId } = await delivery.resumeCampaign(app.db, as);
    await delivery.materialise({ db: app.db, send, chunkSize: 50 }, runId);
    const resumed = Object.fromEntries((await q(`SELECT recipient, status FROM deliveries WHERE active_run_id = $1`, [runId])).map((r) => [r.recipient, r.status]));

    const asSend = { ok: 'queued', blacklisted: 'skipped_blacklisted', unsubscribed: 'skipped_unsubscribed' } as Record<string, string>;
    expect(Object.fromEntries(Object.entries(reviewed).map(([a, s]) => [a, asSend[s]]))).toEqual(resumed);
    expect(reviewed).toEqual({
      'ok@example.com': 'ok',
      'bounced@example.com': 'blacklisted',
      'complained@example.com': 'blacklisted',
      'unsub@example.com': 'unsubscribed',
      'lifted@example.com': 'ok',
      'others-unsub@example.com': 'ok',
      'bounced-and-unsub@example.com': 'blacklisted',
      'list-unsub@example.com': 'ok',
    });
  });
});

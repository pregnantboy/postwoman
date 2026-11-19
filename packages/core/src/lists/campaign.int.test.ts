import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { campaigns, createDb, createWriterDb, delivery, recipients, runMigrations, type SendQueue } from '../index.js';
import * as lists from './index.js';

// A list campaign from Review to Resume, as server_user (S-043; SA-59 §7, §11 L3, L5).
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const send = { addBulk: async () => undefined, deleteGroup: async () => undefined } as unknown as SendQueue;
const mat = (runId: number) => delivery.materialise({ db: app.db, send, chunkSize: 50 }, runId);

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

describe('a list campaign (S-043)', () => {
  it('Review, the send, materialise and Resume skip the list’s unsubscribes, not the officer’s; members are fixed at the start (L3, L5)', async () => {
    const [{ id: ownerId }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
    const owner = { id: Number(ownerId), email: 'a@moh.gov.sg' };
    const people = ['ok', 'list-unsub', 'officer-unsub', 'bounced', 'later-removed'].map((p) => `${p}@example.com`);
    const listId = (await lists.createList(app.db, { ownerId: owner.id, name: 'Flu', ip: null })).id;
    await q(`INSERT INTO mailing_list_members (list_id, recipient_normalised, params) SELECT $1, a, jsonb_build_object('recipient', a, 'name', 'N') FROM unnest($2::text[]) a`, [listId, people]);
    await q(`UPDATE mailing_lists SET member_count = 5, columns = '{recipient,name}' WHERE id = $1`, [listId]);
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('bounced@example.com', 'hard_bounce')`);
    await q(
      `INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, via) VALUES ('list', $1, 'list-unsub@example.com', 'link'), ('officer', $2, 'officer-unsub@example.com', 'link')`,
      [listId, owner.id],
    );
    const { id: campaignId } = await campaigns.createCampaign(app.db, { owner, name: 'Flu', kind: 'standard', ip: null });
    await q(`UPDATE email_templates SET from_name = 'MOH', subject = 'Hi {{name}}', body_html = '<p>Dear {{name}}</p>', params = '{name}' WHERE campaign_id = $1`, [campaignId]);
    await lists.setTarget(app.db, { campaignId, ownerId: owner.id, ip: null, target: { type: 'list', listId } });

    // Review, live over the members.
    const review = (await recipients.review(app.db, { campaignId, keepDuplicates: false, messageFields: ['name', 'clinic'] }))!;
    expect(review).toMatchObject({ importId: 0, listId, filename: 'Flu', rowCount: 5, counts: { willReceive: 3, unsubscribed: 1, blacklisted: 1, invalid: 0, duplicate: 0 } });
    expect(review.fields).toEqual([
      { field: 'name', found: true, empty: 0 },
      { field: 'clinic', found: false, empty: 0 },
    ]);
    // A test send's row comes from the members too.
    expect((await recipients.recipientRows(app.db, { campaignId, keepDuplicates: false, limit: 1 }))!.rows[0]).toMatchObject({ rowNo: 2, recipient: 'later-removed@example.com' });

    const [{ version }] = await q(`SELECT version FROM campaigns WHERE id = $1`, [campaignId]);
    const started = await campaigns.startSend(app.db, { campaignId, owner, ip: null, version, allowlist: null, sendWithoutTest: true });
    const [audit] = await q(`SELECT details FROM audit_log WHERE action = 'campaign.send_started' AND resource_id = $1`, [String(campaignId)]);
    expect(audit.details).toMatchObject({ listId, willReceive: 3 });

    expect((await mat(started.runId)).snapshot).toMatchObject({ rows: 5 });
    const sent = Object.fromEntries((await q(`SELECT recipient, status FROM deliveries WHERE first_run_id = $1`, [started.runId])).map((r) => [r.recipient, r.status]));
    expect(sent).toEqual({
      'ok@example.com': 'queued',
      'officer-unsub@example.com': 'queued',
      'later-removed@example.com': 'queued',
      'list-unsub@example.com': 'skipped_unsubscribed',
      'bounced@example.com': 'skipped_blacklisted',
    });
    // Once started, the campaign's recipients are the snapshot, not the live list.
    const [{ import_id: snapshotId }] = await q(`SELECT import_id FROM campaign_runs WHERE id = $1`, [started.runId]);
    expect(await recipients.review(app.db, { campaignId, keepDuplicates: false, messageFields: [] })).toMatchObject({ importId: Number(snapshotId), listId, rowCount: 5 });
    // Changes to the list after the start reach neither this run nor Resume (L5).
    await q(`DELETE FROM mailing_list_members WHERE list_id = $1 AND recipient_normalised = 'later-removed@example.com'`, [listId]);
    await q(`INSERT INTO mailing_list_members (list_id, recipient_normalised) VALUES ($1, 'added-later@example.com')`, [listId]);

    // Stop before anything goes, unsubscribe one more from the list, then Resume: the snapshot, the list scope.
    await delivery.stopCampaign(app.db, { campaignId, owner, ip: null });
    await delivery.stopRun({ db: app.db, send }, started.runId);
    await q(`INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, via) VALUES ('list', $1, 'ok@example.com', 'one_click')`, [listId]);
    const { runId } = await delivery.resumeCampaign(app.db, { campaignId, owner, ip: null });
    await mat(runId);
    const resumed = Object.fromEntries((await q(`SELECT recipient, status FROM deliveries WHERE active_run_id = $1`, [runId])).map((r) => [r.recipient, r.status]));
    expect(resumed).toEqual({ 'ok@example.com': 'skipped_unsubscribed', 'officer-unsub@example.com': 'queued', 'later-removed@example.com': 'queued' });
    expect(await q(`SELECT 1 FROM deliveries WHERE recipient = 'added-later@example.com'`)).toEqual([]);
  });

  it('a deleted list blocks the send with list_missing', async () => {
    const [{ id: ownerId }] = await q(`INSERT INTO users (email) VALUES ('b@moh.gov.sg') RETURNING id`);
    const owner = { id: Number(ownerId), email: 'b@moh.gov.sg' };
    const listId = (await lists.createList(app.db, { ownerId: owner.id, name: 'Gone', ip: null })).id;
    const { id: campaignId } = await campaigns.createCampaign(app.db, { owner, name: 'Flu', kind: 'standard', ip: null });
    await q(`UPDATE email_templates SET from_name = 'MOH', subject = 'Hi', body_html = '<p>Hi</p>' WHERE campaign_id = $1`, [campaignId]);
    await lists.setTarget(app.db, { campaignId, ownerId: owner.id, ip: null, target: { type: 'list', listId } });
    await q(`UPDATE mailing_lists SET deleted_at = now() WHERE id = $1`, [listId]);
    const [{ version }] = await q(`SELECT version FROM campaigns WHERE id = $1`, [campaignId]);
    await expect(campaigns.startSend(app.db, { campaignId, owner, ip: null, version, allowlist: null, sendWithoutTest: true })).rejects.toMatchObject({
      code: 'send_blocked',
      extra: { blockers: [{ code: 'list_missing' }] },
    });
  });

  it('a delete racing the scheduled start never leaves a sending campaign on a deleted list (L6, scheduled)', async () => {
    const [{ id: ownerId }] = await q(`INSERT INTO users (email) VALUES ('c@moh.gov.sg') RETURNING id`);
    const owner = { id: Number(ownerId), email: 'c@moh.gov.sg' };
    const listId = (await lists.createList(app.db, { ownerId: owner.id, name: 'Due', ip: null })).id;
    await q(`INSERT INTO mailing_list_members (list_id, recipient_normalised) VALUES ($1, 'a@example.com')`, [listId]);
    const { id: campaignId } = await campaigns.createCampaign(app.db, { owner, name: 'Due', kind: 'standard', ip: null });
    await q(`UPDATE campaigns SET target_type = 'list', mailing_list_id = $2, status = 'scheduled', scheduled_at = now() - interval '1 second' WHERE id = $1`, [campaignId, listId]);
    // While scheduled, delete is refused outright.
    await expect(lists.deleteList(app.db, { listId, ownerId: owner.id, ip: null })).rejects.toMatchObject({ code: 'list_in_use' });
    // Both at once: whichever order the locks fall in, the campaign starts on a live list and delete is refused.
    const [started, deleted] = await Promise.allSettled([
      campaigns.startScheduled(app.db, campaignId),
      lists.deleteList(app.db, { listId, ownerId: owner.id, ip: null }),
    ]);
    expect(started).toMatchObject({ status: 'fulfilled', value: { runId: expect.any(Number) } });
    expect(deleted).toMatchObject({ status: 'rejected', reason: { code: 'list_in_use' } });
    expect(await q(`SELECT deleted_at FROM mailing_lists WHERE id = $1`, [listId])).toEqual([{ deleted_at: null }]);
  });
});

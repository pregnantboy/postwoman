import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { campaigns, createDb, createWriterDb, lists, runMigrations, type JobsQueue } from '../index.js';

// A soft-deleted campaign is gone to every entry point of the campaigns module, as server_user (FE-136,
// before S-022 adds the delete): 404 like a missing id, and the scheduled-send poller never starts or counts it.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const jobs = { add: async () => undefined } as unknown as JobsQueue;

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

describe('a soft-deleted campaign (S-022 groundwork)', () => {
  it('is a 404 on every owner action, the same as a missing id', async () => {
    const [{ id }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
    const owner = { id: Number(id), email: 'a@moh.gov.sg' };
    const live = await campaigns.createCampaign(app.db, { owner, name: 'Flu', kind: 'standard', ip: null });
    const gone = await campaigns.createCampaign(app.db, { owner, name: 'Flu', kind: 'standard', ip: null });
    await q(`UPDATE campaigns SET deleted_at = now() WHERE id = $1`, [gone.id]);

    expect(await campaigns.ownsCampaign(app.db, live.id, owner.id)).toBe(true);
    expect(await campaigns.getDraft(app.db, live.id, owner.id)).not.toBeNull();
    expect(await campaigns.ownsCampaign(app.db, gone.id, owner.id)).toBe(false);
    expect(await campaigns.getDraft(app.db, gone.id, owner.id)).toBeNull();
    const list = await campaigns.listCampaigns(app.db, owner.id, { sort: 'created_desc', page: 1, pageSize: 10 });
    expect(list.items.map((c) => c.id)).toEqual([live.id]);

    const base = { id: gone.id, ownerId: owner.id, version: gone.version };
    const send = { campaignId: gone.id, owner, ip: null, version: gone.version, allowlist: null, sendWithoutTest: true };
    const future = new Date(Date.now() + 3_600_000).toISOString();
    for (const [name, call] of [
      ['saveMessage', () => campaigns.saveMessage(app.db, { ...base, ownerEmail: owner.email, message: { subject: 'Hi' } })],
      ['renameCampaign', () => campaigns.renameCampaign(app.db, { ...base, name: 'New', ip: null })],
      ['setKeepDuplicates', () => campaigns.setKeepDuplicates(app.db, { id: gone.id, ownerId: owner.id, keepDuplicates: true })],
      ['setBccMe', () => campaigns.setBccMe(app.db, { id: gone.id, ownerId: owner.id, bccMe: true })],
      ['deleteCampaign', () => campaigns.deleteCampaign(app.db, { id: gone.id, ownerId: owner.id, ip: null })],
      ['duplicateCampaign', () => campaigns.duplicateCampaign(app.db, { id: gone.id, owner, ip: null })],
      ['startSend', () => campaigns.startSend(app.db, send)],
      ['scheduleSend', () => campaigns.scheduleSend(app.db, { ...send, scheduledAt: future })],
      ['reschedule', () => campaigns.reschedule(app.db, { campaignId: gone.id, owner, ip: null, scheduledAt: future })],
      ['cancelSchedule', () => campaigns.cancelSchedule(app.db, { campaignId: gone.id, owner, ip: null })],
    ] as const) {
      await expect(call(), name).rejects.toMatchObject({ status: 404, code: 'not_found' });
    }
    // Nothing changed and nothing was audited.
    expect(await q(`SELECT name, status, version FROM campaigns WHERE id = $1`, [gone.id])).toEqual([{ name: 'Flu', status: 'draft', version: gone.version }]);
    expect(await q(`SELECT action FROM audit_log WHERE resource_id = $1`, [String(gone.id)])).toEqual([{ action: 'campaign.created' }]);
  });

  it('a deleted scheduled campaign, overdue, is never started or counted overdue by the poller', async () => {
    const [{ id: ownerId }] = await q(`INSERT INTO users (email) VALUES ('b@moh.gov.sg') RETURNING id`);
    // No import: if the poller picked it up, startScheduled would throw and the tick would report it failed.
    const [{ id }] = await q(
      `INSERT INTO campaigns (owner_user_id, name, status, scheduled_at, deleted_at) VALUES ($1, 'gone', 'scheduled', now() - interval '1 hour', now()) RETURNING id`,
      [ownerId],
    );
    expect(await campaigns.startScheduled(app.db, Number(id))).toBeNull();
    expect(await campaigns.startDue({ db: app.db, jobs, paused: false })).toEqual({ started: [], skipped: 0, failed: [], enqueueLost: [], overdue: 0 });
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [id])).toEqual([{ status: 'scheduled' }]);
  });

  it('delete racing Send now ends in one consistent state: deleted and never sent, or sending and not deleted (M26)', async () => {
    const [{ id }] = await q(`INSERT INTO users (email) VALUES ('c@moh.gov.sg') RETURNING id`);
    const owner = { id: Number(id), email: 'c@moh.gov.sg' };
    for (let i = 0; i < 6; i++) {
      const listId = (await lists.createList(app.db, { ownerId: owner.id, name: `L${i}`, ip: null })).id;
      await q(`INSERT INTO mailing_list_members (list_id, recipient_normalised, params) VALUES ($1, 'x@example.com', '{"recipient":"x@example.com"}')`, [listId]);
      await q(`UPDATE mailing_lists SET member_count = 1, columns = '{recipient}' WHERE id = $1`, [listId]);
      const c = await campaigns.createCampaign(app.db, { owner, name: 'Race', kind: 'standard', ip: null });
      await q(`UPDATE email_templates SET from_name = 'MOH', subject = 'Hi', body_html = '<p>Hi</p>' WHERE campaign_id = $1`, [c.id]);
      await lists.setTarget(app.db, { campaignId: c.id, ownerId: owner.id, ip: null, target: { type: 'list', listId } });
      const [{ version }] = await q(`SELECT version FROM campaigns WHERE id = $1`, [c.id]);
      const send = campaigns.startSend(app.db, { campaignId: c.id, owner, ip: null, version, allowlist: null, sendWithoutTest: true });
      const del = campaigns.deleteCampaign(app.db, { id: c.id, ownerId: owner.id, ip: null });
      const [s1, d1] = await Promise.allSettled([send, del]);
      const [row] = await q(`SELECT status, deleted_at IS NOT NULL AS deleted, (SELECT count(*)::int FROM campaign_runs WHERE campaign_id = $1) AS runs FROM campaigns WHERE id = $1`, [c.id]);
      if (d1.status === 'fulfilled') {
        expect(s1).toMatchObject({ status: 'rejected', reason: { status: 404 } });
        expect(row).toEqual({ status: 'draft', deleted: true, runs: 0 });
      } else {
        expect([s1.status, d1.reason]).toMatchObject(['fulfilled', { status: 409, code: 'not_deletable' }]);
        expect(row).toEqual({ status: 'sending', deleted: false, runs: 1 });
      }
    }
  });
});

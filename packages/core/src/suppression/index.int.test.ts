import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, runMigrations } from '../index.js';
import { isUnsubscribed, resubscribe, setReason, unsubscribe } from './index.js';

// What a click writes, as server_user (S-070, SA-53 §5, ADR 0003).
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let t: { scopeType: 'officer'; scopeId: number; campaignId: number; deliveryId: number; recipient: string };
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1 });
  const [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, 'Flu', 'sent') RETURNING id`, [owner]);
  t = { scopeType: 'officer', scopeId: Number(owner), campaignId: Number(campaign), deliveryId: 77, recipient: 'tan@example.com' };
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

beforeEach(async () => {
  await q(`DELETE FROM suppressions`);
});

const audits = async () =>
  (await q(`SELECT action, actor_ip, resource_type, details FROM audit_log WHERE action LIKE 'citizen.%' ORDER BY id`)).map((r) => [r.action, r.actor_ip, r.resource_type, r.details]);
const rows = async () => q(`SELECT scope_type, scope_id::int, recipient_normalised, source_campaign_id::int, via, reason, reason_detail, lifted_at IS NOT NULL AS lifted FROM suppressions ORDER BY id`);

describe('suppression writes', () => {
  it('unsubscribe writes the officer scope once with its audit row; a repeat is `already` with none; one-click too', async () => {
    const before = (await audits()).length;
    expect(await isUnsubscribed(app.db, t)).toBe(false);
    expect(await unsubscribe(app.db, t, 'link', '203.0.113.9')).toBe('unsubscribed');
    expect(await unsubscribe(app.db, t, 'one_click', null)).toBe('already');
    expect(await isUnsubscribed(app.db, t)).toBe(true);
    expect(await rows()).toEqual([
      { scope_type: 'officer', scope_id: t.scopeId, recipient_normalised: 'tan@example.com', source_campaign_id: t.campaignId, via: 'link', reason: null, reason_detail: null, lifted: false },
    ]);
    // Never the address in the audit row (arch §8.3).
    expect((await audits()).slice(before)).toEqual([['citizen.unsubscribed', '203.0.113.9', 'suppression', { campaignId: t.campaignId, deliveryId: 77, scopeType: 'officer' }]]);
    expect(await unsubscribe(app.db, { ...t, recipient: 'lim@example.com' }, 'one_click', null)).toBe('unsubscribed');
    expect((await audits()).at(-1)![0]).toBe('citizen.one_click_unsubscribed');
  });

  it("a list-scope unsubscribe is its own row: the officer scope for the same address stays open, and each lifts alone (ADR 0003)", async () => {
    const list = { ...t, scopeType: 'list' as const, scopeId: t.scopeId }; // same id number, other scope
    expect(await unsubscribe(app.db, list, 'one_click', null)).toBe('unsubscribed');
    expect(await isUnsubscribed(app.db, list)).toBe(true);
    expect(await isUnsubscribed(app.db, t)).toBe(false);
    expect(await unsubscribe(app.db, t, 'link', null)).toBe('unsubscribed');
    await resubscribe(app.db, list, null);
    expect([await isUnsubscribed(app.db, list), await isUnsubscribed(app.db, t)]).toEqual([false, true]);
    expect((await rows()).map((r) => [r.scope_type, r.lifted])).toEqual([
      ['list', true],
      ['officer', false],
    ]);
  });

  it('a reason replaces the last; detail only for other; none without an active row (D-022)', async () => {
    expect(await setReason(app.db, t, 'spam', null)).toBe('not_unsubscribed');
    await unsubscribe(app.db, t, 'link', null);
    const before = (await audits()).length;
    expect(await setReason(app.db, t, 'other', 'Twice a week')).toBe('saved');
    expect(await rows()).toMatchObject([{ reason: 'other', reason_detail: 'Twice a week' }]);
    expect(await setReason(app.db, t, 'never', 'ignored')).toBe('saved');
    expect(await rows()).toMatchObject([{ reason: 'never', reason_detail: null }]);
    expect(await audits()).toHaveLength(before); // data, not an action
    await expect(q(`UPDATE suppressions SET reason = 'bogus'`)).rejects.toThrow(/suppressions_reason_check/);
    await expect(q(`UPDATE suppressions SET reason_detail = repeat('x', 501)`)).rejects.toThrow(/suppressions_reason_detail_check/);
  });

  it('subscribe me back lifts it with an audit row; a repeat is a no-op; unsubscribing again adds a new row (ADR 0003 §8)', async () => {
    await unsubscribe(app.db, t, 'link', null);
    const before = (await audits()).length;
    await resubscribe(app.db, t, '203.0.113.9');
    await resubscribe(app.db, t, '203.0.113.9');
    expect(await isUnsubscribed(app.db, t)).toBe(false);
    expect((await audits()).slice(before)).toEqual([['citizen.resubscribed', '203.0.113.9', 'suppression', { campaignId: t.campaignId, deliveryId: 77, scopeType: 'officer' }]]);
    expect(await unsubscribe(app.db, t, 'one_click', null)).toBe('unsubscribed');
    expect((await rows()).map((r) => [r.via, r.lifted])).toEqual([['link', true], ['one_click', false]]);
  });
});

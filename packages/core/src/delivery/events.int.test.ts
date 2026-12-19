import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { sesEvents, type StoredMessage } from '../demo/index.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, runMigrations } from '../index.js';
import { applyEvents, parseSesEvent, type SesEvent } from './index.js';

// SES event ingest as server_user (SA-30 P-8, P-9, P-13; E6-E12). Events are built by the fake SES
// (infra.md §6.1 shape), so the fake and the ingest can't drift apart.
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
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

beforeEach(async () => {
  for (const t of ['campaign_stats_shards', 'delivery_events', 'deliveries', 'campaign_runs', 'imports', 'email_blacklist', 'campaigns']) await q(`DELETE FROM ${t}`);
});

/** A running campaign with one delivery per given status; counters as the send path would leave them. */
async function run(rows: { to: string; status: string }[]) {
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, 'Flu', 'sending') RETURNING id`, [owner]);
  const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, $2, 'f.csv', 'ready', '{recipient}') RETURNING id`, [
    campaign,
    crypto.randomUUID(),
  ]);
  const [r] = await q(`INSERT INTO campaign_runs (campaign_id, kind, status, import_id, recipient_count) VALUES ($1, 'initial', 'running', $2, $3) RETURNING id`, [
    campaign,
    importId,
    rows.length,
  ]);
  const ids: number[] = [];
  for (const [i, row] of rows.entries()) {
    const [{ id }] = await q(
      `INSERT INTO deliveries (campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, status, queued_at, provider_message_id)
       VALUES ($1, $2, $2, 0, $3, $4, $5, (SELECT created_at FROM campaign_runs WHERE id = $2), $6) RETURNING id`, // exact, as materialise (P-4)
      [campaign, r.id, i + 2, row.to, row.status, ['accepted', 'delivered', 'opened', 'bounced'].includes(row.status) ? `msg-${i}` : null],
    );
    ids.push(Number(id));
  }
  const counted = rows.filter((x) => !['queued', 'sending'].includes(x.status));
  for (const status of new Set(counted.map((x) => x.status))) {
    await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, ${status}) VALUES ($1, 0, $2) ON CONFLICT (campaign_id, shard) DO UPDATE SET ${status} = EXCLUDED.${status}`, [
      campaign,
      counted.filter((x) => x.status === status).length,
    ]);
  }
  return { campaign: Number(campaign), run: Number(r.id), ids };
}

/** The fake SES's events for one delivery, parsed. */
function eventsFor(to: string, tags: Record<string, string>, messageId: string = crypto.randomUUID()): SesEvent[] {
  const m: StoredMessage = {
    messageId,
    receivedAt: new Date().toISOString(),
    from: 'info@mail.postman.gov.sg',
    to: [to],
    cc: [],
    bcc: [],
    replyTo: [],
    subject: 's',
    headers: [],
    tags: Object.entries(tags).map(([Name, Value]) => ({ Name, Value })),
    configurationSet: 'pw-local-tracking',
  };
  return sesEvents(m).map((e) => parseSesEvent(JSON.stringify(e)));
}
const tags = (r: { run: number; ids: number[] }, i: number) => ({ delivery_id: String(r.ids[i]), run_id: String(r.run) });

const statuses = async (campaign: number) => (await q(`SELECT status FROM deliveries WHERE campaign_id = $1 ORDER BY id`, [campaign])).map((r) => r.status as string);
/** R30's invariant: every counter equals the number of rows in that status, and not-finished = queued + sending. */
async function countersHold(campaign: number) {
  const [shards] = await q(
    `SELECT coalesce(sum(accepted), 0)::int accepted, coalesce(sum(delivered), 0)::int delivered, coalesce(sum(opened), 0)::int opened,
       coalesce(sum(bounced), 0)::int bounced, coalesce(sum(complained), 0)::int complained, coalesce(sum(rejected), 0)::int rejected,
       coalesce(sum(unconfirmed), 0)::int unconfirmed FROM campaign_stats_shards WHERE campaign_id = $1`,
    [campaign],
  );
  const actual = Object.fromEntries(Object.keys(shards!).map((k) => [k, 0]));
  for (const s of await statuses(campaign)) if (s in actual) actual[s]!++;
  expect(shards).toEqual(actual);
}

describe('applyEvents', () => {
  it('moves rows forward by rank, fills the message id on sending rows, and replaying every event twice, out of order, changes nothing (E6-E9)', async () => {
    const r = await run([
      { to: 'ok@example.com', status: 'accepted' },
      { to: 'bounce@simulator.amazonses.com', status: 'accepted' },
      { to: 'complaint@simulator.amazonses.com', status: 'sending' }, // P-8: before the worker's result write
      { to: 'late@example.com', status: 'unconfirmed' }, // reconciled by any event
      { to: 'reject@simulator.amazonses.com', status: 'accepted' },
    ]);
    const all = [
      ...eventsFor('ok@example.com', tags(r, 0)),
      ...eventsFor('bounce@simulator.amazonses.com', tags(r, 1)),
      ...eventsFor('complaint@simulator.amazonses.com', tags(r, 2), 'msg-from-event'),
      ...eventsFor('late@example.com', tags(r, 3), 'msg-late'),
      ...eventsFor('reject@simulator.amazonses.com', tags(r, 4)),
    ];
    await applyEvents(app.db, [...all].reverse()); // Complaint before its Delivery
    const want = ['delivered', 'bounced', 'complained', 'delivered', 'rejected'];
    expect(await statuses(r.campaign)).toEqual(want);
    await countersHold(r.campaign);

    // Replays, as SQS redelivers: whole batch again, then one by one in another order.
    await applyEvents(app.db, all);
    for (const e of [...all].sort(() => 0.5 - Math.random())) await applyEvents(app.db, [e]);
    expect(await statuses(r.campaign)).toEqual(want);
    await countersHold(r.campaign);
    expect((await q(`SELECT count(*)::int n FROM delivery_events`))[0].n).toBe(all.length);

    const [sending] = await q(`SELECT provider_message_id, sent_at, error_code, error_detail FROM deliveries WHERE id = $1`, [r.ids[2]]);
    expect(sending).toMatchObject({ provider_message_id: 'msg-from-event', error_code: 'complaint', error_detail: 'abuse' });
    expect(sending.sent_at).not.toBeNull();
    expect((await q(`SELECT provider_message_id FROM deliveries WHERE id = $1`, [r.ids[3]]))[0].provider_message_id).toBe('msg-late');
    expect((await q(`SELECT error_code, error_detail FROM deliveries WHERE id = $1`, [r.ids[1]]))[0]).toEqual({ error_code: 'hard_bounce', error_detail: 'Permanent/General' });
  });

  it('Open never overrides an error; a complaint after an open wins; nothing moves backwards (P-13)', async () => {
    const r = await run([
      { to: 'a@example.com', status: 'bounced' },
      { to: 'b@example.com', status: 'opened' },
      { to: 'c@example.com', status: 'opened' },
    ]);
    const open = (i: number) => ({ ...eventsFor('x@example.com', tags(r, i))[0]!, type: 'Open' as const, providerEventId: `Open:m${i}:t` });
    const complaint = eventsFor('complaint@simulator.amazonses.com', tags(r, 1))[1]!;
    const delivery = eventsFor('c@example.com', tags(r, 2))[0]!;
    await applyEvents(app.db, [open(0), complaint, delivery]);
    expect(await statuses(r.campaign)).toEqual(['bounced', 'complained', 'opened']);
    await countersHold(r.campaign);
  });

  it('blacklists hard bounces and complaints (not-spam exempt, no feedback type included), from campaign, OTP and test mail (E10, D-101 (3), (4))', async () => {
    const r = await run([{ to: 'bounce@simulator.amazonses.com', status: 'accepted' }]);
    const notSpam = eventsFor('complaint+ns@simulator.amazonses.com', { kind: 'test' })[1]!;
    await applyEvents(app.db, [
      ...eventsFor('bounce@simulator.amazonses.com', tags(r, 0)),
      ...eventsFor('Complaint+OTP@Simulator.AmazonSES.com', { kind: 'otp' }),
      ...eventsFor('complaintnotype+t@simulator.amazonses.com', { kind: 'test' }),
      ...eventsFor('transientbounce@simulator.amazonses.com', { kind: 'test' }),
      { ...notSpam, blacklist: [] }, // parseSesEvent drops not-spam (events.test.ts)
    ]);
    const black = await q(`SELECT recipient_normalised, reason, source_event_id FROM email_blacklist ORDER BY recipient_normalised COLLATE "C"`);
    expect(black.map((b) => [b.recipient_normalised, b.reason])).toEqual([
      ['bounce@simulator.amazonses.com', 'hard_bounce'],
      ['complaint+otp@simulator.amazonses.com', 'complaint'],
      ['complaintnotype+t@simulator.amazonses.com', 'complaint'],
    ]);
    expect(black.every((b) => /^(Bounce|Complaint):/.test(b.source_event_id))).toBe(true);
    // OTP and test mail store no event and change no delivery.
    expect((await q(`SELECT count(*)::int n FROM delivery_events WHERE delivery_id IS NULL`))[0].n).toBe(0);
  });

  it('counts unknown delivery ids and events for rows SES never accepted, changing nothing (E11, E18)', async () => {
    const r = await run([
      { to: 'q@example.com', status: 'queued' },
      { to: 'f@example.com', status: 'failed' },
    ]);
    const result = await applyEvents(app.db, [
      ...eventsFor('q@example.com', tags(r, 0)),
      ...eventsFor('f@example.com', tags(r, 1)),
      ...eventsFor('gone@example.com', { delivery_id: '999999', run_id: String(r.run) }),
      ...eventsFor('wrongrun@example.com', { delivery_id: String(r.ids[0]), run_id: '999999' }),
    ]);
    expect(result).toEqual({ unmatched: 2, unexpectedState: 2, hardBounced: [] });
    expect(await statuses(r.campaign)).toEqual(['queued', 'failed']);
    await countersHold(r.campaign);
  });

  it('an event dated weeks back still lands (delivery_events default partition)', async () => {
    const r = await run([{ to: 'old@example.com', status: 'accepted' }]);
    const [e] = eventsFor('old@example.com', tags(r, 0));
    const occurredAt = new Date(Date.now() - 60 * 24 * 3600_000);
    await applyEvents(app.db, [{ ...e!, occurredAt, providerEventId: `Delivery:x:${occurredAt.toISOString()}` }]);
    expect(await statuses(r.campaign)).toEqual(['delivered']);
  });
  // S-057 (SA-54 §5, D-147 (5)): the halt's hard-bounce counter, and when each row last changed for the report (S-062).
  it('counts hard bounces for the halt, but not soft ones or SES account-suppression-list ones; stamps status_at with the event time', async () => {
    const r = await run([
      { to: 'bounce@simulator.amazonses.com', status: 'accepted' },
      { to: 'suppressionlist@simulator.amazonses.com', status: 'accepted' },
      { to: 'bounce+acct@simulator.amazonses.com', status: 'accepted' },
      { to: 'transientbounce@simulator.amazonses.com', status: 'accepted' },
    ]);
    const [account] = eventsFor('bounce+acct@simulator.amazonses.com', tags(r, 2));
    const [hard] = eventsFor('bounce@simulator.amazonses.com', tags(r, 0));
    const result = await applyEvents(app.db, [
      hard!,
      ...eventsFor('suppressionlist@simulator.amazonses.com', tags(r, 1)), // global list (Permanent/Suppressed): counts
      { ...account!, errorDetail: 'Permanent/OnAccountSuppressionList' },
      ...eventsFor('transientbounce@simulator.amazonses.com', tags(r, 3)),
    ]);
    expect(result.hardBounced).toEqual([r.campaign]);
    expect(await statuses(r.campaign)).toEqual(['bounced', 'bounced', 'bounced', 'bounced']);
    expect((await q(`SELECT sum(hard_bounced)::int n FROM campaign_stats_shards WHERE campaign_id = $1`, [r.campaign]))[0].n).toBe(2);
    expect(await q(`SELECT status_at FROM deliveries WHERE id = $1`, [r.ids[0]])).toEqual([{ status_at: hard!.occurredAt }]);
    await countersHold(r.campaign);
  });
});

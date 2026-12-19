import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { sesEvents } from '../demo/index.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, runMigrations, type SendQueue } from '../index.js';
import { applyEvents, finishIfDone, finishRun, haltIfOver, materialise, parseSesEvent, redact, resumeCampaign, runStatus, stopCampaign, stopRun } from './index.js';

// Stop, auto-halt and resume (S-055, S-057; SA-54 §3-§5, D-147) against real Postgres; the send queue is a recorder.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let owner: number;
let other: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;

let deleted: string[];
let chunks: string[];
const send = {
  addBulk: async (jobs: { opts: { jobId: string } }[]) => void chunks.push(...jobs.map((j) => j.opts.jobId)),
  deleteGroup: async (g: string) => void deleted.push(g),
} as unknown as SendQueue;

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  [{ id: owner }, { id: other }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg'), ('b@moh.gov.sg') RETURNING id`);
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

beforeEach(() => {
  deleted = [];
  chunks = [];
});

/** A sending campaign with a running run of `n` recipients in chunks of 50. */
async function running(n: number) {
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, 'Flu', 'sending') RETURNING id`, [owner]);
  const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, $2, 'f.csv', 'ready', '{recipient}') RETURNING id`, [
    campaign,
    `campaigns/${campaign}/${crypto.randomUUID()}.csv`,
  ]);
  await q(`INSERT INTO import_rows (import_id, row_no, recipient_normalised) SELECT $1, g, 'c' || $3 || 'r' || g || '@example.com' FROM generate_series(2, $2 + 1) g`, [
    importId,
    n,
    campaign,
  ]);
  const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id) VALUES ($1, 'initial', $2) RETURNING id`, [campaign, importId]);
  await materialise({ db: app.db, send, chunkSize: 50 }, Number(run));
  return { campaign: Number(campaign), run: Number(run) };
}
const by = { id: 0, ip: '203.0.113.9' };
const as = (id: number) => ({ owner: { id }, ip: by.ip });
const statuses = async (run: number) =>
  Object.fromEntries((await q(`SELECT status, count(*)::int n FROM deliveries WHERE first_run_id = $1 GROUP BY status`, [run])).map((r) => [r.status, r.n]));
const shards = async (campaign: number) =>
  (await q(`SELECT coalesce(sum(unsent), 0)::int unsent, coalesce(sum(unconfirmed), 0)::int unconfirmed, coalesce(sum(accepted), 0)::int accepted FROM campaign_stats_shards WHERE campaign_id = $1`, [campaign]))[0];
const audits = async (campaign: number) => await q(`SELECT action, actor_user_id, actor_ip, details FROM audit_log WHERE resource_id = $1::text ORDER BY id`, [campaign]);
/** Rows `accepted` with counters, as the send path leaves them; and `hard` of them bounced hard. */
async function sentSome(campaign: number, run: number, accepted: number, hard = 0) {
  await q(`UPDATE deliveries SET status = 'accepted' WHERE first_run_id = $1 AND import_row_no < $2 + 2`, [run, accepted]);
  await q(`UPDATE deliveries SET status = 'bounced', error_code = 'hard_bounce' WHERE first_run_id = $1 AND import_row_no < $2 + 2`, [run, hard]);
  await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, accepted, bounced, hard_bounced) VALUES ($1, 3, $2, $3, $3)
    ON CONFLICT (campaign_id, shard) DO UPDATE SET accepted = EXCLUDED.accepted, bounced = EXCLUDED.bounced, hard_bounced = EXCLUDED.hard_bounced`, [campaign, accepted - hard, hard]);
}

describe('Stop (SA-54 §3.1)', () => {
  it('a running run: stopped with stopped_at, the campaign stopped, audited; a second Stop changes nothing', async () => {
    const { campaign, run } = await running(100);
    expect(await stopCampaign(app.db, { campaignId: campaign, ...as(owner) })).toEqual({ runId: run, stopped: true });
    expect(await q(`SELECT status, stopped_at IS NOT NULL AS at, finished_at FROM campaign_runs WHERE id = $1`, [run])).toEqual([{ status: 'stopped', at: true, finished_at: null }]);
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'stopped' }]);
    expect(await audits(campaign)).toEqual([{ action: 'campaign.stopped', actor_user_id: String(owner), actor_ip: by.ip, details: { runId: run } }]);
    expect(await stopCampaign(app.db, { campaignId: campaign, ...as(owner) })).toEqual({ runId: run, stopped: false });
    expect(await audits(campaign)).toHaveLength(1);
  });

  it('Starting is 409 not_stoppable_yet (D-147 (6)), a finished run 409 already_finished, another officer 404', async () => {
    const { campaign, run } = await running(10);
    await q(`UPDATE campaign_runs SET status = 'materialising' WHERE id = $1`, [run]);
    await expect(stopCampaign(app.db, { campaignId: campaign, ...as(owner) })).rejects.toMatchObject({ status: 409, code: 'not_stoppable_yet' });
    await q(`UPDATE campaign_runs SET status = 'done' WHERE id = $1`, [run]);
    await expect(stopCampaign(app.db, { campaignId: campaign, ...as(owner) })).rejects.toMatchObject({ status: 409, code: 'already_finished' });
    await expect(stopCampaign(app.db, { campaignId: campaign, ...as(other) })).rejects.toMatchObject({ status: 404 });
    expect(await audits(campaign)).toEqual([]);
  });

  it('does not deadlock with a sender writing its counters (wave 1 closing run: Stop 500 "deadlock detected")', async () => {
    const { campaign, run } = await running(10);
    // The sender's write: the run FOR SHARE, then a shard row, whose foreign key takes KEY SHARE on the campaign.
    const sender = await app.pool.connect();
    try {
      await sender.query('BEGIN');
      await sender.query(`SELECT status FROM campaign_runs WHERE id = $1 FOR SHARE`, [run]);
      const stop = stopCampaign(app.db, { campaignId: campaign, ...as(owner) });
      while (!(await q(`SELECT 1 FROM pg_locks WHERE NOT granted`)).length) await new Promise((r) => setTimeout(r, 10));
      await sender.query(`INSERT INTO campaign_stats_shards (campaign_id, shard, accepted) VALUES ($1, 0, 1)`, [campaign]);
      await sender.query('COMMIT');
      expect(await stop).toEqual({ runId: run, stopped: true });
    } finally {
      sender.release();
    }
  });

  // Stop's locks by hand (control.ts lockLatest): the campaign, then, once the other side waits, the run.
  async function stopAgainst(campaign: number, run: number, other: () => Promise<unknown>) {
    const stop = await app.pool.connect();
    try {
      await stop.query('BEGIN');
      await stop.query(`SELECT 1 FROM campaigns WHERE id = $1 FOR NO KEY UPDATE`, [campaign]);
      const result = other();
      while (!(await q(`SELECT 1 FROM pg_locks WHERE NOT granted`)).length) await new Promise((r) => setTimeout(r, 10));
      const [{ status }] = (await stop.query(`SELECT status FROM campaign_runs WHERE id = $1 FOR UPDATE`, [run])).rows;
      await stop.query('ROLLBACK');
      return { status: status as string, result: await result };
    } finally {
      stop.release();
    }
  }

  it('does not deadlock with a run finishing as Stop is pressed (D-152: campaign before run in finishRun)', async () => {
    const { campaign, run } = await running(10);
    await q(`UPDATE deliveries SET status = 'accepted' WHERE first_run_id = $1`, [run]);
    expect(await stopAgainst(campaign, run, () => finishRun(app.db, run))).toEqual({ status: 'running', result: true });
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sent' }]);
  });

  it('does not deadlock with a run that has nobody to send to as Stop is pressed (D-152: campaign before run in materialise)', async () => {
    const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, 'Empty', 'sending') RETURNING id`, [owner]);
    const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, $2, 'f.csv', 'ready', '{recipient}') RETURNING id`, [
      campaign,
      `campaigns/${campaign}/${crypto.randomUUID()}.csv`,
    ]);
    const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id) VALUES ($1, 'initial', $2) RETURNING id`, [campaign, importId]);
    expect(await stopAgainst(Number(campaign), Number(run), () => materialise({ db: app.db, send, chunkSize: 50 }, Number(run)))).toEqual({
      status: 'materialising',
      result: { snapshot: null },
    });
    expect(await q(`SELECT c.status AS campaign, r.status AS run FROM campaigns c JOIN campaign_runs r ON r.campaign_id = c.id WHERE c.id = $1`, [campaign])).toEqual([
      { campaign: 'sent', run: 'done' },
    ]);
  });
});

describe('the stop job (SA-54 §3.3)', () => {
  it('queued rows become unsent, expired leases unconfirmed; while a call holds a row it retries; then finished_at, groups dropped', async () => {
    const { campaign, run } = await running(500); // 10 chunks
    await sentSome(campaign, run, 5);
    await q(`UPDATE deliveries SET status = 'sending', attempt = 1, lease_until = now() - interval '1 second' WHERE first_run_id = $1 AND import_row_no BETWEEN 10 AND 12`, [run]);
    await q(`UPDATE deliveries SET status = 'sending', attempt = 1, lease_until = now() + interval '3 minutes' WHERE first_run_id = $1 AND import_row_no = 20`, [run]);
    await stopCampaign(app.db, { campaignId: campaign, ...as(owner) });

    await expect(stopRun({ db: app.db, send }, run)).rejects.toThrow('1 rows still being sent');
    expect(await statuses(run)).toEqual({ accepted: 5, unconfirmed: 3, sending: 1, unsent: 491 });
    expect(await shards(campaign)).toEqual({ accepted: 5, unconfirmed: 3, unsent: 491 });
    expect((await q(`SELECT count(*)::int n FROM deliveries WHERE first_run_id = $1 AND status IN ('unsent', 'unconfirmed') AND status_at IS NULL`, [run]))[0].n).toBe(0);
    expect(await q(`SELECT finished_at FROM campaign_runs WHERE id = $1`, [run])).toEqual([{ finished_at: null }]);

    // The call in flight finishes (its result write, as send.ts would), and the retry finishes the run.
    await q(`UPDATE deliveries SET status = 'accepted' WHERE first_run_id = $1 AND import_row_no = 20`, [run]);
    await q(`UPDATE campaign_stats_shards SET accepted = accepted + 1 WHERE campaign_id = $1 AND shard = 3`, [campaign]);
    expect(await stopRun({ db: app.db, send }, run)).toEqual({ finished: true });
    expect((await q(`SELECT finished_at IS NOT NULL AS f, status FROM campaign_runs WHERE id = $1`, [run]))[0]).toEqual({ f: true, status: 'stopped' });
    expect(deleted).toEqual([String(run), String(run), String(run)]);
    // Idempotent: a redelivered job does nothing.
    expect(await stopRun({ db: app.db, send }, run)).toEqual({ finished: false });
  });

  it('does nothing for a running or done run', async () => {
    const { run } = await running(10);
    expect(await stopRun({ db: app.db, send }, run)).toEqual({ finished: false });
    expect(await statuses(run)).toEqual({ queued: 10 });
  });
});

describe('auto-halt (S-057, D-147 (5)): H > 10 and 20H > S', () => {
  it.each([
    [10, 10, false], // H must be over 10
    [11, 220, false], // 5% exactly is not over
    [11, 219, true],
  ])('%i hard bounces in %i accepted: halted %s', async (hard, accepted, halts) => {
    const { campaign, run } = await running(300);
    await sentSome(campaign, run, accepted, hard);
    expect(await haltIfOver(app.db, [campaign, campaign])).toEqual(halts ? [run] : []);
    expect((await q(`SELECT status, stopped_at IS NOT NULL AS at FROM campaign_runs WHERE id = $1`, [run]))[0]).toEqual({ status: halts ? 'halted' : 'running', at: halts });
    expect((await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign]))[0].status).toBe(halts ? 'halted' : 'sending');
    expect(await audits(campaign)).toEqual(halts ? [{ action: 'campaign.halted', actor_user_id: null, actor_ip: null, details: { runId: run, hardBounces: hard, sent: accepted } }] : []);
  });

  it('only a running run halts, and a retry run counts from its own baseline', async () => {
    const { campaign, run } = await running(300);
    await sentSome(campaign, run, 100, 20);
    await q(`UPDATE campaign_runs SET status = 'stopped' WHERE id = $1`, [run]);
    expect(await haltIfOver(app.db, [campaign])).toEqual([]);
    // A retry run made with the sums now as its baseline: 20 old bounces don't count.
    await q(`UPDATE campaign_runs SET status = 'done' WHERE id = $1`, [run]);
    const [{ id: retry }] = await q(
      `INSERT INTO campaign_runs (campaign_id, kind, status, import_id, recipient_count, halt_base_hard, halt_base_sent) SELECT campaign_id, 'retry', 'running', import_id, recipient_count, 20, 100 FROM campaign_runs WHERE id = $1 RETURNING id`,
      [run],
    );
    expect(await haltIfOver(app.db, [campaign])).toEqual([]);
    await q(`UPDATE campaign_stats_shards SET hard_bounced = hard_bounced + 11 WHERE campaign_id = $1 AND shard = 3`, [campaign]);
    expect(await haltIfOver(app.db, [campaign])).toEqual([Number(retry)]);
  });
});

describe('Resume (SA-54 §4)', () => {
  it('only once stopped and finished stopping, and not after the 30 days; then a retry run with the total and the baselines', async () => {
    const { campaign, run } = await running(100);
    await expect(resumeCampaign(app.db, { campaignId: campaign, ...as(owner) })).rejects.toMatchObject({ status: 409, code: 'not_resumable' });
    await sentSome(campaign, run, 40, 12);
    await stopCampaign(app.db, { campaignId: campaign, ...as(owner) });
    await expect(resumeCampaign(app.db, { campaignId: campaign, ...as(owner) })).rejects.toMatchObject({ status: 409, code: 'still_stopping' });
    await stopRun({ db: app.db, send }, run);
    await q(`UPDATE campaigns SET redacted_at = now() WHERE id = $1`, [campaign]);
    await expect(resumeCampaign(app.db, { campaignId: campaign, ...as(owner) })).rejects.toMatchObject({ status: 409, code: 'report_deleted' });
    await q(`UPDATE campaigns SET redacted_at = NULL WHERE id = $1`, [campaign]);
    await expect(resumeCampaign(app.db, { campaignId: campaign, ...as(other) })).rejects.toMatchObject({ status: 404 });

    const { runId } = await resumeCampaign(app.db, { campaignId: campaign, ...as(owner) });
    expect(await q(`SELECT kind, status, recipient_count, halt_base_hard, halt_base_sent FROM campaign_runs WHERE id = $1`, [runId])).toEqual([
      { kind: 'retry', status: 'materialising', recipient_count: 100, halt_base_hard: 12, halt_base_sent: 40 },
    ]);
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sending' }]);
    expect((await audits(campaign)).at(-1)).toEqual({ action: 'campaign.resumed', actor_user_id: String(owner), actor_ip: by.ip, details: { runId, fromRunId: run, includeUnconfirmed: false } });
    await expect(resumeCampaign(app.db, { campaignId: campaign, ...as(owner) })).rejects.toMatchObject({ code: 'not_resumable' });
  });
});

describe('the retry run (SA-54 §4, D-146 (b)(d))', () => {
  it('re-queues unsent and failed rows in fresh chunks, skips anyone blacklisted or unsubscribed since, leaves unconfirmed and sent rows alone', async () => {
    const { campaign, run } = await running(120);
    await sentSome(campaign, run, 10, 1); // rows 2-11 sent, row 2 bounced hard
    await q(`UPDATE deliveries SET status = 'unconfirmed' WHERE first_run_id = $1 AND import_row_no = 12`, [run]);
    await q(`UPDATE deliveries SET status = 'failed', error_class = 'rejected_permanent' WHERE first_run_id = $1 AND import_row_no IN (13, 14)`, [run]);
    await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, unconfirmed, failed) VALUES ($1, 5, 1, 2)`, [campaign]);
    await stopCampaign(app.db, { campaignId: campaign, ...as(owner) });
    await stopRun({ db: app.db, send }, run); // rows 15-121 unsent (107)
    const address = (row: number) => `c${campaign}r${row}@example.com`;
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ($1, 'hard_bounce')`, [address(13)]);
    await q(`INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, source_campaign_id, via) VALUES ('officer', $1, $2, $3, 'link')`, [owner, address(20), campaign]);

    const { runId } = await resumeCampaign(app.db, { campaignId: campaign, ...as(owner) });
    chunks = [];
    await materialise({ db: app.db, send, chunkSize: 50 }, runId);
    const byRow = async (row: number) => (await q(`SELECT status, active_run_id, chunk_no FROM deliveries WHERE first_run_id = $1 AND import_row_no = $2`, [run, row]))[0];
    expect(await byRow(2)).toEqual({ status: 'bounced', active_run_id: String(run), chunk_no: 0 });
    expect(await byRow(12)).toMatchObject({ status: 'unconfirmed', active_run_id: String(run) });
    expect(await byRow(13)).toEqual({ status: 'skipped_blacklisted', active_run_id: String(runId), chunk_no: -1 });
    expect(await byRow(14)).toEqual({ status: 'queued', active_run_id: String(runId), chunk_no: 0 });
    expect(await byRow(20)).toMatchObject({ status: 'skipped_unsubscribed', chunk_no: -1 });
    // Row 14 (failed) and 107 unsent, less the unsubscribed row 20: 107 rows in chunks 0-2 of the new run.
    expect(await q(`SELECT chunk_no, count(*)::int n FROM deliveries WHERE active_run_id = $1 AND status = 'queued' GROUP BY chunk_no ORDER BY chunk_no`, [runId])).toEqual([
      { chunk_no: 0, n: 50 },
      { chunk_no: 1, n: 50 },
      { chunk_no: 2, n: 7 },
    ]);
    expect(await q(`SELECT status, queued_count, chunk_count, recipient_count FROM campaign_runs WHERE id = $1`, [runId])).toEqual([
      { status: 'running', queued_count: 107, chunk_count: 3, recipient_count: 120 },
    ]);
    expect(chunks).toEqual([0, 1, 2].map((c) => `send-${runId}-${c}`));
    // Counters are the rows (R30): nothing counted twice, queued rows uncounted.
    const [counted] = await q(`SELECT sum(unsent)::int unsent, sum(failed)::int failed, sum(skipped_blacklisted)::int sb, sum(skipped_unsubscribed)::int su FROM campaign_stats_shards WHERE campaign_id = $1`, [campaign]);
    expect(counted).toEqual({ unsent: 0, failed: 0, sb: 1, su: 1 });
    // A redelivered materialise job does nothing more.
    await materialise({ db: app.db, send, chunkSize: 50 }, runId);
    expect((await q(`SELECT queued_count FROM campaign_runs WHERE id = $1`, [runId]))[0].queued_count).toBe(107);
  });

  it('nobody left to retry (all skipped since): the retry run is done and the campaign sent', async () => {
    const { campaign, run } = await running(2);
    await stopCampaign(app.db, { campaignId: campaign, ...as(owner) });
    await stopRun({ db: app.db, send }, run);
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) SELECT recipient, 'complaint' FROM deliveries WHERE first_run_id = $1`, [run]);
    const { runId } = await resumeCampaign(app.db, { campaignId: campaign, ...as(owner) });
    await materialise({ db: app.db, send, chunkSize: 50 }, runId);
    expect(await q(`SELECT status FROM campaign_runs WHERE id = $1`, [runId])).toEqual([{ status: 'done' }]);
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sent' }]);
  });
});

// FE-124: pinned before S-056 (retry) and S-058 (completion email), which hang off these.
describe('the finish and the totals across runs (FE-124)', () => {
  it('a finish happens once: of five racing finishes (chunks and the reconciler), one is true; again is false', async () => {
    const { campaign, run } = await running(10);
    await sentSome(campaign, run, 10);
    const results = await Promise.all([...[1, 2, 3].map(() => finishRun(app.db, run)), ...[1, 2].map(() => finishIfDone(app.db, run, campaign))]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await finishRun(app.db, run)).toBe(false);
    expect(await finishIfDone(app.db, run, campaign)).toBe(false);
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sent' }]);
  });

  it("a retry run reads the campaign's total and counts: not finished is what it re-queued; done once those are sent", async () => {
    const { campaign, run } = await running(100);
    await sentSome(campaign, run, 40);
    await q(`UPDATE deliveries SET status = 'failed', error_class = 'rejected_permanent' WHERE first_run_id = $1 AND import_row_no IN (42, 43)`, [run]);
    await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, failed) VALUES ($1, 5, 2)`, [campaign]);
    await stopCampaign(app.db, { campaignId: campaign, ...as(owner) });
    await stopRun({ db: app.db, send }, run); // 58 unsent
    expect(await runStatus(app.db, campaign)).toMatchObject({
      runId: run,
      status: 'stopped',
      recipientCount: 100,
      counts: { accepted: 40, failed: 2, unsent: 58 },
      notFinished: 0,
      canResume: true,
    });

    const { runId } = await resumeCampaign(app.db, { campaignId: campaign, ...as(owner) });
    expect(await runStatus(app.db, campaign)).toMatchObject({ runId, status: 'materialising', recipientCount: 100, notFinished: 0, problems: null, canResume: false });
    await materialise({ db: app.db, send, chunkSize: 50 }, runId);
    expect(await runStatus(app.db, campaign)).toMatchObject({
      runId,
      status: 'running',
      recipientCount: 100,
      counts: { accepted: 40, failed: 0, unsent: 0 },
      notFinished: 60,
      problems: null,
      canResume: false,
    });

    // The retry's rows are sent (rows and counters together, as the result write does).
    await q(`UPDATE deliveries SET status = 'accepted' WHERE active_run_id = $1 AND status = 'queued'`, [runId]);
    await q(`UPDATE campaign_stats_shards SET accepted = accepted + 60 WHERE campaign_id = $1 AND shard = 3`, [campaign]);
    expect(await finishIfDone(app.db, runId, campaign)).toBe(true);
    expect(await runStatus(app.db, campaign)).toMatchObject({
      runId,
      status: 'done',
      recipientCount: 100,
      counts: { accepted: 100, failed: 0, unsent: 0 },
      notFinished: 0,
      problems: false,
    });
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sent' }]);
  });
});

// S-056 (SA-68 §6, D-164 Q-A5): retry is Resume widened to a sent campaign.
describe('retry errored (S-056, SA-68 §6)', () => {
  /** A sent campaign of `n`: rows 2-5 as `set` says (row → status), the rest accepted; rows and counters together. */
  async function sent(n: number, set: Record<number, string>) {
    const { campaign, run } = await running(n);
    await q(`UPDATE deliveries SET status = 'accepted' WHERE first_run_id = $1`, [run]);
    for (const [row, status] of Object.entries(set)) await q(`UPDATE deliveries SET status = $3 WHERE first_run_id = $1 AND import_row_no = $2`, [run, row, status]);
    const by = Object.entries(set).reduce<Record<string, number>>((a, [, st]) => ({ ...a, [st]: (a[st] ?? 0) + 1 }), {});
    const cols = ['accepted', ...Object.keys(by)];
    await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, ${cols.join(', ')}) VALUES ($1, 0, ${cols.map((_, i) => `$${i + 2}`).join(', ')})`, [
      campaign,
      n - Object.keys(set).length,
      ...Object.values(by),
    ]);
    expect(await finishRun(app.db, run)).toBe(true);
    return { campaign, run };
  }

  it('from sent: only failed rows go again; rejected, unconfirmed and sent rows stay (M29); the status says what is retryable', async () => {
    const { campaign, run } = await sent(10, { 2: 'failed', 3: 'failed', 4: 'rejected', 5: 'unconfirmed' });
    expect(await runStatus(app.db, campaign)).toMatchObject({ status: 'done', canResume: false, canRetry: true, retryable: { failedOrUnsent: 2, unconfirmed: 1 } });
    const { runId } = await resumeCampaign(app.db, { campaignId: campaign, ...as(owner) });
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sending' }]);
    await materialise({ db: app.db, send, chunkSize: 50 }, runId);
    expect(await statuses(run)).toEqual({ accepted: 6, queued: 2, rejected: 1, unconfirmed: 1 });
    expect(await q(`SELECT import_row_no FROM deliveries WHERE active_run_id = $1 ORDER BY 1`, [runId])).toEqual([{ import_row_no: 2 }, { import_row_no: 3 }]);
    expect(await runStatus(app.db, campaign)).toMatchObject({ runId, status: 'running', recipientCount: 10, notFinished: 2, canRetry: false });
  });

  it('nothing to retry is 409 nothing_to_retry, and the status offers none; a draft is not_resumable', async () => {
    const { campaign } = await sent(5, { 2: 'rejected', 3: 'bounced' });
    expect(await runStatus(app.db, campaign)).toMatchObject({ canRetry: false, retryable: { failedOrUnsent: 0, unconfirmed: 0 } });
    await expect(resumeCampaign(app.db, { campaignId: campaign, ...as(owner) })).rejects.toMatchObject({ status: 409, code: 'nothing_to_retry' });
    await q(`UPDATE campaigns SET status = 'draft' WHERE id = $1`, [campaign]);
    await expect(resumeCampaign(app.db, { campaignId: campaign, ...as(owner) })).rejects.toMatchObject({ status: 409, code: 'not_resumable' });
  });

  it('a double click makes one retry run; the second is not_resumable and the campaign is sending', async () => {
    const { campaign } = await sent(10, { 2: 'failed' });
    const results = await Promise.allSettled([1, 2].map(() => resumeCampaign(app.db, { campaignId: campaign, ...as(owner) })));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'not_resumable' } });
    expect(await q(`SELECT kind, count(*)::int n FROM campaign_runs WHERE campaign_id = $1 GROUP BY kind ORDER BY kind`, [campaign])).toEqual([
      { kind: 'initial', n: 1 },
      { kind: 'retry', n: 1 },
    ]);
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sending' }]);
  });

  it('unconfirmed rows go only when asked (D-164 Q-A5): the run keeps the choice, so materialise re-runs pick the same set', async () => {
    const { campaign, run } = await sent(10, { 2: 'unconfirmed', 3: 'unconfirmed', 4: 'rejected' });
    await expect(resumeCampaign(app.db, { campaignId: campaign, ...as(owner) })).rejects.toMatchObject({ code: 'nothing_to_retry' });
    const { runId } = await resumeCampaign(app.db, { campaignId: campaign, ...as(owner), includeUnconfirmed: true });
    expect(await q(`SELECT include_unconfirmed FROM campaign_runs WHERE id = $1`, [runId])).toEqual([{ include_unconfirmed: true }]);
    expect((await audits(campaign)).at(-1)).toMatchObject({ action: 'campaign.resumed', details: { runId, fromRunId: run, includeUnconfirmed: true } });
    await materialise({ db: app.db, send, chunkSize: 50 }, runId);
    await materialise({ db: app.db, send, chunkSize: 50 }, runId);
    expect(await statuses(run)).toEqual({ accepted: 7, queued: 2, rejected: 1 });
    expect(await q(`SELECT queued_count FROM campaign_runs WHERE id = $1`, [runId])).toEqual([{ queued_count: 2 }]);
  });

  it('a late Delivery for an unconfirmed row racing its retry ends one way: delivered and left, or re-queued and the event dropped', async () => {
    const { campaign, run } = await sent(10, { 2: 'unconfirmed' });
    const [{ id }] = await q(`UPDATE deliveries SET provider_message_id = 'msg-late' WHERE first_run_id = $1 AND import_row_no = 2 RETURNING id`, [run]);
    const delivery = sesEvents({
      messageId: 'msg-late', receivedAt: new Date().toISOString(), from: 'info@mail.postman.gov.sg', to: [`c${campaign}r2@example.com`], cc: [], bcc: [], replyTo: [], subject: 's', headers: [],
      tags: [{ Name: 'delivery_id', Value: String(id) }, { Name: 'run_id', Value: String(run) }], configurationSet: 'pw-local-tracking',
    }).map((e) => parseSesEvent(JSON.stringify(e))).filter((e) => e.type === 'Delivery');
    const { runId } = await resumeCampaign(app.db, { campaignId: campaign, ...as(owner), includeUnconfirmed: true });
    await Promise.all([applyEvents(app.db, delivery), materialise({ db: app.db, send, chunkSize: 50 }, runId)]);
    const [row] = await q(`SELECT status, active_run_id FROM deliveries WHERE id = $1`, [id]);
    expect([{ status: 'delivered', active_run_id: String(run) }, { status: 'queued', active_run_id: String(runId) }]).toContainEqual(row);
    // Counters are the rows either way (R30).
    const [c] = await q(`SELECT sum(delivered)::int delivered, sum(unconfirmed)::int unconfirmed FROM campaign_stats_shards WHERE campaign_id = $1`, [campaign]);
    expect(c).toEqual(row.status === 'delivered' ? { delivered: 1, unconfirmed: 0 } : { delivered: 0, unconfirmed: 0 });
  });

  it('retry racing the night’s redaction ends one way: redacted and report_deleted, or a retry run and not redacted; no deadlock', async () => {
    const { campaign, run } = await sent(10, { 2: 'failed' });
    await q(`UPDATE campaign_runs SET finished_at = now() - interval '31 days' WHERE id = $1`, [run]);
    const night = () => new Date('2026-11-24T02:00:00+08:00');
    const hold = await app.pool.connect();
    try {
      await hold.query('BEGIN');
      await hold.query(`SELECT 1 FROM campaigns WHERE id = $1 FOR NO KEY UPDATE`, [campaign]);
      const both = Promise.allSettled([redact(app.db, night), resumeCampaign(app.db, { campaignId: campaign, ...as(owner) })]);
      while ((await q(`SELECT 1 FROM pg_locks WHERE NOT granted`)).length < 2) await new Promise((r) => setTimeout(r, 10));
      await hold.query('ROLLBACK');
      const [, resumed] = await both;
      const [{ redacted, status }] = await q(`SELECT redacted_at IS NOT NULL AS redacted, status FROM campaigns WHERE id = $1`, [campaign]);
      if (resumed.status === 'fulfilled') expect({ redacted, status }).toEqual({ redacted: false, status: 'sending' });
      else expect([redacted, status, resumed.reason.code]).toEqual([true, 'sent', 'report_deleted']);
    } finally {
      hold.release();
    }
  });
});

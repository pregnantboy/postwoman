import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { createFakeSes } from '../demo/index.js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, runMigrations, suppression, type DbWriter, type SendQueue } from '../index.js';
import { createCampaignSes, finishIfDone, finishRun, materialise, sendChunk, stopRun, type SendDeps } from './index.js';

// The send processor against real Postgres and the fake SES over HTTP (SA-30 R13-R22, R30, R31; P-8, P-9).
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let owner: number;
let fake: ReturnType<typeof createFakeSes>;
let endpoint: string;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const recorder = { addBulk: async () => undefined, deleteGroup: async () => undefined } as unknown as SendQueue;
let campaigns: number[] = [];

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 8, DB_READ_POOL_MAX: 1 });
  [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('officer@moh.gov.sg') RETURNING id`);
  fake = createFakeSes();
  fake.server.listen(0);
  endpoint = `http://127.0.0.1:${(fake.server.address() as AddressInfo).port}`;
  Object.assign(process.env, { AWS_REGION: 'ap-southeast-1', AWS_ACCESS_KEY_ID: 'local', AWS_SECRET_ACCESS_KEY: 'local' });
});

afterAll(async () => {
  fake?.server.close();
  await app?.end();
  await pgc?.container.stop();
});

const hook = (body: object) => fetch(`${endpoint}/hooks/throttle`, { method: 'PUT', body: JSON.stringify(body) });
beforeEach(async () => {
  campaigns = [];
  await fetch(`${endpoint}/messages`, { method: 'DELETE' });
  await hook({});
});

// R30: the counters are the rows (after every pipeline test). Every run's recipient_count is the campaign total, the
// initial run's: a retry run repeats it, so the total is never a sum over runs (SA-68 §6, M30).
afterEach(async () => {
  for (const c of campaigns) {
    const [counts] = await q(
      `SELECT (SELECT jsonb_object_agg(status, n) FROM (SELECT status, count(*)::int n FROM deliveries WHERE campaign_id = $1 AND status NOT IN ('queued', 'sending') GROUP BY status) x) AS rows,
              (SELECT count(*)::int FROM deliveries WHERE campaign_id = $1 AND status IN ('queued', 'sending')) AS open,
              (SELECT recipient_count FROM campaign_runs WHERE campaign_id = $1 AND kind = 'initial') AS total,
              (SELECT array_agg(DISTINCT recipient_count) FROM campaign_runs WHERE campaign_id = $1) AS totals`,
      [c],
    );
    expect(counts.totals, `every run of campaign ${c} has the campaign total`).toEqual([counts.total]);
    const [shards] = await q(
      `SELECT sum(accepted)::int accepted, sum(delivered)::int delivered, sum(failed)::int failed, sum(unconfirmed)::int unconfirmed, sum(bounced)::int bounced, sum(unsent)::int unsent
       FROM campaign_stats_shards WHERE campaign_id = $1`,
      [c],
    );
    const counted = Object.fromEntries(Object.entries(shards as Record<string, number | null>).filter((e): e is [string, number] => !!e[1]));
    expect(counted, `counters of campaign ${c}`).toEqual(counts.rows ?? {});
    const sum = Object.values(counted).reduce((a, n) => a + n, 0);
    expect(counts.total - sum).toBe(counts.open);
  }
});

const tokenKeys = suppression.parseTokenKeys(`1:${Buffer.alloc(32, 1).toString('base64')}`);
const deps = (over: Partial<SendDeps> = {}): SendDeps => ({
  db: app.db,
  ses: createCampaignSes({ SES_ENDPOINT: endpoint, SEND_JOB_CONCURRENCY: 2, SEND_INFLIGHT_PER_JOB: 10 }),
  mailFrom: 'info@mail.postman.gov.sg',
  appOrigin: 'https://pw.example.gov.sg',
  tokenKeys,
  configurationSet: 'pw-local-tracking',
  allowlist: null,
  chunkSize: 50,
  inflight: 10,
  ...over,
});

/** A running run of `n` recipients (r2@ … ), materialised in chunks of 50. */
async function running(n: number) {
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, 'Flu', 'sending') RETURNING id`, [owner]);
  campaigns.push(Number(campaign));
  await q(`INSERT INTO email_templates (campaign_id, subject, body_html, from_name) VALUES ($1, 'Hello {{name}}', '<p>Dear {{name}}</p>', 'Ministry of Health')`, [campaign]);
  const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, $2, 'f.csv', 'ready', '{recipient,name}') RETURNING id`, [
    campaign,
    `campaigns/${campaign}/${crypto.randomUUID()}.csv`,
  ]);
  await q(
    `INSERT INTO import_rows (import_id, row_no, recipient_normalised, params) SELECT $1, g, 'r' || g || '@example.com', jsonb_build_object('name', 'N' || g) FROM generate_series(2, $2 + 1) g`,
    [importId, n],
  );
  const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id) VALUES ($1, 'initial', $2) RETURNING id`, [campaign, importId]);
  await materialise({ db: app.db, send: recorder, chunkSize: 50 }, Number(run));
  return { campaign: Number(campaign), run: Number(run) };
}
const statuses = async (run: number) =>
  Object.fromEntries((await q(`SELECT status, count(*)::int n FROM deliveries WHERE first_run_id = $1 GROUP BY status`, [run])).map((r) => [r.status, r.n]));
const stats = async () => (await (await fetch(`${endpoint}/stats`)).json()) as { accepted: number; duplicateDeliveryIds: string[] };

describe('send processor', () => {
  it('sends a chunk through the test-send chain: tags, config set, sender, then accepted with the message id (R13-R16)', async () => {
    const { run, campaign } = await running(50);
    const result = await sendChunk(deps(), { runId: run, chunkNo: 0, lastAttempt: false });
    expect(result).toEqual({ classes: { accepted: 50 }, stop: null, finished: true, imagesDropped: 0 });
    expect(await statuses(run)).toEqual({ accepted: 50 });
    const [row] = await q(`SELECT id, provider_message_id, sent_at, attempt, lease_until FROM deliveries WHERE first_run_id = $1 AND import_row_no = 2`, [run]);
    const msg = fake.messages.find((m) => m.to[0] === 'r2@example.com')!;
    expect(row).toMatchObject({ provider_message_id: msg.messageId, attempt: 1, lease_until: null });
    expect(row.sent_at).not.toBeNull();
    expect(msg).toMatchObject({ from: '"Ministry of Health via Postman" <info@mail.postman.gov.sg>', replyTo: ['officer@moh.gov.sg'], subject: 'Hello N2', configurationSet: 'pw-local-tracking' });
    expect(msg.tags).toEqual([
      { Name: 'delivery_id', Value: String(row.id) },
      { Name: 'run_id', Value: String(run) },
      { Name: 'kind', Value: 'campaign' },
    ]);
    expect(msg.html).toContain('Dear N2');
    // The last chunk finished the run (P-10, R31).
    expect(await q(`SELECT status FROM campaign_runs WHERE id = $1`, [run])).toEqual([{ status: 'done' }]);
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sent' }]);
  });

  it('S-070: every campaign email has its own unsubscribe link and the one-click List-Unsubscribe headers; no placeholder (SA-53 §3-§4)', async () => {
    const { run } = await running(2);
    await sendChunk(deps(), { runId: run, chunkNo: 0, lastAttempt: false });
    const links = new Set<string>();
    for (const m of fake.messages) {
      expect(m.html).not.toContain('/unsubscribe/test');
      const header = (name: string) => m.headers.find((h) => h.Name.toLowerCase() === name)?.Value;
      expect(header('list-unsubscribe-post')).toBe('List-Unsubscribe=One-Click');
      const url = /<(https:[^>]+)>/.exec(header('list-unsubscribe') ?? '')?.[1];
      expect(url).toBeDefined();
      expect(url).not.toContain(m.to[0]); // opaque: no address in the URL
      expect(url).toMatch(/^https:\/\/pw\.example\.gov\.sg\/unsubscribe\?t=[A-Za-z0-9_-]+$/);
      // The footer and the text part carry the same URL (IE-50 (4)).
      expect(m.html).toContain(`href="${url}"`);
      expect(m.text).toContain(url);
      // The token names this delivery, its campaign and the officer's scope.
      const [row] = await q(`SELECT d.id, d.campaign_id, c.owner_user_id FROM deliveries d JOIN campaigns c ON c.id = d.campaign_id WHERE d.recipient = $1 AND d.first_run_id = $2`, [m.to[0], run]);
      expect(suppression.readToken(tokenKeys, new URL(url!).searchParams.get('t'))).toEqual({
        scopeType: 'officer',
        scopeId: Number(row.owner_user_id),
        campaignId: Number(row.campaign_id),
        deliveryId: Number(row.id),
        recipient: m.to[0],
      });
      links.add(url!);
    }
    expect(links.size).toBe(2); // per delivery
  });

  it("S-043: a list campaign's links unsubscribe from the list, not the officer (L2, SA-59 §8)", async () => {
    const { run, campaign } = await running(1);
    const [{ id: list }] = await q(`INSERT INTO mailing_lists (owner_user_id, name) VALUES ($1, 'Flu') RETURNING id`, [owner]);
    await q(`UPDATE campaigns SET target_type = 'list', mailing_list_id = $2 WHERE id = $1`, [campaign, list]);
    await sendChunk(deps(), { runId: run, chunkNo: 0, lastAttempt: false });
    const url = /<(https:[^>]+)>/.exec(fake.messages[0]!.headers.find((h) => h.Name.toLowerCase() === 'list-unsubscribe')!.Value)![1]!;
    expect(suppression.readToken(tokenKeys, new URL(url).searchParams.get('t'))).toMatchObject({ scopeType: 'list', scopeId: Number(list) });
  });

  it('S-138 (M18): an uploaded image under FILES_PUBLIC_ORIGIN reaches the citizen, as in the preview and test', async () => {
    const { run, campaign } = await running(1);
    const src = 'https://files.pw.example.gov.sg/images/0b5e6c1a-3f2d-4c7e-9a1b-2c3d4e5f6a7b.png';
    await q(`UPDATE email_templates SET body_html = $2 WHERE campaign_id = $1`, [campaign, `<p>Dear {{name}}</p><img src="${src}">`]);
    const result = await sendChunk(deps({ filesOrigin: 'https://files.pw.example.gov.sg' }), { runId: run, chunkNo: 0, lastAttempt: false });
    expect(result).toMatchObject({ classes: { accepted: 1 }, imagesDropped: 0 });
    expect(fake.messages[0]!.html).toContain(`<img src="${src}">`);
  });

  it('S-033 row R: a foreign image a row value adds is removed and counted; the email still goes (D-134 (2))', async () => {
    const { run, campaign } = await running(3);
    await q(`UPDATE email_templates SET body_html = '<p>Dear {{name}}</p><img src="https://file.go.gov.sg/a.png">' WHERE campaign_id = $1`, [campaign]);
    await q(`UPDATE deliveries SET params = jsonb_build_object('name', 'N <img src="https://evil.example/p.png">') WHERE first_run_id = $1 AND import_row_no < 4`, [run]);
    const result = await sendChunk(deps(), { runId: run, chunkNo: 0, lastAttempt: false });
    expect(result).toEqual({ classes: { accepted: 3 }, stop: null, finished: true, imagesDropped: 2 });
    expect(fake.messages).toHaveLength(3);
    for (const m of fake.messages) {
      expect(m.html).not.toContain('evil.example');
      expect(m.html).toContain('<img src="https://file.go.gov.sg/a.png">');
    }
  });

  it('sends nothing unless the run is running (R13)', async () => {
    const { run } = await running(5);
    await q(`UPDATE campaign_runs SET status = 'stopped' WHERE id = $1`, [run]);
    expect(await sendChunk(deps(), { runId: run, chunkNo: 0, lastAttempt: false })).toEqual({ classes: {}, stop: null, finished: false, imagesDropped: 0 });
    expect(fake.messages).toHaveLength(0);
    expect(await statuses(run)).toEqual({ queued: 5 });
  });

  /** A campaign SES client that runs `onCall(n)` before its n-th SendEmail (1-based). */
  const sesCalling = (onCall: (n: number) => Promise<unknown>) => {
    const ses = createCampaignSes({ SES_ENDPOINT: endpoint, SEND_JOB_CONCURRENCY: 1, SEND_INFLIGHT_PER_JOB: 1 });
    const send = ses.send.bind(ses);
    let calls = 0;
    ses.send = (async (cmd: never) => (await onCall(++calls), send(cmd))) as typeof ses.send;
    return ses;
  };

  // Stop and halt (S-055, S-057; SA-54 §3.2, D-147 (6)). The run is re-read every 10 messages (R21); once it isn't
  // running, the rows the write would have put back to `queued` go to `unsent` (FE-94 pinned `queued` before).
  it.each(['stopped', 'halted'])('a run %s mid-chunk sends no more after the next check: the rest unsent, the latency reported, the run not finished', async (state) => {
    const { run, campaign } = await running(50);
    const ses = sesCalling(async (n) => n === 5 && q(`UPDATE campaign_runs SET status = $2, stopped_at = now() WHERE id = $1`, [run, state]));
    const result = await sendChunk(deps({ ses, inflight: 1 }), { runId: run, chunkNo: 0, lastAttempt: false });
    expect(result).toMatchObject({ classes: { accepted: 10, not_attempted: 40 }, stop: 'stopped', finished: false, imagesDropped: 0 });
    // Calls 5-10 went out after the Stop, 20 ms apart at C = 50: about 100 ms (D-147 (6): within about 200 ms).
    // Postgres's clock against the test's, so only the bound.
    expect(result.stopLatencyMs).toBeLessThan(1_000);
    expect(fake.messages).toHaveLength(10);
    expect(await statuses(run)).toEqual({ accepted: 10, unsent: 40 });
    expect(await q(`SELECT DISTINCT lease_until, status_at IS NOT NULL AS at FROM deliveries WHERE first_run_id = $1 AND status = 'unsent'`, [run])).toEqual([{ lease_until: null, at: true }]);
    expect(await q(`SELECT status FROM campaign_runs WHERE id = $1`, [run])).toEqual([{ status: state }]);
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sending' }]);
  });

  it('the stop job passing a chunk before its result write strands nothing: the write sees the run stopped (SA-54 §3.2 race)', async () => {
    const { run, campaign } = await running(50);
    const ses = sesCalling(async (n) => {
      if (n !== 3) return;
      await q(`UPDATE campaign_runs SET status = 'stopped', stopped_at = now() WHERE id = $1`, [run]);
      // The stop job runs now: no queued rows in this chunk (all claimed), three calls hold rows, so it retries.
      await expect(stopRun({ db: app.db, send: recorder }, run)).rejects.toThrow('still being sent');
    });
    await sendChunk(deps({ ses, inflight: 1 }), { runId: run, chunkNo: 0, lastAttempt: false });
    expect(await statuses(run)).toEqual({ accepted: 10, unsent: 40 });
    expect(await stopRun({ db: app.db, send: recorder }, run)).toEqual({ finished: true });
    expect(await q(`SELECT status, finished_at IS NOT NULL AS f FROM campaign_runs WHERE id = $1`, [run])).toEqual([{ status: 'stopped', f: true }]);
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sending' }]); // the route sets `stopped`; not called here
  });

  it.each(['stopped', 'halted'])('a %s run is never `done`, even with every row counted (P-10 finish is for running runs only)', async (state) => {
    const { run, campaign } = await running(3);
    // Every row goes out, then the run leaves `running` before the chunk's finish check.
    const ses = sesCalling(async (n) => n === 3 && q(`UPDATE campaign_runs SET status = $2 WHERE id = $1`, [run, state]));
    expect(await sendChunk(deps({ ses, inflight: 1 }), { runId: run, chunkNo: 0, lastAttempt: false })).toMatchObject({ stop: null, finished: false });
    expect(await statuses(run)).toEqual({ accepted: 3 });
    expect(await finishIfDone(app.db, run, campaign)).toBe(false);
    expect(await finishRun(app.db, run)).toBe(false);
    expect(await q(`SELECT status, finished_at FROM campaign_runs WHERE id = $1`, [run])).toEqual([{ status: state, finished_at: null }]);
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sending' }]);
  });

  it('paces a chunk over about a second with at most `inflight` calls at once (R17, SA-31)', async () => {
    const { run } = await running(50);
    let live = 0;
    let peak = 0;
    const ses = createCampaignSes({ SES_ENDPOINT: endpoint, SEND_JOB_CONCURRENCY: 1, SEND_INFLIGHT_PER_JOB: 3 });
    const send = ses.send.bind(ses);
    ses.send = (async (cmd: never) => {
      peak = Math.max(peak, ++live);
      await sleep(40); // slower than the 20 ms spacing, so lanes overlap
      try {
        return await send(cmd);
      } finally {
        live--;
      }
    }) as typeof ses.send;
    await sendChunk(deps({ ses, inflight: 3 }), { runId: run, chunkNo: 0, lastAttempt: false });
    const times = fake.messages.map((m) => Date.parse(m.receivedAt)).sort((a, b) => a - b);
    expect(times).toHaveLength(50);
    expect(times.at(-1)! - times[0]!).toBeGreaterThanOrEqual(900);
    expect(peak).toBe(3);
  });

  it('a redelivered job sends nothing twice: run again after it finished, and two at once on one chunk (R22)', async () => {
    const { run } = await running(100);
    await sendChunk(deps(), { runId: run, chunkNo: 0, lastAttempt: false });
    await sendChunk(deps(), { runId: run, chunkNo: 0, lastAttempt: false });
    await Promise.all([1, 2].map(() => sendChunk(deps(), { runId: run, chunkNo: 1, lastAttempt: false })));
    expect(await stats()).toMatchObject({ accepted: 100, duplicateDeliveryIds: [] });
    expect(await statuses(run)).toEqual({ accepted: 100 });
  });

  it('never sends outside the allowlist: the row fails not_allowlisted and SES never sees it (R18, P-12)', async () => {
    const { run } = await running(3);
    const result = await sendChunk(deps({ allowlist: { exact: ['r2@example.com', 'r4@example.com'], domains: [] } }), { runId: run, chunkNo: 0, lastAttempt: false });
    expect(result.classes).toEqual({ accepted: 2, not_allowlisted: 1 });
    expect(fake.messages.map((m) => m.to[0]).sort()).toEqual(['r2@example.com', 'r4@example.com']);
    expect(await q(`SELECT status, error_class FROM deliveries WHERE first_run_id = $1 AND recipient = 'r3@example.com'`, [run])).toEqual([
      { status: 'failed', error_class: 'not_allowlisted' },
    ]);
  });

  it('a throttle stops the chunk: every unaccepted row back to queued, none failed (R23 part, P-11)', async () => {
    const { run } = await running(50);
    await hook({ maxPerSecond: 5 });
    const result = await sendChunk(deps({ inflight: 1 }), { runId: run, chunkNo: 0, lastAttempt: true });
    expect(result.stop).toBe('throttled');
    // The fake's window is per wall-clock second, so 5 or a few more get through before the throttle.
    const accepted = result.classes.accepted!;
    expect(accepted).toBeGreaterThanOrEqual(5);
    expect(result.classes.throttled).toBe(1);
    expect(await statuses(run)).toEqual({ accepted, queued: 50 - accepted });
    // Re-claimed rows go through the limiter again; the claim fence moved on.
    expect(await q(`SELECT DISTINCT attempt FROM deliveries WHERE first_run_id = $1 AND status = 'queued'`, [run])).toEqual([{ attempt: 1 }]);
  });

  it('the daily quota is account_blocked: rows back to queued (P-11, fake SES dailyQuotaExceeded)', async () => {
    const { run } = await running(10);
    await hook({ dailyQuotaExceeded: true });
    const result = await sendChunk(deps({ inflight: 1 }), { runId: run, chunkNo: 0, lastAttempt: true });
    expect(result).toMatchObject({ stop: 'account_blocked', classes: { account_blocked: 1, not_attempted: 9 } });
    expect(await statuses(run)).toEqual({ queued: 10 });
  });

  it('SES unreachable is not-sent: rows queued for the retry, failed on the job\'s last attempt (P-7)', async () => {
    const { run } = await running(4);
    const down = createCampaignSes({ SES_ENDPOINT: 'http://127.0.0.1:1', SEND_JOB_CONCURRENCY: 1, SEND_INFLIGHT_PER_JOB: 1 });
    expect((await sendChunk(deps({ ses: down, inflight: 1 }), { runId: run, chunkNo: 0, lastAttempt: false })).stop).toBe('not_sent_transient');
    expect(await statuses(run)).toEqual({ queued: 4 });
    await sendChunk(deps({ ses: down, inflight: 1 }), { runId: run, chunkNo: 0, lastAttempt: true });
    expect(await statuses(run)).toEqual({ failed: 1, queued: 3 });
    expect(await q(`SELECT error_class FROM deliveries WHERE first_run_id = $1 AND status = 'failed'`, [run])).toEqual([{ error_class: 'not_sent_transient' }]);
  });

  it('a row an event already moved is left alone by the result write (P-8 revised, R20)', async () => {
    const { run, campaign } = await running(5);
    campaigns = []; // the stand-in event below writes no counter, so R30 doesn't apply here
    // Between the claim and the result write, as the ingest may (P-8). On the SES call, not a pacing sleep:
    // under load the pacing can have no wait left, and the event would never land (FE-95 full-suite flake).
    const ses = sesCalling(async (n) => n === 1 && q(`UPDATE deliveries SET status = 'delivered' WHERE first_run_id = $1 AND import_row_no = 2`, [run]));
    await sendChunk(deps({ ses, inflight: 1 }), { runId: run, chunkNo: 0, lastAttempt: false });
    expect(await q(`SELECT status, sent_at, provider_message_id FROM deliveries WHERE first_run_id = $1 AND import_row_no = 2`, [run])).toEqual([
      { status: 'delivered', sent_at: null, provider_message_id: null },
    ]);
    const [{ accepted }] = await q(`SELECT sum(accepted)::int AS accepted FROM campaign_stats_shards WHERE campaign_id = $1`, [campaign]);
    expect(accepted).toBe(4);
  });

  it('a result write that hits a connection error is retried, not lost (IE-26, R20)', async () => {
    const { run } = await running(5);
    let failures = 2;
    const flaky = new Proxy(app.db, {
      get: (t, p, r) =>
        p === 'transaction'
          ? (fn: never) => {
              if (failures-- > 0) return Promise.reject(Object.assign(new Error('Connection terminated unexpectedly'), { code: '57P01' }));
              // eslint-disable-next-line no-restricted-syntax -- the proxy stands in for the pool withTx calls
              return t.transaction(fn);
            }
          : Reflect.get(t, p, r),
    }) as DbWriter;
    await sendChunk(deps({ db: flaky }), { runId: run, chunkNo: 0, lastAttempt: false });
    expect(await statuses(run)).toEqual({ accepted: 5 });
  });

  it('a SendEmail that never gets an answer times out as ambiguous: the row is unconfirmed at once and the run finishes, no reconciler (R16, D-104 (4a))', async () => {
    const { run } = await running(1);
    const silent = createServer(() => undefined).listen(0); // accepts, reads, never answers
    try {
      const ses = createCampaignSes({ SES_ENDPOINT: `http://127.0.0.1:${(silent.address() as AddressInfo).port}`, SEND_JOB_CONCURRENCY: 1, SEND_INFLIGHT_PER_JOB: 1 }, undefined, 300);
      const t0 = Date.now();
      const result = await sendChunk(deps({ ses, inflight: 1 }), { runId: run, chunkNo: 0, lastAttempt: true });
      expect(result).toEqual({ classes: { ambiguous: 1 }, stop: null, finished: true, imagesDropped: 0 });
      expect(Date.now() - t0).toBeLessThan(5_000);
      expect(await statuses(run)).toEqual({ unconfirmed: 1 });
      expect(await q(`SELECT error_class, error_code, lease_until, sent_at FROM deliveries WHERE first_run_id = $1`, [run])).toEqual([
        { error_class: 'ambiguous', error_code: 'TimeoutError', lease_until: null, sent_at: null },
      ]);
      expect(await q(`SELECT status FROM campaign_runs WHERE id = $1`, [run])).toEqual([{ status: 'done' }]);
    } finally {
      silent.closeAllConnections();
      silent.close();
    }
  });
});

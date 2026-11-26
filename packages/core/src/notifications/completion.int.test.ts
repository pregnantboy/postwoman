import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, runMigrations, type Mail, type SendQueue } from '../index.js';
import { finishRun, materialise } from '../delivery/index.js';
import { notifyTick, type NotifyDeps } from './index.js';

// jobs:notify (S-058 completion, S-035 BCC me option B; SA-68 §5, §7, D-164) against real Postgres: M28, M31, M33.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let a: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const send = { addBulk: async () => undefined } as unknown as SendQueue;
let mails: Mail[];
let failing: boolean;
const mailer = {
  send: async (m: Mail) => {
    if (failing) throw new Error('ses_busy');
    mails.push(m);
  },
};
const deps = (over: Partial<NotifyDeps> = {}): NotifyDeps => ({ db: app.db, pool: app.pool, mailer, appOrigin: 'https://pw.example.gov.sg', allowlist: null, ...over });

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
  for (const t of ['campaign_stats_shards', 'deliveries', 'campaign_runs', 'import_rows', 'imports', 'email_templates', 'email_blacklist', 'campaigns']) await q(`DELETE FROM ${t}`);
  mails = [];
  failing = false;
});

/** A sending campaign of 3 recipients, materialised (running); `bccMe` as the setting leaves it. */
async function running(name = 'Flu <jab>', bccMe = false) {
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status, bcc_me) VALUES ($1, $2, 'sending', $3) RETURNING id`, [a, name, bccMe]);
  await q(`INSERT INTO email_templates (campaign_id, subject, body_html, from_name) VALUES ($1, 'Hello {{name}}', '<p>Dear {{name}}</p>', 'Ministry of Health')`, [campaign]);
  const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, $2, 'f.csv', 'ready', '{recipient,name}') RETURNING id`, [
    campaign,
    `campaigns/${campaign}/${crypto.randomUUID()}.csv`,
  ]);
  await q(`INSERT INTO import_rows (import_id, row_no, recipient_normalised, params) SELECT $1, g, 'r' || g || '@example.com', jsonb_build_object('name', 'N' || g) FROM generate_series(2, 4) g`, [
    importId,
  ]);
  const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id) VALUES ($1, 'initial', $2) RETURNING id`, [campaign, importId]);
  await materialise({ db: app.db, send, chunkSize: 50 }, Number(run));
  return { campaign: Number(campaign), run: Number(run) };
}

/** Rows 2-3 accepted, row 4 failed, counters with them; then the finish. */
async function done(name?: string) {
  const r = await running(name);
  await q(`UPDATE deliveries SET status = CASE WHEN import_row_no = 4 THEN 'failed' ELSE 'accepted' END WHERE first_run_id = $1`, [r.run]);
  await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, accepted, failed) VALUES ($1, 0, 2, 1)`, [r.campaign]);
  expect(await finishRun(app.db, r.run)).toBe(true);
  return r;
}

describe('completion email (S-058, M31)', () => {
  it('a done run emails its owner once: name escaped, counts as the status page, the link, kind=completion; again, nothing', async () => {
    const { campaign, run } = await done();
    expect(await notifyTick(deps())).toEqual({ ran: true, sent: 1, skipped: 0, failed: 0, gaveUp: 0 });
    const [mail] = mails;
    // Failed rows make it "Sent with problems" (D-117 (1)), and the link line offers the retry (UX-72).
    expect(mail).toMatchObject({ to: 'a@moh.gov.sg', displayName: 'Postman', subject: 'Sent with problems: Flu <jab>', tags: { kind: 'completion', campaign: String(campaign), run: String(run) } });
    expect(mail!.html).toContain('Your campaign Flu &#60;jab&#62; finished sending on');
    expect(mail!.html).toContain('Sent to 2 of 3. Failed: 1.');
    expect(mail!.html).toContain(`You can retry the failed emails from the campaign:<br><a href="https://pw.example.gov.sg/campaigns/${campaign}">pw.example.gov.sg/campaigns/${campaign}</a>`);
    expect(mail!.text).toContain('Sent to 2 of 3. Failed: 1.');
    expect(mail!.html).not.toMatch(/example\.com|Dear|N2/); // no recipient data, no message content (M33)
    expect(await notifyTick(deps())).toMatchObject({ sent: 0 });
    expect(mails).toHaveLength(1);
  });

  it('a clean run reads Sent, with the reports line', async () => {
    const { campaign, run } = await running('Clean');
    await q(`UPDATE deliveries SET status = 'accepted' WHERE first_run_id = $1`, [run]);
    await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, accepted) VALUES ($1, 0, 3)`, [campaign]);
    await finishRun(app.db, run);
    await notifyTick(deps());
    expect(mails.map((m) => m.subject)).toEqual(['Sent: Clean']);
    expect(mails[0]!.text).toContain('Sent to 3 of 3.\n\nSee delivery, bounces and spam reports:\nhttps://pw.example.gov.sg/campaigns/');
  });

  it('a halted run emails when it halts, with the bounce numbers; an officer’s own Stop emails nobody (Q-A2)', async () => {
    const halted = await running('Halted one');
    await q(`UPDATE campaign_runs SET status = 'halted', stopped_at = now() WHERE id = $1`, [halted.run]);
    await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, accepted, bounced, hard_bounced) VALUES ($1, 0, 1, 2, 2)`, [halted.campaign]);
    const stopped = await running('Stopped one');
    await q(`UPDATE campaign_runs SET status = 'stopped', stopped_at = now(), finished_at = now() WHERE id = $1`, [stopped.run]);
    await notifyTick(deps());
    expect(mails.map((m) => m.subject)).toEqual(['Halted: Halted one']);
    expect(mails[0]!.text).toContain('stopped itself on');
    expect(mails[0]!.text).toContain(', because too many emails bounced: 2 of the first 3.');
    expect(mails[0]!.text).toContain("Sent to 1 of 3. The rest weren't sent.");
  });

  it('nobody left to send to (Sent to 0) emails too, and a retry run that finishes sends its own', async () => {
    const empty = await running('Nobody');
    await q(`UPDATE deliveries SET status = 'skipped_unsubscribed', chunk_no = -1 WHERE first_run_id = $1`, [empty.run]);
    await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, skipped_unsubscribed) VALUES ($1, 0, 3)`, [empty.campaign]);
    await finishRun(app.db, empty.run);
    const { campaign } = await done('Retried');
    await notifyTick(deps());
    const [{ id: retry }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, status, import_id, recipient_count, finished_at) SELECT campaign_id, 'retry', 'done', import_id, recipient_count, now() FROM campaign_runs WHERE campaign_id = $1 RETURNING id`, [campaign]);
    await notifyTick(deps());
    expect(mails.map((m) => [m.subject, m.tags?.run])).toEqual([
      ['Nothing sent: Nobody', String(empty.run)],
      ['Sent with problems: Retried', expect.any(String)],
      ['Sent with problems: Retried', String(retry)],
    ]);
    // UX-72 system-emails.html `nobody`.
    expect(mails[0]!.text).toMatch(/^Your campaign Nobody finished on .+ SGT\. Everyone unsubscribed or bounced before sending started, so nothing was sent\.\n\nhttps:\/\/pw\.example\.gov\.sg\/campaigns\/\d+\n\nPostman$/);
  });

  it('a run retried before the tick still reads as itself: its halt numbers, its outcome', async () => {
    const halted = await running('Halted then resumed');
    await q(`UPDATE campaign_runs SET status = 'halted', stopped_at = now(), finished_at = now() WHERE id = $1`, [halted.run]);
    await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, accepted, bounced, hard_bounced, unsent) VALUES ($1, 0, 1, 2, 2, 0)`, [halted.campaign]);
    await q(`INSERT INTO campaign_runs (campaign_id, kind, status, import_id, recipient_count, halt_base_hard, halt_base_sent) SELECT campaign_id, 'retry', 'materialising', import_id, recipient_count, 2, 3 FROM campaign_runs WHERE id = $1`, [halted.run]);
    await notifyTick(deps());
    expect(mails[0]!.text).toContain(', because too many emails bounced: 2 of the first 3.');
  });

  it('overlapping ticks send once: the second finds the lock taken or nothing due', async () => {
    await done();
    const results = await Promise.all([notifyTick(deps()), notifyTick(deps())]);
    expect(mails).toHaveLength(1);
    expect(results.reduce((n, r) => n + r.sent, 0)).toBe(1);
  });

  it('an SES failure leaves it for the next tick; still failing after 2 days it is marked, never sent (notify_gave_up)', async () => {
    const { run } = await done();
    failing = true;
    expect(await notifyTick(deps())).toMatchObject({ sent: 0, failed: 1 });
    failing = false;
    expect(await notifyTick(deps())).toMatchObject({ sent: 1, failed: 0 });
    const late = await done('Late');
    await q(`UPDATE campaign_runs SET finished_at = now() - interval '2 days 1 minute' WHERE id = $1`, [late.run]);
    expect(await notifyTick(deps())).toMatchObject({ sent: 0, gaveUp: 1 });
    expect(await q(`SELECT count(*)::int n FROM campaign_runs WHERE notified_at IS NULL AND id IN ($1, $2)`, [run, late.run])).toEqual([{ n: 0 }]);
  });

  it('an owner off the allowlist, or blacklisted, is marked without sending (D-147 (8))', async () => {
    await done();
    expect(await notifyTick(deps({ allowlist: { exact: ['someone@else.gov.sg'], domains: [] } }))).toMatchObject({ sent: 0, skipped: 1 });
    await done('Second');
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('a@moh.gov.sg', 'hard_bounce')`);
    expect(await notifyTick(deps())).toMatchObject({ sent: 0, skipped: 1 });
    expect(mails).toEqual([]);
  });
});

describe('a scheduled send that did not start (D-164 Q-A3)', () => {
  async function scheduled(minutesAgo: number) {
    const [{ id }] = await q(`INSERT INTO campaigns (owner_user_id, name, status, scheduled_at) VALUES ($1, 'Later', 'scheduled', now() - make_interval(mins => $2)) RETURNING id`, [a, minutesAgo]);
    return Number(id);
  }

  it('emails once 15 minutes after its time; a later time that fails again emails again', async () => {
    await scheduled(10);
    const id = await scheduled(16);
    await notifyTick(deps());
    expect(mails.map((m) => [m.subject, m.tags])).toEqual([["Didn't start: Later", { kind: 'completion', campaign: String(id) }]]);
    expect(mails[0]!.text).toContain("but it hasn't started. Nothing was sent.");
    // UX-72 system-emails.html `not-started`.
    expect(mails[0]!.text).toContain("\n\nWe're looking into it. You can change the time or cancel the schedule from the campaign.\n\nhttps://pw.example.gov.sg/campaigns/");
    await notifyTick(deps());
    expect(mails).toHaveLength(1);
    // Rescheduled after that email, and overdue again: the marker is older than the new time.
    await q(`UPDATE campaigns SET schedule_failed_notified_at = now() - interval '1 hour', scheduled_at = now() - interval '20 minutes' WHERE id = $1`, [id]);
    await notifyTick(deps());
    expect(mails).toHaveLength(2);
  });
});

describe('BCC me, option B (D-164 Q-A1, M28)', () => {
  it('one copy per campaign of the first receiving row’s email, as a test send, tagged bcc_copy with no delivery id', async () => {
    const { campaign, run } = await running('Copy', true);
    await notifyTick(deps());
    expect(mails).toHaveLength(1);
    const [copy] = mails;
    expect(copy).toMatchObject({ to: 'a@moh.gov.sg', subject: 'Hello N2', fromName: 'Ministry of Health', replyTo: 'a@moh.gov.sg', tags: { kind: 'bcc_copy', campaign: String(campaign) } });
    expect(copy!.tags).not.toHaveProperty('delivery_id');
    expect(copy!.html).toContain('Dear N2');
    expect(copy!.html).toContain('Your copy of Copy: the email sent to its first recipient when sending started.');
    expect(copy!.text).toMatch(/^Your copy of Copy: the email sent to its first recipient when sending started\.\n\n/);
    expect(copy!.html).toContain('https://pw.example.gov.sg/unsubscribe/test'); // no live token
    await notifyTick(deps());
    expect(mails).toHaveLength(1);
    // Never for a retry run.
    await q(`INSERT INTO campaign_runs (campaign_id, kind, status, import_id, recipient_count, queued_count) SELECT campaign_id, 'retry', 'running', import_id, recipient_count, 1 FROM campaign_runs WHERE id = $1`, [run]);
    await notifyTick(deps());
    expect(mails).toHaveLength(1);
  });

  it('none with the setting off, and none for a run that sends nobody', async () => {
    await running('Off', false);
    const empty = await running('Empty', true);
    await q(`UPDATE campaign_runs SET queued_count = 0 WHERE id = $1`, [empty.run]);
    await notifyTick(deps());
    expect(mails).toEqual([]);
  });
});

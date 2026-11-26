import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, runMigrations, type Mail } from '../index.js';
import { sendExpiryReminders, stageOf, type ExpiryDeps } from './index.js';

// API key expiry reminders (S-081; SA-68 §8) against real Postgres with a fake clock: M32, M33.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let owner: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
let mails: Mail[];
let failFor: string | null;
const mailer = {
  send: async (m: Mail) => {
    if (m.to === failFor) throw new Error('ses_busy');
    mails.push(m);
  },
};
const T0 = Date.parse('2026-11-23T08:00:00+08:00'); // the job's time, 08:00 SGT
const DAY = 86_400_000;
const at = (day: number, over: Partial<ExpiryDeps> = {}) =>
  sendExpiryReminders({ db: app.db, mailer, appOrigin: 'https://pw.example.gov.sg', allowlist: null, guideUrl: 'https://guide.example.gov.sg', now: () => new Date(T0 + day * DAY), ...over });

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('owner@moh.gov.sg') RETURNING id`);
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

beforeEach(async () => {
  await q(`DELETE FROM api_keys`);
  await q(`DELETE FROM email_blacklist`);
  mails = [];
  failFor = null;
});

/** A key made at T0 (its creation time, mid-morning), valid for 182 days, as the create route makes it (SA-61 §6). */
async function key(contacts: string[] = [], label = 'Clinic <system>') {
  const [{ id }] = await q(
    `INSERT INTO api_keys (user_id, label, client_id, secret_hash, last_five, valid_until, notification_contacts) VALUES ($1, $2, $3, 'h', 'ab3De', $4, $5) RETURNING id`,
    [owner, label, crypto.randomUUID(), new Date(T0 + 2 * 3_600_000 + 182 * DAY), contacts],
  );
  return String(id);
}

describe('stageOf', () => {
  it('the smallest stage at or above the days left', () => {
    expect([28, 20, 15, 14, 4, 3, 2, 1].map(stageOf)).toEqual([28, 28, 28, 14, 14, 3, 3, 1]);
  });
});

describe('expiry reminders (S-081, M32)', () => {
  it('a key made today gets exactly four emails at 28, 14, 3 and 1 days left, one per contact; a re-run sends nothing', async () => {
    const id = await key(['ops@clinic.gov.sg', 'dev@clinic.gov.sg']);
    const days: number[] = [];
    for (let d = 0; d <= 183; d++) {
      const before = mails.length;
      await at(d);
      if (mails.length > before) days.push(d);
      await at(d); // the same day again: nothing
    }
    expect(days.map((d) => 182 - d + 1)).toEqual([28, 14, 3, 1]); // days left, counting the expiry day's last hours
    expect(mails).toHaveLength(8);
    expect(mails.filter((m) => m.to === 'ops@clinic.gov.sg').map((m) => m.tags?.stage)).toEqual(['28', '14', '3', '1']);
    const [first] = mails;
    expect(first).toMatchObject({ displayName: 'Postman', subject: 'Your Postman API key expires in 28 days', tags: { kind: 'api_key_expiry', key: id, stage: '28' } });
    expect(first!.html).toContain('Your API key Clinic &#60;system&#62; (ending ab3De) expires on');
    expect(first!.html).toContain('After that, emails sent with it are refused.');
    expect(first!.html).toContain('Create a new key and switch your system to it before then:<br><a href="https://pw.example.gov.sg/settings/api-keys">pw.example.gov.sg/settings/api-keys</a>');
    expect(first!.text).toContain('How to change keys:\nhttps://guide.example.gov.sg/api/keys/#rotate\n\nKey owner: owner@moh.gov.sg');
    expect(mails.map((m) => m.subject).filter((x, i, all) => all.indexOf(x) === i)).toEqual([
      'Your Postman API key expires in 28 days',
      'Your Postman API key expires in 14 days',
      'Your Postman API key expires in 3 days',
      'Last reminder: your Postman API key expires tomorrow',
    ]);
    expect(mails.at(-1)!.text).toContain('This is the last reminder.');
    expect(mails.at(-1)!.text).toContain('switch your system to it now:');
  });

  it('with no contacts the owner gets it; a missed day sends that stage late, never two at once', async () => {
    await key();
    await at(155); // 28 days left, stage 28
    expect(mails.map((m) => [m.to, m.tags?.stage])).toEqual([['owner@moh.gov.sg', '28']]);
    // Days 169-178 missed: day 179 (4 days left) is still stage 14, sent late; one email.
    await at(179);
    expect(mails.map((m) => m.tags?.stage)).toEqual(['28', '14']);
  });

  it('one contact failing keeps the key unmarked: the next run sends that stage to every contact again', async () => {
    await key(['ok@clinic.gov.sg', 'bad@clinic.gov.sg']);
    failFor = 'bad@clinic.gov.sg';
    expect(await at(155)).toEqual({ sent: { 28: 1 }, failed: 1 });
    failFor = null;
    expect(await at(156)).toEqual({ sent: { 28: 2 }, failed: 0 });
    expect(await at(157)).toEqual({ sent: {}, failed: 0 });
  });

  it('deleted and expired keys get none; blacklisted and off-allowlist addresses are skipped, not failed', async () => {
    const gone = await key(['a@clinic.gov.sg']);
    await q(`UPDATE api_keys SET deleted_at = now() WHERE id = $1`, [gone]);
    const expired = await key(['b@clinic.gov.sg']);
    await q(`UPDATE api_keys SET valid_until = $2 WHERE id = $1`, [expired, new Date(T0 + 154 * DAY)]);
    await key(['black@clinic.gov.sg', 'out@other.gov.sg', 'in@clinic.gov.sg']);
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('black@clinic.gov.sg', 'hard_bounce')`);
    expect(await at(155, { allowlist: { exact: [], domains: ['clinic.gov.sg'] } })).toEqual({ sent: { 28: 1 }, failed: 0 });
    expect(mails.map((m) => m.to)).toEqual(['in@clinic.gov.sg']);
  });
});

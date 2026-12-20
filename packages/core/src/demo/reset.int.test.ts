import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createDb, createRedis, createWriterDb, runMigrations } from '../index.js';
import { resetDemo } from './reset.js';
import { DEMO_SEED_OFFICER, seedDemo } from './seed.js';

// S-164 (SA-72 §5.3): the nightly wipe as migrator_user, then the seed the restarted Daemon runs.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let redis: ReturnType<typeof createRedis>;
let app: ReturnType<typeof createDb>;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
/** The migration journal: only migrator_user can read it. */
const journal = async () => {
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  try {
    return (await m.pool.query(`SELECT count(*)::int AS n FROM ops.__drizzle_migrations`)).rows;
  } finally {
    await m.end();
  }
};
beforeAll(async () => {
  pgc = await startPostgres();
  const r = await startRedis();
  stopRedis = () => r.container.stop();
  redis = createRedis(r.url);
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1 });
});
afterAll(async () => {
  redis?.disconnect();
  await app?.end();
  await stopRedis?.();
  await pgc?.container.stop();
});

it('seed, reset, seed: the tables and Redis empty, suppression_policy and the journal stay, migrate has nothing left', async () => {
  await seedDemo(app.db);
  await seedDemo(app.db); // every start runs it: twice is the same
  expect(await q(`SELECT count(*)::int AS n FROM users WHERE email = $1`, [DEMO_SEED_OFFICER])).toEqual([{ n: 1 }]);
  expect(await q(`SELECT name, member_count FROM mailing_lists`)).toEqual([{ name: 'Sample list', member_count: 3 }]);
  expect(await q(`SELECT c.name, c.status, t.subject FROM campaigns c JOIN email_templates t ON t.campaign_id = c.id`)).toEqual([{ name: 'Sample campaign', status: 'draft', subject: 'Your flu jab is due' }]);
  // Data a day of testing leaves, server_user can't delete all of: the audit log, a partitioned table, Redis keys.
  await q(`INSERT INTO audit_log (action) VALUES ('auth.login')`);
  await redis.set('demo:mail', 'x');
  await redis.set('sess:abc', 'x');
  const policy = await q(`SELECT * FROM suppression_policy ORDER BY 1, 2`);
  const applied = await journal();

  const { tables } = await resetDemo({ MIGRATOR_DATABASE_URL: pgc.url('migrator_user'), DB_SSL_ROOT_CERT: undefined, DB_OPTIONS: '-c lock_timeout=10s' }, redis);
  expect(tables).toBeGreaterThan(10);
  for (const t of ['users', 'campaigns', 'email_templates', 'mailing_lists', 'mailing_list_members', 'audit_log', 'deliveries']) {
    expect(await q(`SELECT count(*)::int AS n FROM ${t}`), t).toEqual([{ n: 0 }]);
  }
  expect(await q(`SELECT * FROM suppression_policy ORDER BY 1, 2`)).toEqual(policy);
  expect(await journal()).toEqual(applied);
  expect(await redis.dbsize()).toBe(0);

  // The restart: migrate applies nothing, the seed comes back, and ids start again.
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  expect(await journal()).toEqual(applied);
  await seedDemo(app.db);
  expect(await q(`SELECT id::int, email FROM users`)).toEqual([{ id: 1, email: DEMO_SEED_OFFICER }]);
});

it('server_user cannot run it: the reset needs the migrator login (D-218 (3))', async () => {
  await expect(resetDemo({ MIGRATOR_DATABASE_URL: pgc.url('server_user'), DB_SSL_ROOT_CERT: undefined, DB_OPTIONS: undefined }, redis)).rejects.toThrow();
});

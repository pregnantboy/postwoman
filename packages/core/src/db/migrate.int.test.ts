import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LEGACY_ID_START } from './columns.js';
import { runMigrations } from './migrate.js';
import { SEED_OFFICER_EMAIL, seed } from './seed.js';

let pgc: TestPostgres;
let migrator: pg.Pool;

beforeAll(async () => {
  pgc = await startPostgres();
  migrator = new pg.Pool({ host: pgc.host, port: pgc.port, database: pgc.database, user: 'migrator', password: 'migrator' });
  const db = drizzle({ client: migrator, casing: 'snake_case' });
  await runMigrations(db);
  await runMigrations(db); // second run is a no-op
  await seed(db);
  await seed(db); // idempotent
});

afterAll(async () => {
  await migrator?.end();
  await pgc?.container.stop();
});

const q = async (sql: string, params: unknown[] = []) => (await migrator.query(sql, params)).rows;

describe('migrations from empty, as migrator (B46)', () => {
  it('creates every architecture §5.1 table', async () => {
    const rows = await q(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`);
    expect(rows.map((r) => r.tablename)).toEqual(
      [
        'agencies', 'allowed_emails', 'api_keys', 'audit_log', 'campaign_runs', 'campaign_stats_shards',
        'campaigns', 'common_attachments', 'deliveries', 'delivery_events', 'domains', 'email_blacklist',
        'email_templates', 'feature_flags', 'from_addresses', 'import_rows', 'imports',
        'mailing_list_members', 'mailing_lists', 'notice_dismissals', 'notices', 'protected_messages',
        'suppression_policy', 'suppressions', 'transactional_email_recipients', 'transactional_emails',
        'users',
      ].sort(),
    );
  });

  it('seeds suppression_policy in the migration', async () => {
    expect(await q(`SELECT * FROM suppression_policy ORDER BY 1`)).toEqual([
      { campaign_target_type: 'import', records_scope: 'officer', enforced: true },
      { campaign_target_type: 'list', records_scope: 'list', enforced: true },
    ]);
  });

  it('starts legacy-id sequences at the placeholder, others at 1', async () => {
    const rows = await q(`SELECT sequencename, start_value FROM pg_sequences WHERE sequencename IN
      ('users_id_seq', 'campaigns_id_seq', 'transactional_emails_id_seq', 'mailing_lists_id_seq') ORDER BY 1`);
    expect(rows).toEqual([
      { sequencename: 'campaigns_id_seq', start_value: String(LEGACY_ID_START) },
      { sequencename: 'mailing_lists_id_seq', start_value: '1' },
      { sequencename: 'transactional_emails_id_seq', start_value: String(LEGACY_ID_START) },
      { sequencename: 'users_id_seq', start_value: String(LEGACY_ID_START) },
    ]);
  });

  it('accepts explicit legacy ids (BY DEFAULT, not ALWAYS)', async () => {
    await q(`INSERT INTO users (id, email) VALUES (42, 'legacy@agency.gov.sg')`);
    expect(await q(`SELECT id FROM users WHERE email = 'legacy@agency.gov.sg'`)).toEqual([{ id: '42' }]);
  });

  it('users.email is unique case-insensitively', async () => {
    await expect(q(`INSERT INTO users (email) VALUES ('OFFICER@open.gov.sg')`)).rejects.toThrow(/users_email_lower_key/);
  });

  it('seed creates a whitelisted officer', async () => {
    const rows = await q(
      `SELECT u.id, d.pattern FROM users u JOIN domains d ON d.id = u.domain_id
       JOIN allowed_emails a ON a.email = u.email WHERE u.email = $1`,
      [SEED_OFFICER_EMAIL],
    );
    expect(rows).toEqual([{ id: String(LEGACY_ID_START), pattern: '@open.gov.sg' }]);
  });

  it('app roles can read and write tables', async () => {
    const api = await pgc.client('api');
    try {
      await api.query(`INSERT INTO agencies (name) VALUES ('Test Agency')`);
      expect((await api.query(`SELECT count(*)::int AS n FROM agencies`)).rows[0].n).toBe(2);
    } finally {
      await api.end();
    }
  });
});

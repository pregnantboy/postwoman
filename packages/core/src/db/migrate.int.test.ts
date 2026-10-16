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
    const rows = await q(`SELECT relname AS tablename FROM pg_class
      WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p') AND NOT relispartition ORDER BY 1`);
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

describe('partitioning (pg_partman v5)', () => {
  it('uses pg_partman major 5, as RDS PG17 does', async () => {
    const [row] = await q(`SELECT extversion FROM pg_extension WHERE extname = 'pg_partman'`);
    expect(row.extversion).toMatch(/^5\./);
  });

  it('registers deliveries monthly and delivery_events weekly with 30-day drop, premade from now()', async () => {
    expect(
      await q(`SELECT parent_table, partition_interval, premake, infinite_time_partitions, retention, retention_keep_table
               FROM partman.part_config ORDER BY 1`),
    ).toEqual([
      { parent_table: 'public.deliveries', partition_interval: '1 mon', premake: 3, infinite_time_partitions: true, retention: null, retention_keep_table: true },
      { parent_table: 'public.delivery_events', partition_interval: '7 days', premake: 4, infinite_time_partitions: true, retention: '30 days', retention_keep_table: false },
    ]);
  });

  it('premakes future partitions and keeps a default partition', async () => {
    const children = async (parent: string) =>
      (await q(`SELECT c.relname FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
                WHERE i.inhparent = $1::regclass`, [parent])).map((r) => r.relname as string);
    const future = async (parent: string) =>
      (await q(`SELECT count(*)::int AS n FROM partman.show_partitions($1) p
                JOIN LATERAL partman.show_partition_info(p.partition_schemaname || '.' || p.partition_tablename) i ON true
                WHERE i.child_start_time > now()`, [parent]))[0].n as number;
    expect(await children('public.deliveries')).toContain('deliveries_default');
    expect(await children('public.delivery_events')).toContain('delivery_events_default');
    expect(await future('public.deliveries')).toBeGreaterThanOrEqual(3);
    expect(await future('public.delivery_events')).toBeGreaterThanOrEqual(4);
  });

  it('deliveries has exactly the 3 allowed indexes', async () => {
    const rows = await q(`SELECT indexname FROM pg_indexes WHERE tablename = 'deliveries' ORDER BY 1`);
    expect(rows.map((r) => r.indexname)).toEqual([
      'deliveries_active_run_chunk_idx',
      'deliveries_first_run_row_key',
      'deliveries_id_queued_at_pk',
    ]);
  });

  it('every deliveries partition carries the storage params', async () => {
    const rows = await q(`SELECT c.relname, c.reloptions FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
                          WHERE i.inhparent = 'public.deliveries'::regclass`);
    expect(rows.length).toBeGreaterThan(1);
    for (const row of rows) {
      expect(row.reloptions, row.relname).toEqual(
        expect.arrayContaining(['fillfactor=85', 'autovacuum_vacuum_scale_factor=0.01', 'autovacuum_vacuum_cost_limit=2000']),
      );
    }
  });

  it('routes a delivery into the current month partition', async () => {
    await q(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, 'c') `, [LEGACY_ID_START]);
    const [{ id: campaignId }] = await q(`SELECT id FROM campaigns WHERE name = 'c'`);
    const [{ id: runId }] = await q(`INSERT INTO campaign_runs (campaign_id, kind) VALUES ($1, 'initial') RETURNING id`, [campaignId]);
    await q(
      `INSERT INTO deliveries (campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, queued_at)
       VALUES ($1, $2, $2, 0, 1, 'a@b.sg', now())`,
      [campaignId, runId],
    );
    const [row] = await q(`SELECT tableoid::regclass::text AS part FROM deliveries`);
    expect(row.part).toMatch(/^deliveries_p\d{8}$/);
  });

  it('partitions made later by maintenance get the storage params and app grants (B27)', async () => {
    const children = async () =>
      (await q(`SELECT c.relname, c.reloptions FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
                WHERE i.inhparent = 'public.deliveries'::regclass`)) as { relname: string; reloptions: string[] }[];
    const before = new Set((await children()).map((c) => c.relname));
    await q(`UPDATE partman.part_config SET premake = 6 WHERE parent_table = 'public.deliveries'`);
    const jobs = await pgc.client('jobs');
    try {
      await jobs.query(`SELECT ops.run_partition_maintenance()`);
    } finally {
      await jobs.end();
    }
    const added = (await children()).filter((c) => !before.has(c.relname));
    expect(added.length).toBeGreaterThanOrEqual(3);
    for (const child of added) {
      expect(child.reloptions, child.relname).toEqual(
        expect.arrayContaining(['fillfactor=85', 'autovacuum_vacuum_scale_factor=0.01', 'autovacuum_vacuum_cost_limit=2000']),
      );
    }
    const api = await pgc.client('api');
    try {
      await api.query(`SELECT count(*) FROM public.${added[0]!.relname}`);
    } finally {
      await api.end();
    }
    await q(`UPDATE partman.part_config SET premake = 3 WHERE parent_table = 'public.deliveries'`);
  });

  it('jobs can run maintenance through the wrapper but has no DDL of its own', async () => {
    const jobs = await pgc.client('jobs');
    try {
      await jobs.query(`SELECT ops.run_partition_maintenance()`);
      await expect(jobs.query(`CREATE TABLE public.x (id int)`)).rejects.toThrow(/permission denied/);
      await expect(jobs.query(`SELECT partman.run_maintenance()`)).rejects.toThrow(/permission denied/);
    } finally {
      await jobs.end();
    }
    const api = await pgc.client('api');
    try {
      await expect(api.query(`SELECT ops.run_partition_maintenance()`)).rejects.toThrow(/permission denied/);
    } finally {
      await api.end();
    }
  });
});

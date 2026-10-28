import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { sql } from 'drizzle-orm';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, createWriterDb } from './client.js';
import { runMigrations } from './migrate.js';
import { SEED_OFFICER_EMAIL, seed } from './seed.js';

let pgc: TestPostgres;
let migrator: pg.Pool;
let end: () => Promise<unknown>;

beforeAll(async () => {
  pgc = await startPostgres();
  // Through the app's own client and DATABASE_URL, as the migrate task runs.
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 2 });
  ({ pool: migrator, end } = m);
  const db = m.db;
  await runMigrations(db);
  await runMigrations(db); // second run is a no-op
  await seed(db);
  await seed(db); // idempotent
});

afterAll(async () => {
  await end?.();
  await pgc?.container.stop();
});

const q = async (sql: string, params: unknown[] = []) => (await migrator.query(sql, params)).rows;

describe('migrations from empty, as migrator_user (B46)', () => {
  it('creates every architecture §5.1 table', async () => {
    const rows = await q(`SELECT relname AS tablename FROM pg_class
      WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p') AND NOT relispartition ORDER BY 1`);
    expect(rows.map((r) => r.tablename)).toEqual(
      [
        'api_keys', 'audit_log', 'campaign_runs', 'campaign_stats_shards', 'campaigns', 'common_attachments',
        'deliveries', 'delivery_events', 'email_blacklist', 'email_templates', 'feature_flags', 'import_rows',
        'imports', 'mailing_list_members', 'mailing_lists', 'protected_messages', 'suppression_policy',
        'suppressions', 'transactional_email_recipients', 'transactional_emails', 'users',
      ].sort(),
    );
  });

  it('seeds suppression_policy in the migration', async () => {
    expect(await q(`SELECT * FROM suppression_policy ORDER BY 1`)).toEqual([
      { campaign_target_type: 'import', records_scope: 'officer', enforced: true },
      { campaign_target_type: 'list', records_scope: 'list', enforced: true },
    ]);
  });

  it('starts every id sequence at 1 (no legacy offsets, D-045)', async () => {
    const rows = await q(`SELECT DISTINCT start_value FROM pg_sequences WHERE schemaname = 'public'`);
    expect(rows).toEqual([{ start_value: '1' }]);
    const [{ id: campaignId }] = await q(`INSERT INTO campaigns (owner_user_id, name) VALUES (1, 'first') RETURNING id`);
    const [{ id: txId }] = await q(
      `INSERT INTO transactional_emails (user_id, recipient, params, status) VALUES (1, 'a@b.sg', '{}', 'UNSENT') RETURNING id`,
    );
    expect([campaignId, txId]).toEqual(['1', '1']);
    await q(`DELETE FROM transactional_emails; DELETE FROM campaigns`);
  });

  it('users.email is unique case-insensitively', async () => {
    await expect(q(`INSERT INTO users (email) VALUES ('OFFICER@open.gov.sg')`)).rejects.toThrow(/users_email_lower_key/);
  });

  it('seed creates only the dev officer, with the first id', async () => {
    expect(await q(`SELECT id, email FROM users`)).toEqual([{ id: '1', email: SEED_OFFICER_EMAIL }]);
  });

  it('server_user has DML on app tables, no DDL', async () => {
    const su = await pgc.client('server_user');
    try {
      await su.query(`INSERT INTO mailing_lists (owner_user_id, name) VALUES (1, 'l')`);
      await su.query(`UPDATE mailing_lists SET name = 'l2'`);
      await su.query(`DELETE FROM mailing_lists`);
      await expect(su.query(`CREATE TABLE public.x (id int)`)).rejects.toThrow(/permission denied/);
      await expect(su.query(`CREATE SCHEMA x`)).rejects.toThrow(/permission denied/);
      await expect(su.query(`TRUNCATE users`)).rejects.toThrow(/permission denied/);
      await expect(su.query(`SELECT * FROM ops.__drizzle_migrations`)).rejects.toThrow(/permission denied/);
      const owned = await su.query(`SELECT count(*)::int AS n FROM pg_class WHERE relowner = 'server_user'::regrole`);
      expect(owned.rows[0].n).toBe(0);
    } finally {
      await su.end();
    }
  });

  it('server_user may only INSERT and SELECT audit_log, only SELECT suppression_policy (S-004)', async () => {
    const su = await pgc.client('server_user');
    try {
      await su.query(`INSERT INTO audit_log (action) VALUES ('test')`);
      expect((await su.query(`SELECT count(*)::int AS n FROM audit_log`)).rows[0].n).toBe(1);
      await expect(su.query(`UPDATE audit_log SET action = 'x'`)).rejects.toThrow(/permission denied/);
      await expect(su.query(`DELETE FROM audit_log`)).rejects.toThrow(/permission denied/);
      expect((await su.query(`SELECT count(*)::int AS n FROM suppression_policy`)).rows[0].n).toBe(2);
      await expect(su.query(`INSERT INTO suppression_policy VALUES ('x', 'list', true)`)).rejects.toThrow(/permission denied/);
      await expect(su.query(`UPDATE suppression_policy SET enforced = false`)).rejects.toThrow(/permission denied/);
      await expect(su.query(`DELETE FROM suppression_policy`)).rejects.toThrow(/permission denied/);
    } finally {
      await su.end();
    }
  });

  it('both pools take DB_OPTIONS; the reader is read-only (arch §5.4)', async () => {
    const app = createDb({
      DATABASE_URL: pgc.url('server_user'),
      DATABASE_READ_URL: pgc.url('server_user'),
      DB_OPTIONS: '-c statement_timeout=30s -c lock_timeout=10s',
      DB_POOL_MAX: 1,
      DB_READ_POOL_MAX: 1,
    });
    const settings = sql`SELECT current_user AS u, current_setting('statement_timeout') AS st,
      current_setting('lock_timeout') AS lt, current_setting('transaction_read_only') AS ro`;
    try {
      expect((await app.db.execute(settings)).rows).toEqual([{ u: 'server_user', st: '30s', lt: '10s', ro: 'off' }]);
      expect((await app.dbRead.execute(settings)).rows).toEqual([{ u: 'server_user', st: '30s', lt: '10s', ro: 'on' }]);
      await expect(app.dbRead.execute(sql`INSERT INTO audit_log (action) VALUES ('via reader')`)).rejects.toMatchObject({
        cause: { code: '25006' },
      });
    } finally {
      await app.end();
    }
  });

  it('createDb refuses to run without a read URL', () => {
    expect(() => createDb({ DATABASE_URL: pgc.url('server_user'), DB_POOL_MAX: 1, DB_READ_POOL_MAX: 1 })).toThrow(
      /^Invalid config: DATABASE_READ_URL$/,
    );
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
    await q(`INSERT INTO campaigns (owner_user_id, name) VALUES (1, 'c')`);
    const [{ id: campaignId }] = await q(`SELECT id FROM campaigns WHERE name = 'c'`);
    const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename) VALUES ($1, 'k', 'f.csv') RETURNING id`, [campaignId]);
    const [{ id: runId }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id) VALUES ($1, 'initial', $2) RETURNING id`, [campaignId, importId]);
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
    const su = await pgc.client('server_user');
    try {
      await su.query(`SELECT ops.run_partition_maintenance()`);
    } finally {
      await su.end();
    }
    const added = (await children()).filter((c) => !before.has(c.relname));
    expect(added.length).toBeGreaterThanOrEqual(3);
    for (const child of added) {
      expect(child.reloptions, child.relname).toEqual(
        expect.arrayContaining(['fillfactor=85', 'autovacuum_vacuum_scale_factor=0.01', 'autovacuum_vacuum_cost_limit=2000']),
      );
    }
    const su2 = await pgc.client('server_user');
    try {
      const child = `public.${added[0]!.relname}`;
      await su2.query(`SELECT count(*) FROM ${child}`);
      // DML on the child itself, not only through the parent (rolled back).
      await su2.query('BEGIN');
      await su2.query(`DELETE FROM ${child}`);
      await su2.query(`UPDATE ${child} SET attempt = attempt`);
      await su2.query('ROLLBACK');
    } finally {
      await su2.end();
    }
    await q(`UPDATE partman.part_config SET premake = 3 WHERE parent_table = 'public.deliveries'`);
  });

  it('server_user can run maintenance through the wrapper but not partman directly', async () => {
    const su = await pgc.client('server_user');
    try {
      await su.query(`SELECT ops.run_partition_maintenance()`);
      await expect(su.query(`SELECT partman.run_maintenance()`)).rejects.toThrow(/permission denied/);
    } finally {
      await su.end();
    }
  });
});

describe('server_user privilege matrix on the final schema (S-004, D-050 (3))', () => {
  it('has exactly DML on every public table, INSERT/SELECT on audit_log, SELECT on suppression_policy', async () => {
    // Every table, including deliveries children made by maintenance in the test above.
    const rows = await q(`SELECT c.relname AS t, string_agg(g.privilege_type, ',' ORDER BY g.privilege_type) AS privs
      FROM pg_class c LEFT JOIN information_schema.role_table_grants g
        ON g.table_schema = 'public' AND g.table_name = c.relname AND g.grantee = 'server_user'
      WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') GROUP BY 1`);
    expect(rows.length).toBeGreaterThan(25);
    const want = (t: string) =>
      t === 'audit_log' ? 'INSERT,SELECT' : t === 'suppression_policy' ? 'SELECT' : 'DELETE,INSERT,SELECT,UPDATE';
    expect(rows.filter((r) => r.privs !== want(r.t))).toEqual([]);
  });

  it('UPDATE, DELETE, TRUNCATE on audit_log and any write on suppression_policy fail with 42501', async () => {
    const su = await pgc.client('server_user');
    try {
      for (const stmt of [
        `UPDATE audit_log SET action = 'x'`,
        `DELETE FROM audit_log`,
        `TRUNCATE audit_log`,
        `INSERT INTO suppression_policy VALUES ('x', 'list', true)`,
        `UPDATE suppression_policy SET enforced = false`,
        `DELETE FROM suppression_policy`,
        `TRUNCATE suppression_policy`,
      ]) {
        await expect(su.query(stmt), stmt).rejects.toMatchObject({ code: '42501' });
      }
    } finally {
      await su.end();
    }
  });
});

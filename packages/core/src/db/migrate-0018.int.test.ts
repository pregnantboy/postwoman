import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createWriterDb, type Db } from './client.js';
import { runMigrations } from './migrate.js';

// 0018_drop_protected (S-149, ADR 0006 §9): on a database at 0017 that holds a password-protected campaign it stops,
// says why and changes nothing (one transaction); once those rows are gone it applies. 0021_drop_singpass does the same for
// Singpass-verified campaigns, and takes back unlock_user's grants (0020).

let pgc: TestPostgres;
let db: Db;
let pool: pg.Pool;
let end: () => Promise<unknown>;
const folders: string[] = [];

/** Migrates to `last` only: the migrations folder's own files, the journal cut after it. */
async function migrateTo(last: number) {
  const folder = mkdtempSync(join(tmpdir(), 'pw-migrations-'));
  folders.push(folder);
  cpSync(fileURLToPath(new URL('./migrations', import.meta.url)), folder, { recursive: true });
  const journalPath = join(folder, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as { entries: { idx: number }[] };
  journal.entries = journal.entries.filter((e) => e.idx <= last);
  writeFileSync(journalPath, JSON.stringify(journal));
  await migrate(db, { migrationsFolder: folder, migrationsSchema: 'ops' });
}

beforeAll(async () => {
  pgc = await startPostgres();
  ({ db, pool, end } = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 2 }));
  await migrateTo(17);
});

afterAll(async () => {
  await end?.();
  await pgc?.container.stop();
  for (const f of folders) rmSync(f, { recursive: true, force: true });
});

const q = async (sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows;
const kindCheck = async () =>
  (await q(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'campaigns_kind_check'`))[0]?.def as string;

it('stops on a kind = protected campaign, names the count and changes nothing; applies once they are deleted', async () => {
  const [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
  await q(`INSERT INTO campaigns (owner_user_id, name, kind) VALUES ($1, 'Pay', 'protected'), ($1, 'Pay 2', 'protected'), ($1, 'Flu', 'standard')`, [owner]);

  const err = await migrateTo(18).then(() => null, (e: unknown) => e as { cause?: { message?: string } });
  expect(err?.cause?.message ?? String(err)).toMatch(/0018_drop_protected: 2 campaign\(s\) with kind = 'protected' exist/);
  expect(await kindCheck()).toContain("'protected'");
  expect(await q(`SELECT to_regclass('protected_messages') AS t`)).toEqual([{ t: 'protected_messages' }]);
  expect(await q(`SELECT count(*)::int AS n FROM campaigns`)).toEqual([{ n: 3 }]);

  await q(`DELETE FROM campaigns WHERE kind = 'protected'`);
  await migrateTo(18);
  expect(await kindCheck()).toContain("'singpass'");
  expect(await kindCheck()).not.toContain("'protected'");
  expect(await q(`SELECT to_regclass('protected_messages') AS t`)).toEqual([{ t: null }]);
  expect(await q(`SELECT conname FROM pg_constraint WHERE conname LIKE 'campaigns_%_import_check'`)).toEqual([{ conname: 'campaigns_singpass_import_check' }]);
  expect((await q(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'imports_error_check'`))[0].def).not.toContain('protected_format');
  expect((await q(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'campaigns_singpass_import_check'`))[0].def).toMatch(/kind <> 'singpass'.*target_type = 'import'/);
  expect(await q(`SELECT name FROM campaigns`)).toEqual([{ name: 'Flu' }]);
});

it('0021 stops on a Singpass-verified campaign and changes nothing; applies once it is deleted, and takes back unlock_user\'s grants', async () => {
  const su = await pgc.client('postgres');
  await su.query('CREATE ROLE unlock_user'); // before 0020, so its guarded grants apply
  await su.end();
  await migrateTo(20);
  const grants = () => q(`SELECT has_table_privilege('unlock_user', 'campaigns', 'SELECT') AS campaigns`);
  expect(await grants()).toEqual([{ campaigns: true }]);
  const [{ id: owner }] = await q(`SELECT id FROM users`);
  // A sent campaign with every kind of row that points at it.
  const [{ id: pay }] = await q(`INSERT INTO campaigns (owner_user_id, name, kind, singpass_retention_days, status) VALUES ($1, 'Pay', 'singpass', 365, 'sent') RETURNING id`, [owner]);
  await q(`INSERT INTO email_templates (campaign_id) VALUES ($1)`, [pay]);
  await q(`INSERT INTO campaign_stats_shards (campaign_id, shard) VALUES ($1, 0)`, [pay]);
  await q(`INSERT INTO files (owner_user_id, campaign_id, kind, original_name, content_type, size, s3_key) VALUES ($1, $2, 'image', 'a.png', 'image/png', 1, 'k')`, [owner, pay]);
  await q(`INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, via, source_campaign_id) VALUES ('officer', $1, 'a@example.com', 'link', $2)`, [owner, pay]);
  const [{ id: imp }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status) VALUES ($1, 'k', 'a.csv', 'ready') RETURNING id`, [pay]);
  await q(`INSERT INTO import_rows (import_id, row_no, recipient_normalised) VALUES ($1, 2, 'a@example.com')`, [imp]);
  await q(`INSERT INTO singpass_messages (link_id, campaign_id, import_id, row_no, id_mac, mac_key, ciphertext, wrapped_key) VALUES (gen_random_uuid(), $1, $2, 2, decode(repeat('07', 32), 'hex'), 1, '\\x01', '\\x02')`, [pay, imp]);
  const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, import_id, kind, status) VALUES ($1, $2, 'initial', 'done') RETURNING id`, [pay, imp]);
  await q(
    `INSERT INTO deliveries (campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, status, queued_at) VALUES ($1, $2, $2, 0, 2, 'a@example.com', 'delivered', now())`,
    [pay, run],
  );

  const err = await runMigrations(db).then(() => null, (e: unknown) => e as { cause?: { message?: string } });
  expect(err?.cause?.message ?? String(err)).toMatch(/0021_drop_singpass: 1 campaign\(s\) with kind = 'singpass' exist/);
  expect(await q(`SELECT to_regclass('singpass_messages') AS t`)).toEqual([{ t: 'singpass_messages' }]);
  expect(await q(`SELECT name FROM campaigns ORDER BY id`)).toEqual([{ name: 'Flu' }, { name: 'Pay' }]);

  // The statements the migration file tells the operator to run, as written there.
  const file = readFileSync(fileURLToPath(new URL('./migrations/0021_drop_singpass.sql', import.meta.url)), 'utf8');
  await pool.query(['BEGIN;', ...[...file.matchAll(/^-- {3}(.+;)$/gm)].map((m) => m[1]), 'COMMIT;'].join('\n'));
  await runMigrations(db);
  expect(await q(`SELECT to_regclass('singpass_messages') AS t`)).toEqual([{ t: null }]);
  expect(await q(`SELECT proname FROM pg_proc WHERE proname = 'singpass_first_opened_once'`)).toEqual([]);
  expect(await q(`SELECT column_name FROM information_schema.columns WHERE table_name = 'campaigns' AND (column_name = 'kind' OR column_name LIKE 'singpass%')`)).toEqual([]);
  expect(await q(`SELECT conname FROM pg_constraint WHERE pg_get_constraintdef(oid) ~ 'singpass|nric|message_too_large'`)).toEqual([]);
  expect(await q(`SELECT name FROM campaigns`)).toEqual([{ name: 'Flu' }]);
  expect(await q(`SELECT recipient_normalised, source_campaign_id FROM suppressions`)).toEqual([{ recipient_normalised: 'a@example.com', source_campaign_id: null }]);
  expect(await grants()).toEqual([{ campaigns: false }]);
});

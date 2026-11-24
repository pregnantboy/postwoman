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
// says why and changes nothing (one transaction); once those rows are gone it applies.

let pgc: TestPostgres;
let db: Db;
let pool: pg.Pool;
let end: () => Promise<unknown>;
let upTo17: string;

beforeAll(async () => {
  pgc = await startPostgres();
  ({ db, pool, end } = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 2 }));
  // The migrations folder as it was at 0017: the same files, the journal cut before 0018.
  upTo17 = mkdtempSync(join(tmpdir(), 'pw-migrations-'));
  cpSync(fileURLToPath(new URL('./migrations', import.meta.url)), upTo17, { recursive: true });
  const journalPath = join(upTo17, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as { entries: { idx: number }[] };
  journal.entries = journal.entries.filter((e) => e.idx <= 17);
  writeFileSync(journalPath, JSON.stringify(journal));
  await migrate(db, { migrationsFolder: upTo17, migrationsSchema: 'ops' });
});

afterAll(async () => {
  await end?.();
  await pgc?.container.stop();
  if (upTo17) rmSync(upTo17, { recursive: true, force: true });
});

const q = async (sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows;
const kindCheck = async () =>
  (await q(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'campaigns_kind_check'`))[0]?.def as string;

it('stops on a kind = protected campaign, names the count and changes nothing; applies once they are deleted', async () => {
  const [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
  await q(`INSERT INTO campaigns (owner_user_id, name, kind) VALUES ($1, 'Pay', 'protected'), ($1, 'Pay 2', 'protected'), ($1, 'Flu', 'standard')`, [owner]);

  const err = await runMigrations(db).then(() => null, (e: unknown) => e as { cause?: { message?: string } });
  expect(err?.cause?.message ?? String(err)).toMatch(/0018_drop_protected: 2 campaign\(s\) with kind = 'protected' exist/);
  expect(await kindCheck()).toContain("'protected'");
  expect(await q(`SELECT to_regclass('protected_messages') AS t`)).toEqual([{ t: 'protected_messages' }]);
  expect(await q(`SELECT count(*)::int AS n FROM campaigns`)).toEqual([{ n: 3 }]);

  await q(`DELETE FROM campaigns WHERE kind = 'protected'`);
  await runMigrations(db);
  expect(await kindCheck()).toContain("'singpass'");
  expect(await kindCheck()).not.toContain("'protected'");
  expect(await q(`SELECT to_regclass('protected_messages') AS t`)).toEqual([{ t: null }]);
  expect(await q(`SELECT conname FROM pg_constraint WHERE conname LIKE 'campaigns_%_import_check'`)).toEqual([{ conname: 'campaigns_singpass_import_check' }]);
  expect((await q(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'imports_error_check'`))[0].def).not.toContain('protected_format');
  expect((await q(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'campaigns_singpass_import_check'`))[0].def).toMatch(/kind <> 'singpass'.*target_type = 'import'/);
  expect(await q(`SELECT name FROM campaigns`)).toEqual([{ name: 'Flu' }]);
});

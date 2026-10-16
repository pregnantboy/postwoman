import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { loadConfig } from '../config.js';
import { createDb, type Db } from './client.js';

// Resolves to src/db/migrations from both src/db and dist/db.
const migrationsFolder = fileURLToPath(new URL('../../src/db/migrations', import.meta.url));

/** Run as `migrator`, never a superuser: roles and extensions belong to bootstrap.sql (D-040). */
export async function runMigrations(db: Db): Promise<void> {
  // Journal in `ops` (owned by migrator). drizzle still runs CREATE SCHEMA IF NOT EXISTS, which
  // checks the privilege first, hence migrator's CREATE on the database in bootstrap.sql.
  await migrate(db, { migrationsFolder, migrationsSchema: 'ops' });
}

if (import.meta.main) {
  const { db, pool } = createDb(loadConfig());
  await runMigrations(db);
  await pool.end();
  console.log('migrations applied');
}

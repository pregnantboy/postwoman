import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { loadConfig } from '../config.js';
import { createWriterDb, type Db } from './client.js';

// Resolves to src/db/migrations from both src/db and dist/db.
const migrationsFolder = fileURLToPath(new URL('../../src/db/migrations', import.meta.url));

/** Run as `migrator_user`, never a superuser: the extension comes from pg-partman.sql (D-050). */
export async function runMigrations(db: Db): Promise<void> {
  // Journal in `ops`, created here by drizzle (CREATE SCHEMA IF NOT EXISTS), so owned by
  // migrator_user; that needs CREATE on the database, granted in pg-partman.sql.
  await migrate(db, { migrationsFolder, migrationsSchema: 'ops' });
}

if (import.meta.main) {
  const { db, end } = createWriterDb(loadConfig(process.env, 'migrate'));
  await runMigrations(db);
  await end();
  console.log('migrations applied');
}

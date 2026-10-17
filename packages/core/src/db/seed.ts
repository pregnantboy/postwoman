import { sql } from 'drizzle-orm';
import { loadConfig } from '../config.js';
import { createWriterDb, type Db } from './client.js';

export const SEED_OFFICER_EMAIL = 'officer@open.gov.sg';

/** Dev data: one officer. Any .gov.sg address can log in (D-052); OTP login also creates users. */
export async function seed(db: Db): Promise<void> {
  // Raw SQL: the seed sits outside the modules and doesn't import their tables.
  await db.execute(sql`INSERT INTO users (email) VALUES (${SEED_OFFICER_EMAIL}) ON CONFLICT (lower(email)) DO NOTHING`);
}

if (import.meta.main) {
  const config = loadConfig(process.env, 'migrate'); // local only; refused in production below
  if (config.NODE_ENV === 'production') throw new Error('Refusing to seed with NODE_ENV=production');
  const { db, end } = createWriterDb(config);
  await seed(db);
  await end();
  console.log(`seeded; local officer: ${SEED_OFFICER_EMAIL}`);
}

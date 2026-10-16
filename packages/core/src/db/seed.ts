import { sql } from 'drizzle-orm';
import { loadConfig } from '../config.js';
import { createDb, type Db } from './client.js';

export const SEED_OFFICER_EMAIL = 'officer@open.gov.sg';

/** Dev data: an agency, its domain, and a whitelisted officer who can log in by OTP locally. */
export async function seed(db: Db): Promise<void> {
  // Raw SQL: seed data spans modules, and modules don't import each other's tables.
  await db.transaction(async (tx) => {
    await tx.execute(sql`
      INSERT INTO agencies (name) SELECT 'Open Government Products'
      WHERE NOT EXISTS (SELECT FROM agencies WHERE name = 'Open Government Products')`);
    await tx.execute(sql`
      INSERT INTO domains (pattern, agency_id)
      SELECT '@open.gov.sg', id FROM agencies WHERE name = 'Open Government Products'
      ON CONFLICT (pattern) DO NOTHING`);
    await tx.execute(sql`
      INSERT INTO allowed_emails (email, reason) VALUES (${SEED_OFFICER_EMAIL}, 'local dev seed')
      ON CONFLICT (email) DO NOTHING`);
    await tx.execute(sql`
      INSERT INTO users (email, domain_id)
      SELECT ${SEED_OFFICER_EMAIL}, id FROM domains WHERE pattern = '@open.gov.sg'
      ON CONFLICT (lower(email)) DO NOTHING`);
  });
}

if (import.meta.main) {
  const config = loadConfig();
  if (config.NODE_ENV === 'production') throw new Error('Refusing to seed with NODE_ENV=production');
  const { db, pool } = createDb(config);
  await seed(db);
  await pool.end();
  console.log(`seeded; local officer: ${SEED_OFFICER_EMAIL}`);
}

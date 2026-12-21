import { sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import type { Config } from '../config.js';
import { createWriterDb } from '../db/index.js';

// The Vercel demo's nightly wipe (S-164; SA-72 §5.3, D-216 (3), D-218 (3)). The sample data is seed.ts.

/** The only table a migration fills (0000_init.sql): truncating it would lose the suppression rules (D-033). */
const KEEP = 'suppression_policy';

type MigratorConfig = Pick<Config, 'DB_SSL_ROOT_CERT' | 'DB_OPTIONS'> & { MIGRATOR_DATABASE_URL: string };
const migrator = (config: MigratorConfig) => createWriterDb({ DATABASE_URL: config.MIGRATOR_DATABASE_URL, DB_POOL_MAX: 1, DB_SSL_ROOT_CERT: config.DB_SSL_ROOT_CERT, DB_OPTIONS: config.DB_OPTIONS });

/**
 * Empties every app table but the kept ones, then the whole Redis database: BullMQ, sessions, codes, limits, the demo
 * outbox. As migrator_user, which owns the tables; server_user can't truncate and mustn't be given more (D-218 (3)).
 * The caller then exits, and the restarted worker Daemon migrates, seeds and re-adds the schedulers
 * (its command in vercel.json, apps/worker/src/main.ts).
 */
export async function resetDemo(config: MigratorConfig, redis: Redis): Promise<{ tables: number }> {
  const { db, end } = migrator(config);
  try {
    const rows = (await db.execute(sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> ${KEEP} ORDER BY tablename`)).rows as { tablename: string }[];
    if (rows.length) await db.execute(sql.raw(`TRUNCATE ${rows.map((r) => `public."${r.tablename.replace(/"/g, '""')}"`).join(', ')} RESTART IDENTITY CASCADE`));
    await redis.flushdb();
    return { tables: rows.length };
  } finally {
    await end();
  }
}

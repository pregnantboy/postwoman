import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import type { Config } from '../config.js';

export type Db = NodePgDatabase;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Small fixed pool per process (about 10, no RDS Proxy; architecture.md §5.2). */
export function createDb(config: Config, user = config.PGUSER) {
  const pool = new pg.Pool({
    host: config.PGHOST,
    port: config.PGPORT,
    database: config.PGDATABASE,
    user,
    password: config.PGPASSWORD,
    max: config.DB_POOL_MAX,
  });
  return { db: drizzle({ client: pool, casing: 'snake_case' }), pool };
}

/** Module write methods take `tx` first, so callers compose writes (and audit) in one transaction. */
export function withTx<T>(db: Db, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(fn);
}

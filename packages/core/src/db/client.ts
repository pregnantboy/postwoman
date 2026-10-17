import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import type { Config } from '../config.js';

export type Db = NodePgDatabase;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

type DbConfig = Pick<Config, 'DATABASE_URL' | 'DATABASE_READ_URL' | 'DB_OPTIONS' | 'DB_POOL_MAX' | 'DB_READ_POOL_MAX'>;

function createPool(url: string, max: number, options: string | undefined) {
  if (!options) return new pg.Pool({ connectionString: url, max });
  // node-postgres lets URL params override the config object, so drop the URL's own `options`.
  const u = new URL(url);
  u.searchParams.delete('options');
  return new pg.Pool({ connectionString: u.toString(), max, options });
}

/**
 * Writer and reader pools, small and fixed (writer about 10, reader about 5, no RDS Proxy;
 * architecture.md §5.2). `db` is the default; `dbRead` only for the lag-tolerant reads in §5.4,
 * passed in by the caller so the choice shows at the call site.
 */
export function createDb(config: DbConfig) {
  const pool = createPool(config.DATABASE_URL, config.DB_POOL_MAX, config.DB_OPTIONS);
  const readPool = createPool(config.DATABASE_READ_URL ?? config.DATABASE_URL, config.DB_READ_POOL_MAX, config.DB_OPTIONS);
  return {
    db: drizzle({ client: pool, casing: 'snake_case' }),
    dbRead: drizzle({ client: readPool, casing: 'snake_case' }),
    pool,
    readPool,
    end: () => Promise.all([pool.end(), readPool.end()]),
  };
}

/** Module write methods take `tx` first, so callers compose writes (and audit) in one transaction. */
export function withTx<T>(db: Db, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(fn);
}

import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import type { Config } from '../config.js';

export type Db = NodePgDatabase;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

type DbConfig = Pick<Config, 'DATABASE_URL' | 'DATABASE_READ_URL' | 'DB_OPTIONS' | 'DB_POOL_MAX' | 'DB_READ_POOL_MAX'>;

// Config rejects URLs with a query string (D-053), so `options` here can't be overridden by the URL.
const pool = (url: string, max: number, options: string | undefined) =>
  new pg.Pool({ connectionString: url, max, ...(options && { options }) });

/** Writer only, for `migrate` and the seed. */
export function createWriterDb(config: Omit<DbConfig, 'DATABASE_READ_URL' | 'DB_READ_POOL_MAX'>) {
  const writer = pool(config.DATABASE_URL, config.DB_POOL_MAX, config.DB_OPTIONS);
  return { db: drizzle({ client: writer, casing: 'snake_case' }), pool: writer, end: () => writer.end() };
}

/**
 * Writer and reader pools, small and fixed (writer about 10, reader about 5, no RDS Proxy;
 * architecture.md §5.2). `db` is the default; `dbRead` only for the lag-tolerant reads in §5.4,
 * passed in by the caller so the choice shows at the call site. The reader session is read-only,
 * so a write sent to it fails locally too, where both URLs reach the same server.
 */
export function createDb(config: DbConfig) {
  if (!config.DATABASE_READ_URL) throw new Error('Invalid config: DATABASE_READ_URL');
  const writer = pool(config.DATABASE_URL, config.DB_POOL_MAX, config.DB_OPTIONS);
  const reader = pool(
    config.DATABASE_READ_URL,
    config.DB_READ_POOL_MAX,
    [config.DB_OPTIONS, '-c default_transaction_read_only=on'].filter(Boolean).join(' '),
  );
  return {
    db: drizzle({ client: writer, casing: 'snake_case' }),
    dbRead: drizzle({ client: reader, casing: 'snake_case' }),
    pool: writer,
    readPool: reader,
    end: () => Promise.all([writer.end(), reader.end()]),
  };
}

/** Module write methods take `tx` first, so callers compose writes (and audit) in one transaction. */
export function withTx<T>(db: Db, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(fn);
}

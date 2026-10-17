import { readFileSync } from 'node:fs';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import type { Config } from '../config.js';

export type Db = NodePgDatabase;
/** The writer handle. Writes and `withTx` take this, so the reader can't be passed by mistake (arch §5.4). */
export type DbWriter = Db & { readonly __writer: true };
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
/** pino-shaped; pool errors are logged with code and message only, never the URL. */
type Log = { warn(obj: object, msg: string): void };

type DbConfig = Pick<
  Config,
  'DATABASE_URL' | 'DATABASE_READ_URL' | 'DB_OPTIONS' | 'DB_POOL_MAX' | 'DB_READ_POOL_MAX' | 'DB_SSL_ROOT_CERT'
>;
type WriterConfig = Omit<DbConfig, 'DATABASE_READ_URL' | 'DB_READ_POOL_MAX'>;

/** SQLSTATE 25006: a pooled connection still on the old writer, now a reader, after an Aurora failover. */
export const isStaleWriter = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && ((err as { code?: unknown }).code === '25006' || isStaleWriter((err as { cause?: unknown }).cause));

function ssl(config: WriterConfig): pg.PoolConfig['ssl'] {
  if (!config.DB_SSL_ROOT_CERT) return undefined;
  let ca: Buffer;
  try {
    ca = readFileSync(config.DB_SSL_ROOT_CERT);
  } catch {
    throw new Error('Invalid config: DB_SSL_ROOT_CERT');
  }
  // verify-full: Node checks the chain against the RDS CA and the hostname against the cert.
  return { ca, rejectUnauthorized: true };
}

// Config rejects URLs with a query string (D-053), so the URL can't override `options` or `ssl`.
function createPool(url: string, max: number, options: string | undefined, tls: pg.PoolConfig['ssl'], log?: Log) {
  const pool = new pg.Pool({
    connectionString: url,
    max,
    ssl: tls,
    connectionTimeoutMillis: 10_000,
    keepAlive: true,
    ...(options && { options }),
  });
  // An idle client erroring (e.g. during failover) would otherwise crash the process; the pool drops it.
  pool.on('error', (err) => log?.warn({ code: (err as { code?: string }).code, error: err.message }, 'db pool client error'));
  return pool;
}

/**
 * Heals the writer pool after a failover (architecture.md §7.3): a client that hits 25006 is
 * evicted instead of going back to the pool, and `pool.query` retries on another client. Every
 * idle client is stale after a failover, so it retries up to the pool size. Safe: the session was
 * read-only, so nothing was written. Transactions are retried as a whole by `withTx`.
 */
function healOnFailover(pool: pg.Pool, max: number) {
  pool.on('connect', (client) => {
    const query = client.query.bind(client) as (...args: unknown[]) => unknown;
    client.query = ((...args: unknown[]) => {
      const result = query(...args);
      if (result instanceof Promise) {
        result.catch((err: unknown) => {
          if (!isStaleWriter(err)) return;
          // pg-pool sets `release` per checkout; passing an error removes the client from the pool.
          const release = client.release;
          client.release = (e?: Error | boolean) => release(e ?? (err as Error));
        });
      }
      return result;
    }) as typeof client.query;
  });
  const query = pool.query.bind(pool) as (...args: unknown[]) => unknown;
  pool.query = ((...args: unknown[]) =>
    typeof args.at(-1) === 'function' ? query(...args) : retryStale(() => query(...args) as Promise<unknown>, max)) as typeof pool.query;
  return pool;
}

async function retryStale<T>(fn: () => Promise<T>, max: number): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (!isStaleWriter(err) || attempt >= max) throw err;
    }
  }
}

function writerPool(config: WriterConfig, log?: Log) {
  return healOnFailover(createPool(config.DATABASE_URL, config.DB_POOL_MAX, config.DB_OPTIONS, ssl(config), log), config.DB_POOL_MAX);
}
const writerDb = (pool: pg.Pool) => drizzle({ client: pool, casing: 'snake_case' }) as unknown as DbWriter;

/** Writer only, for `migrate` and the seed. */
export function createWriterDb(config: WriterConfig, log?: Log) {
  const writer = writerPool(config, log);
  return { db: writerDb(writer), pool: writer, end: () => writer.end() };
}

/**
 * Writer and reader pools, small and fixed (writer about 10, reader about 5, no RDS Proxy;
 * architecture.md §5.2). `db` is the default; `dbRead` only for the lag-tolerant reads in §5.4,
 * passed in by the caller so the choice shows at the call site. The reader session is read-only,
 * so a write sent to it fails locally too, where both URLs reach the same server.
 */
export function createDb(config: DbConfig, log?: Log) {
  if (!config.DATABASE_READ_URL) throw new Error('Invalid config: DATABASE_READ_URL');
  const writer = writerPool(config, log);
  const reader = createPool(
    config.DATABASE_READ_URL,
    config.DB_READ_POOL_MAX,
    [config.DB_OPTIONS, '-c default_transaction_read_only=on'].filter(Boolean).join(' '),
    ssl(config),
    log,
  );
  return {
    db: writerDb(writer),
    dbRead: drizzle({ client: reader, casing: 'snake_case' }),
    pool: writer,
    readPool: reader,
    end: () => Promise.all([writer.end(), reader.end()]),
  };
}

/**
 * Module write methods take `tx` first, so callers compose writes (and audit) in one transaction.
 * A transaction that hits a stale writer (25006) is retried whole; keep side effects outside the
 * database out of `fn`.
 */
export function withTx<T>(db: DbWriter, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const pool = (db as unknown as { $client: pg.Pool }).$client;
  // eslint-disable-next-line no-restricted-syntax -- the one place transactions start
  return retryStale(() => db.transaction(fn), pool.options.max ?? 10);
}

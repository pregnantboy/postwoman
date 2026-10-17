import { makeTestCerts, startPostgres, type TestPostgres } from '@postwoman/testkit';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, withTx } from './client.js';
import { runMigrations } from './migrate.js';

// S-007: TLS verify-full against a TLS-only server, and writer-pool healing after a failover.
const certs = makeTestCerts();
let pgc: TestPostgres;

beforeAll(async () => {
  pgc = await startPostgres({ tls: certs });
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1, DB_SSL_ROOT_CERT: certs.ca });
  await runMigrations(m.db);
  await m.end();
});

afterAll(async () => {
  await pgc?.container.stop();
});

const url = (host: string) => `postgres://server_user:server_user@${host}:${pgc.port}/${pgc.database}`;
const connect = async (host: string, ca: string | undefined) => {
  const app = createDb({ DATABASE_URL: url(host), DATABASE_READ_URL: url(host), DB_POOL_MAX: 1, DB_READ_POOL_MAX: 1, DB_SSL_ROOT_CERT: ca });
  try {
    for (const db of [app.db, app.dbRead]) {
      const { rows } = await db.execute(sql`SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()`);
      expect(rows).toEqual([{ ssl: true }]);
    }
  } finally {
    await app.end();
  }
};

// Drizzle wraps driver errors; the TLS or server error is the cause.
const cause = (message: RegExp) => ({ cause: { message: expect.stringMatching(message) } });

describe('Postgres TLS (verify-full, D-053)', () => {
  it('connects with the right CA and hostname', async () => {
    await connect('localhost', certs.ca);
  });

  it('fails with a different CA', async () => {
    await expect(connect('localhost', certs.otherCa)).rejects.toMatchObject(cause(/unable to verify the first certificate/));
  });

  it('fails when the hostname is not in the cert', async () => {
    await expect(connect('127.0.0.1', certs.ca)).rejects.toMatchObject(cause(/IP: 127.0.0.1 is not in the cert's list/));
  });

  it('the server refuses plain connections, as rds.force_ssl does', async () => {
    await expect(connect('localhost', undefined)).rejects.toMatchObject(cause(/no encryption/));
  });

  it('refuses to start when the CA file is unreadable, naming the key only', () => {
    expect(() => createWriterDb({ DATABASE_URL: url('localhost'), DB_POOL_MAX: 1, DB_SSL_ROOT_CERT: '/nope/ca.pem' })).toThrow(
      /^Invalid config: DB_SSL_ROOT_CERT$/,
    );
  });
});

describe('stale writer after failover (25006, arch §7.3)', () => {
  const POOL = 3;
  // Every pooled client opened while the role is read-only behaves like a connection left on the
  // old writer, now a reader; new connections after the RESET are writable, like the new writer.
  const stalePool = async () => {
    const su = await pgc.client('postgres');
    const app = createDb({ DATABASE_URL: url('localhost'), DATABASE_READ_URL: url('localhost'), DB_POOL_MAX: POOL, DB_READ_POOL_MAX: 1, DB_SSL_ROOT_CERT: certs.ca });
    try {
      await su.query(`ALTER ROLE server_user SET default_transaction_read_only = on`);
      await Promise.all(Array.from({ length: POOL }, () => app.pool.query('SELECT pg_sleep(0.1)')));
      expect(app.pool.idleCount).toBe(POOL);
    } finally {
      await su.query(`ALTER ROLE server_user RESET default_transaction_read_only`);
      await su.end();
    }
    return app;
  };
  const readOnlyClients = async (app: Awaited<ReturnType<typeof stalePool>>) => {
    const clients = await Promise.all(Array.from({ length: app.pool.totalCount }, () => app.pool.connect()));
    const ro = await Promise.all(clients.map(async (c) => (await c.query(`SHOW transaction_read_only`)).rows[0].transaction_read_only));
    clients.forEach((c) => c.release());
    return ro.filter((v) => v === 'on').length;
  };

  it('evicts stale clients and retries a single query', async () => {
    const app = await stalePool();
    try {
      await app.db.execute(sql`INSERT INTO audit_log (action) VALUES ('after failover')`);
      expect(await readOnlyClients(app)).toBe(0);
      expect((await app.db.execute(sql`SELECT count(*)::int AS n FROM audit_log WHERE action = 'after failover'`)).rows).toEqual([{ n: 1 }]);
    } finally {
      await app.end();
    }
  });

  it('evicts stale clients and retries a whole transaction', async () => {
    const app = await stalePool();
    try {
      await withTx(app.db, async (tx) => {
        await tx.execute(sql`INSERT INTO audit_log (action) VALUES ('tx after failover')`);
        await tx.execute(sql`INSERT INTO audit_log (action) VALUES ('tx after failover')`);
      });
      expect(await readOnlyClients(app)).toBe(0);
      expect((await app.db.execute(sql`SELECT count(*)::int AS n FROM audit_log WHERE action = 'tx after failover'`)).rows).toEqual([{ n: 2 }]);
    } finally {
      await app.end();
    }
  });

  it('does not retry other errors', async () => {
    const app = await stalePool();
    try {
      await expect(app.db.execute(sql`SELECT * FROM no_such_table`)).rejects.toMatchObject({ cause: { code: '42P01' } });
    } finally {
      await app.end();
    }
  });
});

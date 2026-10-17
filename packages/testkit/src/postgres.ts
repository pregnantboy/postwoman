import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { GenericContainer } from 'testcontainers';
import pg from 'pg';

const repo = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));
const IMAGE = 'postwoman-postgres:test';

export interface TestPostgres {
  container: StartedPostgreSqlContainer;
  host: string;
  port: number;
  database: string;
  /** Connect as one of the two app users (password = user name) or the superuser. */
  client(user: 'postgres' | 'migrator_user' | 'server_user'): Promise<pg.Client>;
  /** postgres:// URL for an app user, as the DATABASE_URL secrets look (D-051). */
  url(user: 'migrator_user' | 'server_user'): string;
}

/**
 * Postgres 17 + pg_partman from docker/postgres (the compose image), set up exactly as compose
 * does it, as the superuser: local-users.sql, then the pg-partman.sql the human runs in AWS (D-050).
 */
export async function startPostgres(): Promise<TestPostgres> {
  await GenericContainer.fromDockerfile(repo('docker/postgres')).build(IMAGE, { deleteOnExit: false });
  const container = await new PostgreSqlContainer(IMAGE)
    .withDatabase('postwoman')
    .withUsername('postgres')
    .withPassword('postgres')
    .start();
  const db = {
    container,
    host: container.getHost(),
    port: container.getPort(),
    database: container.getDatabase(),
    async client(user: string) {
      const c = new pg.Client({ host: db.host, port: db.port, database: db.database, user, password: user });
      await c.connect();
      return c;
    },
    url: (user: string) => `postgres://${user}:${user}@${db.host}:${db.port}/${db.database}`,
  };
  const su = await db.client('postgres');
  try {
    await su.query(readFileSync(repo('docker/postgres/local-users.sql'), 'utf8'));
    await su.query(readFileSync(repo('packages/core/src/db/pg-partman.sql'), 'utf8'));
  } finally {
    await su.end();
  }
  return db;
}

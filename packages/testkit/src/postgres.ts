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
  /** Connect as a bootstrap role (password = role name) or the superuser. */
  client(user: 'postgres' | 'migrator' | 'api' | 'worker' | 'jobs' | 'readonly'): Promise<pg.Client>;
}

/**
 * Postgres 17 + pg_partman from docker/postgres (the compose image), bootstrapped exactly as
 * compose does it: bootstrap.sql then local-passwords.sql, as the superuser (D-040).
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
  };
  const su = await db.client('postgres');
  try {
    await su.query(readFileSync(repo('packages/core/src/db/bootstrap.sql'), 'utf8'));
    await su.query(readFileSync(repo('docker/postgres/local-passwords.sql'), 'utf8'));
  } finally {
    await su.end();
  }
  return db;
}

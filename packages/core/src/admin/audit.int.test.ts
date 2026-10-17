import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, runMigrations, withTx } from '../db/index.js';
import { audit } from './index.js';

// S-004: the audit row is written in the caller's transaction, as server_user (arch §8.3).
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.db.execute(sql`INSERT INTO users (email) VALUES ('officer@open.gov.sg')`);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1 });
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

const count = async (table: 'audit_log' | 'mailing_lists', name: string) => {
  const column = table === 'audit_log' ? sql`resource_id` : sql`name`;
  const { rows } = await app.db.execute(sql`SELECT count(*)::int AS n FROM ${sql.raw(table)} WHERE ${column} = ${name}`);
  return rows[0]!.n;
};
const createList = (tx: Parameters<Parameters<typeof withTx>[1]>[0], name: string) =>
  tx.execute(sql`INSERT INTO mailing_lists (owner_user_id, name) VALUES (1, ${name})`);

describe('admin.audit (S-004)', () => {
  it('commits with the action', async () => {
    await withTx(app.db, async (tx) => {
      await createList(tx, 'a');
      await audit(tx, { action: 'list.created', actorUserId: 1, actorIp: '203.0.113.9', resourceType: 'mailing_list', resourceId: 'a', details: { name: 'a' } });
    });
    expect([await count('mailing_lists', 'a'), await count('audit_log', 'a')]).toEqual([1, 1]);
    const { rows } = await app.db.execute(sql`SELECT action, actor_user_id, actor_ip, details FROM audit_log WHERE resource_id = 'a'`);
    expect(rows).toEqual([{ action: 'list.created', actor_user_id: '1', actor_ip: '203.0.113.9', details: { name: 'a' } }]);
  });

  it('leaves no audit row when the action fails after audit()', async () => {
    await expect(
      withTx(app.db, async (tx) => {
        await audit(tx, { action: 'list.created', resourceId: 'b' });
        await createList(tx, 'b');
        throw new Error('action failed');
      }),
    ).rejects.toThrow('action failed');
    expect([await count('mailing_lists', 'b'), await count('audit_log', 'b')]).toEqual([0, 0]);
  });

  it('rolls the action back when the audit insert fails', async () => {
    await expect(
      withTx(app.db, async (tx) => {
        await createList(tx, 'c');
        await audit(tx, { action: null as never, resourceId: 'c' }); // NOT NULL violation
      }),
    ).rejects.toMatchObject({ cause: { code: '23502' } });
    expect([await count('mailing_lists', 'c'), await count('audit_log', 'c')]).toEqual([0, 0]);
  });

  it('cannot be called outside a transaction', () => {
    // @ts-expect-error audit takes Tx, not Db
    void (() => audit(app.db, { action: 'auth.logout' }));
    // @ts-expect-error writes need the writer; the reader handle is rejected (arch §5.4)
    void (() => withTx(app.dbRead, async () => undefined));
  });
});

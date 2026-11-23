import { Redis } from 'ioredis';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deriveKeys, open, seal } from '@postwoman/crypto-protected';
import { AppError, createDb, createWriterDb, protectedEmail, runMigrations } from '../index.js';

// SA-66 §6 unlock and its limits (M9, M10), against Postgres and Redis.
let pgc: TestPostgres;
let redisC: Awaited<ReturnType<typeof startRedis>>;
let app: ReturnType<typeof createDb>;
let redis: Redis;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const H = '<p>Your result is <b>A1</b>.</p>';
let id: string;
let key: string;
let wrong: string;

beforeAll(async () => {
  [pgc, redisC] = await Promise.all([startPostgres(), startRedis()]);
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  redis = new Redis(redisC.url);
  const [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, kind) VALUES ($1, 'Results', 'protected') RETURNING id`, [owner]);
  const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, 'k', 'f.csv', 'ready', '{recipient,protectedlink}') RETURNING id`, [campaign]);
  // Stored at the real 600k (the table's check); the test derives with the same.
  const s = await seal(' S1234567D ', H);
  id = s.id;
  await q(`INSERT INTO protected_messages (id, campaign_id, import_id, payload, password_hash, kdf_params) VALUES ($1, $2, $3, $4, $5, $6)`, [
    s.id,
    campaign,
    importId,
    s.payload,
    s.verifier,
    { alg: 'PBKDF2-SHA256', iterations: s.iterations, salt: s.salt },
  ]);
  key = (await deriveKeys('S1234567D', s)).key;
  wrong = (await deriveKeys('S1234567E', s)).key;
});

afterAll(async () => {
  redis?.disconnect();
  await app?.end();
  await Promise.all([pgc?.container.stop(), redisC?.container.stop()]);
});

beforeEach(() => redis.flushall());

const deps = () => ({ db: app.db, redis });
const err = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as AppError);
const unlock = (k: string, ip = '10.0.0.1', mid = id) => protectedEmail.unlock(deps(), { id: mid, key: k, ip });

describe('protected unlock (SA-66 §6)', () => {
  it('kdf, then the right key gives the payload, which opens to Message B', async () => {
    const kdf = await protectedEmail.kdf(deps(), { id, ip: '10.0.0.1' });
    expect(kdf).toEqual({ alg: 'PBKDF2-SHA256', iterations: 600_000, salt: expect.stringMatching(/^[A-Za-z0-9_-]{22}$/) });
    const { key: k, encKey } = await deriveKeys('S1234567D', kdf);
    const { payload } = await unlock(k);
    expect(await open(payload, encKey, id)).toBe(H);
  });

  it('M9: unknown and malformed ids are both 404, for kdf and unlock', async () => {
    for (const mid of ['3f2504e0-4f89-41d3-9a0c-0305e82c3301', 'nope', id.toUpperCase()]) {
      expect((await err(protectedEmail.kdf(deps(), { id: mid, ip: '10.0.0.1' })))?.code).toBe('not_found');
      expect((await err(unlock(key, '10.0.0.1', mid)))?.status).toBe(404);
    }
  });

  it('M9: wrong keys count down; the 5th locks for 15 minutes, and then even the right key is 429', async () => {
    for (const left of [4, 3, 2, 1]) expect(await err(unlock(wrong))).toMatchObject({ status: 403, code: 'wrong_password', extra: { triesLeft: left } });
    const fifth = await err(unlock(wrong));
    expect(fifth).toMatchObject({ status: 429, code: 'locked' });
    expect(fifth!.extra!.retryAt! - Date.now()).toBeGreaterThan(14 * 60_000);
    expect(await err(unlock(key))).toMatchObject({ status: 429, code: 'locked' });
  });

  it('M9: a malformed key is a wrong try', async () => {
    expect(await err(unlock('short'))).toMatchObject({ status: 403, extra: { triesLeft: 4 } });
  });

  it('M9: a right key resets the count', async () => {
    for (let i = 0; i < 4; i++) await err(unlock(wrong));
    await unlock(key);
    expect(await err(unlock(wrong))).toMatchObject({ extra: { triesLeft: 4 } });
  });

  it('M9: 100 parallel wrong keys get exactly 5 compares', async () => {
    const results = await Promise.all(Array.from({ length: 100 }, () => err(unlock(wrong))));
    expect(results.filter((e) => e?.code === 'wrong_password')).toHaveLength(4);
    expect(results.filter((e) => e?.code === 'locked')).toHaveLength(96); // the 5th compare locks
    expect(await redis.get(`rl:unlock:fail:ip:10.0.0.1`)).toBe('5'); // 5 compares, 5 failures
  });

  it("M10: the 301st failure from one IP in 15 minutes is 429 rate_limited; successes and kdf reads don't count", async () => {
    await redis.set('rl:unlock:fail:ip:10.0.0.9', '299', 'PX', 60_000);
    await protectedEmail.kdf(deps(), { id, ip: '10.0.0.9' });
    await unlock(key, '10.0.0.9');
    expect(await redis.get('rl:unlock:fail:ip:10.0.0.9')).toBe('299');
    expect(await err(unlock(wrong, '10.0.0.9'))).toMatchObject({ code: 'wrong_password' }); // the 300th
    expect(await err(unlock(key, '10.0.0.9'))).toMatchObject({ status: 429, code: 'rate_limited' });
    expect(await err(protectedEmail.kdf(deps(), { id, ip: '10.0.0.9' }))).toMatchObject({ code: 'rate_limited' });
    expect(await unlock(key, '10.0.0.8')).toHaveProperty('payload'); // another IP
  });

  it('never keeps the id in Redis', async () => {
    await err(unlock(wrong));
    expect((await redis.keys('*')).join(' ')).not.toContain(id);
  });

  it('M5 at the table: a payload that is not v2, or fewer than 600k iterations, is refused', async () => {
    const [{ campaign_id: c, import_id: i }] = await q(`SELECT campaign_id, import_id FROM protected_messages LIMIT 1`);
    const insert = (payload: string, iterations: number) =>
      q(`INSERT INTO protected_messages (campaign_id, import_id, payload, password_hash, kdf_params) VALUES ($1, $2, $3, 'x', $4)`, [c, i, payload, { alg: 'PBKDF2-SHA256', iterations, salt: 'x' }]);
    await expect(insert('v1.a.b', 600_000)).rejects.toThrow(/payload_check/);
    await expect(insert('v2.a.b', 4000)).rejects.toThrow(/kdf_check/);
  });
});

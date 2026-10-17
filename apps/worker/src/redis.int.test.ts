import { readFileSync } from 'node:fs';
import { QueuePro, WorkerPro } from '@taskforcesh/bullmq-pro';
import { createRedis } from '@postwoman/core';
import { makeTestCerts, REDIS_TEST_USER, startTlsRedis } from '@postwoman/testkit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// S-007: the Redis factory against a TLS-only Redis with an RBAC user, as ElastiCache runs it.
const certs = makeTestCerts();
const ca = readFileSync(certs.ca);
let container: Awaited<ReturnType<typeof startTlsRedis>>['container'];
let port: number;

beforeAll(async () => {
  ({ container, port } = await startTlsRedis(certs));
});

afterAll(async () => {
  await container?.stop();
});

const url = (password = REDIS_TEST_USER.password) => `rediss://${REDIS_TEST_USER.name}:${password}@localhost:${port}`;

describe('Redis over TLS with an RBAC user', () => {
  it('connects from the URL alone (plus the test CA) and runs session-style commands', async () => {
    const redis = createRedis(url(), { ca });
    try {
      await redis.set('sess:test', '1', 'EX', 60);
      expect(await redis.get('sess:test')).toBe('1');
      expect(await redis.acl('WHOAMI')).toBe(REDIS_TEST_USER.name);
    } finally {
      redis.disconnect();
    }
  });

  it('rejects a wrong password and the disabled default user', async () => {
    for (const bad of [url('wrong'), `rediss://localhost:${port}`]) {
      const redis = createRedis(bad, { ca });
      try {
        await expect(redis.ping()).rejects.toThrow(/WRONGPASS|NOAUTH/);
      } finally {
        redis.disconnect();
      }
    }
  });

  it('BullMQ Pro adds and processes a job over that connection', async () => {
    const connection = createRedis(url(), { blocking: true, ca });
    const queue = new QueuePro('tls-test', { connection });
    const done = new Promise<unknown>((resolve) => {
      const worker = new WorkerPro('tls-test', async (job) => job.data, { connection: createRedis(url(), { blocking: true, ca }) });
      worker.on('completed', async (job) => {
        await worker.close();
        resolve(job.returnvalue);
      });
    });
    try {
      await queue.add('ping', { ok: true });
      expect(await done).toEqual({ ok: true });
    } finally {
      await queue.close();
      connection.disconnect();
    }
  });
});

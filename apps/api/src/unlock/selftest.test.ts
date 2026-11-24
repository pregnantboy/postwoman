import type { AddressInfo } from 'node:net';
import { loadConfig, singpass } from '@postwoman/core';
import { createFakeKms } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, expect, it } from 'vitest';
import { startSelfTest } from './selftest.js';

// S-157 over the in-process fake KMS: the start-up check, the 5-minute metric with service=unlock, and a key change.
const fake = createFakeKms();
fake.server.listen(0);
const KMS_ENDPOINT = `http://127.0.0.1:${(fake.server.address() as AddressInfo).port}`;
afterAll(() => fake.server.close());
const config = loadConfig({ DATABASE_URL: 'postgres://x:y@h/d', KMS_ENDPOINT, AWS_REGION: 'ap-southeast-1' }, 'unlock');
const unlock = singpass.createSingpassKms(config, 'unlock');
const logged = () => {
  const lines: Record<string, unknown>[] = [];
  return { lines, log: pino({ level: 'info' }, { write: (l: string) => void lines.push(JSON.parse(l) as Record<string, unknown>) }) };
};
const results = (lines: Record<string, unknown>[]) => lines.filter((l) => l.event === 'unlock_selftest').map((l) => [l.service, l.result]);

it('passes at start-up, then reports every interval with service=unlock; a disabled key turns it to fail', async () => {
  const blob = await singpass.makeCanary(singpass.createSingpassKms(config, 'worker-jobs'));
  const { lines, log } = logged();
  const running = await startSelfTest(unlock, blob, log, 30);
  expect(results(lines)).toEqual([['unlock', 'ok']]);
  await new Promise((r) => setTimeout(r, 80));
  await fetch(`${KMS_ENDPOINT}/hooks/disable`, { method: 'POST', body: JSON.stringify({ keyId: config.KMS_MSG_KEY_ARN }) });
  await new Promise((r) => setTimeout(r, 80));
  running.stop();
  await fetch(`${KMS_ENDPOINT}/hooks/reset`, { method: 'POST' });
  const seen = results(lines);
  expect(seen.slice(0, 2)).toEqual([['unlock', 'ok'], ['unlock', 'ok']]);
  expect(seen.at(-1)).toEqual(['unlock', 'fail']);
  expect(lines.find((l) => l.event === 'unlock_selftest_failed')).toMatchObject({ errName: 'DisabledException' });
});

it('a canary that won\'t open stops the start-up (the deploy fails); none at all is skipped with a warning locally', async () => {
  await expect(startSelfTest(unlock, Buffer.from('not a blob').toString('base64'), logged().log)).rejects.toThrow();
  const { lines, log } = logged();
  (await startSelfTest(unlock, undefined, log)).stop();
  expect(lines.map((l) => l.event)).toEqual(['unlock_selftest_skipped']);
});

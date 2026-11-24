import type { AddressInfo } from 'node:net';
import { createFakeKms } from '@postwoman/testkit';
import { afterAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../config.js';
import { createSingpassKms, makeCanary, selfTest } from './crypto.js';

// S-157 (ADR 0006 §9a, infra.md §1.6 c) over the in-process fake KMS: worker-jobs makes the canary, unlock opens it, and
// a policy or key change that would stop citizens' opens stops the self-test too.
const fake = createFakeKms();
fake.server.listen(0);
const KMS_ENDPOINT = `http://127.0.0.1:${(fake.server.address() as AddressInfo).port}`;
afterAll(() => fake.server.close());
const config = loadConfig({ DATABASE_URL: 'postgres://x:y@h/d', KMS_ENDPOINT, AWS_REGION: 'ap-southeast-1' }, 'unlock');
const jobs = createSingpassKms(config, 'worker-jobs');
const unlock = createSingpassKms(config, 'unlock');
const fails = (p: Promise<unknown>) => p.then(() => 'ok', (e: { name: string }) => e.name);

describe('the unlock self-test (S-157)', () => {
  it('worker-jobs makes the canary with pw_msg "canary"; unlock opens it', async () => {
    const blob = await makeCanary(jobs);
    expect(await fails(selfTest(unlock, blob))).toBe('ok');
    const calls = fake.calls.filter((c) => c.op === 'GenerateDataKey' || c.op === 'Decrypt');
    expect(calls.at(-1)).toMatchObject({ op: 'Decrypt', role: 'unlock', context: { pw_purpose: 'singpass-message', pw_msg: 'canary' } });
  });

  it('fails when the role or key would stop an open: unlock can\'t make one, worker-jobs can\'t open one, a disabled key, a changed blob', async () => {
    const blob = await makeCanary(jobs);
    expect(await fails(makeCanary(unlock))).toBe('AccessDeniedException');
    expect(await fails(selfTest(jobs, blob))).toBe('AccessDeniedException');
    await fetch(`${KMS_ENDPOINT}/hooks/disable`, { method: 'POST', body: JSON.stringify({ keyId: config.KMS_MSG_KEY_ARN }) });
    expect(await fails(selfTest(unlock, blob))).toBe('DisabledException');
    await fetch(`${KMS_ENDPOINT}/hooks/reset`, { method: 'POST' });
    const changed = Buffer.from(blob, 'base64');
    changed[changed.length - 1]! ^= 1;
    expect(await fails(selfTest(unlock, changed.toString('base64')))).toBe('InvalidCiphertextException');
  });
});

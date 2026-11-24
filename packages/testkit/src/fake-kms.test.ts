import type { AddressInfo } from 'node:net';
import { DecryptCommand, GenerateDataKeyCommand, GenerateMacCommand, KMSClient } from '@aws-sdk/client-kms';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createFakeKms, FAKE_KMS_KEYS, FAKE_KMS_REGION, type FakeKmsCall } from './fake-kms.js';

// S-152 (ADR 0006 §9a): the fake KMS through the real @aws-sdk/client-kms, as the app will call it. Proves §9a's points
// 1 to 5 and infra-expert's fidelity rules; point 6 (rows that fail to open) is S-145 and S-146's, over this fake.

const { server } = createFakeKms();
server.listen(0);
const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
afterAll(() => server.close());
beforeEach(() => fetch(`${endpoint}/hooks/reset`, { method: 'POST' }));

/** A client signed as one of §5's roles; maxAttempts 1 so injected errors surface instead of being retried away. */
const as = (role: string) => new KMSClient({ region: FAKE_KMS_REGION, endpoint, maxAttempts: 1, credentials: { accessKeyId: role, secretAccessKey: 'local' } });
const jobs = as('worker-jobs');
const unlock = as('unlock');
const MSG = FAKE_KMS_KEYS.message.key;
const MAC1 = FAKE_KMS_KEYS.mac[0].key;
const MAC2 = FAKE_KMS_KEYS.mac[1].key;
const ctx = (id: string) => ({ pw_purpose: 'singpass-message', pw_msg: id });
const dataKey = (context: Record<string, string> = ctx('41')) => jobs.send(new GenerateDataKeyCommand({ KeyId: MSG, KeySpec: 'AES_256', EncryptionContext: context }));
const decrypt = (blob: Uint8Array, context: Record<string, string> = ctx('41'), keyId = MSG, client = unlock) =>
  client.send(new DecryptCommand({ KeyId: keyId, CiphertextBlob: blob, EncryptionContext: context }));
const mac = (message: string, keyId = MAC1, client = jobs, alg: 'HMAC_SHA_256' | 'HMAC_SHA_512' = 'HMAC_SHA_256') =>
  client.send(new GenerateMacCommand({ KeyId: keyId, MacAlgorithm: alg, Message: Buffer.from(message) }));
const fails = (p: Promise<unknown>) => p.then(() => 'ok', (e: { name: string }) => e.name);

describe('§9a 1-3: data keys', () => {
  it('1: GenerateDataKey then Decrypt with the same key and context gives the same 32-byte plaintext; responses name the key ARN', async () => {
    const dk = await dataKey();
    expect(dk.KeyId).toBe(MSG);
    expect(dk.Plaintext).toHaveLength(32);
    const out = await decrypt(dk.CiphertextBlob!);
    expect(out.KeyId).toBe(MSG);
    expect(Buffer.from(out.Plaintext!)).toEqual(Buffer.from(dk.Plaintext!));
    // The alias ARN works and answers with the key ARN, as real KMS.
    expect((await jobs.send(new GenerateDataKeyCommand({ KeyId: FAKE_KMS_KEYS.message.alias, KeySpec: 'AES_256', EncryptionContext: ctx('1') }))).KeyId).toBe(MSG);
  });

  it('2: any change to the context fails Decrypt: pw_msg, pw_purpose, an extra or a missing key', async () => {
    const { CiphertextBlob } = await dataKey();
    expect(await fails(decrypt(CiphertextBlob!, ctx('42')))).toBe('InvalidCiphertextException');
    // pw_purpose, extra and missing keys fail the key policy before the ciphertext is looked at, as in real KMS.
    expect(await fails(decrypt(CiphertextBlob!, { pw_purpose: 'other', pw_msg: '41' }))).toBe('AccessDeniedException');
    expect(await fails(decrypt(CiphertextBlob!, { ...ctx('41'), extra: 'x' }))).toBe('AccessDeniedException');
    expect(await fails(decrypt(CiphertextBlob!, { pw_msg: '41' } as Record<string, string>))).toBe('AccessDeniedException');
    // Order doesn't matter; values are case-sensitive.
    expect(await fails(decrypt(CiphertextBlob!, { pw_msg: '41', pw_purpose: 'singpass-message' }))).toBe('ok');
    expect(await fails(decrypt(CiphertextBlob!, { pw_purpose: 'Singpass-message', pw_msg: '41' }))).toBe('AccessDeniedException');
  });

  it('3: a blob under one key fails under another KeyId; a flipped byte fails', async () => {
    const { CiphertextBlob } = await dataKey();
    expect(await fails(decrypt(CiphertextBlob!, ctx('41'), MAC1))).toBe('InvalidKeyUsageException');
    for (const at of [40, CiphertextBlob!.length - 1, 60]) {
      const flipped = Buffer.from(CiphertextBlob!);
      flipped[at]! ^= 1;
      expect(await fails(decrypt(flipped))).toBe('InvalidCiphertextException');
    }
  });

  it('blobs are opaque: not KMS\'s format, and not a fixed length the app could size a column to', async () => {
    const { CiphertextBlob } = await dataKey();
    expect(Buffer.from(CiphertextBlob!).subarray(0, 36).toString()).toMatch(/^[0-9a-f-]{36}$/); // ours, not real KMS's
  });
});

describe('§9a 4: MACs', () => {
  it('deterministic per key and message; different across the two keys and across messages', async () => {
    const a = Buffer.from((await mac('postwoman/singpass/v1:S0000000A')).Mac!);
    expect(a).toHaveLength(32);
    expect(Buffer.from((await mac('postwoman/singpass/v1:S0000000A', MAC1, unlock)).Mac!)).toEqual(a);
    expect(Buffer.from((await mac('postwoman/singpass/v1:S0000000A', MAC2)).Mac!)).not.toEqual(a);
    expect(Buffer.from((await mac('postwoman/singpass/v1:S0000000B')).Mac!)).not.toEqual(a);
  });

  it('HMAC_SHA_256 only (key policy); the message is 1 to 4,096 bytes', async () => {
    expect(await fails(mac('x', MAC1, jobs, 'HMAC_SHA_512'))).toBe('AccessDeniedException');
    expect(await fails(mac('x'.repeat(4096)))).toBe('ok');
    expect(await fails(mac('x'.repeat(4097)))).toBe('ValidationException');
  });
});

describe('§9a 5: the role table (ADR 0006 §5)', () => {
  it('api is denied every call; worker-jobs cannot Decrypt; unlock cannot GenerateDataKey', async () => {
    const api = as('api');
    const { CiphertextBlob } = await dataKey();
    expect(await fails(api.send(new GenerateDataKeyCommand({ KeyId: MSG, KeySpec: 'AES_256', EncryptionContext: ctx('1') })))).toBe('AccessDeniedException');
    expect(await fails(decrypt(CiphertextBlob!, ctx('41'), MSG, api))).toBe('AccessDeniedException');
    expect(await fails(mac('x', MAC1, api))).toBe('AccessDeniedException');
    expect(await fails(decrypt(CiphertextBlob!, ctx('41'), MSG, jobs))).toBe('AccessDeniedException');
    expect(await fails(unlock.send(new GenerateDataKeyCommand({ KeyId: MSG, KeySpec: 'AES_256', EncryptionContext: ctx('1') })))).toBe('AccessDeniedException');
    expect(await fails(as('worker-send').send(new GenerateDataKeyCommand({ KeyId: MSG, KeySpec: 'AES_256', EncryptionContext: ctx('1') })))).toBe('AccessDeniedException');
  });
});

describe('fidelity rules (infra-expert, §9a)', () => {
  it('key ids are ARNs: a bare alias, a bare key id or another account is NotFoundException', async () => {
    for (const KeyId of ['alias/pw-local-msg', '1b7c8f00-0000-4000-8000-000000000001', MSG.replace('000000000000', '111111111111')]) {
      expect(await fails(jobs.send(new GenerateDataKeyCommand({ KeyId, KeySpec: 'AES_256', EncryptionContext: ctx('1') }))), KeyId).toBe('NotFoundException');
    }
  });

  it('error hooks: throttling, a disabled key and 500s, each for the calls asked', async () => {
    await fetch(`${endpoint}/hooks/throttle`, { method: 'POST', body: JSON.stringify({ count: 2 }) });
    expect([await fails(dataKey()), await fails(dataKey()), await fails(dataKey())]).toEqual(['ThrottlingException', 'ThrottlingException', 'ok']);
    await fetch(`${endpoint}/hooks/disable`, { method: 'POST', body: JSON.stringify({ keyId: MSG }) });
    expect(await fails(dataKey())).toBe('DisabledException');
    await fetch(`${endpoint}/hooks/disable`, { method: 'POST', body: JSON.stringify({ keyId: MSG, disabled: false }) });
    for (const type of ['KMSInternalException', 'DependencyTimeoutException']) {
      await fetch(`${endpoint}/hooks/fail`, { method: 'POST', body: JSON.stringify({ type }) });
      const err = await dataKey().catch((e: { name: string; $metadata: { httpStatusCode: number } }) => e);
      expect(err).toMatchObject({ name: type, $metadata: { httpStatusCode: 500 } });
    }
    expect(await fails(dataKey())).toBe('ok');
  });

  it('anything else is UnsupportedOperationException', async () => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'x-amz-target': 'TrentService.Encrypt', 'content-type': 'application/x-amz-json-1.1', authorization: 'AWS4-HMAC-SHA256 Credential=worker-jobs/x' },
      body: JSON.stringify({ KeyId: MSG, Plaintext: 'eA==' }),
    });
    expect([res.status, ((await res.json()) as { __type: string }).__type]).toEqual([400, 'UnsupportedOperationException']);
  });

  it('records every call with its role, key and context, so a test can prove no link id reaches the context', async () => {
    const { CiphertextBlob } = await dataKey(ctx('7'));
    await decrypt(CiphertextBlob!, ctx('7'));
    await mac('postwoman/singpass/v1:S0000000A');
    const logged = (await (await fetch(`${endpoint}/calls`)).json()) as FakeKmsCall[];
    expect(logged).toEqual([
      { op: 'GenerateDataKey', role: 'worker-jobs', keyId: MSG, context: ctx('7') },
      { op: 'Decrypt', role: 'unlock', keyId: MSG, context: ctx('7') },
      { op: 'GenerateMac', role: 'worker-jobs', keyId: MAC1 },
    ]);
    const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
    expect(logged.filter((c) => c.context).every((c) => !Object.values(c.context!).some((v) => uuid.test(v)))).toBe(true);
    expect(JSON.stringify(logged)).not.toContain('S0000000A'); // the MAC's message (the NRIC) is never kept
  });
});

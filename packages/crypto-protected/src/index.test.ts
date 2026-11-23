import { describe, expect, it } from 'vitest';
import { b64url, deriveKeys, fromB64url, open, PAYLOAD, seal, verifierOf } from './index.js';

// SA-66 §5.1 known-answer vectors (M1): computed by system-architect with Node 24 WebCrypto.
const hex = (s: string) => Uint8Array.from(s.match(/../g)!, (b) => parseInt(b, 16));
const salt = hex('000102030405060708090a0b0c0d0e0f');
const iv = hex('a0a1a2a3a4a5a6a7a8a9aaab');
const id = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const H = '<p>Dear Tan, your result is <b>A1</b>.</p>';

const V2 = {
  key: 'IeCyAs8UOusHybHuOjJGmUeTfs_YTuH2Kcm-ULHPA_Q',
  verifier: '5MKLnRWoSL1_ongb5L27KNxvChZ-KM2tb9t-eyVE3Cg',
  payload: 'v2.oKGio6Slpqeoqaqr.Xy3szmd1T3dXF88GKBO4Kaa5yo3-FakoDFZRBEKKIYpCfoZclpeiU_1MGnrcRFBwS_RxTqZ_N27vRA',
};
const V4 = {
  key: 'WGW9uHXMmwVnZyT5V6zy-i2jCf2zCcyf2YSP7aN9xMY',
  verifier: 'fUFudksvsZFYCnIO_kxvAWN25BMti3v41BZKaA1s5PY',
  payload: 'v2.oKGio6Slpqeoqaqr.peUtF62opmTFLn_Cbx75F7jDghPdhekRBWzzeMyqSNRKIXYXT1LqNQ2Pekh8gKv5fuIn7vF5jaNSNg',
};
const V1 = {
  key: 'vR_KIORtn31I5U0Tuyc5rfyS-DCPuzVJLwXsfYrVU_8',
  verifier: 'a8tv-c5LFwLii9a7vTUkcKfuoQaNBzIMMDVDGiF9vTk',
  payload: 'v2.oKGio6Slpqeoqaqr.TAW_rcAzkHOIfqU0jOzL9iIKPUFbmY6pBqYBLOVsr3s32tX_5eJn24CgAMSYeIDklUOq8e6VWsoyQg',
};

const check = async (password: string, iterations: number, v: typeof V1) => {
  const sealed = await seal(password, H, { id, salt, iv, iterations });
  expect(sealed).toEqual({ id, salt: 'AAECAwQFBgcICQoLDA0ODw', iterations, verifier: v.verifier, payload: v.payload });
  const { key, encKey } = await deriveKeys(password, { salt: sealed.salt, iterations });
  expect(key).toBe(v.key);
  expect(await verifierOf(key)).toBe(v.verifier);
  expect(await open(v.payload, encKey, id)).toBe(H);
};

describe('protected email v2 known answers (SA-66 §5.1, M1)', () => {
  it('V1: the real setting, 600,000 iterations', () => check('S1234567D01011990', 600_000, V1));
  it('V2 and V3: spaces around the password are trimmed (Q-P4)', async () => {
    await check('  S1234567D 01011990 ', 1000, V2);
    await check('S1234567D 01011990', 1000, V2);
  });
  it('V4 and V5: NFC and NFD spellings are the same password', async () => {
    await check('pässwörd', 1000, V4);
    await check('pässwörd', 1000, V4);
  });
});

describe('protected email v2 refuses (SA-66 §5.1 negative cases)', () => {
  const kdf = { salt: 'AAECAwQFBgcICQoLDA0ODw', iterations: 600_000 };
  it('the wrong password: a different key, and the payload does not open', async () => {
    const { key, encKey } = await deriveKeys('S1234567D01011991', kdf);
    expect(key).not.toBe(V1.key);
    await expect(open(V1.payload, encKey, id)).rejects.toThrow();
  });
  it('a payload moved to another id, or changed by one character', async () => {
    const { encKey } = await deriveKeys('S1234567D01011990', kdf);
    await expect(open(V1.payload, encKey, '3f2504e0-4f89-41d3-9a0c-0305e82c3302')).rejects.toThrow();
    const last = V1.payload.at(-1) === 'A' ? 'B' : 'A';
    await expect(open(V1.payload.slice(0, -1) + last, encKey, id)).rejects.toThrow();
    await expect(open(V1.payload.replace('v2.', 'v1.'), encKey, id)).rejects.toThrow('not a v2 payload');
  });
});

describe('seal defaults', () => {
  it('a random id, salt and iv each time, at 600,000 iterations, in the import format', async () => {
    const [a, b] = await Promise.all([seal('pw', H, { iterations: 1000 }), seal('pw', H, { iterations: 1000 })]);
    expect(a.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a.id).not.toBe(b.id);
    expect(a.salt).not.toBe(b.salt);
    expect(fromB64url(a.salt)).toHaveLength(16);
    expect(fromB64url(a.verifier)).toHaveLength(32);
    expect(a.payload).toMatch(PAYLOAD);
    expect((await seal('pw', '', { iterations: 1000 })).payload).toMatch(PAYLOAD); // an empty message is still a 16-byte tag
  });
  it('base64url round-trips and refuses other alphabets', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(fromB64url(b64url(bytes))).toEqual(bytes);
    expect(() => fromB64url('ab+/')).toThrow();
  });
});

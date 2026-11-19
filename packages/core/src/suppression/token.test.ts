import { describe, expect, it } from 'vitest';
import { listUnsubscribeHeaders, unsubscribeUrl } from './index.js';
import { mintToken, parseTokenKeys, readToken } from './token.js';

// SA-53 §3: round trip, a tampered byte, an unknown key id, a truncated token; IE-50: the header fits.
const k = (id: number, fill: number) => `${id}:${Buffer.alloc(32, fill).toString('base64')}`;
const keys = parseTokenKeys(`${k(1, 1)},${k(2, 2)}`);
const t = { scopeType: 'officer' as const, scopeId: 7, campaignId: 42, deliveryId: 9001, recipient: 'tan.ah.kow@example.com' };

describe('unsubscribe tokens', () => {
  it('round trips with the highest key; opaque, base64url, a fresh IV each time', () => {
    const a = mintToken(keys, t);
    expect(readToken(keys, a)).toEqual(t);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(a, 'base64url')[0]).toBe(2);
    expect(a).not.toContain('tan');
    expect(mintToken(keys, t)).not.toBe(a);
  });

  it('a list-scope token round trips with its scope; an unknown scope type is never read (ADR 0003 §7)', () => {
    const list = { ...t, scopeType: 'list' as const, scopeId: 12 };
    expect(readToken(keys, mintToken(keys, list))).toEqual(list);
    expect(readToken(keys, mintToken(keys, { ...t, scopeType: 'team' as 'list' }))).toBeNull();
  });

  it('an older key still verifies after rotation; a removed one does not', () => {
    const old = mintToken(parseTokenKeys(k(1, 1)), t);
    expect(readToken(keys, old)).toEqual(t);
    expect(readToken(parseTokenKeys(k(2, 2)), old)).toBeNull();
  });

  it('null for a tampered byte, a truncated token, an unknown key id, the wrong key, or not a string', () => {
    const raw = Buffer.from(mintToken(keys, t), 'base64url');
    const flip = (i: number) => {
      const b = Buffer.from(raw);
      b[i]! ^= 1;
      return b.toString('base64url');
    };
    expect(readToken(keys, flip(20))).toBeNull();
    expect(readToken(keys, flip(raw.length - 1))).toBeNull();
    expect(readToken(keys, raw.subarray(0, raw.length - 3).toString('base64url'))).toBeNull();
    expect(readToken(keys, flip(0).replace(/^./, 'CQ'))).toBeNull();
    expect(readToken(parseTokenKeys(`${k(2, 9)}`), raw.toString('base64url'))).toBeNull();
    for (const bad of [undefined, '', 'x', 'not base64!', ['a'], 'A'.repeat(3000)]) expect(readToken(keys, bad)).toBeNull();
  });

  it('a 254-character address still fits the 995-character SES header value (IE-50)', () => {
    const recipient = `${'a'.repeat(64)}@${'b'.repeat(185)}.com`;
    expect(recipient).toHaveLength(254);
    const url = unsubscribeUrl('https://postman.gov.sg', mintToken(keys, { ...t, scopeId: 2 ** 31, campaignId: 2 ** 31, deliveryId: Number.MAX_SAFE_INTEGER, recipient }));
    const headers = listUnsubscribeHeaders(url);
    expect(headers['List-Unsubscribe']!.length).toBeLessThanOrEqual(995);
    expect(headers).toEqual({ 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });
    expect(headers['List-Unsubscribe']).toMatch(/^<https:\/\/postman\.gov\.sg\/unsubscribe\?t=[A-Za-z0-9_-]+>$/);
  });

  it('keys must be <id 1-255>:<32 bytes>, ids unique', () => {
    for (const bad of ['', '1:abc', `0:${Buffer.alloc(32).toString('base64')}`, `256:${Buffer.alloc(32).toString('base64')}`, `${k(1, 1)},${k(1, 2)}`]) {
      expect(() => parseTokenKeys(bad)).toThrow(/UNSUBSCRIBE_TOKEN_KEYS/);
    }
    expect(parseTokenKeys(` ${k(3, 1)} , ${k(1, 1)} `).current).toBe(3);
  });
});

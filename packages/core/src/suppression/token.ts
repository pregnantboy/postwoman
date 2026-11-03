import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// Unsubscribe tokens (S-070, SA-53 §3, ADR 0003 §7). Stateless AES-256-GCM: no table, no expiry, so a
// link outlives the 30-day deletion of its delivery row. base64url(keyId | iv | ciphertext | tag).
// The plaintext holds the address, so a failed read never logs the token or what it decrypted to.

export interface UnsubscribeToken {
  /** The scope the unsubscribe writes: in wave 1 always the officer's (D-146 (a)). */
  scopeType: 'officer' | 'list';
  scopeId: number;
  campaignId: number;
  deliveryId: number;
  recipient: string;
}

/** `UNSUBSCRIBE_TOKEN_KEYS` parsed: the highest id mints, every id verifies. */
export interface TokenKeys {
  current: number;
  keys: Map<number, Buffer>;
}

const AAD = Buffer.from('pw-unsub');
const IV = 12;
const TAG = 16;

/** `<id>:<base64 32 bytes>` pairs, comma-separated; ids 1-255. Throws on anything else (config fails fast). */
export function parseTokenKeys(value: string): TokenKeys {
  const keys = new Map<number, Buffer>();
  for (const pair of value.split(',').map((p) => p.trim()).filter(Boolean)) {
    const m = /^(\d{1,3}):(\S+)$/.exec(pair);
    const id = Number(m?.[1]);
    const key = Buffer.from(m?.[2] ?? '', 'base64');
    if (!m || id < 1 || id > 255 || key.length !== 32 || keys.has(id)) throw new Error('UNSUBSCRIBE_TOKEN_KEYS: expected <id 1-255>:<base64 32 bytes>, comma-separated');
    keys.set(id, key);
  }
  if (!keys.size) throw new Error('UNSUBSCRIBE_TOKEN_KEYS is empty');
  return { current: Math.max(...keys.keys()), keys };
}

export function mintToken(keys: TokenKeys, t: UnsubscribeToken): string {
  const iv = randomBytes(IV);
  const cipher = createCipheriv('aes-256-gcm', keys.keys.get(keys.current)!, iv).setAAD(AAD);
  const plain = JSON.stringify({ s: t.scopeType, i: t.scopeId, c: t.campaignId, d: t.deliveryId, r: t.recipient });
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return Buffer.concat([Buffer.from([keys.current]), iv, body, cipher.getAuthTag()]).toString('base64url');
}

/** The token's contents, or null for anything that isn't a token we minted (never throws). */
export function readToken(keys: TokenKeys, token: unknown): UnsubscribeToken | null {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{1,2000}$/.test(token)) return null;
  const raw = Buffer.from(token, 'base64url');
  const key = keys.keys.get(raw[0] ?? 0);
  if (!key || raw.length < 1 + IV + TAG + 1) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(1, 1 + IV)).setAAD(AAD);
    decipher.setAuthTag(raw.subarray(raw.length - TAG));
    const plain = Buffer.concat([decipher.update(raw.subarray(1 + IV, raw.length - TAG)), decipher.final()]).toString('utf8');
    const p = JSON.parse(plain) as { s?: unknown; i?: unknown; c?: unknown; d?: unknown; r?: unknown };
    const ids = [p.i, p.c, p.d].every((n) => Number.isSafeInteger(n) && (n as number) > 0);
    if ((p.s !== 'officer' && p.s !== 'list') || !ids || typeof p.r !== 'string' || !p.r) return null;
    return { scopeType: p.s, scopeId: p.i as number, campaignId: p.c as number, deliveryId: p.d as number, recipient: p.r };
  } catch {
    return null;
  }
}

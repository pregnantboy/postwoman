// Protected email v2 (S-037, S-072; D-023; SA-66 §5): one spec for the officer's browser, the unlock page and the api.
// WebCrypto only (crypto.subtle), so the same code runs in a browser Worker and in Node. Legacy v1
// (legacy/frontend/src/services/crypto.service.ts: the id as salt, 4,000 iterations, the verifier a hash of the AES key)
// is not read or written (D-045).

export const ALG = 'PBKDF2-SHA256';
export const ITERATIONS = 600_000;

/** Stored per message as `kdf_params`, and what the unlock page fetches. */
export interface KdfParams {
  alg: typeof ALG;
  iterations: number;
  /** base64url, 16 bytes. */
  salt: string;
}

/** One row of the protected file (SA-66 §4.3), every binary value base64url without padding. */
export interface Sealed {
  id: string;
  salt: string;
  iterations: number;
  verifier: string;
  payload: string;
}

const subtle = () => globalThis.crypto.subtle;
/** CryptoKey, from the WebCrypto in scope (DOM in the browser, Node's types on the server). */
export type Key = Awaited<ReturnType<typeof globalThis.crypto.subtle.importKey>>;
const utf8 = (s: string) => new TextEncoder().encode(s);
const ENC_INFO = utf8('postwoman protected v2 enc');
const AUTH_INFO = utf8('postwoman protected v2 auth');
/** v2.<iv>.<ciphertext and tag>; 12-byte iv is 16 characters, the 16-byte tag alone 22 (SA-66 §7). */
export const PAYLOAD = /^v2\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22,}$/;

export function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Throws on anything that isn't base64url. */
export function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('not base64url');
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Spaces around the password don't count, on either side (Q-P4, D-164); NFC so a composed and a decomposed ä match. */
export const normalisePassword = (password: string) => password.trim().normalize('NFC');

/** M = PBKDF2-HMAC-SHA256, one 256-bit block (asking for more would double the officer's cost, not an attacker's). */
async function master(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Key> {
  const raw = await subtle().importKey('raw', utf8(normalisePassword(password)), 'PBKDF2', false, ['deriveBits']);
  const m = await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, raw, 256);
  return subtle().importKey('raw', m, 'HKDF', false, ['deriveBits']);
}

const hkdf = (m: Key, info: Uint8Array<ArrayBuffer>) => subtle().deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info }, m, 256);

/**
 * The two keys from a password (SA-66 §5 steps 1-4): K_auth goes to the server to prove the password, K_enc never
 * leaves the browser. The slow part (600k iterations): run it in a Worker.
 */
export async function deriveKeys(password: string, kdf: Pick<KdfParams, 'salt' | 'iterations'>): Promise<{ key: string; encKey: Key }> {
  const m = await master(password, fromB64url(kdf.salt), kdf.iterations);
  const [enc, auth] = await Promise.all([hkdf(m, ENC_INFO), hkdf(m, AUTH_INFO)]);
  const encKey = await subtle().importKey('raw', enc, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { key: b64url(new Uint8Array(auth)), encKey };
}

/** verifier = SHA-256(K_auth), base64url: what the server stores as password_hash and compares an unlock's key against. */
export async function verifierOf(key: string): Promise<string> {
  return b64url(new Uint8Array(await subtle().digest('SHA-256', fromB64url(key))));
}

/**
 * Seals one row's filled, sanitised Message B under its password (SA-66 §5). `id`, `salt` and `iv` are inputs only for
 * the known-answer tests; left out, they're random.
 */
export async function seal(
  password: string,
  html: string,
  opts: { id?: string; salt?: Uint8Array<ArrayBuffer>; iv?: Uint8Array<ArrayBuffer>; iterations?: number } = {},
): Promise<Sealed> {
  const id = opts.id ?? globalThis.crypto.randomUUID();
  const salt = opts.salt ?? globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = opts.iv ?? globalThis.crypto.getRandomValues(new Uint8Array(12));
  const iterations = opts.iterations ?? ITERATIONS;
  const { key, encKey } = await deriveKeys(password, { salt: b64url(salt), iterations });
  const c = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: utf8(id), tagLength: 128 }, encKey, utf8(html));
  return { id, salt: b64url(salt), iterations, verifier: await verifierOf(key), payload: `v2.${b64url(iv)}.${b64url(new Uint8Array(c))}` };
}

/** Message B back from a payload; throws if it isn't v2, was moved to another id, or was changed. */
export async function open(payload: string, encKey: Key, id: string): Promise<string> {
  if (!PAYLOAD.test(payload)) throw new Error('not a v2 payload');
  const [, iv, c] = payload.split('.') as [string, string, string];
  const plain = await subtle().decrypt({ name: 'AES-GCM', iv: fromB64url(iv), additionalData: utf8(id), tagLength: 128 }, encKey, fromB64url(c));
  return new TextDecoder('utf-8', { fatal: true }).decode(plain);
}

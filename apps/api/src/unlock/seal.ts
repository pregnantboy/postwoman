import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// The citizen's two cookies (ADR 0006 §6): sealed with AES-256-GCM under CITIZEN_SESSION_KEY, which only unlock reads, so
// code running in the api (which shares Redis) can't forge either. Each kind has its own AAD, so a binding cookie can't
// stand in for a session. A seal that fails to open, for any reason, is just null.

export type SealKind = 'pw-spl-v1' | 'pw-cit-v1';

export function seal(key: Buffer, kind: SealKind, value: object): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(kind));
  return Buffer.concat([iv, cipher.update(JSON.stringify(value), 'utf8'), cipher.final(), cipher.getAuthTag()]).toString('base64url');
}

export function unseal<T>(key: Buffer, kind: SealKind, sealed: string | undefined): T | null {
  if (!sealed) return null;
  try {
    const raw = Buffer.from(sealed, 'base64url');
    if (raw.length < 29) return null;
    const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12)).setAAD(Buffer.from(kind));
    decipher.setAuthTag(raw.subarray(raw.length - 16));
    return JSON.parse(Buffer.concat([decipher.update(raw.subarray(12, raw.length - 16)), decipher.final()]).toString('utf8')) as T;
  } catch {
    return null;
  }
}

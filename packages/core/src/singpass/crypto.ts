import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { DecryptCommand, GenerateDataKeyCommand, GenerateMacCommand, KMSClient } from '@aws-sdk/client-kms';
import type { Config } from '../config.js';

// Singpass-verified message crypto (ADR 0006 §2, §4, §5). One data key per message from KMS, AES-256-GCM here; the
// NRIC or FIN only as a KMS HMAC. Nothing in this file logs, and its errors never carry a value.

/** Which §5 role is calling: locally the fake KMS reads it from the access key id; in AWS the task role decides. */
export type KmsRole = 'worker-jobs' | 'unlock';

export interface SingpassKms {
  client: KMSClient;
  msgKey: string;
  macKeys: Map<number, string>;
  /** The MAC key new imports use: the highest number (§4 rotation). */
  currentMac: number;
}

export function createSingpassKms(config: Pick<Config, 'KMS_ENDPOINT' | 'KMS_MSG_KEY_ARN' | 'KMS_MAC_KEYS'>, role: KmsRole): SingpassKms {
  const client = new KMSClient({
    endpoint: config.KMS_ENDPOINT,
    // Adaptive retries back off on ThrottlingException (the import's KMS quota, infra.md §1.6).
    retryMode: 'adaptive',
    ...(config.KMS_ENDPOINT && { credentials: { accessKeyId: role, secretAccessKey: 'local' } }),
  });
  return { client, msgKey: config.KMS_MSG_KEY_ARN, macKeys: config.KMS_MAC_KEYS, currentMac: Math.max(...config.KMS_MAC_KEYS.keys()) };
}

const MAC_PREFIX = 'postwoman/singpass/v1:';
const PURPOSE = 'singpass-message';

/** The keyed hash of a normalised NRIC or FIN (§4), under MAC key `macKey` (default: the current one). */
export async function macOf(kms: SingpassKms, normalised: string, macKey = kms.currentMac): Promise<{ macKey: number; mac: Buffer }> {
  const KeyId = kms.macKeys.get(macKey);
  if (!KeyId) throw new Error(`no MAC key ${macKey}`);
  const out = await kms.client.send(new GenerateMacCommand({ KeyId, MacAlgorithm: 'HMAC_SHA_256', Message: Buffer.from(MAC_PREFIX + normalised) }));
  return { macKey, mac: Buffer.from(out.Mac!) };
}

/** The message ids bound into the ciphertext (§2 AAD): moving a ciphertext, or changing the MAC or its key, fails the open. */
export interface MessageIds {
  id: number;
  linkId: string;
  macKey: number;
  mac: Buffer;
}

const aad = ({ id, linkId, macKey, mac }: MessageIds) => Buffer.concat([Buffer.from(`pw-singpass-v1|${id}|${linkId}|${macKey}|`), mac]);
// §5: the internal id only, never the link id (CloudTrail logs the context in clear).
const contextOf = (id: number) => ({ pw_purpose: PURPOSE, pw_msg: String(id) });

/** Encrypts one message under a fresh data key: `ciphertext` = IV (12) || ciphertext || tag (16), `wrappedKey` opaque. */
export async function sealMessage(kms: SingpassKms, ids: MessageIds, message: string): Promise<{ ciphertext: Buffer; wrappedKey: Buffer }> {
  const dk = await kms.client.send(new GenerateDataKeyCommand({ KeyId: kms.msgKey, KeySpec: 'AES_256', EncryptionContext: contextOf(ids.id) }));
  const key = Buffer.from(dk.Plaintext!);
  try {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(aad(ids));
    const ciphertext = Buffer.concat([iv, cipher.update(message, 'utf8'), cipher.final(), cipher.getAuthTag()]);
    return { ciphertext, wrappedKey: Buffer.from(dk.CiphertextBlob!) };
  } finally {
    key.fill(0);
    dk.Plaintext!.fill(0);
  }
}

/** Opens a message (unlock, S-146): KMS Decrypt with the context, then AES-GCM with the AAD. Throws if anything moved. */
export async function openMessage(kms: SingpassKms, ids: MessageIds, ciphertext: Buffer, wrappedKey: Buffer): Promise<string> {
  const dk = await kms.client.send(new DecryptCommand({ KeyId: kms.msgKey, CiphertextBlob: wrappedKey, EncryptionContext: contextOf(ids.id) }));
  const key = Buffer.from(dk.Plaintext!);
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, ciphertext.subarray(0, 12)).setAAD(aad(ids));
    decipher.setAuthTag(ciphertext.subarray(ciphertext.length - 16));
    return Buffer.concat([decipher.update(ciphertext.subarray(12, ciphertext.length - 16)), decipher.final()]).toString('utf8');
  } finally {
    key.fill(0);
    dk.Plaintext!.fill(0);
  }
}

// The self-test (ADR 0006 §9a, S-157): a data key wrapped once under the message key with the canary context, which the
// key policy allows and the MsgDecrypts alarm leaves out. Opening it proves unlock's role, the key policy and KMS.
const CANARY = { pw_purpose: PURPOSE, pw_msg: 'canary' };

/** The canary blob, base64; made by the singpass-canary command as worker-jobs (the role allowed GenerateDataKey). */
export async function makeCanary(kms: SingpassKms): Promise<string> {
  const dk = await kms.client.send(new GenerateDataKeyCommand({ KeyId: kms.msgKey, KeySpec: 'AES_256', EncryptionContext: CANARY }));
  dk.Plaintext!.fill(0);
  return Buffer.from(dk.CiphertextBlob!).toString('base64');
}

/** Decrypts the canary as unlock; throws if KMS, the key policy or the role would stop a citizen's open. */
export async function selfTest(kms: SingpassKms, blob: string): Promise<void> {
  const out = await kms.client.send(new DecryptCommand({ KeyId: kms.msgKey, CiphertextBlob: Buffer.from(blob, 'base64'), EncryptionContext: CANARY }));
  if (out.Plaintext?.length !== 32) throw new Error('canary: unexpected plaintext');
  out.Plaintext.fill(0);
}

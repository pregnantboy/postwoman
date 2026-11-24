import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

// Fake KMS for local dev and CI (S-152, ADR 0006 §9a, D-194), the fake-ses pattern: the slice of the KMS JSON protocol
// the app uses (POST /, X-Amz-Target TrentService.GenerateDataKey, .Decrypt, .GenerateMac), so @aws-sdk/client-kms runs
// unchanged against KMS_ENDPOINT. Fidelity rules (infra-expert, §9a): key ids are ARNs; the key policy's conditions and
// §5's role table are enforced; responses carry the key ARN and base64 fields; blobs are opaque (our format, not KMS's);
// KMS's limits; admin error hooks; every call's encryption context is recorded so tests can prove no link id reaches it.
//
// The caller's role is the SigV4 access key id (`api`, `worker-jobs`, `unlock`): the fake checks no signature.

export const FAKE_KMS_ACCOUNT = '000000000000';
export const FAKE_KMS_REGION = 'ap-southeast-1';
const arn = (resource: string) => `arn:aws:kms:${FAKE_KMS_REGION}:${FAKE_KMS_ACCOUNT}:${resource}`;

type Usage = 'message' | 'mac';
interface Key {
  id: string;
  alias: string;
  usage: Usage;
  secret: Buffer;
}

/** The local keys (§9a): the message key, the NRIC MAC key and a second MAC key for rotation tests. */
const KEYS: { id: string; alias: string; usage: Usage }[] = [
  { id: '1b7c8f00-0000-4000-8000-000000000001', alias: 'pw-local-msg', usage: 'message' },
  { id: '1b7c8f00-0000-4000-8000-000000000002', alias: 'pw-local-nric-mac', usage: 'mac' },
  { id: '1b7c8f00-0000-4000-8000-000000000003', alias: 'pw-local-nric-mac-2', usage: 'mac' },
];

/** Full ARNs for app config: KMS_MSG_KEY and the MAC keys by number (§4 rotation). */
export const FAKE_KMS_KEYS = {
  message: { key: arn(`key/${KEYS[0]!.id}`), alias: arn(`alias/${KEYS[0]!.alias}`) },
  mac: [
    { key: arn(`key/${KEYS[1]!.id}`), alias: arn(`alias/${KEYS[1]!.alias}`) },
    { key: arn(`key/${KEYS[2]!.id}`), alias: arn(`alias/${KEYS[2]!.alias}`) },
  ],
} as const;

type Op = 'GenerateDataKey' | 'Decrypt' | 'GenerateMac';
/** ADR 0006 §5: who may call what on which key. Everyone else, `api` included, is denied. */
const ALLOWED: Record<Usage, Partial<Record<Op, string[]>>> = {
  message: { GenerateDataKey: ['worker-jobs'], Decrypt: ['unlock'] },
  mac: { GenerateMac: ['worker-jobs', 'unlock'] },
};
const PURPOSE = 'singpass-message';
const MAC_MESSAGE_MAX = 4096;

export interface FakeKmsCall {
  op: string;
  role: string;
  /** The resolved key ARN, or what was asked for when it didn't resolve. */
  keyId?: string;
  context?: Record<string, string>;
  /** The error answered, if any. */
  error?: string;
}

class KmsError extends Error {
  constructor(
    readonly type: string,
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const canonical = (ctx: Record<string, string>) => JSON.stringify(Object.keys(ctx).sort().map((k) => [k, ctx[k]]));
const b64 = (s: unknown, field: string) => {
  if (typeof s !== 'string') throw new KmsError('ValidationException', `${field} is required`);
  return Buffer.from(s, 'base64');
};

export function createFakeKms({ secret = 'local-only-fake-kms-secret' }: { secret?: string } = {}) {
  const keys: Key[] = KEYS.map((k) => ({ ...k, secret: createHash('sha256').update(`${secret}:${k.id}`).digest() }));
  const calls: FakeKmsCall[] = [];
  const disabled = new Set<string>();
  let throttle = 0;
  let failNext: { count: number; type: string } = { count: 0, type: '' };

  /** Only ARNs resolve (§9a): a bare alias or key id resolves in the caller's account and fails cross-account in prod. */
  function resolve(keyId: unknown): Key {
    const m = typeof keyId === 'string' ? /^arn:aws:kms:([^:]+):(\d{12}):(key|alias)\/(.+)$/.exec(keyId) : null;
    const key = m && m[1] === FAKE_KMS_REGION && m[2] === FAKE_KMS_ACCOUNT ? keys.find((k) => (m[3] === 'key' ? k.id : k.alias) === m[4]) : undefined;
    if (!key) throw new KmsError('NotFoundException', `Invalid keyId ${String(keyId)}`);
    return key;
  }

  function check(op: Op, role: string, key: Key) {
    const roles = ALLOWED[key.usage][op];
    if (!roles) throw new KmsError('InvalidKeyUsageException', `${op} is not valid for this key`);
    if (!roles.includes(role)) throw new KmsError('AccessDeniedException', `User: ${role} is not authorized to perform: kms:${op} on this resource`);
    if (disabled.has(key.id)) throw new KmsError('DisabledException', `${arn(`key/${key.id}`)} is disabled.`);
  }

  /** The message key's policy conditions (§9a): pw_purpose and exactly the two context keys. */
  function contextOf(body: Record<string, unknown>, role: string, op: Op): Record<string, string> {
    const ctx = (body.EncryptionContext ?? {}) as Record<string, unknown>;
    const ok =
      Object.values(ctx).every((v) => typeof v === 'string') &&
      Object.keys(ctx).sort().join(',') === 'pw_msg,pw_purpose' &&
      ctx.pw_purpose === PURPOSE &&
      ctx.pw_msg !== '';
    if (!ok) throw new KmsError('AccessDeniedException', `User: ${role} is not authorized to perform: kms:${op} with this encryption context`);
    return ctx as Record<string, string>;
  }

  function handle(op: string, role: string, body: Record<string, unknown>, call: FakeKmsCall): Record<string, unknown> {
    if (op === 'GenerateDataKey') {
      const key = resolve(body.KeyId);
      call.keyId = arn(`key/${key.id}`);
      call.context = body.EncryptionContext as Record<string, string> | undefined;
      check(op, role, key);
      const context = contextOf(body, role, op);
      if (body.KeySpec !== 'AES_256' && body.NumberOfBytes !== 32) throw new KmsError('ValidationException', 'KeySpec must be AES_256');
      const plaintext = randomBytes(32);
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key.secret, iv).setAAD(Buffer.from(canonical(context)));
      const blob = Buffer.concat([Buffer.from(key.id), iv, cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
      return { KeyId: call.keyId, Plaintext: plaintext.toString('base64'), CiphertextBlob: blob.toString('base64') };
    }
    if (op === 'Decrypt') {
      const blob = b64(body.CiphertextBlob, 'CiphertextBlob');
      const blobKey = keys.find((k) => blob.subarray(0, 36).toString() === k.id);
      const key = body.KeyId === undefined ? blobKey : resolve(body.KeyId);
      call.keyId = key && arn(`key/${key.id}`);
      call.context = body.EncryptionContext as Record<string, string> | undefined;
      if (!key) throw new KmsError('InvalidCiphertextException', 'The ciphertext is invalid');
      check(op, role, key);
      const context = contextOf(body, role, op);
      if (blobKey !== key) throw new KmsError('IncorrectKeyException', 'The key ID in the request does not identify the key used to encrypt the ciphertext');
      try {
        const decipher = createDecipheriv('aes-256-gcm', key.secret, blob.subarray(36, 48)).setAAD(Buffer.from(canonical(context)));
        decipher.setAuthTag(blob.subarray(blob.length - 16));
        const plaintext = Buffer.concat([decipher.update(blob.subarray(48, blob.length - 16)), decipher.final()]);
        return { KeyId: call.keyId, Plaintext: plaintext.toString('base64'), EncryptionAlgorithm: 'SYMMETRIC_DEFAULT' };
      } catch {
        throw new KmsError('InvalidCiphertextException', 'The ciphertext is invalid');
      }
    }
    if (op === 'GenerateMac') {
      const key = resolve(body.KeyId);
      call.keyId = arn(`key/${key.id}`);
      check(op, role, key);
      // The key policy allows HMAC_SHA_256 only (§9a).
      if (body.MacAlgorithm !== 'HMAC_SHA_256') throw new KmsError('AccessDeniedException', `User: ${role} is not authorized to use MacAlgorithm ${String(body.MacAlgorithm)}`);
      const message = b64(body.Message, 'Message');
      if (message.length < 1 || message.length > MAC_MESSAGE_MAX) throw new KmsError('ValidationException', `Message must be 1 to ${MAC_MESSAGE_MAX} bytes`);
      return { KeyId: call.keyId, MacAlgorithm: 'HMAC_SHA_256', Mac: createHmac('sha256', key.secret).update(message).digest('base64') };
    }
    throw new KmsError('UnsupportedOperationException', `${op} is not supported by the fake KMS`);
  }

  async function readBody(req: IncomingMessage): Promise<string> {
    let body = '';
    for await (const chunk of req) body += chunk;
    return body;
  }

  const json = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/x-amz-json-1.1' });
    res.end(JSON.stringify(body));
  };

  const server: Server = createServer((req, res) => {
    void (async () => {
      const raw = await readBody(req);
      // Admin hooks (as fake-ses's /hooks): error injection and the call log.
      if (req.url?.startsWith('/hooks/') || req.url === '/calls') {
        const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
        if (req.url === '/calls' && req.method === 'GET') return json(res, 200, calls);
        if (req.url === '/calls' && req.method === 'DELETE') return void ((calls.length = 0), json(res, 200, {}));
        if (req.url === '/hooks/throttle') return void ((throttle = Number(body.count ?? 1)), json(res, 200, {}));
        if (req.url === '/hooks/fail') return void ((failNext = { count: Number(body.count ?? 1), type: String(body.type ?? 'KMSInternalException') }), json(res, 200, {}));
        if (req.url === '/hooks/disable') {
          const key = resolve(body.keyId);
          if (body.disabled === false) disabled.delete(key.id);
          else disabled.add(key.id);
          return json(res, 200, {});
        }
        if (req.url === '/hooks/reset') return void ((throttle = 0), (failNext = { count: 0, type: '' }), disabled.clear(), (calls.length = 0), json(res, 200, {}));
        return json(res, 404, {});
      }
      const op = String(req.headers['x-amz-target'] ?? '').replace(/^TrentService\./, '');
      const role = /Credential=([^/]+)\//.exec(String(req.headers.authorization ?? ''))?.[1] ?? 'anonymous';
      const call: FakeKmsCall = { op, role };
      calls.push(call);
      try {
        if (throttle > 0) {
          throttle--;
          throw new KmsError('ThrottlingException', 'Rate exceeded');
        }
        if (failNext.count > 0) {
          failNext.count--;
          throw new KmsError(failNext.type, 'Injected failure', 500);
        }
        json(res, 200, handle(op, role, raw ? (JSON.parse(raw) as Record<string, unknown>) : {}, call));
      } catch (err) {
        const e = err instanceof KmsError ? err : new KmsError('KMSInternalException', 'Internal error', 500);
        call.error = e.type;
        json(res, e.status, { __type: e.type, message: e.message });
      }
    })().catch(() => json(res, 500, { __type: 'KMSInternalException', message: 'Internal error' }));
  });

  return { server, calls };
}

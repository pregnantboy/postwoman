import { z } from 'zod';
import { parseAllowlist, validAllowlist } from './allowlist.js';
import { parseTokenKeys } from './suppression/token.js';

// No query string at all (D-053): node-postgres lets URL params override app config, so
// `?sslmode=no-verify` would turn off certificate checks and `?options=` would beat DB_OPTIONS.
const LOCAL_TOKEN_KEYS = '1:bG9jYWwtb25seS11bnN1YnNjcmliZS10b2tlbi1rZXk=';
// The fake KMS's account and region (packages/testkit/src/fake-kms.ts): local-only, refused in production.
const LOCAL_KMS = 'arn:aws:kms:ap-southeast-1:000000000000';
// The citizen session and binding cookies' key locally (ADR 0006 §6): 32 bytes, base64. Refused in production.
const LOCAL_CITIZEN_SESSION_KEY = Buffer.from('local-only-citizen-session-key!!').toString('base64');
const validTokenKeys = (v: string) => {
  try {
    return !!parseTokenKeys(v);
  } catch {
    return false;
  }
};

const dbUrl = z.url({ protocol: /^postgres(ql)?$/ }).refine((u) => !u.includes('?'));

// The one config schema for every app (FE-5 rule 4). Legacy had two diverging schemas:
// legacy/backend/src/core/config.ts and legacy/worker/src/core/config.ts.
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  // Aurora writer (cluster endpoint) and reader endpoint URLs, password included (D-046, D-051;
  // infra.md §5). Locally both point at the one server. `migrate` needs only the writer.
  DATABASE_URL: dbUrl,
  DATABASE_READ_URL: dbUrl.optional(),
  // libpq startup options per service, e.g. `-c statement_timeout=30s` (infra.md §3).
  DB_OPTIONS: z.string().optional(),
  DB_POOL_MAX: z.coerce.number().int().min(1).default(10),
  DB_READ_POOL_MAX: z.coerce.number().int().min(1).default(5),
  // RDS CA bundle path; the image ships /app/packages/core/certs/rds-ap-southeast-1-bundle.pem
  // (the ap-southeast-1 G1 roots). Set: TLS verify-full on every pool. Unset: plain TCP, local only (D-053).
  DB_SSL_ROOT_CERT: z.string().optional(),
  // rediss://user:pass@host:6379 in AWS (TLS + RBAC user, infra.md §4.3).
  REDIS_URL: z.url({ protocol: /^rediss?$/ }).default('redis://localhost:6379'),
  // Proxy hops in front of the api: 1 behind the ALB, 0 locally. Sets req.ip for per-IP limits (S-010).
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  // The one Postwoman sender address, bare: the display name is set per email (D-052, D-066). Production
  // sends only from info@mail.postman.gov.sg, legacy's verified identity (D-099); the default is local only.
  MAIL_FROM: z.string().default('donotreply@postwoman.localhost'),
  // Sends per second for every non-campaign email (OTP, test sends, later transactional): the
  // rl:ses:other bucket, the 90/s left after campaigns at a 500/s SES quota (arch §6.2, D-028).
  SES_OTHER_RATE_PER_S: z.coerce.number().int().min(1).default(90),
  // Transactional API recipients per second, a sub-bucket (rl:ses:tx) inside rl:ses:other, so OTP, test sends and
  // digests keep the rest (SA-61 §4.7, D-155 (4); IE-56 sizes it). At least 50: one send may carry 50 recipients.
  SES_TX_RATE_PER_S: z.coerce.number().int().min(50).default(60),
  // Rows per `send` job (C, arch §6.2; infra.md §9.1). Materialise and the limiter read the same value,
  // so change it only with no run in flight. A divisor of materialise's 10,000-row batch (IE-25).
  SEND_CHUNK_SIZE: z.coerce.number().int().min(1).max(1000).refine((n) => 10_000 % n === 0, 'must divide 10000').default(50),
  // The SES account's max send rate (infra.md §9.1). Campaigns get 0.8 × 0.9 of it (D-028, D-103).
  SES_MAX_SEND_RATE: z.coerce.number().int().min(1).default(500),
  // worker-send: chunk jobs at once per task (12, D-104), and SES calls in flight per job (infra.md §9.1).
  SEND_JOB_CONCURRENCY: z.coerce.number().int().min(1).default(12),
  SEND_INFLIGHT_PER_JOB: z.coerce.number().int().min(1).default(10),
  // Restore guard (SA-60 L18b, IE-54): worker-jobs starts no scheduled campaign and the reconciler re-adds no
  // send chunks, so a point-in-time restore can't re-email citizens. On first in the restore runbook.
  SEND_STARTS_PAUSED: z.stringbool().default(false),
  // Sent as ConfigurationSetName on campaign mail, so SES publishes its events (infra.md §6).
  SES_CONFIGURATION_SET_TRACKING: z.string().min(1).default('pw-local-tracking'),
  // OTP and test mail (api): their bounces and complaints reach the ingest and blacklist too (D-101 (3), IE-25).
  SES_CONFIGURATION_SET_NO_TRACKING: z.string().min(1).default('pw-local-no-tracking'),
  // Transactional API mail (api): the same two sets plus Send events, so `SENT` keeps legacy's meaning (D-155 (4) Q-A2, infra.md §6).
  SES_CONFIGURATION_SET_TX_TRACKING: z.string().min(1).default('pw-local-tx-tracking'),
  SES_CONFIGURATION_SET_TX_NO_TRACKING: z.string().min(1).default('pw-local-tx-no-tracking'),
  // The SES events queue the ingest reads (worker-jobs, infra.md §6.2). Unset locally = no ingest; production
  // worker-jobs refuses to start without it (PRODUCTION below), or bounces would never blacklist.
  SES_EVENTS_QUEUE_URL: z.url({ protocol: /^https?$/ }).optional(),
  // Who mail may go to outside production (arch §8.2, D-101): addresses and *@domain, or * for everyone.
  // Parsed here; null is everyone. Unset locally (the mail sink takes everything).
  RECIPIENT_ALLOWLIST: z.string().refine(validAllowlist, 'addresses, *@domain or *').optional().transform(parseAllowlist),
  // Postwoman's public origin, no trailing slash: email images (the crest under /email/) and the test
  // unsubscribe link point here (P-11, D-087). S-070 uses it for real unsubscribe links.
  APP_ORIGIN: z.url({ protocol: /^https?$/ }).transform((u) => u.replace(/\/+$/, '')).default('http://localhost:3000'),
  // The one "Contact us" target: error copy, and the footer of the landing page (D-236) and the citizen pages (D-058; Q-029 open).
  // Rendered as hrefs, so https (or mailto) only: no javascript: and the like (SA).
  CONTACT_URL: z.url({ protocol: /^(https|mailto)$/ }).default('mailto:support@postwoman.localhost'),
  // Footer legal pages (D-077): legacy's until Postwoman has its own (legacy/frontend/src/locales/en/messages.po:259-268).
  TERMS_URL: z.url({ protocol: /^https$/ }).default('https://go.gov.sg/postman-legal-tnc'),
  PRIVACY_URL: z.url({ protocol: /^https$/ }).default('https://go.gov.sg/postman-privacy'),
  // The officer guide (S-101, S-103): the nav's Guide link and the S-081 expiry emails' key rotation link. Legacy's guide
  // until the docs site exists (legacy/frontend/src/locales/en/messages.po:255-256). No trailing slash; callers add paths.
  GUIDE_URL: z.url({ protocol: /^https$/ }).transform((u) => u.replace(/\/+$/, '')).default('https://postman-v1.guides.gov.sg'),
  // "Tell us how this went" after a send (F-93, D-100 (4)): a prefix the page appends the officer's address to.
  // Legacy's FormSG form and its email field (legacy/frontend/src/components/dashboard/create/util.ts:47-49).
  FEEDBACK_URL: z.url({ protocol: /^https$/ }).default('https://form.gov.sg/6465cefc1e7d8b0012576d6a?6357af36c23cd700125f9d7c='),
  // S3 (S-040, infra.md §1.1, D-082). Every S3 setting comes through here. The endpoints are local
  // only: the server-side one (compose: http://s3:8333) and the host presigned URLs are signed for,
  // the one the browser reaches (http://localhost:$S3_HOST_PORT). AWS leaves both unset.
  S3_BUCKET_UPLOADS: z.string().default('uploads'),
  S3_ENDPOINT: z.url({ protocol: /^https?$/ }).optional(), // also turns on path-style (SeaweedFS)
  S3_PRESIGN_ENDPOINT: z.url({ protocol: /^https?$/ }).optional(),
  // The demo's Tigris key (S-166): explicit S3 credentials, because Vercel's container Function doesn't hand the app
  // AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY. Unset, the SDK's default chain (the task role in AWS); production
  // refuses them without DEMO_MODE (PRODUCTION below).
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  // Uploaded images and attachments (S-036, S-138; SA-67, infra.md §1.5): images/<uuid>.<ext> and files/<uuid>.
  S3_BUCKET_ATTACHMENTS: z.string().default('attachments'),
  // Where uploaded images are public, no trailing slash (SA-67 §6.1): CloudFront's origin in AWS (D-163); locally
  // SeaweedFS with the bucket in the path. The S-033 rule, img-src and the editor all read it.
  FILES_PUBLIC_ORIGIN: z.url({ protocol: /^https?$/ }).transform((u) => u.replace(/\/+$/, '')).default('http://localhost:8333/attachments'),
  // GuardDuty scan results on SQS (worker-jobs, infra.md §1.5 item 4). Unset locally = no scan consumer; production
  // worker-jobs refuses to start without it (PRODUCTION below), or no upload would ever become usable.
  SCAN_RESULTS_QUEUE_URL: z.url({ protocol: /^https?$/ }).optional(),
  // `fake`: worker-jobs tags new objects and sends GuardDuty-shaped results itself (local and tests; production refuses).
  SCANNER: z.enum(['guardduty', 'fake']).default('guardduty'),
  // The fake SES locally (compose: http://ses:8005); AWS leaves it unset (D-082).
  SES_ENDPOINT: z.url({ protocol: /^https?$/ }).optional(),
  // Singpass-verified email (E14) on or off (S-158, D-211). Off, the default: officers can't choose it, its routes aren't
  // served, worker-jobs builds no KMS client and needs no key ARNs, and unlock refuses to start. Existing data is untouched.
  SINGPASS_VERIFIED_EMAIL: z.stringbool().default(false),
  // The Vercel demo for testers (D-212, D-226, S-160, S-166; SA-72 §5.1): mail goes to the demo outbox, never SES. Off by default, and
  // it can't reach AWS: refused on ECS, without Vercel's VERCEL_REGION, or with Singpass-verified email on (DEMO_GUARDS),
  // and production's sender rule is the opposite of the demo's, so no config passes both.
  DEMO_MODE: z.stringbool().default(false),
  // The demo's nightly reset truncates as migrator_user, which owns the tables (S-164, D-218 (3)): server_user can't and
  // mustn't get more grants. Read only under DEMO_MODE; a production worker refuses it, so none carries that login.
  MIGRATOR_DATABASE_URL: dbUrl.optional(),
  // The fake KMS locally (compose: http://kms:8007; ADR 0006 §9a, S-152); AWS leaves it unset.
  KMS_ENDPOINT: z.url({ protocol: /^https?$/ }).optional(),
  // Singpass-verified messages (ADR 0006 §4, §5): full key ARNs, never bare aliases (they fail cross-account). The MAC keys
  // by number, `1=<arn>,2=<arn>`; the highest is the one new imports use (rotation, §4). Defaults: the fake KMS's keys.
  KMS_MSG_KEY_ARN: z.string().regex(/^arn:aws:kms:[a-z0-9-]+:\d{12}:(key|alias)\/.+$/).default(`${LOCAL_KMS}:alias/pw-local-msg`),
  KMS_MAC_KEYS: z
    .string()
    .default(`1=${LOCAL_KMS}:alias/pw-local-nric-mac`)
    .transform((s, ctx) => {
      const keys = new Map<number, string>();
      for (const part of s.split(',').map((p) => p.trim()).filter(Boolean)) {
        const m = /^(\d{1,4})=(arn:aws:kms:[a-z0-9-]+:\d{12}:(?:key|alias)\/.+)$/.exec(part);
        if (!m) return void ctx.addIssue({ code: 'custom', message: 'KMS_MAC_KEYS: n=<key ARN>, comma-separated' }) as never;
        keys.set(Number(m[1]), m[2]!);
      }
      if (!keys.size) return void ctx.addIssue({ code: 'custom', message: 'KMS_MAC_KEYS: at least one key' }) as never;
      return keys;
    }),
  // ElasticMQ locally (compose: http://sqs:9324); AWS leaves it unset (D-082). Replaces AWS_ENDPOINT_URL_SQS.
  SQS_ENDPOINT: z.url({ protocol: /^https?$/ }).optional(),
  // HMAC key for stored OTPs, its own secret, api only (infra.md §5). The default is local only.
  OTP_HMAC_KEY: z.string().min(16).default('local-only-otp-hmac-key'),
  // Singpass Login for the unlock service (ADR 0006 §6, S-146). Locally the fake Singpass (S-142) in compose.
  SINGPASS_ISSUER: z.url({ protocol: /^https?$/ }).default('http://localhost:8006'),
  SINGPASS_CLIENT_ID: z.string().min(1).default('postwoman-local'),
  // The private JWKS registered with Singpass (one `sig`, one `enc` key, Secrets Manager). Unset locally: keys are made at start.
  SINGPASS_CLIENT_JWKS: z.string().optional(),
  // Outside `production` (staging, where Singpass issues it, and local), acr loa:1 (password only) is accepted (ADR §6 step 4).
  SINGPASS_ENV: z.enum(['local', 'staging', 'production']).default('local'),
  // Local only: `<from origin>=<to origin>` for the server's own calls, so a container reaches the fake Singpass the
  // browser knows as localhost (compose: http://localhost:$SINGPASS_HOST_PORT=http://fake-singpass:8006). The issuer stays as named.
  SINGPASS_FETCH_REWRITE: z.string().regex(/^https?:\/\/[^=\s]+=https?:\/\/\S+$/).optional(),
  // AES-256-GCM key for the sealed citizen cookies (§6), base64 of 32 bytes; only the unlock role reads it.
  CITIZEN_SESSION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, 'base64').length === 32, 'base64 of 32 bytes')
    .default(LOCAL_CITIZEN_SESSION_KEY),
  // The self-test's canary (ADR 0006 §9a, S-157): a wrapped data key made once with `pw_msg = "canary"` by the
  // singpass-canary command (worker-jobs), base64. unlock decrypts it at start-up and every 5 minutes. Not secret.
  KMS_CANARY_BLOB: z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/).optional(),
  // Local only: the api also serves unlock's routes (/p, /.well-known/jwks.json), as the ALB sends them to unlock in AWS.
  UNLOCK_IN_API: z.stringbool().default(false),
  // Unsubscribe token keys (S-070, SA-53 §3): `<id>:<base64 32 bytes>`, comma-separated; the highest id mints,
  // every id verifies, so rotating adds an id and keeps the old. api and every worker task. The default is local only.
  UNSUBSCRIBE_TOKEN_KEYS: z.string().refine(validTokenKeys, 'expected <id 1-255>:<base64 32 bytes>, comma-separated').default(LOCAL_TOKEN_KEYS),
  // OTP limits (D-054 (2), D-056 global ceiling, PROPOSED until Q-012).
  OTP_EMAIL_SENDS_PER_HOUR: z.coerce.number().int().min(1).default(5),
  OTP_EMAIL_FAILS_PER_HOUR: z.coerce.number().int().min(1).default(10),
  OTP_IP_SENDS_PER_15_MIN: z.coerce.number().int().min(1).default(100),
  OTP_IP_VERIFIES_PER_15_MIN: z.coerce.number().int().min(1).default(200),
  OTP_GLOBAL_SENDS_PER_10_MIN: z.coerce.number().int().min(1).default(3000),
});

export type Config = z.infer<typeof schema>;
/** Every key the config reads, for the ECS env contract test (SA-73 P1-7). */
export const CONFIG_KEYS = Object.keys(schema.shape) as (keyof Config)[];

const POSTMAN_SENDER = 'info@mail.postman.gov.sg'; // D-099
export const DEMO_SES_ENDPOINT = 'https://ses.demo.invalid'; // D-215 (2)
// The ECS services (infra.md §13). The two worker roles are checked apart: only worker-jobs reaches KMS (D-217).
export type Service = 'api' | 'worker-send' | 'worker-jobs' | 'migrate' | 'unlock';
const WORKER = ['worker-send', 'worker-jobs'] as const;

// TLS can be off only outside AWS (S-007); local-only defaults can't reach production. Each
// service is checked only for what it uses, since one image runs them all (IE-16).
const PRODUCTION: { key: keyof Config; services: readonly Service[]; ok: (c: Config, env: NodeJS.ProcessEnv) => boolean }[] = [
  { key: 'DB_SSL_ROOT_CERT', services: ['api', ...WORKER, 'migrate', 'unlock'], ok: (c) => !!c.DB_SSL_ROOT_CERT },
  // else no statement or transaction timeout (infra §3)
  { key: 'DB_OPTIONS', services: ['api', ...WORKER, 'migrate', 'unlock'], ok: (c) => !!c.DB_OPTIONS },
  { key: 'REDIS_URL', services: ['api', ...WORKER, 'unlock'], ok: (c) => c.REDIS_URL.startsWith('rediss://') },
  // D-099: exactly this address, so no display name, no other local part and no look-alike domain.
  // The demo must never send as Postman (S-160): it requires anything but the real sender.
  { key: 'MAIL_FROM', services: ['api', ...WORKER], ok: (c) => (c.DEMO_MODE ? c.MAIL_FROM !== POSTMAN_SENDER : c.MAIL_FROM === POSTMAN_SENDER) },
  // Required in every AWS environment; production sets `*` only once S-070 has landed (D-101 (1)).
  { key: 'RECIPIENT_ALLOWLIST', services: ['api', ...WORKER], ok: (_c, env) => !!env.RECIPIENT_ALLOWLIST?.trim() },
  { key: 'SES_CONFIGURATION_SET_TRACKING', services: [...WORKER], ok: (c) => c.SES_CONFIGURATION_SET_TRACKING !== 'pw-local-tracking' },
  { key: 'SES_CONFIGURATION_SET_NO_TRACKING', services: ['api', ...WORKER], ok: (c) => c.SES_CONFIGURATION_SET_NO_TRACKING !== 'pw-local-no-tracking' },
  { key: 'SES_CONFIGURATION_SET_TX_TRACKING', services: ['api'], ok: (c) => c.SES_CONFIGURATION_SET_TX_TRACKING !== 'pw-local-tx-tracking' },
  { key: 'SES_CONFIGURATION_SET_TX_NO_TRACKING', services: ['api'], ok: (c) => c.SES_CONFIGURATION_SET_TX_NO_TRACKING !== 'pw-local-tx-no-tracking' },
  // Citizens follow these links, so production must name its own https origin. worker-send puts it in every email (IE-25).
  { key: 'APP_ORIGIN', services: ['api', ...WORKER, 'unlock'], ok: (c, env) => !!env.APP_ORIGIN && c.APP_ORIGIN.startsWith('https://') },
  { key: 'CONTACT_URL', services: ['api', 'unlock'], ok: (c) => !c.CONTACT_URL.includes('postwoman.localhost') },
  // The legacy defaults are real pages, but production must choose them on purpose (D-077).
  { key: 'TERMS_URL', services: ['api', 'unlock'], ok: (_c, env) => !!env.TERMS_URL },
  { key: 'PRIVACY_URL', services: ['api', 'unlock'], ok: (_c, env) => !!env.PRIVACY_URL },
  { key: 'GUIDE_URL', services: ['api', ...WORKER], ok: (_c, env) => !!env.GUIDE_URL },
  // else every officer shares the ALB's IP bucket
  { key: 'TRUST_PROXY_HOPS', services: ['api', 'unlock'], ok: (c) => c.TRUST_PROXY_HOPS >= 1 },
  { key: 'OTP_HMAC_KEY', services: ['api'], ok: (c) => c.OTP_HMAC_KEY !== 'local-only-otp-hmac-key' },
  { key: 'UNSUBSCRIBE_TOKEN_KEYS', services: ['api', ...WORKER], ok: (c) => !c.UNSUBSCRIBE_TOKEN_KEYS.includes(LOCAL_TOKEN_KEYS) },
  // Local S3 stand-in settings (infra.md §1.1).
  // The demo's storage is S3-compatible but not S3 (Tigris, S-160).
  { key: 'S3_ENDPOINT', services: ['api', ...WORKER], ok: (c) => c.DEMO_MODE || !c.S3_ENDPOINT },
  { key: 'S3_PRESIGN_ENDPOINT', services: ['api'], ok: (c) => c.DEMO_MODE || !c.S3_PRESIGN_ENDPOINT },
  // Production uses task roles; the demo sets both keys or neither, so a half pair can't fall back to the default chain.
  { key: 'S3_ACCESS_KEY_ID', services: ['api', ...WORKER], ok: (c) => (c.DEMO_MODE ? !c.S3_ACCESS_KEY_ID === !c.S3_SECRET_ACCESS_KEY : !c.S3_ACCESS_KEY_ID) },
  { key: 'S3_SECRET_ACCESS_KEY', services: ['api', ...WORKER], ok: (c) => (c.DEMO_MODE ? !c.S3_ACCESS_KEY_ID === !c.S3_SECRET_ACCESS_KEY : !c.S3_SECRET_ACCESS_KEY) },
  // The demo's must name a host that never resolves, so even a real SES client would reach nothing (D-215 (2)).
  { key: 'SES_ENDPOINT', services: ['api', ...WORKER], ok: (c) => (c.DEMO_MODE ? c.SES_ENDPOINT === DEMO_SES_ENDPOINT : !c.SES_ENDPOINT) },
  { key: 'SQS_ENDPOINT', services: [...WORKER], ok: (c) => !c.SQS_ENDPOINT },
  // The fake KMS and its keys are local only, for every service that reaches KMS (ADR 0006 §9a). worker-send never does
  // (Singpass imports are jobs work), so it needs no key ARNs (SA-73 P0-2, D-217); nor does worker-jobs with E14 off (S-158).
  { key: 'KMS_ENDPOINT', services: ['api', ...WORKER, 'unlock'], ok: (c) => !c.KMS_ENDPOINT },
  { key: 'KMS_MSG_KEY_ARN', services: ['worker-jobs', 'unlock'], ok: (c) => !c.SINGPASS_VERIFIED_EMAIL || !c.KMS_MSG_KEY_ARN.startsWith(LOCAL_KMS) },
  { key: 'KMS_MAC_KEYS', services: ['worker-jobs', 'unlock'], ok: (c) => !c.SINGPASS_VERIFIED_EMAIL || [...c.KMS_MAC_KEYS.values()].every((k) => !k.startsWith(LOCAL_KMS)) },
  // unlock exists only for E14: with the switch off it must not run (S-158; unlock-main.ts refuses everywhere, too).
  { key: 'SINGPASS_VERIFIED_EMAIL', services: ['unlock'], ok: (c) => c.SINGPASS_VERIFIED_EMAIL },
  // Singpass Login (ADR 0006 §6): the real issuer over https, the registered keys, a real session key, no rewrite.
  { key: 'SINGPASS_ISSUER', services: ['unlock'], ok: (c) => c.SINGPASS_ISSUER.startsWith('https://') },
  { key: 'SINGPASS_CLIENT_ID', services: ['unlock'], ok: (c) => c.SINGPASS_CLIENT_ID !== 'postwoman-local' },
  { key: 'SINGPASS_CLIENT_JWKS', services: ['unlock'], ok: (c) => !!c.SINGPASS_CLIENT_JWKS },
  { key: 'SINGPASS_ENV', services: ['unlock'], ok: (c) => c.SINGPASS_ENV !== 'local' },
  { key: 'SINGPASS_FETCH_REWRITE', services: ['unlock', 'api'], ok: (c) => !c.SINGPASS_FETCH_REWRITE },
  { key: 'KMS_CANARY_BLOB', services: ['unlock'], ok: (c) => !!c.KMS_CANARY_BLOB },
  { key: 'CITIZEN_SESSION_KEY', services: ['unlock'], ok: (c) => c.CITIZEN_SESSION_KEY !== LOCAL_CITIZEN_SESSION_KEY },
  { key: 'UNLOCK_IN_API', services: ['api'], ok: (c) => !c.UNLOCK_IN_API },
  { key: 'MIGRATOR_DATABASE_URL', services: [...WORKER], ok: (c) => c.DEMO_MODE || !c.MIGRATOR_DATABASE_URL },
  // The demo has no GuardDuty: the fake scanner tags uploads (S-160).
  { key: 'SCANNER', services: [...WORKER], ok: (c) => c.DEMO_MODE || c.SCANNER !== 'fake' },
  // The SES events ingest and the scan consumer run on worker-jobs (infra.md §6.2, D-163): without them bounces never
  // reach the blacklist and no upload ever becomes usable.
  { key: 'SES_EVENTS_QUEUE_URL', services: ['worker-jobs'], ok: (c) => !!c.SES_EVENTS_QUEUE_URL },
  { key: 'SCAN_RESULTS_QUEUE_URL', services: ['worker-jobs'], ok: (c) => !!c.SCAN_RESULTS_QUEUE_URL },
  // Emails carry these image URLs for years: production names its own https origin, with no path (CloudFront).
  { key: 'FILES_PUBLIC_ORIGIN', services: ['api', ...WORKER, 'unlock'], ok: (c, env) => !!env.FILES_PUBLIC_ORIGIN && c.FILES_PUBLIC_ORIGIN.startsWith('https://') && new URL(c.FILES_PUBLIC_ORIGIN).origin === c.FILES_PUBLIC_ORIGIN },
];

// Where DEMO_MODE may run, in every NODE_ENV (S-160, SA-72 §5.1 guard 4). Each names the variable at fault.
const DEMO_GUARDS: { key: string; ok: (c: Config, env: NodeJS.ProcessEnv) => boolean }[] = [
  // Fargate 1.4.0+ sets it in every task: the demo can't be an ECS task.
  { key: 'ECS_CONTAINER_METADATA_URI_V4', ok: (_c, env) => !env.ECS_CONTAINER_METADATA_URI_V4 },
  // Vercel sets it on every Function and Daemon instance (SA-72 §6 D-0; the setup page's start check confirms). Presence
  // only: the ECS guard above, not this one, keeps the demo off AWS.
  { key: 'VERCEL_REGION', ok: (_c, env) => !!env.VERCEL_REGION },
  // The demo has no KMS and no Singpass (D-214).
  { key: 'SINGPASS_VERIFIED_EMAIL', ok: (c) => !c.SINGPASS_VERIFIED_EMAIL },
];

/** Parse once at startup. Fails fast naming the bad keys; values are never printed. Several services: a process running more than one role. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env, service: Service | readonly Service[] = 'api'): Config {
  const services: readonly Service[] = typeof service === 'string' ? [service] : service;
  const result = schema.safeParse(env);
  const bad = result.success
    ? [
        ...(result.data.DEMO_MODE ? DEMO_GUARDS.filter((g) => !g.ok(result.data, env)).map((g) => g.key) : []),
        ...(result.data.NODE_ENV === 'production' ? PRODUCTION.filter((p) => p.services.some((s) => services.includes(s)) && !p.ok(result.data, env)).map((p) => p.key) : []),
      ]
    : result.error.issues.map((i) => i.path.join('.'));
  if (bad.length) throw new Error(`Invalid config: ${bad.join(', ')}`);
  return result.data!;
}

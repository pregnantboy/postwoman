import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

const DATABASE_URL = 'postgres://server_user:pw@db.example:5432/postwoman';

const KEYS = `2:${Buffer.alloc(32, 7).toString('base64')}`;

describe('loadConfig', () => {
  it('applies defaults', () => {
    expect(loadConfig({ DATABASE_URL })).toMatchObject({ NODE_ENV: 'development', LOG_LEVEL: 'info', PORT: 3000, DB_POOL_MAX: 10, DB_READ_POOL_MAX: 5 });
  });

  it('names the bad key without printing its value', () => {
    expect(() => loadConfig({ DATABASE_URL, PORT: 'secret-ish-value' })).toThrow(/^Invalid config: PORT$/);
  });

  it('requires DATABASE_URL', () => {
    expect(() => loadConfig({})).toThrow(/^Invalid config: DATABASE_URL$/);
  });

  // The footer renders these as hrefs: https only, and mailto for Contact us (SA, D-077).
  it.each([
    ['CONTACT_URL', 'javascript:alert(1)'],
    ['CONTACT_URL', 'http://go.gov.sg/contact'],
    ['TERMS_URL', 'javascript:alert(1)'],
    ['TERMS_URL', 'mailto:legal@example.gov.sg'],
    ['PRIVACY_URL', 'javascript:alert(1)'],
    ['PRIVACY_URL', 'data:text/html,hi'],
    ['GUIDE_URL', 'http://postman-v1.guides.gov.sg'],
    ['GUIDE_URL', 'javascript:alert(1)'],
  ])('rejects %s=%s', (key, value) => {
    expect(() => loadConfig({ DATABASE_URL, [key]: value })).toThrow(`Invalid config: ${key}`);
  });

  it('accepts https links and a mailto Contact us', () => {
    const urls = { CONTACT_URL: 'mailto:support@example.gov.sg', TERMS_URL: 'https://go.gov.sg/postman-legal-tnc', PRIVACY_URL: 'https://go.gov.sg/postman-privacy' };
    expect(loadConfig({ DATABASE_URL, ...urls })).toMatchObject(urls);
    expect(loadConfig({ DATABASE_URL, CONTACT_URL: 'https://go.gov.sg/postman-contact-us' }).CONTACT_URL).toBe('https://go.gov.sg/postman-contact-us');
  });

  // D-053: URL params would override the app's TLS and timeout settings.
  it.each(['?sslmode=no-verify', '?sslmode=disable', '?sslrootcert=/tmp/ca.pem', '?options=-c%20statement_timeout%3D0'])(
    'rejects a DB URL with a query string (%s), naming the key only',
    (query) => {
      expect(() => loadConfig({ DATABASE_URL: DATABASE_URL + query })).toThrow(/^Invalid config: DATABASE_URL$/);
      expect(() => loadConfig({ DATABASE_URL, DATABASE_READ_URL: DATABASE_URL + query })).toThrow(
        /^Invalid config: DATABASE_READ_URL$/,
      );
    },
  );

  // One image runs every service with NODE_ENV=production; each is checked for what it uses (IE-16).
  it.each([
    ['api', 'DB_SSL_ROOT_CERT, DB_OPTIONS, REDIS_URL, MAIL_FROM, RECIPIENT_ALLOWLIST, SES_CONFIGURATION_SET_NO_TRACKING, SES_CONFIGURATION_SET_TX_TRACKING, SES_CONFIGURATION_SET_TX_NO_TRACKING, APP_ORIGIN, CONTACT_URL, TERMS_URL, PRIVACY_URL, GUIDE_URL, TRUST_PROXY_HOPS, OTP_HMAC_KEY, UNSUBSCRIBE_TOKEN_KEYS, FILES_PUBLIC_ORIGIN'],
    ['worker-send', 'DB_SSL_ROOT_CERT, DB_OPTIONS, REDIS_URL, MAIL_FROM, RECIPIENT_ALLOWLIST, SES_CONFIGURATION_SET_TRACKING, SES_CONFIGURATION_SET_NO_TRACKING, APP_ORIGIN, GUIDE_URL, UNSUBSCRIBE_TOKEN_KEYS, FILES_PUBLIC_ORIGIN'],
    ['worker-jobs', 'DB_SSL_ROOT_CERT, DB_OPTIONS, REDIS_URL, MAIL_FROM, RECIPIENT_ALLOWLIST, SES_CONFIGURATION_SET_TRACKING, SES_CONFIGURATION_SET_NO_TRACKING, APP_ORIGIN, GUIDE_URL, UNSUBSCRIBE_TOKEN_KEYS, SES_EVENTS_QUEUE_URL, SCAN_RESULTS_QUEUE_URL, FILES_PUBLIC_ORIGIN'],
    ['migrate', 'DB_SSL_ROOT_CERT, DB_OPTIONS'],
    ['unlock', 'DB_SSL_ROOT_CERT, DB_OPTIONS, REDIS_URL, APP_ORIGIN, CONTACT_URL, TERMS_URL, PRIVACY_URL, TRUST_PROXY_HOPS, SINGPASS_VERIFIED_EMAIL, SINGPASS_ISSUER, SINGPASS_CLIENT_ID, SINGPASS_CLIENT_JWKS, SINGPASS_ENV, KMS_CANARY_BLOB, CITIZEN_SESSION_KEY, FILES_PUBLIC_ORIGIN'],
  ] as const)('production %s needs only its own keys: %s', (service, keys) => {
    expect(() => loadConfig({ NODE_ENV: 'production', DATABASE_URL }, service)).toThrow(`Invalid config: ${keys}`);
  });

  it('production unlock refuses the fake KMS, the fake Singpass rewrite and local keys; the api refuses serving unlock (S-146)', () => {
    const unlock = {
      NODE_ENV: 'production', DATABASE_URL, DB_SSL_ROOT_CERT: '/ca.pem', DB_OPTIONS: '-c statement_timeout=30s', REDIS_URL: 'rediss://app:pw@r:6379',
      APP_ORIGIN: 'https://postman.gov.sg', CONTACT_URL: 'https://go.gov.sg/postman-contact-us', TERMS_URL: 'https://go.gov.sg/t', PRIVACY_URL: 'https://go.gov.sg/p', TRUST_PROXY_HOPS: '1',
      KMS_MSG_KEY_ARN: 'arn:aws:kms:ap-southeast-1:444455556666:alias/pw-prod-msg', KMS_MAC_KEYS: '1=arn:aws:kms:ap-southeast-1:444455556666:alias/pw-prod-nric-mac',
      SINGPASS_ISSUER: 'https://id.singpass.gov.sg/fapi', SINGPASS_CLIENT_ID: 'abc', SINGPASS_CLIENT_JWKS: '{"keys":[]}', SINGPASS_ENV: 'production',
      CITIZEN_SESSION_KEY: Buffer.alloc(32, 9).toString('base64'), FILES_PUBLIC_ORIGIN: 'https://files.postman.gov.sg', KMS_CANARY_BLOB: 'AQID',
      SINGPASS_VERIFIED_EMAIL: 'true',
    };
    expect(loadConfig(unlock, 'unlock').SINGPASS_ENV).toBe('production');
    // unlock exists only for Singpass-verified email (S-158).
    expect(() => loadConfig({ ...unlock, SINGPASS_VERIFIED_EMAIL: 'false' }, 'unlock')).toThrow(/^Invalid config: SINGPASS_VERIFIED_EMAIL$/);
    for (const [key, value] of [
      ['KMS_ENDPOINT', 'http://kms:8007'],
      ['KMS_MSG_KEY_ARN', 'arn:aws:kms:ap-southeast-1:000000000000:alias/pw-local-msg'],
      ['KMS_MAC_KEYS', '1=arn:aws:kms:ap-southeast-1:000000000000:alias/pw-local-nric-mac'],
      ['SINGPASS_FETCH_REWRITE', 'http://localhost:8006=http://fake-singpass:8006'],
      ['SINGPASS_ISSUER', 'http://localhost:8006'],
    ] as const) {
      expect(() => loadConfig({ ...unlock, [key]: value }, 'unlock'), key).toThrow(`Invalid config: ${key}`);
    }
    expect(() => loadConfig({ NODE_ENV: 'production', DATABASE_URL, UNLOCK_IN_API: 'true' }, 'api')).toThrow(/UNLOCK_IN_API/);
  });

  it('production worker and migrate boot without the api-only keys', () => {
    const db = { NODE_ENV: 'production', DATABASE_URL, DB_SSL_ROOT_CERT: '/ca.pem', DB_OPTIONS: '-c lock_timeout=10s' };
    expect(loadConfig(db, 'migrate')).toMatchObject({ DB_OPTIONS: '-c lock_timeout=10s' });
    const worker = {
      ...db,
      REDIS_URL: 'rediss://app:pw@r:6379',
      MAIL_FROM: 'info@mail.postman.gov.sg',
      RECIPIENT_ALLOWLIST: '*@simulator.amazonses.com',
      SES_CONFIGURATION_SET_TRACKING: 'pw-staging-tracking',
      SES_CONFIGURATION_SET_NO_TRACKING: 'pw-staging-no-tracking', // the report digest (S-062)
      SES_EVENTS_QUEUE_URL: 'https://sqs.ap-southeast-1.amazonaws.com/111122223333/provider-events',
      APP_ORIGIN: 'https://postwoman.postman.gov.sg',
      GUIDE_URL: 'https://guide.postman.gov.sg', // the S-081 expiry emails
      UNSUBSCRIBE_TOKEN_KEYS: KEYS, // every campaign email's link (S-070)
      SCAN_RESULTS_QUEUE_URL: 'https://sqs.ap-southeast-1.amazonaws.com/111122223333/scan-results', // D-163
      FILES_PUBLIC_ORIGIN: 'https://files.postwoman.postman.gov.sg',
      // Singpass-verified imports (ADR 0006 §5): the key account's ARNs, never the fake KMS's.
      KMS_MSG_KEY_ARN: 'arn:aws:kms:ap-southeast-1:444455556666:alias/pw-staging-msg',
      KMS_MAC_KEYS: '1=arn:aws:kms:ap-southeast-1:444455556666:alias/pw-staging-nric-mac',
    };
    // The fake scanner is local only (infra.md §1.5 item 4).
    expect(() => loadConfig({ ...worker, SCANNER: 'fake' }, 'worker-jobs')).toThrow('Invalid config: SCANNER');
    // ElasticMQ is local only (IE-25).
    expect(() => loadConfig({ ...worker, SQS_ENDPOINT: 'http://sqs:9324' }, 'worker-jobs')).toThrow('Invalid config: SQS_ENDPOINT');
    // worker-send never reaches KMS: it starts without the key ARNs (SA-73 P0-2, D-217). worker-jobs and a local `all`
    // (both roles) need them only with Singpass-verified email on (S-158).
    const noKeys: Record<string, string> = { ...worker };
    delete noKeys.KMS_MSG_KEY_ARN;
    delete noKeys.KMS_MAC_KEYS;
    expect(loadConfig(noKeys, 'worker-send').KMS_MSG_KEY_ARN).toMatch(/:000000000000:/);
    expect(loadConfig(noKeys, 'worker-jobs').SINGPASS_VERIFIED_EMAIL).toBe(false);
    const on = { ...noKeys, SINGPASS_VERIFIED_EMAIL: 'true' };
    expect(loadConfig(on, 'worker-send').SINGPASS_VERIFIED_EMAIL).toBe(true);
    expect(() => loadConfig(on, 'worker-jobs')).toThrow(/^Invalid config: KMS_MSG_KEY_ARN, KMS_MAC_KEYS$/);
    expect(() => loadConfig(on, ['worker-send', 'worker-jobs'])).toThrow(/^Invalid config: KMS_MSG_KEY_ARN, KMS_MAC_KEYS$/);
    expect(loadConfig({ ...worker, SINGPASS_VERIFIED_EMAIL: 'true' }, 'worker-jobs').SINGPASS_VERIFIED_EMAIL).toBe(true);
    expect(loadConfig(worker, ['worker-send', 'worker-jobs'])).toMatchObject({ REDIS_URL: 'rediss://app:pw@r:6379', RECIPIENT_ALLOWLIST: { exact: [], domains: ['simulator.amazonses.com'] } });
  });

  it('production api needs DB TLS, rediss:// and real sender/OTP key values', () => {
    const prod = {
      NODE_ENV: 'production',
      DATABASE_URL,
      DB_SSL_ROOT_CERT: '/ca.pem',
      DB_OPTIONS: '-c statement_timeout=30s',
      REDIS_URL: 'rediss://app:pw@r:6379',
      MAIL_FROM: 'info@mail.postman.gov.sg',
      RECIPIENT_ALLOWLIST: '*',
      SES_CONFIGURATION_SET_NO_TRACKING: 'pw-prod-no-tracking',
      SES_CONFIGURATION_SET_TX_TRACKING: 'pw-prod-tx-tracking',
      SES_CONFIGURATION_SET_TX_NO_TRACKING: 'pw-prod-tx-no-tracking',
      CONTACT_URL: 'https://go.gov.sg/postman-contact-us',
      TERMS_URL: 'https://go.gov.sg/postman-legal-tnc',
      PRIVACY_URL: 'https://go.gov.sg/postman-privacy',
      GUIDE_URL: 'https://guide.postman.gov.sg/',
      TRUST_PROXY_HOPS: '1',
      OTP_HMAC_KEY: 'a-real-secret-from-secrets-manager',
      APP_ORIGIN: 'https://postwoman.postman.gov.sg/',
      UNSUBSCRIBE_TOKEN_KEYS: KEYS,
      FILES_PUBLIC_ORIGIN: 'https://files.postwoman.postman.gov.sg/',
    };
    expect(loadConfig(prod)).toMatchObject({ DB_SSL_ROOT_CERT: '/ca.pem', APP_ORIGIN: 'https://postwoman.postman.gov.sg', GUIDE_URL: 'https://guide.postman.gov.sg', FILES_PUBLIC_ORIGIN: 'https://files.postwoman.postman.gov.sg' });
    // S-138: image URLs in sent email: its own https origin, no path (SA-67 §6.1); locally the bucket path is fine.
    for (const FILES_PUBLIC_ORIGIN of ['http://files.postwoman.postman.gov.sg', 'https://files.postwoman.postman.gov.sg/attachments', undefined]) {
      expect(() => loadConfig({ ...prod, FILES_PUBLIC_ORIGIN }), String(FILES_PUBLIC_ORIGIN)).toThrow('Invalid config: FILES_PUBLIC_ORIGIN');
    }
    expect(loadConfig({ DATABASE_URL })).toMatchObject({ GUIDE_URL: 'https://postman-v1.guides.gov.sg', FILES_PUBLIC_ORIGIN: 'http://localhost:8333/attachments', S3_BUCKET_ATTACHMENTS: 'attachments', SCANNER: 'guardduty' });
    // S-070: the local token key never reaches production, even beside a real one; the format is checked everywhere.
    expect(() => loadConfig({ ...prod, UNSUBSCRIBE_TOKEN_KEYS: undefined })).toThrow('Invalid config: UNSUBSCRIBE_TOKEN_KEYS');
    expect(() => loadConfig({ ...prod, UNSUBSCRIBE_TOKEN_KEYS: `${KEYS},1:bG9jYWwtb25seS11bnN1YnNjcmliZS10b2tlbi1rZXk=` })).toThrow('Invalid config: UNSUBSCRIBE_TOKEN_KEYS');
    expect(() => loadConfig({ DATABASE_URL, UNSUBSCRIBE_TOKEN_KEYS: '2:short' })).toThrow('Invalid config: UNSUBSCRIBE_TOKEN_KEYS');
    // Citizens follow APP_ORIGIN links: production names its own https origin (P-11).
    expect(() => loadConfig({ ...prod, APP_ORIGIN: 'http://postwoman.postman.gov.sg' })).toThrow('Invalid config: APP_ORIGIN');
    expect(() => loadConfig({ ...prod, APP_ORIGIN: undefined })).toThrow('Invalid config: APP_ORIGIN');
    // The local S3 stand-in settings can't reach production (infra.md §1.1).
    const local = { S3_ENDPOINT: 'http://s3:8333', S3_PRESIGN_ENDPOINT: 'http://localhost:8333' };
    expect(() => loadConfig({ ...prod, ...local })).toThrow('Invalid config: S3_ENDPOINT, S3_PRESIGN_ENDPOINT');
    // D-099: exactly info@mail.postman.gov.sg, bare.
    expect(loadConfig(prod)).toMatchObject({ MAIL_FROM: 'info@mail.postman.gov.sg' });
    for (const MAIL_FROM of [
      'Postman <info@mail.postman.gov.sg>',
      'Info@Mail.Postman.Gov.SG',
      'donotreply@mail.postman.gov.sg',
      'info@mail.postman.gov.sg.evil.com',
      'info@postman.gov.sg',
      'donotreply@postman.gov.sg',
      'donotreply@postman.gov.sg.evil.com',
      'donotreply@postmangov.sg',
      'donotreply@postman.gov.sg ',
      'a..b@postman.gov.sg',
      'donotreply@example.gov.sg',
    ]) {
      expect(() => loadConfig({ ...prod, MAIL_FROM }), MAIL_FROM).toThrow('Invalid config: MAIL_FROM');
    }
    // Nor the fake SES (D-082).
    expect(() => loadConfig({ ...prod, SES_ENDPOINT: 'http://ses:8005' })).toThrow('Invalid config: SES_ENDPOINT');
    // Nor the fake KMS (ADR 0006 §9a).
    expect(() => loadConfig({ ...prod, KMS_ENDPOINT: 'http://kms:8007' })).toThrow('Invalid config: KMS_ENDPOINT');
  });

  // D-101 (1): required in every AWS environment, `*` is everyone (null), unset locally is everyone.
  it('RECIPIENT_ALLOWLIST: parsed; * and unset are everyone; bad entries fail', () => {
    expect(loadConfig({ DATABASE_URL }).RECIPIENT_ALLOWLIST).toBeNull();
    expect(loadConfig({ DATABASE_URL, RECIPIENT_ALLOWLIST: '*' }).RECIPIENT_ALLOWLIST).toBeNull();
    expect(loadConfig({ DATABASE_URL, RECIPIENT_ALLOWLIST: 'A@moh.gov.sg, *@open.gov.sg' }).RECIPIENT_ALLOWLIST).toEqual({ exact: ['a@moh.gov.sg'], domains: ['open.gov.sg'] });
    expect(() => loadConfig({ DATABASE_URL, RECIPIENT_ALLOWLIST: 'moh.gov.sg' })).toThrow('Invalid config: RECIPIENT_ALLOWLIST');
  });

  it('send defaults: 12 chunk jobs per task (D-104), 10 in flight per job, rate 500 (infra.md §9.1)', () => {
    expect(loadConfig({ DATABASE_URL })).toMatchObject({ SEND_JOB_CONCURRENCY: 12, SEND_INFLIGHT_PER_JOB: 10, SES_MAX_SEND_RATE: 500 });
  });

  it('SEND_CHUNK_SIZE divides materialise\'s 10,000-row batch (IE-25)', () => {
    expect(loadConfig({ DATABASE_URL }).SEND_CHUNK_SIZE).toBe(50);
    expect(loadConfig({ DATABASE_URL, SEND_CHUNK_SIZE: '100' }).SEND_CHUNK_SIZE).toBe(100);
    expect(() => loadConfig({ DATABASE_URL, SEND_CHUNK_SIZE: '30' })).toThrow('Invalid config: SEND_CHUNK_SIZE');
  });
});

// The Railway demo (S-160, S-165, SA-72 §5.1, D-222): seven production rules flip or relax under DEMO_MODE, and three
// guards keep DEMO_MODE off AWS in every NODE_ENV.
describe('DEMO_MODE (S-160)', () => {
  const demo = {
    NODE_ENV: 'production',
    DEMO_MODE: 'true',
    RAILWAY_REPLICA_REGION: 'asia-southeast1-eqsg3a',
    DATABASE_URL,
    DB_SSL_ROOT_CERT: '/app/packages/core/certs/neon-root.pem',
    DB_OPTIONS: '-c statement_timeout=30s',
    REDIS_URL: 'rediss://default:pw@demo.upstash.io:6379',
    MAIL_FROM: 'donotreply@postwoman-demo.invalid',
    RECIPIENT_ALLOWLIST: '*@example.gov.sg,*@simulator.amazonses.com',
    SES_ENDPOINT: 'https://ses.demo.invalid',
    SES_CONFIGURATION_SET_TRACKING: 'pw-demo-tracking',
    SES_CONFIGURATION_SET_NO_TRACKING: 'pw-demo-no-tracking',
    SES_CONFIGURATION_SET_TX_TRACKING: 'pw-demo-tx-tracking',
    SES_CONFIGURATION_SET_TX_NO_TRACKING: 'pw-demo-tx-no-tracking',
    SES_EVENTS_QUEUE_URL: 'https://demo.invalid/ses-events',
    SCAN_RESULTS_QUEUE_URL: 'https://demo.invalid/scan-results',
    APP_ORIGIN: 'https://postwoman-demo.up.railway.app',
    CONTACT_URL: 'https://go.gov.sg/postman-contact-us',
    TERMS_URL: 'https://go.gov.sg/postman-legal-tnc',
    PRIVACY_URL: 'https://go.gov.sg/postman-privacy',
    GUIDE_URL: 'https://postman-v1.guides.gov.sg',
    TRUST_PROXY_HOPS: '1',
    OTP_HMAC_KEY: 'demo-only-otp-hmac-key-0123456789',
    UNSUBSCRIBE_TOKEN_KEYS: KEYS,
    S3_ENDPOINT: 'https://t3.storage.dev',
    S3_PRESIGN_ENDPOINT: 'https://t3.storage.dev',
    FILES_PUBLIC_ORIGIN: 'https://pw-demo-attachments.t3.storage.dev',
    SCANNER: 'fake',
  };
  const services = ['api', 'worker-send', 'worker-jobs'] as const;

  it('the demo env from SA-72 §7 starts every demo service, with no KMS or Singpass settings', () => {
    for (const s of services) expect(loadConfig(demo, s).DEMO_MODE, s).toBe(true);
    expect(loadConfig(demo, ['worker-send', 'worker-jobs']).SCANNER).toBe('fake');
    expect(loadConfig({ ...demo, DATABASE_URL }, 'migrate').DEMO_MODE).toBe(true);
  });

  it('with DEMO_MODE off, the same env fails each relaxed rule: they stay strict in production', () => {
    const off = { ...demo, DEMO_MODE: 'false' };
    expect(() => loadConfig(off, 'api')).toThrow(/^Invalid config: MAIL_FROM, S3_ENDPOINT, S3_PRESIGN_ENDPOINT, SES_ENDPOINT$/);
    expect(() => loadConfig(off, 'worker-jobs')).toThrow(/^Invalid config: MAIL_FROM, S3_ENDPOINT, SES_ENDPOINT, SCANNER$/);
    const unset: Record<string, string> = { ...demo };
    delete unset.DEMO_MODE;
    expect(() => loadConfig(unset, 'worker-send')).toThrow(/^Invalid config: MAIL_FROM, S3_ENDPOINT, SES_ENDPOINT, SCANNER$/);
  });

  it('under DEMO_MODE the sender must not be Postman, and SES_ENDPOINT must be the never-resolving demo host', () => {
    expect(() => loadConfig({ ...demo, MAIL_FROM: 'info@mail.postman.gov.sg' }, 'api')).toThrow(/^Invalid config: MAIL_FROM$/);
    for (const SES_ENDPOINT of [undefined, 'http://ses:8005', 'https://email.ap-southeast-1.amazonaws.com']) {
      expect(() => loadConfig({ ...demo, SES_ENDPOINT }, 'worker-send'), String(SES_ENDPOINT)).toThrow(/^Invalid config: SES_ENDPOINT$/);
    }
  });

  it('REDIS_URL: plain redis:// only under DEMO_MODE and only to a *.railway.internal host; production still demands rediss:// (D-222 (5))', () => {
    const railway = 'redis://default:pw@redis.railway.internal:6379';
    for (const s of services) expect(loadConfig({ ...demo, REDIS_URL: railway }, s).REDIS_URL, s).toBe(railway);
    // Only the parsed host name counts: look-alikes, other hosts, and the name in a path, query or fragment all fail.
    for (const REDIS_URL of [
      'redis://default:pw@redis.railway.internal.evil.example:6379',
      'redis://default:pw@railway.internal:6379',
      'redis://default:pw@demo.upstash.io:6379',
      'redis://default:pw@evil.example:6379/.railway.internal',
      'redis://default:pw@evil.example:6379/?h=.railway.internal',
      'redis://default:pw@evil.example:6379/#.railway.internal',
    ]) {
      expect(() => loadConfig({ ...demo, REDIS_URL }, 'api'), REDIS_URL).toThrow(/^Invalid config: REDIS_URL$/);
    }
    // DEMO_MODE off: the Railway host is refused like any plain redis:// URL, for every service that uses Redis.
    const prod = { ...demo, DEMO_MODE: 'false', REDIS_URL: railway };
    for (const s of ['api', 'worker-send', 'worker-jobs', 'unlock'] as const) {
      expect(() => loadConfig(prod, s), s).toThrow(/REDIS_URL/);
    }
    expect(() => loadConfig({ NODE_ENV: 'production', DATABASE_URL, REDIS_URL: railway }, 'api')).toThrow(/\bREDIS_URL\b/);
  });

  it('MIGRATOR_DATABASE_URL: the demo worker may hold it for the reset; a production worker never (S-164, D-218 (3))', () => {
    const MIGRATOR_DATABASE_URL = 'postgres://migrator_user:pw@db.example:5432/postwoman';
    expect(loadConfig({ ...demo, MIGRATOR_DATABASE_URL }, 'worker-jobs').MIGRATOR_DATABASE_URL).toBe(MIGRATOR_DATABASE_URL);
    const prod = { NODE_ENV: 'production', DATABASE_URL, MIGRATOR_DATABASE_URL };
    for (const s of ['worker-send', 'worker-jobs'] as const) expect(() => loadConfig(prod, s), s).toThrow(/MIGRATOR_DATABASE_URL/);
    expect(() => loadConfig({ DATABASE_URL, MIGRATOR_DATABASE_URL: `${MIGRATOR_DATABASE_URL}?sslmode=disable` })).toThrow(/^Invalid config: MIGRATOR_DATABASE_URL$/);
  });

  it('refuses on ECS, without RAILWAY_REPLICA_REGION, or with Singpass-verified email on, in development too', () => {
    for (const NODE_ENV of ['production', 'development']) {
      const base = { ...demo, NODE_ENV };
      expect(() => loadConfig({ ...base, ECS_CONTAINER_METADATA_URI_V4: 'http://169.254.170.2/v4/abc' }, 'api')).toThrow(/^Invalid config: ECS_CONTAINER_METADATA_URI_V4$/);
      expect(() => loadConfig({ ...base, RAILWAY_REPLICA_REGION: '' }, 'api')).toThrow(/^Invalid config: RAILWAY_REPLICA_REGION$/);
      // Any region passes (D-222 (6): presence only), and the old Vercel signal no longer counts.
      expect(loadConfig({ ...base, RAILWAY_REPLICA_REGION: 'us-west2' }, 'api').DEMO_MODE).toBe(true);
      const vercel: Record<string, string> = { ...base, VERCEL_REGION: 'sin1' };
      delete vercel.RAILWAY_REPLICA_REGION;
      expect(() => loadConfig(vercel, 'api')).toThrow(/^Invalid config: RAILWAY_REPLICA_REGION$/);
      expect(() => loadConfig({ ...base, SINGPASS_VERIFIED_EMAIL: 'true' }, 'api')).toThrow(/^Invalid config: SINGPASS_VERIFIED_EMAIL$/);
    }
    // Off, none of the guards applies: production on ECS is the normal case.
    expect(loadConfig({ DATABASE_URL, ECS_CONTAINER_METADATA_URI_V4: 'http://169.254.170.2/v4/abc', SINGPASS_VERIFIED_EMAIL: 'true' }).DEMO_MODE).toBe(false);
  });
});

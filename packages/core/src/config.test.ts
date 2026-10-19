import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

const DATABASE_URL = 'postgres://server_user:pw@db.example:5432/postwoman';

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
    ['api', 'DB_SSL_ROOT_CERT, DB_OPTIONS, REDIS_URL, MAIL_FROM, CONTACT_URL, TERMS_URL, PRIVACY_URL, TRUST_PROXY_HOPS, OTP_HMAC_KEY'],
    ['worker', 'DB_SSL_ROOT_CERT, DB_OPTIONS, REDIS_URL'],
    ['migrate', 'DB_SSL_ROOT_CERT, DB_OPTIONS'],
  ] as const)('production %s needs only its own keys: %s', (service, keys) => {
    expect(() => loadConfig({ NODE_ENV: 'production', DATABASE_URL }, service)).toThrow(`Invalid config: ${keys}`);
  });

  it('production worker and migrate boot without the api-only keys', () => {
    const db = { NODE_ENV: 'production', DATABASE_URL, DB_SSL_ROOT_CERT: '/ca.pem', DB_OPTIONS: '-c lock_timeout=10s' };
    expect(loadConfig(db, 'migrate')).toMatchObject({ DB_OPTIONS: '-c lock_timeout=10s' });
    expect(loadConfig({ ...db, REDIS_URL: 'rediss://app:pw@r:6379' }, 'worker')).toMatchObject({ REDIS_URL: 'rediss://app:pw@r:6379' });
  });

  it('production api needs DB TLS, rediss:// and real sender/OTP key values', () => {
    const prod = {
      NODE_ENV: 'production',
      DATABASE_URL,
      DB_SSL_ROOT_CERT: '/ca.pem',
      DB_OPTIONS: '-c statement_timeout=30s',
      REDIS_URL: 'rediss://app:pw@r:6379',
      MAIL_FROM: 'Postwoman <donotreply@example.gov.sg>',
      CONTACT_URL: 'https://go.gov.sg/postman-contact-us',
      TERMS_URL: 'https://go.gov.sg/postman-legal-tnc',
      PRIVACY_URL: 'https://go.gov.sg/postman-privacy',
      TRUST_PROXY_HOPS: '1',
      OTP_HMAC_KEY: 'a-real-secret-from-secrets-manager',
    };
    expect(loadConfig(prod)).toMatchObject({ DB_SSL_ROOT_CERT: '/ca.pem' });
  });
});

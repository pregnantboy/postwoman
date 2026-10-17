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

  it('production needs DB TLS, rediss:// and real sender/OTP key values', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', DATABASE_URL })).toThrow(
      /^Invalid config: DB_SSL_ROOT_CERT, DB_OPTIONS, REDIS_URL, MAIL_FROM, CONTACT_URL, TRUST_PROXY_HOPS, OTP_HMAC_KEY$/,
    );
    const prod = {
      NODE_ENV: 'production',
      DATABASE_URL,
      DB_SSL_ROOT_CERT: '/ca.pem',
      DB_OPTIONS: '-c statement_timeout=30s',
      REDIS_URL: 'rediss://app:pw@r:6379',
      MAIL_FROM: 'Postwoman <donotreply@example.gov.sg>',
      CONTACT_URL: 'https://go.gov.sg/postman-contact-us',
      TRUST_PROXY_HOPS: '1',
      OTP_HMAC_KEY: 'a-real-secret-from-secrets-manager',
    };
    expect(loadConfig(prod)).toMatchObject({ DB_SSL_ROOT_CERT: '/ca.pem' });
  });
});

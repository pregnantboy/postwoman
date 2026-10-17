import { z } from 'zod';

// No query string at all (D-053): node-postgres lets URL params override app config, so
// `?sslmode=no-verify` would turn off certificate checks and `?options=` would beat DB_OPTIONS.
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
  // The one Postwoman sender (D-052). Q-027 is open, so production must set it; the default is local only.
  MAIL_FROM: z.string().default('Postwoman <donotreply@postwoman.localhost>'),
  // The one "Contact us" target: error copy and the footer on every page (D-058; Q-029 open).
  CONTACT_URL: z.url().default('mailto:support@postwoman.localhost'),
  // HMAC key for stored OTPs, its own secret, api only (infra.md §5). The default is local only.
  OTP_HMAC_KEY: z.string().min(16).default('local-only-otp-hmac-key'),
  // OTP limits (D-054 (2), D-056 global ceiling, PROPOSED until Q-012).
  OTP_EMAIL_SENDS_PER_HOUR: z.coerce.number().int().min(1).default(5),
  OTP_EMAIL_FAILS_PER_HOUR: z.coerce.number().int().min(1).default(10),
  OTP_IP_SENDS_PER_15_MIN: z.coerce.number().int().min(1).default(100),
  OTP_IP_VERIFIES_PER_15_MIN: z.coerce.number().int().min(1).default(200),
  OTP_GLOBAL_SENDS_PER_10_MIN: z.coerce.number().int().min(1).default(3000),
}).superRefine((c, ctx) => {
  // TLS can be off only outside AWS (S-007); local-only defaults can't reach production.
  if (c.NODE_ENV !== 'production') return;
  const required = (key: keyof typeof c, ok: boolean) => ok || ctx.addIssue({ code: 'custom', path: [key], message: 'required' });
  required('DB_SSL_ROOT_CERT', !!c.DB_SSL_ROOT_CERT);
  required('DB_OPTIONS', !!c.DB_OPTIONS); // else no statement or transaction timeout (infra §3)
  required('REDIS_URL', c.REDIS_URL.startsWith('rediss://'));
  required('MAIL_FROM', !c.MAIL_FROM.includes('.localhost>'));
  required('CONTACT_URL', !c.CONTACT_URL.includes('postwoman.localhost'));
  required('TRUST_PROXY_HOPS', c.TRUST_PROXY_HOPS >= 1); // else every officer shares the ALB's IP bucket
  required('OTP_HMAC_KEY', c.OTP_HMAC_KEY !== 'local-only-otp-hmac-key');
});

export type Config = z.infer<typeof schema>;

/** Parse once at startup. Fails fast naming the bad keys; values are never printed. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    const keys = result.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Invalid config: ${keys}`);
  }
  return result.data;
}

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
}).superRefine((c, ctx) => {
  // TLS can be off only outside AWS (S-007).
  if (c.NODE_ENV !== 'production') return;
  if (!c.DB_SSL_ROOT_CERT) ctx.addIssue({ code: 'custom', path: ['DB_SSL_ROOT_CERT'], message: 'required' });
  if (!c.REDIS_URL.startsWith('rediss://')) ctx.addIssue({ code: 'custom', path: ['REDIS_URL'], message: 'rediss://' });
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

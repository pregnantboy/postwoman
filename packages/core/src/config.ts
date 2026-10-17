import { z } from 'zod';

// The one config schema for every app (FE-5 rule 4). Legacy had two diverging schemas:
// legacy/backend/src/core/config.ts and legacy/worker/src/core/config.ts.
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  // Aurora writer (cluster endpoint) and reader endpoint URLs, password included (D-046, D-051;
  // infra.md §5). Locally both point at the one server; the read URL defaults to the writer.
  DATABASE_URL: z.string().default('postgres://server_user:server_user@localhost:5432/postwoman'),
  DATABASE_READ_URL: z.string().optional(),
  // libpq startup options per service, e.g. `-c statement_timeout=30s` (infra.md §3). Beats any
  // `options` in the URL, since one server_user URL is shared by services with different timeouts.
  DB_OPTIONS: z.string().optional(),
  DB_POOL_MAX: z.coerce.number().int().min(1).default(10),
  DB_READ_POOL_MAX: z.coerce.number().int().min(1).default(5),
  // rediss://user:pass@host:6379 in AWS (TLS + RBAC user, infra.md §4.3).
  REDIS_URL: z.string().default('redis://localhost:6379'),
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

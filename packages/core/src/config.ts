import { z } from 'zod';

// The one config schema for every app (FE-5 rule 4). Legacy had two diverging schemas:
// legacy/backend/src/core/config.ts and legacy/worker/src/core/config.ts.
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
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

import { existsSync } from 'node:fs';

// Host ports of the local stack (README "Ports"). Same names and defaults as docker-compose.yml;
// the repo-root .env is read here too, so vite and Playwright agree with compose. A shell variable wins over .env.
const envFile = new URL('../../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const port = (name: string, fallback: number) => Number(process.env[name] || fallback);

export const ports = {
  web: port('WEB_HOST_PORT', 47100),
  api: port('API_HOST_PORT', 47101),
  ses: port('SES_HOST_PORT', 47104),
  s3: port('S3_HOST_PORT', 47107),
  e2e: port('E2E_PORT', 47110),
};

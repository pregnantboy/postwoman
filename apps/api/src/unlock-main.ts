import { pino } from 'pino';
import { createDb, createRedis, loadConfig } from '@postwoman/core';
import { createApp } from './app.js';
import { unlockDeps } from './unlock/deps.js';
import { startSelfTest } from './unlock/selftest.js';

// The unlock service (ADR 0006 §5, §6; S-146): the same image as the api, its own ECS service and task role, behind the
// ALB's /p, /p/* and /.well-known/jwks.json rules. It alone may Decrypt message keys and read CITIZEN_SESSION_KEY; it
// serves nothing of the officer app. DATABASE_URL is unlock_user's (or server_user's if the human declines it, §6a).
const config = loadConfig(process.env, 'unlock');
// unlock exists only for Singpass-verified email (S-158): with the switch off it never starts, in any environment.
if (!config.SINGPASS_VERIFIED_EMAIL) throw new Error('unlock needs SINGPASS_VERIFIED_EMAIL=true (S-158)');
const logger = pino({ level: config.LOG_LEVEL });
const { db, end } = createDb(config, logger);
const redis = createRedis(config.REDIS_URL);
const deps = unlockDeps(config, db, redis);
// Before listening: a broken role, key policy or KMS fails the deploy instead of every citizen's open (S-157).
const selftest = await startSelfTest(deps.kms, config.KMS_CANARY_BLOB, logger);
const app = createApp({ logger, unlock: deps });
app.set('trust proxy', config.TRUST_PROXY_HOPS); // per-IP limits count the citizen, not the ALB
const server = app.listen(config.PORT, () => logger.info({ port: config.PORT }, 'unlock listening'));

process.on('SIGTERM', () => {
  selftest.stop();
  server.close(async () => {
    redis.disconnect();
    await end();
  });
});

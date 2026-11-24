import { pino } from 'pino';
import { createDb, createRedis, loadConfig } from '@postwoman/core';
import { createApp } from './app.js';
import { unlockDeps } from './unlock/deps.js';

// The unlock service (ADR 0006 §5, §6; S-146): the same image as the api, its own ECS service and task role, behind the
// ALB's /p, /p/* and /.well-known/jwks.json rules. It alone may Decrypt message keys and read CITIZEN_SESSION_KEY; it
// serves nothing of the officer app. DATABASE_URL is unlock_user's (or server_user's if the human declines it, §6a).
const config = loadConfig(process.env, 'unlock');
const logger = pino({ level: config.LOG_LEVEL });
const { db, end } = createDb(config, logger);
const redis = createRedis(config.REDIS_URL);
const app = createApp({ logger, unlock: unlockDeps(config, db, redis) });
app.set('trust proxy', config.TRUST_PROXY_HOPS); // per-IP limits count the citizen, not the ALB
const server = app.listen(config.PORT, () => logger.info({ port: config.PORT }, 'unlock listening'));

process.on('SIGTERM', () => {
  server.close(async () => {
    redis.disconnect();
    await end();
  });
});

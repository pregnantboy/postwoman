import { pino } from 'pino';
import { createDb, createRedis, createSesMailer, createUploads, loadConfig } from '@postwoman/core';
import { createApp } from './app.js';

const config = loadConfig(process.env, 'api');
const logger = pino({ level: config.LOG_LEVEL });
const { db, dbRead, end } = createDb(config, logger);
const redis = createRedis(config.REDIS_URL);
const app = createApp({ logger, auth: { db, dbRead, redis, mailer: createSesMailer(config), config }, uploads: createUploads(config) });
const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT }, 'api listening');
});

process.on('SIGTERM', () => {
  server.close(async () => {
    redis.disconnect();
    await end();
  });
});

import { pino } from 'pino';
import { loadConfig } from '@postwoman/core';
import { createApp } from './app.js';

const config = loadConfig();
const logger = pino({ level: config.LOG_LEVEL });
const server = createApp({ logger }).listen(config.PORT, () => {
  logger.info({ port: config.PORT }, 'api listening');
});

process.on('SIGTERM', () => server.close());

import { parseArgs } from 'node:util';
import { pino } from 'pino';
import { loadConfig } from '@postwoman/core';

// `all` locally; `send` and `jobs` are the two ECS services (architecture.md §4.3).
const ROLES = ['all', 'send', 'jobs'] as const;
type Role = (typeof ROLES)[number];

const { values } = parseArgs({ options: { role: { type: 'string', default: 'all' } } });
if (!ROLES.includes(values.role as Role)) {
  throw new Error(`--role must be one of ${ROLES.join(', ')}`);
}
const config = loadConfig();
const logger = pino({ level: config.LOG_LEVEL });
// Stub: BullMQ Pro workers are added in S-002/S-05x.
logger.info({ role: values.role }, 'worker started');

// Resumes the `send` queue after SES blocked the account (account_blocked pauses it, arch §7.1, SA-30 R25).
// Clear the cause in SES first (quota, suspension, MAIL FROM, configuration set, IAM), then run this.
// Usage: pnpm tsc -b && node --env-file-if-exists=.env scripts/resume-send.mjs   (REDIS_URL, or REDIS_HOST_PORT; default localhost:47103)
// eslint-disable-next-line no-restricted-imports -- the root has no workspace links; this runs the built core
import { createRedis, createSendQueue } from '../packages/core/dist/index.js';

const redis = createRedis(process.env.REDIS_URL ?? `redis://localhost:${process.env.REDIS_HOST_PORT ?? '47103'}`);
const send = createSendQueue(redis);
const was = await send.isPaused();
await send.resume();
console.log(was ? 'send queue resumed' : 'send queue was not paused');
await send.close();
redis.disconnect();

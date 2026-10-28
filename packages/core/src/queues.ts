import { QueuePro } from '@taskforcesh/bullmq-pro';
import type { Redis } from 'ioredis';

// BullMQ Pro queues (ADR-0001, arch §6.2). `jobs` runs imports, materialise, exports and the like on
// worker-jobs; `send` (S-052a) runs campaign chunks on worker-send.
export const JOBS_QUEUE = 'jobs';
export type JobsQueue = QueuePro;
export const SEND_QUEUE = 'send';
export type SendQueue = QueuePro;

/** Producer side. The api passes its request-path Redis client, so a Redis outage fails the request fast. */
export const createJobsQueue = (connection: Redis): JobsQueue => new QueuePro(JOBS_QUEUE, { connection });
/** Producer side of `send`: materialise and the reconciler add chunk jobs (arch §6.5). */
export const createSendQueue = (connection: Redis): SendQueue => new QueuePro(SEND_QUEUE, { connection });

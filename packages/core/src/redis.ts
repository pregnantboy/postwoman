import { Redis } from 'ioredis';

/**
 * The one Redis factory (infra.md §4.3). TLS and the RBAC user come from the URL:
 * `rediss://<user>:<password>@host:6379` turns on TLS with Node's trust store (ElastiCache certs
 * chain to public roots). `ca` exists only for the local TLS test.
 * - `blocking`: BullMQ connections, which need `maxRetriesPerRequest: null`.
 * - otherwise: request-path commands (sessions, OTP, rate limits) fail fast instead of hanging.
 */
export function createRedis(url: string, { blocking = false, ca }: { blocking?: boolean; ca?: Buffer } = {}) {
  return new Redis(url, {
    ...(ca && { tls: { ca } }),
    // After an ElastiCache failover the old primary answers READONLY: reconnect and resend (arch §7.3).
    reconnectOnError: (err) => (err.message.startsWith('READONLY') ? 2 : false),
    ...(blocking ? { maxRetriesPerRequest: null } : { maxRetriesPerRequest: 1, connectTimeout: 5_000, commandTimeout: 2_000 }),
  });
}

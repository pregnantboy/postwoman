import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import type { TestCerts } from './tls.js';

export const REDIS_TEST_USER = { name: 'app', password: 'app-test-password' };

/**
 * Redis 7.2 over TLS only, set up like ElastiCache with RBAC (infra.md §1, §4.3): noeviction, the
 * `default` user off, one app user with the access string the human gives the RBAC user.
 */
export async function startTlsRedis(certs: TestCerts): Promise<{ container: StartedTestContainer; port: number }> {
  const container = await new GenericContainer('redis:7.2')
    .withCopyFilesToContainer([
      { source: certs.cert, target: '/certs/server.crt', mode: 0o644 },
      { source: certs.key, target: '/certs/server.key', mode: 0o644 }, // test-only key, made per run
      { source: certs.ca, target: '/certs/ca.pem', mode: 0o644 },
    ])
    .withCommand([
      'redis-server', '--port', '0', '--tls-port', '6379', '--tls-auth-clients', 'no',
      '--tls-cert-file', '/certs/server.crt', '--tls-key-file', '/certs/server.key', '--tls-ca-cert-file', '/certs/ca.pem',
      '--maxmemory-policy', 'noeviction',
      '--user', 'default', 'off',
      '--user', REDIS_TEST_USER.name, 'on', `>${REDIS_TEST_USER.password}`, '~*', '&*', '+@all',
    ])
    .withExposedPorts(6379)
    // The log line says Redis is ready inside the container, not that the host's mapped port answers yet: under a
    // loaded parallel run the first TLS connect could be reset, and the client (maxRetriesPerRequest 1) gives up.
    // Wait for the port from the host too.
    .withWaitStrategy(Wait.forAll([Wait.forLogMessage('Ready to accept connections'), Wait.forListeningPorts()]))
    .start();
  return { container, port: container.getMappedPort(6379) };
}

/** Plain Redis 7.2, noeviction, as compose runs it. */
export async function startRedis(): Promise<{ container: StartedTestContainer; url: string }> {
  const container = await new GenericContainer('redis:7.2')
    .withCommand(['redis-server', '--maxmemory-policy', 'noeviction'])
    .withExposedPorts(6379)
    .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
    .start();
  return { container, url: `redis://${container.getHost()}:${container.getMappedPort(6379)}` };
}

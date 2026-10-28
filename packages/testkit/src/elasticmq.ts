import { fileURLToPath } from 'node:url';
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';

/** ElasticMQ as compose runs it, with `docker/elasticmq.conf` (provider-events + DLQ). */
export async function startElasticMq(): Promise<{ container: StartedTestContainer; endpoint: string; queueUrl: (name: string) => string }> {
  const container = await new GenericContainer('softwaremill/elasticmq-native:1.6.14')
    .withCopyFilesToContainer([
      { source: fileURLToPath(new URL('../../../docker/elasticmq.conf', import.meta.url)), target: '/opt/elasticmq.conf' },
    ])
    .withExposedPorts(9324)
    .withWaitStrategy(Wait.forHttp('/?Action=ListQueues', 9324))
    .start();
  const endpoint = `http://${container.getHost()}:${container.getMappedPort(9324)}`;
  return { container, endpoint, queueUrl: (name) => `${endpoint}/000000000000/${name}` };
}

import type { Logger } from 'pino';

/**
 * One CloudWatch EMF log line per count or gauge (infra.md §7.1), through pino, as the api's metrics.ts.
 * Namespace Postwoman, dimension service plus `dims`. Never a run, campaign or delivery id as a
 * dimension: put ids in the log line as plain properties (`props`).
 */
export function metric(logger: Logger, service: string, name: string, value: number, dims: Record<string, string> = {}, props: object = {}) {
  logger.info(
    {
      _aws: { Timestamp: Date.now(), CloudWatchMetrics: [{ Namespace: 'Postwoman', Dimensions: [['service', ...Object.keys(dims)]], Metrics: [{ Name: name, Unit: 'Count' }] }] },
      service,
      ...dims,
      [name]: value,
      ...props,
      event: name,
    },
    name,
  );
}

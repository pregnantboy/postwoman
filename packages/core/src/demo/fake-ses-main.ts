import { createFakeSes } from './fake-ses.js';

// SES_EVENTS_QUEUE_URL (the ingest's key, infra.md §6.1): SQS queue for SES events (compose: ElasticMQ provider-events); unset = no events.
// FAKE_SES_MAX_PER_SECOND: start with throttling on (also settable at runtime: PUT /hooks/throttle).
const PORT = 8005;
const max = process.env.FAKE_SES_MAX_PER_SECOND;
const { server } = createFakeSes({
  eventsQueueUrl: process.env.SES_EVENTS_QUEUE_URL || undefined,
  maxPerSecond: max ? Number(max) : undefined,
});
server.listen(PORT, () => console.log(`fake SES listening on :${PORT}`));
process.on('SIGTERM', () => server.close());

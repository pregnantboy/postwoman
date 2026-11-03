import type { Message, SQSClient } from '@aws-sdk/client-sqs';
import type { DbWriter, JobsQueue } from '@postwoman/core';
import { sesEvents } from '@postwoman/testkit';
import { pino } from 'pino';
import { expect, it } from 'vitest';
import { handleBatch } from './events.js';

const jobs = { add: async () => undefined } as unknown as JobsQueue; // the halt check's stop job

// infra.md §6.2: the consumer never logs a body. Drizzle's error message carries the query parameters
// (the events), and JSON.parse's quotes the body, so neither message may reach a log line.
it('a failing database or an unreadable body logs no address, subject or parameter', async () => {
  const [event] = sesEvents({
    messageId: 'm1', receivedAt: new Date().toISOString(), from: 'info@mail.postman.gov.sg', to: ['secret.person@example.com'],
    cc: [], bcc: [], replyTo: [], subject: 'Private subject', headers: [], tags: [{ Name: 'delivery_id', Value: '1' }, { Name: 'run_id', Value: '1' }],
    configurationSet: 'pw-local-tracking',
  });
  const body = JSON.stringify(event);
  const failing = {
    $client: { options: { max: 1 } },
    transaction: async () => {
      // As drizzle-orm's DrizzleQueryError: "Failed query: <sql>\nparams: <params>", the pg error as cause.
      throw Object.assign(new Error(`Failed query: INSERT …\nparams: ${body}`), { name: 'DrizzleQueryError', cause: Object.assign(new Error('boom'), { code: '42P01' }) });
    },
  } as unknown as DbWriter;
  const lines: string[] = [];
  const logger = pino({ level: 'debug' }, { write: (l: string) => void lines.push(l) });
  const messages: Message[] = [
    { MessageId: 'a', ReceiptHandle: 'ra', Body: body },
    { MessageId: 'b', ReceiptHandle: 'rb', Body: body.slice(0, 200) }, // truncated: JSON.parse would quote it
  ];
  const sqs = { send: async () => ({}) } as unknown as SQSClient;
  await handleBatch({ db: failing, sqs, queueUrl: 'q', logger, jobs }, messages);
  const log = lines.join('');
  expect(log).toContain('event left on the queue');
  expect(log).toContain('"code":"42P01"');
  expect(log).toContain('unreadable message left on the queue');
  expect(log).not.toMatch(/secret\.person|Private subject|INSERT/);
});

it('a failing DeleteMessageBatch neither stops the loop nor rejects (IE-28 B6)', async () => {
  const { startEventsConsumer } = await import('./events.js');
  let receives = 0;
  const sqs = {
    send: async (cmd: { constructor: { name: string } }) => {
      if (cmd.constructor.name === 'ReceiveMessageCommand') {
        receives++;
        return { Messages: [{ MessageId: 'x', ReceiptHandle: 'r', Body: JSON.stringify({ eventType: 'Send', mail: { messageId: 'm', timestamp: new Date().toISOString() } }) }] };
      }
      throw Object.assign(new Error('Throttling'), { name: 'ThrottlingException' });
    },
  } as unknown as SQSClient;
  const db = { $client: { options: { max: 1 } }, transaction: async (fn: (tx: unknown) => unknown) => fn({ execute: async () => ({ rows: [] }) }) } as unknown as DbWriter;
  const lines: string[] = [];
  const consumer = startEventsConsumer({ db, sqs, queueUrl: 'q', logger: pino({}, { write: (l: string) => void lines.push(l) }), jobs }, 1);
  await new Promise((r) => setTimeout(r, 1500));
  await consumer.stop();
  expect(receives).toBeGreaterThanOrEqual(2); // kept receiving after the failed delete
  expect(lines.join('')).toContain('"err":"ThrottlingException"');
});

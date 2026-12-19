import { randomUUID } from 'node:crypto';
import { DeleteMessageBatchCommand, ReceiveMessageCommand, SendMessageCommand, type Message, type SQSClient } from '@aws-sdk/client-sqs';
import { createRedis } from '@postwoman/core';

// The Vercel demo's stand-in for SQS (S-162, SA-72 §3.4): Redis lists under the same client calls, so the SES events
// consumer and the scan consumer run unchanged. The queue is `demo:q:<last path part of the queue URL>`: the placeholder
// URLs https://demo.invalid/ses-events and …/scan-results read the lists the demo transport and the fake scanner fill.
//
// ponytail: at-most-once. A received batch is already off the list, so a crash or a failed batch loses it and those
// statuses stay at "sent". The upgrade is BLMOVE to an in-flight list with LREM on delete; a demo doesn't need it.

export type SqsSender = Pick<SQSClient, 'send'>;
const WAIT_S = 20; // as the consumers' long poll
const WEEK_S = 7 * 24 * 3600; // every key has a TTL: Redis is noeviction (BullMQ)
const keyOf = (queueUrl: string) => `demo:q:${new URL(queueUrl).pathname.split('/').filter(Boolean).at(-1)}`;

/**
 * One consumer loop's client. A 20 s BRPOP blocks its whole connection, and the normal client gives up after 2 s, so it
 * gets its own blocking connection; pushes go on a second, normal one. `close()` (or the receive's abort signal) drops
 * both, which ends a BRPOP in progress: ioredis can't cancel one.
 */
export function createDemoSqs(redisUrl: string): SqsSender & { close: () => void } {
  const blocking = createRedis(redisUrl, { blocking: true });
  const push = createRedis(redisUrl);
  const close = () => {
    blocking.disconnect();
    push.disconnect();
  };
  const send = async (command: unknown, options?: { abortSignal?: AbortSignal }): Promise<unknown> => {
    if (command instanceof ReceiveMessageCommand) {
      const { QueueUrl, MaxNumberOfMessages = 1, WaitTimeSeconds = WAIT_S } = command.input;
      const key = keyOf(QueueUrl!);
      options?.abortSignal?.addEventListener('abort', close, { once: true });
      const first = await blocking.brpop(key, WaitTimeSeconds);
      if (!first) return { Messages: [] };
      const rest = MaxNumberOfMessages > 1 ? ((await blocking.rpop(key, MaxNumberOfMessages - 1)) ?? []) : [];
      return { Messages: [first[1], ...rest].map((Body): Message => ({ MessageId: randomUUID(), ReceiptHandle: 'demo', Body })) };
    }
    if (command instanceof DeleteMessageBatchCommand) return {}; // already popped; the consumer reads `Failed`
    if (command instanceof SendMessageCommand) {
      const key = keyOf(command.input.QueueUrl!);
      await push.multi().lpush(key, command.input.MessageBody!).expire(key, WEEK_S).exec();
      return { MessageId: randomUUID() };
    }
    throw new Error(`demo SQS: ${(command as object).constructor.name} isn't supported`);
  };
  return { send: send as SqsSender['send'], close };
}

import { setTimeout as sleep } from 'node:timers/promises';
import { DeleteMessageBatchCommand, ReceiveMessageCommand, SendMessageCommand, type Message, type SQSClient } from '@aws-sdk/client-sqs';
import type { Logger } from 'pino';
import { uploads, type DbWriter, type FileStore } from '@postwoman/core';
import { metric } from './metrics.js';

// Upload scans on worker-jobs (S-036, S-138; SA-67 §3 step 4, §5; infra.md §1.5 item 4; D-163). One long-poll loop
// on SQS scan-results, as the SES events consumer (events.ts); each result is applied to its `pending` row only, so a
// redelivery changes nothing. Beside it, the backstop every minute, and with SCANNER=fake the fake scanner every second.
// Never logs a file name: only the key, which is built from ids.

const safe = (err: unknown) => ({ err: (err as Error).name, code: (err as { code?: string }).code });
const RECONCILE_MS = 60_000;
const FAKE_MS = 1_000;

export interface ScanDeps {
  db: DbWriter;
  /** SQS, or the demo's Redis lists under DEMO_MODE (S-162): only `send` is used. */
  sqs: Pick<SQSClient, 'send'>;
  queueUrl: string;
  store: FileStore;
  bucket: string;
  logger: Logger;
  /** SCANNER=fake: tag arrived objects and publish their results to `queueUrl` (local and tests). */
  fake: boolean;
}

/** Starts the consumer and its timers; `stop` aborts the long poll, lets a batch in hand finish, and resolves. */
export function startScanConsumer(deps: ScanDeps): { stop: () => Promise<void> } {
  const abort = new AbortController();
  const timers = [
    setInterval(() => void reconcile(deps), RECONCILE_MS),
    ...(deps.fake ? [setInterval(() => void fakeTick(deps), FAKE_MS)] : []),
  ];
  const running = loop(deps, abort.signal);
  return {
    stop: async () => {
      timers.forEach(clearInterval);
      abort.abort();
      await running;
    },
  };
}

async function loop(deps: ScanDeps, signal: AbortSignal) {
  while (!signal.aborted) {
    let messages: Message[];
    try {
      const out = await deps.sqs.send(new ReceiveMessageCommand({ QueueUrl: deps.queueUrl, MaxNumberOfMessages: 10, WaitTimeSeconds: 20 }), { abortSignal: signal });
      messages = out.Messages ?? [];
    } catch (err) {
      if (signal.aborted) return;
      deps.logger.error(safe(err), 'scan results: receive failed');
      await sleep(1000);
      continue;
    }
    if (messages.length) await handleScanBatch(deps, messages).catch(() => sleep(1000));
  }
}

/** One receive: each result applied on its own (a bad one waits for the DLQ, the rest go on), then the handled deleted. */
export async function handleScanBatch(deps: Pick<ScanDeps, 'db' | 'sqs' | 'queueUrl' | 'store' | 'bucket' | 'logger'>, messages: Message[]) {
  const handled: Message[] = [];
  for (const message of messages) {
    try {
      const event = uploads.parseScanEvent(message.Body ?? '');
      // Another GuardDuty event, or another bucket's: nothing of ours to change.
      if (!event || event.bucket !== deps.bucket) {
        deps.logger.warn({ sqsMessageId: message.MessageId, bucket: event?.bucket }, 'scan results: not an attachments scan result, deleted');
        handled.push(message);
        continue;
      }
      const { key, result } = event;
      const status = await uploads.applyScan(deps, key, result);
      if (status) metric(deps.logger, 'worker-jobs', 'upload_scan', 1, { result: status }, { key });
      handled.push(message);
    } catch (err) {
      deps.logger.error({ sqsMessageId: message.MessageId, ...safe(err) }, 'scan results: message left on the queue');
    }
  }
  if (handled.length) {
    await deps.sqs.send(new DeleteMessageBatchCommand({ QueueUrl: deps.queueUrl, Entries: handled.map((m, i) => ({ Id: String(i), ReceiptHandle: m.ReceiptHandle })) }));
  }
}

async function reconcile(deps: ScanDeps) {
  try {
    const counts = await uploads.reconcileFiles(deps);
    for (const [result, n] of Object.entries(counts)) metric(deps.logger, 'worker-jobs', 'upload_scan', n, { result });
  } catch (err) {
    deps.logger.error(safe(err), 'scan results: reconcile failed, next minute');
  }
}

let faking = false;
async function fakeTick(deps: ScanDeps) {
  if (faking) return; // a slow tick isn't overlapped
  faking = true;
  try {
    await uploads.fakeScan({ ...deps, publish: async (body) => void (await deps.sqs.send(new SendMessageCommand({ QueueUrl: deps.queueUrl, MessageBody: body }))) });
  } catch (err) {
    deps.logger.error(safe(err), 'fake scanner failed');
  } finally {
    faking = false;
  }
}

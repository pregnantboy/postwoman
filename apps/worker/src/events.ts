import { setTimeout as sleep } from 'node:timers/promises';
import { DeleteMessageBatchCommand, ReceiveMessageCommand, type Message, type SQSClient } from '@aws-sdk/client-sqs';
import type { Logger } from 'pino';
import { delivery, transactional, type DbWriter, type JobsQueue } from '@postwoman/core';
import { metric } from './metrics.js';

// The SES events consumer on worker-jobs (S-060; infra.md §6.2; SA-30 P-13, E5, E11, E18). Four long-poll
// loops; each receive is applied in one transaction, then the handled messages are deleted. A message
// left alone (malformed, or a database error) is received again after the 60 s visibility and reaches
// the DLQ after 10 receives. Never logs a body: it holds the recipient's address and the subject.

const LOOPS = 4;

/**
 * What an error may put in a log: its name and Postgres code. Never its message: Drizzle's carries the
 * query parameters (the events, so addresses), and JSON.parse's quotes the body around the fault.
 */
const safe = (err: unknown) => ({ err: (err as Error).name, code: ((err as { cause?: { code?: string } }).cause ?? (err as { code?: string })).code });

export interface EventsDeps {
  db: DbWriter;
  /** SQS, or the demo's Redis lists under DEMO_MODE (S-162): only `send` is used. */
  sqs: Pick<SQSClient, 'send'>;
  queueUrl: string;
  logger: Logger;
  /** For the stop job of a run the halt check halts (S-057). */
  jobs: JobsQueue;
}

/** Starts the receive loops; `stop` aborts the long polls, lets batches in hand finish, and resolves. */
export function startEventsConsumer(deps: EventsDeps, loops = LOOPS): { stop: () => Promise<void> } {
  const abort = new AbortController();
  const running = Array.from({ length: loops }, () => loop(deps, abort.signal));
  return {
    stop: async () => {
      abort.abort();
      await Promise.all(running);
    },
  };
}

async function loop(deps: EventsDeps, signal: AbortSignal) {
  while (!signal.aborted) {
    let messages: Message[];
    try {
      const out = await deps.sqs.send(new ReceiveMessageCommand({ QueueUrl: deps.queueUrl, MaxNumberOfMessages: 10, WaitTimeSeconds: 20 }), { abortSignal: signal });
      messages = out.Messages ?? [];
    } catch (err) {
      if (signal.aborted) return;
      deps.logger.error(safe(err), 'ses events: receive failed');
      await sleep(1000);
      continue;
    }
    // Not aborted mid-batch: a batch in hand finishes, so its deletes go out (SIGTERM, infra.md §6.2).
    // A failure here (say DeleteMessageBatch after the SDK's retries) must not end the loop or the
    // process: the messages come back after the visibility timeout and dedupe absorbs them (IE-28 B6).
    if (messages.length) {
      await handleBatch(deps, messages).catch(async (err: unknown) => {
        deps.logger.error(safe(err), 'ses events: batch failed, messages will come back');
        await sleep(1000);
      });
    }
  }
}

/** One receive: parse, apply in one transaction (or one by one if that fails), delete what was handled. */
export async function handleBatch(deps: EventsDeps, messages: Message[]) {
  const { db, logger } = deps;
  const parsed: { message: Message; event: delivery.SesEvent }[] = [];
  for (const message of messages) {
    try {
      parsed.push({ message, event: delivery.parseSesEvent(message.Body ?? '') });
    } catch {
      // Left on the queue: after maxReceiveCount it's in the DLQ for a person to look at (P-13).
      logger.error({ sqsMessageId: message.MessageId }, 'ses events: unreadable message left on the queue');
    }
  }

  const handled: typeof parsed = [];
  const totals = { unmatched: 0, unexpectedState: 0 };
  const hardBounced: number[] = [];
  const apply = async (batch: typeof parsed) => {
    const r = await delivery.applyEvents(db, batch.map((p) => p.event));
    // Transactional API rows (S-082, SA-61 §4.9) after the blacklist above; deduped, so a retried batch is safe.
    const tx = batch.flatMap((p) => (p.event.transactionalId ? [{ ...p.event, transactionalId: p.event.transactionalId }] : []));
    const t = tx.length ? await transactional.applyEvents(db, tx) : { unmatched: 0, hardBounced: [], complained: [] };
    // No auto-halt for API sends (IE-56): ops finds a bad integrator from these, ids as properties only.
    for (const who of t.hardBounced) metric(deps.logger, 'worker-jobs', 'tx_hard_bounce', 1, {}, who);
    for (const who of t.complained) metric(deps.logger, 'worker-jobs', 'tx_complaint', 1, {}, who);
    handled.push(...batch);
    totals.unmatched += r.unmatched + t.unmatched;
    totals.unexpectedState += r.unexpectedState;
    hardBounced.push(...r.hardBounced);
  };
  if (parsed.length) {
    try {
      await apply(parsed);
    } catch (err) {
      logger.warn({ ...safe(err), events: parsed.length }, 'ses events: batch failed, applying one by one');
      for (const p of parsed) {
        await apply([p]).catch((e: unknown) =>
          logger.error({ eventType: p.event.type, messageId: p.event.messageId, deliveryId: p.event.deliveryId, ...safe(e) }, 'ses events: event left on the queue'),
        );
      }
    }
  }

  // Auto-halt (S-057, SA-54 §5 (1)) after the ingest committed. A failure here loses nothing: the reconciler checks every minute.
  if (hardBounced.length) {
    try {
      for (const runId of await delivery.haltIfOver(db, hardBounced)) {
        await delivery.enqueueStop(deps.jobs, runId);
        logger.warn({ runId }, 'run halted on hard bounces');
        metric(logger, 'worker-jobs', 'runs_halted', 1, {}, { runId });
      }
    } catch (err) {
      logger.error(safe(err), 'ses events: halt check failed, the reconciler will retry');
    }
  }

  if (handled.length) {
    const out = await deps.sqs.send(
      new DeleteMessageBatchCommand({ QueueUrl: deps.queueUrl, Entries: handled.map((h, i) => ({ Id: String(i), ReceiptHandle: h.message.ReceiptHandle })) }),
    );
    // A failed delete is harmless: the message comes back and dedupe absorbs it.
    if (out.Failed?.length) logger.warn({ failed: out.Failed.length }, 'ses events: some deletes failed');
  }

  // Metrics per batch (infra.md §7.1): counts by type and kind; never an id as a dimension.
  const counts = new Map<string, number>();
  for (const { event } of handled) counts.set(`${event.type}|${event.kind}`, (counts.get(`${event.type}|${event.kind}`) ?? 0) + 1);
  for (const [k, n] of counts) {
    const [type, kind] = k.split('|') as [string, string];
    metric(logger, 'worker-jobs', 'ses_events', n, { type, kind });
  }
  if (totals.unmatched) metric(logger, 'worker-jobs', 'ses_event_unmatched', totals.unmatched);
  if (totals.unexpectedState) metric(logger, 'worker-jobs', 'ses_event_unexpected_state', totals.unexpectedState);
  for (const { event } of handled) logger.debug({ eventType: event.type, messageId: event.messageId, deliveryId: event.deliveryId }, 'ses event');
}

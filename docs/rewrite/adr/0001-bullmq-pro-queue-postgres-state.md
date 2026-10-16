# ADR 0001: BullMQ Pro for the send pipeline, Postgres as the per-recipient source of truth

- Status: accepted (2026-10-16, stack locked by D-037). Originally proposed 2026-10-15. The queue technology is decided: BullMQ Pro (D-016). This ADR
  decides how it is used.
- Supersedes: the earlier draft "Postgres is the send queue" (same day, before D-016).
- Owner: system-architect. Reviewers: infra-expert (IE-4), fullstack-engineer (FE-2)
- Related: `docs/rewrite/architecture.md` sections 6 and 7

## Context

The send pipeline must:

1. Respect the **SES account-wide send rate**, which every kind of mail draws on: campaigns,
   transactional, test sends, OTP, digests, completion emails (infra-expert IE-4 #4). Legacy prefers
   under-sending (`legacy/docs/sending.md`).
2. **Stop sending** a running campaign quickly, hold the unsent rows, and resume by retry (G-03, D-022).
   Auto-halt on bounces (F-48).
3. **Schedule, reschedule and cancel** (F-46).
4. Keep one source of truth for per-recipient status. Stats, retry (F-51), export (F-52),
   suppression (D-013) and the delivery guarantee all depend on it.
5. Send 1M recipients well within an hour at the assumed 500/s quota (Q-012 pending).
6. Use **BullMQ Pro** (D-016) on ElastiCache for Redis OSS 7.1 until BullMQ Pro's Valkey support is confirmed (Q-017), then Valkey. ElastiCache has no AOF, so a failover can lose
   recently acknowledged jobs (infra-expert).

Legacy used Postgres as the queue: `job_queue` + `*_ops` + plpgsql claims
(`legacy/backend/src/database/migrations/20221116075840-update-get-next-job.js`,
`20210701040855-create-get-messages-to-send-email-with-agency-function.js`). Its known faults were the
copy-back step (`20230301104113-recreate-log-job-email-fn.js`), resends on crash (FE-1 5.1), FIFO
ordering, and dead-worker detection via ECS (`legacy/worker/src/core/loaders/message-worker/util/assignment.ts`).
CSV imports used bee-queue (`legacy/backend/src/core/loaders/upload-queue.loader.ts`).

## Decision

1. **Postgres holds state, BullMQ holds work.** One `deliveries` row per recipient. Jobs carry only
   ids `{runId, chunkNo}`.
2. **`send` queue: one job per chunk of C = 50 recipients**, `jobId = send-<runId>-<chunkNo>`
   (BullMQ custom ids must not contain `:`), added with `addBulk` **after** the materialise
   transaction commits. Every queue uses `removeOnComplete: true` and a bounded `removeOnFail`.
3. **BullMQ Pro groups keyed by campaign run** give round-robin fairness across campaigns, and
   per-campaign stop (pause the group, remove its waiting jobs).
4. **Rate:** `usable = 90 % × SES quota`. The `send` queue's **global limiter** =
   `campaign_share (0.8) × usable / C` jobs per second. Every other SES call (transactional, test,
   OTP, digests, notifications) takes tokens from one Redis bucket `rl:ses:other` at the remainder.
   On SES throttling, the job returns its unsent rows to `queued`, then calls `worker.rateLimit(ms)` and
   `throw Worker.RateLimitError()`. The split is static: BullMQ's
   limiter can't borrow idle transactional headroom, which is accepted (under-send).
5. **SES client `maxAttempts: 1`** (SDK v3 would otherwise auto-retry ambiguous network errors and
   double-send), with our own error classes (architecture 7.1). **Idempotent jobs:** check the run is `running`; claim with `UPDATE ... WHERE status='queued'
   RETURNING` and a 180 s lease (longer than a Multi-AZ failover); re-check the run status every
   10 messages; write results in one batched, forward-only transaction (`WHERE status IN ('sending','unconfirmed')
   AND attempt = $n`). A redelivered job never resends a claimed
   row. Rows whose lease expires in `sending` become **`unconfirmed`** (sweeper), never `queued`.
6. **Stop / halt:** run `stopped`/`halted`, `pauseGroup`, remaining `queued` rows become `unsent`.
   **Resume = a new `retry` run** over `unsent` + `failed` rows (`unconfirmed` excluded by default).
   It reuses the same `deliveries` rows (sets `active_run_id`, renumbers chunks) and enqueues fresh
   jobs in a new group, so jobs left in the old group never matter.
7. **`jobs` queue** for import, materialise (a delayed job for scheduled sends), export, digests,
   API-key reminders, redaction, sweeper, reconciler and audit export. Recurring work uses **BullMQ
   job schedulers** (settled with infra-expert), monitored by a heartbeat-metric alarm.
8. **Reconciler** (every minute, and on demand after a resume), for `running` runs only: re-add missing `send` jobs for `running` runs with `queued` rows,
   re-create missing scheduled `materialise` jobs, and finish runs that have no `queued` or `sending`
   rows. Losing Redis is therefore recoverable from Postgres.
9. **SES events** reach the worker through SNS -> SQS, not BullMQ (native SNS delivery, no public endpoint).
10. Two ECS services run the worker image: `worker-send` (send queue) and `worker-jobs` (jobs queue +
    SQS consumer), so heavy imports or exports can't starve sending (infra-expert).

## Alternatives considered (within D-016)

| Option | Rate control | Stop | Redis memory | Verdict |
|---|---|---|---|---|
| **Chunk jobs + Pro groups per run + global limiter (chosen)** | Global, in jobs/s (±C messages granularity) | Pause and drain the group | ~20k jobs per 1M recipients | Fair, bounded, simple claim |
| One job per recipient (useSend's model, `reference/usesend/apps/web/src/server/service/email-queue-service.ts`) | Exact per-message rate | Pause group | ~1M jobs per 1M recipients | Rejected: memory, and enqueueing 1M jobs is slow |
| One long-running job per campaign | Self-limited inside the job | Custom flag | Tiny | Rejected: no fairness or parallelism; long jobs stall on deploy |
| Recipient data in job payloads | as chosen | as chosen | Large | Rejected: two sources of truth; Redis loss would lose data |
| Worker `concurrency` as the "rate" (useSend) | Concurrency, not rate; multiplies per instance | n/a | n/a | Rejected: can't express messages per second account-wide |
| One queue per campaign (plain BullMQ) | No account-wide limit | Pause queue | as chosen | Rejected: no global cap across queues |

## Consequences

- Redis is required: node-based ElastiCache for Redis OSS 7.1 (Valkey after Q-017), Multi-AZ,
  `noeviction`, cluster mode off (infra-expert). It holds no source-of-truth data; losing it costs about a minute of sending
  (reconciler) and officer sessions.
- To verify in the spike: the queue-level limiter also counts grouped jobs (FE-2 A6).
- Rate granularity is one chunk. Sends are spread across each second inside a job.
- Postgres write load is about one insert, two batched updates and 1-3 event updates per message.
  Monthly partitions, ≤ 3 indexes, no indexed status, sharded stats counters (architecture 5.1, 5.2).
- BullMQ Pro licence needed in production builds (private registry token). Whether the human's
  licence covers a government production system is Q-013.
- **Revisit when** the SES quota exceeds ~5,000/s or Redis memory per running campaign becomes a
  concern: raise C, add worker-send tasks, sub-partition `deliveries`.

# Sprint 6 review checklists (SA-30)

Owner: system-architect. Date: 2026-10-28. Branch `build/sprint-6`, baseline `917b858`. Stories S-051, S-052a,
S-052b (local), S-060 (D-097, D-098, D-099). Same protocol as Sprint 5 (D-038, D-078): engineers send commit
ranges, I reply pass/fail per item with file:line, to the engineer and the PM, and log it below.

Inputs: arch §5.1, §5.4, §6.1-§6.5, §7.1-§7.3, §8.2, §8.3; ADR-0001, ADR-0003; backlog S-051, S-052a, S-052b,
S-053, S-060; D-008, D-009, D-022, D-028, D-066, D-084, D-086, D-098, D-099; `infra.md` §6 (IE-25 pending).

Items marked **(P-n)** depend on a decision proposed below. Items marked **(PM)** wait on a product answer under
"Questions for the PM"; until answered, I review against the recommendation. **Config key names come from IE-25**
(`infra.md`), not from this file; where I need one I describe it and say "IE-25 names it" (D-082's three versions in
an hour came from two docs naming the same key).

## Decisions proposed

**P-1. One migration `0007_send.sql`** (Drizzle `schema.ts` + drizzle-kit, as before):
- `campaign_runs.import_id bigint NOT NULL REFERENCES imports(id)`: the import the run sends (the send route picks
  it; materialise reads it, never "the newest ready import" again). The table is empty, so `NOT NULL` is free.
- `campaign_runs.recipient_count int NOT NULL DEFAULT 0`: rows materialised; the denominator for counts (P-9).
- `campaign_runs.created_at` already exists; it is the run's fixed `queued_at` (P-4).
- `campaign_runs.progress bigint NOT NULL DEFAULT 0` and `progress_at timestamptz`: last progress the reconciler
  saw (P-10).
- `campaign_stats_shards` unchanged (its counters are current-status counts, P-9).
- No new delivery status: an allowlist refusal is `failed` with `error_class = 'not_allowlisted'` (P-12).

**P-2. Send route transaction** (`POST /api/campaigns/:campaignId/send { version }`, owner policy as every
`:campaignId` route). One `withTx`, in this order:
1. `pg_advisory_xact_lock(4002, campaign_id)`: the lock the import flip takes (arch §6.1), so a flip and a send
   are serialised. Both take the advisory lock before any row lock, so no deadlock.
2. `SELECT … FROM campaigns WHERE id AND owner_user_id AND deleted_at IS NULL FOR UPDATE`. None: 404.
   A concurrent autosave or keep-duplicates write waits on the row lock and then fails its own `status = 'draft'`
   condition (`not_editable`), so nothing changes between the blocker check and the flip.
3. `status <> 'draft'`: 409 `already_sent` (one-shot, as legacy
   `legacy/backend/src/core/middlewares/campaign.middleware.ts:46-66`; covers `sending` and `sent`).
4. `version <> $version`: 409 `version_conflict` with `currentVersion` (the draft rule, arch §5.1).
5. Server blockers (P-3): 409 `send_blocked` with `blockers`.
6. Insert `campaign_runs (campaign_id, kind 'initial', status 'materialising', import_id)`; `UPDATE campaigns SET
   status = 'sending', sent_at = now(), updated_at = now()` (no version bump: the status already stops every draft
   write); audit `campaign.send_started` (P-5).
7. Commit, then `jobs.add('materialise', { runId }, { jobId: 'materialise-<runId>' })`. If `add` throws, log and
   still answer **202** `{ runId }`: the send is committed and the reconciler re-adds the job within a minute
   (P-10), so telling the officer it failed would be false.

**P-3. One server blocker list for test and send.** Extract `messageBlockers` and the recipients checks from
`packages/core/src/campaigns/test-send.ts:94-208` into one function with a `for: 'test' | 'send'` switch, not a
second copy. Send adds to the test list:
- `recipients_needed` whenever there is no ready import (test allows no file when the message has no fields,
  D-086; a send always targets an import);
- `no_receiving_rows` when will-receive is 0 (the same classification as Review, `recipients/review.ts:15-27`);
- `test_needed` (no test) and `test_changed` (hash differs): `testStatus` on the server, today client-only
  (`apps/web/src/campaigns/blockers.ts`);
- `not_allowlisted` with a count, outside production (P-12, PM Q-2).
Codes go in `packages/contracts/src/send.ts` as `SendBlockerCode` (a superset of `TestBlockerCode`). "Unsaved From
changes" stays client-only (D-095).

**P-4. Materialise** (`jobs:materialise`, data `{ runId }`):
- Does nothing unless the run is `materialising`. Job options: `attempts: 5`, exponential backoff, `removeOnComplete:
  true`, **`removeOnFail: true`** (else a retained failed job makes P-10's re-add a no-op and the run can't heal).
- Each batch transaction first takes `pg_advisory_xact_lock(<namespace const>, runId)`, so a stalled-job redelivery
  running beside the original serialises its read of the restart point with the insert (same reason as IE-21).
- Batches of 10,000 eligible rows, each its own transaction, keyset on `row_no` over the import's PK
  `(import_id, row_no)`:
  ```sql
  INSERT INTO deliveries (campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, params, queued_at)
  SELECT $campaign, $run, $run, ($done + row_number() OVER (ORDER BY row_no) - 1) / 50, row_no, recipient_normalised, params, $runCreatedAt
  FROM (<classifiedRows(import, owner)>) c
  WHERE status IN <receives(keep_duplicates)> AND row_no > $lastRowNo
  ORDER BY row_no LIMIT 10000
  ```
  The eligible set is `recipients.classifiedRows` (`packages/core/src/recipients/review.ts:15`), exported through the
  recipients module as `eligibleRecipients`; `delivery` never names `import_rows` (FE-2 C6).
- `queued_at` is the run's `created_at`, the same value for every row: a restarted batch then hits the unique key
  `(first_run_id, import_row_no, queued_at)` and all rows sit in one partition. Never `now()` per batch.
- Restart: `$lastRowNo = max(import_row_no)` and `$done = count(*)` for `first_run_id = $run`, read in the batch's
  transaction, so a crash resumes exactly and `chunk_no` stays continuous (10,000 is a multiple of 50).
- End, one transaction: run `running`, `chunk_count`, `recipient_count`, `materialised_at`, `progress_at = now()`;
  stats delta `+recipient_count` is not needed (queued is derived, P-9). Then `addBulk` the `send` jobs in batches of
  1,000. A crash mid-`addBulk` is healed by the reconciler (P-10).
- Zero eligible rows (a blacklist or unsubscribe landed after Review): the run goes straight to `done` and the
  campaign to `sent` with all counts 0, in materialise's own transaction (`WHERE status = 'materialising'`; the P-10
  finish requires `running`). The status page shows Sent with 0 (UX-32 should cover it; flagged as PM Q-5).

**P-5. Audit `campaign.send_started`** added to the closed union (`packages/core/src/admin/index.ts`), written in
the P-2 transaction with the officer's IP. `details` exactly: `{ runId, version, hash, importId, willReceive,
keepDuplicates }` (`hash` = `messageHash`, so the audit names the tested message). Never subject, body, sender name,
params, file name or addresses (same rule as `campaign.test_sent`, arch §8.3). No audit row when the run finishes
(system event; a log line and the metric). arch §8.3's "sent" becomes `send_started` (SA-35).

**P-6. Send job.** `jobId = send-<runId>-<chunkNo>`, data `{ runId, chunkNo }`, `group: { id: String(runId) }`,
`attempts: 3`, exponential backoff from 5 s, `removeOnComplete: true`, **`removeOnFail: true`**. BullMQ ignores an
`add` whose job id exists in any state, so a retained failed job would make its chunk impossible for the reconciler
to re-add; failures are kept in the logs and the `job failed` line instead. The limiter shape waits on FE-47 and
SA-31; this file doesn't redesign §6.2.

**P-7. "Failed after 3 attempts" counts job attempts, not `deliveries.attempt`.** The claim bumps `attempt` on every
claim (arch §6.2 step 2), so a row throttled twice already has `attempt = 3`. `attempt` stays only the fence for
forward-only writes. A row that comes back `not_sent_transient` returns to `queued`, unless this is the job's last
attempt (`job.attemptsMade + 1 >= job.opts.attempts`), when it becomes `failed` with its error. Throttling uses
`RateLimitError`, which BullMQ doesn't count as an attempt. When `attemptsMade` is incremented (before or after the
processor runs) differs between BullMQ versions: fullstack-engineer confirms it for the installed
`@taskforcesh/bullmq-pro` in FE-47 and writes the last-attempt check to match.

**P-8. Events apply to a row still `sending` (revised after SA-32; first version deferred them).** SES can report
Delivery before the worker's batched result write commits. The ingest applies it like any event (P-13 table, `sending`
ranks with `accepted`) and also sets `provider_message_id = mail.messageId` and `sent_at = mail.timestamp` where they
are null. The worker's result write keeps its guard (`status IN ('sending','unconfirmed') AND attempt = u.attempt`,
arch §6.2 step 4), so it skips that row and nothing is counted twice (P-9: `sending` is uncounted, the ingest adds
the new status). An event is proof SES accepted the message, so it also stops the worker's throttle or not-sent step
from putting that row back to `queued`. Deferring was dropped because a row left `sending` by a dead worker stays so
until its run stalls (P-10), and its events would have reached the DLQ meanwhile (infra-expert, IE-25 §6.2).

**P-9. Counts are current-status counters in `campaign_stats_shards`.** Each column counts rows of the campaign
now in that status. Every statement that changes `deliveries.status` returns old and new status of the rows it
actually changed (`UPDATE … FROM (SELECT id, status AS old … FOR UPDATE) o … RETURNING o.old, d.status`), and the
same transaction adds `+1 new, −1 old` for counted statuses to one random shard (one upsert per statement). Replays
change no rows, so they can't double count. `queued`/`sending` are not counted: "not finished" =
`campaign_runs.recipient_count − sum(counted columns)`. One helper in `delivery` does this for every writer (result
write, sweeper, ingest). The read API (FE-56) reads one run row and 16 shard rows on the writer: cheap at any size.

**P-10. Reconciler, sweeper and finish, without per-minute full scans.** `status` is not indexed (HOT, arch §5.1),
so `WHERE status = 'sending' AND lease_until < now()` heap-reads every row of a run. Rule:
- **Finish check after each chunk:** the send job, after its result write, reads the 16 shard rows; when
  `sum(counted) = recipient_count` it runs the finish transaction (below). So Sent shows seconds after the last chunk.
- **Reconciler tick** (job scheduler on `jobs`, every minute, one per type, heartbeat metric):
  1. Runs `materialising` with `created_at` older than 1 minute: re-add `materialise-<runId>` (no-op if live).
  2. Runs `running`: read `sum(counted)` from the shards. If it differs from `campaign_runs.progress`, store it with
     `progress_at = now()` and stop (the run is moving). If unchanged and `progress_at` is older than 2 minutes, the
     run is **stalled**: (a) sweep: `sending` rows of the run with `lease_until < now()` become `unconfirmed`
     (never `queued`), with deltas; (b) re-add `send` jobs for chunks of the run that still have `queued` rows
     (`SELECT DISTINCT chunk_no … WHERE active_run_id = $run AND status = 'queued'`; live ids dedupe);
     (c) if no row of the run is `queued` or `sending`, finish.
- So the heavy scan runs only for stalled runs (Redis lost, worker killed with rows left `sending`, a long throttle,
  the paused queue), at most once a minute each. A worker killed mid-chunk while others continue leaves its rows
  `sending` until the run stalls at its end; they become `unconfirmed` then, which is the same outcome, a few minutes
  later. IE-26 to check the cost at 1M rows.
- **Finish transaction:** `UPDATE campaign_runs SET status = 'done', finished_at = now() WHERE id = $run AND status
  = 'running' AND NOT EXISTS (… active_run_id = $run AND status IN ('queued','sending'))`; if a row changed,
  `UPDATE campaigns SET status = 'sent' WHERE id = $campaign AND status = 'sending'`. Idempotent; either path may run it.

**P-11. SES v2 error classes** (amends arch §7.1; exception names from `@aws-sdk/client-sesv2` `SendEmailCommand`
`@throws`). Classify by `err.name`, then message, then network code:

| Error | Class | Row |
|---|---|---|
| 200 with `MessageId` | `accepted` | `accepted` |
| `MessageRejected`, `BadRequestException` | `rejected_permanent` | `failed` |
| `TooManyRequestsException`, `LimitExceededException` whose message is **not** about the daily quota | `throttled` | `queued` |
| `TooManyRequestsException` / `LimitExceededException` whose message mentions the daily quota (match `/daily/i`), `AccountSuspendedException`, `SendingPausedException`, **`MailFromDomainNotVerifiedException`**, **`NotFoundException`** (config set missing) | `account_blocked` | `queued`, `send` queue paused, alarm metric |
| HTTP 5xx with an SES response; `ECONNREFUSED`, `ENOTFOUND`, `EAI_AGAIN`; the SDK's connect timeout (`TimeoutError` whose message says the socket "did not establish a connection", `@smithy/node-http-handler` `setConnectionTimeout`; added at IE-27) (request never written) | `not_sent_transient` | `queued` (P-7) |
| Any other 4xx from SES with a response (e.g. `AccessDeniedException` when IAM is wrong); `CredentialsProviderError` (no credentials, request never sent) | `account_blocked` (added at SA-33: SES answered or nothing was sent, and the cause is account-wide) | `queued`, queue paused, alarm |
| Timeout after the request was written, `ECONNRESET`, `EPIPE`, `TimeoutError`, `AbortError`, anything else | `ambiguous` | stays `sending` (sweeper → `unconfirmed`) |

Changes from §7.1: `MailFromDomainNotVerified` moves from `rejected_permanent` to `account_blocked` (an account-wide
misconfiguration would otherwise fail 1M rows one by one); `NotFoundException` added. Which exception carries
"Daily message quota exceeded" in SES v2 is not in the SDK types: fullstack-engineer confirms with the AWS docs
(Context7) during FE-47, and FE-53's fake emits both the rate and the daily-quota variant.

**P-12. Recipient allowlist** (arch §8.2, D-098 (5)). One config key (IE-25 names it) holding exact addresses and
`*@domain` entries (exact domain, lower case), or the single value `*` meaning everyone.
- **Required for `api` and `worker` when `NODE_ENV=production`; unset locally means everyone (the sink).** Staging
  runs `NODE_ENV=production` too (TLS, `DB_OPTIONS`), so "production refuses an allowlist" can't be told apart from
  staging with today's keys. Inverting the rule fails closed: any deployed environment that forgets the key won't
  start, and **production sets `*` only once S-070 has landed**, which is the D-098 (5) gate written in config. PM Q-1.
- Enforced in three places: the send route (count of eligible rows outside it → `not_allowlisted` blocker with the
  count; PM Q-2), the test send (an address outside it → 400 per address, same shape as `invalid_email`), and the send
  processor right before `SendEmail` (row → `failed`, `error_class = 'not_allowlisted'`, never sent). The worker
  check is the backstop that FE-48's "refused rows recorded, never sent" means. OTP mail is not checked (officers
  must sign in to staging).

**P-13. Event identity and precedence (FE-54).** Raw SNS delivery (infra §6) leaves no SNS `MessageId`, and the
SES event has no single id. So:
- `provider_event_id = <eventType>:<mail.messageId>:<feedbackId for Bounce/Complaint, else the type's timestamp>`;
  `occurred_at` = the type's own timestamp (`delivery.timestamp`, `bounce.timestamp`, `complaint.timestamp`,
  `open.timestamp`, `deliveryDelay.timestamp`; `mail.timestamp` for Reject). Never receipt time, or replays
  don't dedupe on `(provider_event_id, occurred_at)`.
- Rank: `accepted` 1 < `delivered` 2 < `opened` 3 < `bounced` = `rejected` 4 < `complained` 5. An event moves a
  row only to a higher rank. From-state × event:

| Row now ↓ / event → | Delivery | Open | Bounce (any) | Complaint | Reject | DeliveryDelay, other |
|---|---|---|---|---|---|---|
| `sending` (P-8), `unconfirmed`, `accepted` | `delivered` | `opened` | `bounced` | `complained` | `rejected` | record only |
| `delivered` | no-op | `opened` | `bounced` | `complained` | no-op | record only |
| `opened` | no-op | no-op | `bounced` | `complained` | no-op | record only |
| `bounced`, `rejected` | no-op | no-op (never overrides an error) | no-op | `complained` | no-op | record only |
| `complained` | no-op | no-op | no-op | no-op | no-op | record only |
| `queued`, `failed`, `unsent` | log + metric, no-op (SES didn't accept it from us) | same | same | same | same | same |

  Legacy guarded by timestamp instead and let Open overwrite anything without an error code
  (`legacy/backend/src/email/utils/callback/query.ts`, `updateMessageWithRead`); rank keeps "complaint after open
  wins" and "Open never overrides an error". `error_code` = `hard_bounce` / `soft_bounce` (bounceType `Permanent` /
  `Transient`) plus the subtype in `error_detail`; complaint feedback type in `error_detail`. A suppression-list
  bounce (subtype `OnAccountSuppressionList`) is a `bounced` hard bounce, not `skipped_blacklisted` (that status is
  for materialise; infra §6 says otherwise, raised in SA-32). `delivered_at`/`opened_at` set when those apply.
- Blacklist: hard bounce → each `bounce.bouncedRecipients[].emailAddress`; complaint → each
  `complaint.complainedRecipients[].emailAddress` (legacy read `bounce.bouncedRecipients` for complaints too, so it
  never blacklisted them: `legacy/backend/src/email/utils/callback/parsers/ses.ts:221-229`) unless
  `complaintFeedbackType = 'not-spam'`. Legacy also required a feedback type to be present (`ses.ts:126-132`); many
  complaint reports have none, so Postwoman blacklists those (deviation, logged for the PM). Addresses through
  `normaliseEmail`; `INSERT … ON CONFLICT DO NOTHING` with `reason` and `source_event_id`; first reason wins.
- Mail without a `delivery_id` tag (`kind=test`, `kind=otp`): no `deliveries` change, no `delivery_events` row;
  hard bounces and complaints still blacklist (as legacy, which blacklisted before looking for the message id,
  `ses.ts:255-259`). PM Q-3.
- A `delivery_id` that matches no row (redacted, or a bad tag): log + metric, delete the message (retrying can't help).
  A malformed body or a database error: leave the message; after `maxReceiveCount` it reaches the DLQ.

## Pipeline track (fullstack-engineer: FE-48..FE-51; review SA-33)

Send route and status (FE-48)
- R1 Route order and codes exactly as P-2 (404, `already_sent`, `version_conflict` + `currentVersion`, `send_blocked`
  + `blockers`), owner policy registered; int test for each code.
- R2 Advisory lock 4002 and `FOR UPDATE` taken before the blocker check; int test: an import flip racing a send
  either lands before the send (and the send sees it) or is refused because the campaign is no longer a draft.
- R3 Import flip refuses when the campaign isn't `draft` (carried SA-23; `recipients/import.ts` flip): import ends
  `superseded` or `failed`, never `ready`; int test.
- R4 Server blockers from the one shared function (P-3); int test per send-only code; test send's behaviour unchanged.
- R5 Two concurrent sends: exactly one run, one audit row, one 202; the other 409 `already_sent`.
- R6 Run, campaign `sending` + `sent_at`, and `campaign.send_started` (P-5 keys exactly) in one `withTx`; job added
  after commit; `add` failure → 202 + log (P-2 step 7).
- R7 Contract `packages/contracts/src/send.ts`: body `{ version }`, 202 `{ runId }`, error codes, `SendBlockerCode`.
- R8 `MAIL_FROM` production check is exactly `info@mail.postman.gov.sg` (D-099); config comment and tests updated.

Materialise (FE-48)
- R9 P-4 SQL: chunked by 10,000 with keyset on `row_no`, `chunk_no` continuous, `queued_at` = run `created_at`,
  eligible set from the recipients module only.
- R10 Restart test: kill after batch k, rerun: no duplicate rows, same `chunk_no`s, same totals.
- R11 Zero-eligible run → `done` and campaign `sent` (P-4).
- R12 Run `running` with `chunk_count`, `recipient_count`; `addBulk` in batches; job id `send-<runId>-<chunkNo>`.

Send processor (FE-49)
- R13 Job completes without sending unless the run is `running`; claim exactly arch §6.2 step 2 (`queued` only,
  `attempt + 1`, 180 s lease).
- R14 Rendering uses the test-send chain (`themedFor` in `campaigns/test-send.ts`, exported, not copied):
  `template()` → `renderEmail` → `buildEmail`; From "<name> via Postman" encoded (D-066/D-067); template compiled
  once per job; `{{recipient}}` = the row's address. If the boundary lint (ADR-0002, `postwoman/module-boundaries`)
  forbids `delivery` importing it from `campaigns`, it moves to a shared place; never a copy.
- R15 Unsubscribe link is `${APP_ORIGIN}/unsubscribe/test`; no `List-Unsubscribe` headers; a code comment points at
  S-070 (D-098 (5)). Test asserts both.
- R16 SES client `maxAttempts: 1`; `EmailTags` `delivery_id`, `run_id`, `kind=campaign`; `ConfigurationSetName` from
  config (IE-25 names it and picks tracking or no-tracking for campaigns).
- R17 Pacing: messages within a job spaced so a job takes about one second (no 50-message burst); bounded concurrency.
- R18 Allowlist backstop before `SendEmail` (P-12); test with a non-allowlisted row: `failed`, `not_allowlisted`,
  fake SES saw nothing.
- R19 Every outcome classified per P-11 by one pure function with a table-driven unit test covering every row.
- R20 One batched forward-only UPDATE per job (arch §6.2 step 4) plus shard deltas (P-9) in the same transaction.
  If it fails on a connection or failover error, it retries with backoff for up to 120 s (arch §7.3 failover budget),
  results held in memory, before the job gives up; same for the step 5 return to `queued` (IE-26 (4)). Int test with
  the writer pool failing for a few seconds: no `unconfirmed` rows.
- R21 Run status re-checked every 10 messages.
- R22 **Duplicate-send proof:** int test runs the same job twice (and two workers at once on one chunk): each
  `delivery_id` reaches fake SES once.

Resilience (FE-50)
- R23 Throttle: unattempted + throttled rows back to `queued` in one transaction (`WHERE status = 'sending' AND
  attempt = $n`), then `worker.rateLimit(ms)` + `RateLimitError`; no row `failed` because of throttling.
- R24 Not-sent transient: rows `queued`, job throws; on the job's last attempt those rows `failed` (P-7).
- R25 `account_blocked`: rows `queued`, `send` queue paused, alarm metric logged; how ops resumes it is written in
  the README (FE-52).
- R26 Send job options per P-6, including `removeOnFail: true`; with no failed jobs kept in Redis, the worker emits
  `job_failed{queue,job}` from its `failed` event (infra §7.1, IE-26 (2)), on both queues.
- R27 Reconciler and finish per P-10 (`runs_stalled` also counts runs `materialising` for more than 5 minutes, IE-26 (2)): progress probe, stalled-only sweep and re-add, materialise re-add, finish
  transaction idempotent; heartbeat metric per scheduler (IE-25 names them).
- R28 Sweeper turns expired leases into `unconfirmed`, never `queued`; int test with a worker killed mid-chunk.
- R29 Redis flushed mid-run: the run completes within a few minutes with no duplicates (int test).
- R30 Counter invariant: after every pipeline int test, per campaign, shard sums equal `count(*) GROUP BY status`
  for counted statuses, and `recipient_count − sum` equals the `queued` + `sending` count.
- R31 Run `done` → campaign `sent`; nothing left `queued` or `sending`.

Load test (FE-51)
- R32 100k through compose at the configured rate with injected throttling and one worker restart: zero duplicate
  `delivery_id`s in the sink, zero throttle-caused `failed`, every row `accepted` or explained; R30 holds at the end.
- R33 Note records duration, peak Redis memory (`used_memory_peak`), worker RSS, how many reconciler stalls fired, and
  how many events arrived before their row's result write (log count).

## Events and UI track (fullstack-engineer-2: FE-53..FE-56; review SA-34)

Fake SES (FE-53)
- E1 Event bodies shaped like real SES events (IE-25 samples), raw (no SNS envelope), with `mail.tags`.
- E2 Throttle hook returns `TooManyRequestsException`; a daily-quota variant too (P-11).
- E3 Simulator-style addresses produce Bounce (Permanent, and one Transient), Complaint (with and without a feedback
  type) and Reject.
- E4 Counting mode keeps memory flat at 100k.

Ingest (FE-54)
- E5 Consumer on the jobs role; one transaction per receive batch; messages deleted only after commit.
- E6 `provider_event_id` and `occurred_at` per P-13; insert `ON CONFLICT DO NOTHING`; replaying a batch changes
  nothing (rows, counters, blacklist).
- E7 Precedence table P-13 implemented as one pure function with a table-driven test covering every cell, plus an int
  test that replays every event twice and in reverse order and ends in the same state.
- E8 Events for `sending` rows apply (P-8); int test: Delivery before the result write ends `delivered` with
  `provider_message_id` and `sent_at` set, the late result write changes nothing, counters match (R30).
- E9 `unconfirmed` row reconciled by any applying event; counters move (P-9).
- E10 Blacklist writes per P-13, including complaints from `complainedRecipients` and test/OTP mail (PM Q-3).
- E11 Unknown `delivery_id`: deleted with a metric; malformed or failing: left, reaches the DLQ after
  `maxReceiveCount` (IE-25).
- E12 R30's counter invariant holds after the ingest tests.

Send live (FE-55)
- E13 The dialog calls `POST …/send` with the version the page holds; every error code in R7 shown in the dialog
  (UX-33 copy), none swallowed; `version_conflict` and `already_sent` offer the right next step.
- E14 The confirm dialog's count is the review's `willReceive` (D-009); file name from the ready import.

Run status (FE-56)
- E15 Owner-only `GET` (contract in `packages/contracts/src/run.ts`): run status, `recipient_count`, counted
  statuses from the 16 shards, "not finished" derived (P-9); writer; no `deliveries` scan. A query plan or a test
  shows no `deliveries` access.
- E16 Campaign `sending` with no run row visible yet can't happen (same transaction, P-2); `materialising` shows
  Starting.
- E17 Polling per D-102 (6): every 5 s while `materialising` or `running`; after `done` every 60 s for 24 h (late
  bounces and complaints), then stops; paused while the tab is hidden, one poll on return; each poll is the E15 read
  and doesn't extend the session.

- E18 One metric, `ses_event_unexpected_state` (infra §7.1): events for a `queued`/`failed`/`unsent` row (P-13 last row: non-zero means a
  `not_sent_transient` call was in fact sent, the accepted risk in arch §7.1's "5xx with a response").

## Questions for the PM

- **Q-1 (P-12) Allowlist production rule.** Recommend: the allowlist key is required whenever `NODE_ENV=production`,
  with `*` as the explicit "everyone" value, and production sets `*` only after S-070 lands. Alternative: a new
  environment-name key so production can refuse an allowlist; it adds a key and fails open if mis-set.
- **Q-2 (P-12) Route behaviour when some recipients are outside the allowlist.** Recommend: refuse the send
  (`send_blocked`, `not_allowlisted`, with the count), which matches UX-33's "non-prod allowlist refusal" state; the
  worker backstop still records any that slip through. Alternative: send to the allowed ones and record the rest
  `failed`.
- **Q-3 (P-13) Blacklist hard bounces and complaints from test and OTP mail?** Recommend yes, as legacy (it
  blacklisted before looking up the message, `ses.ts:255-259`): an address that hard-bounced a test will bounce a
  campaign too.
- **Q-4 (P-13) Complaints with no feedback type.** Recommend blacklisting them (deviation from legacy
  `ses.ts:126-132`, which also never reached complaints because of the `:221-229` bug). Only `not-spam` is exempt.
- **Q-5 (P-4) Zero recipients at send.** Blacklist or unsubscribes can empty the list between Review and Send.
  Recommend the campaign ends Sent with 0 counts and UX-32 has plain copy for it, rather than a new error state.

## Review log

### SA-31: FE-47 spike (`697fc69`, note `6f57bae`), 2026-10-28

The limiter design holds: the queue-level limiter counts grouped jobs across groups and workers. Rulings: one config
value for `max = floor(0.8 × 0.9 × quota / C)` on every worker-send task (7 jobs/s, 350 msg/s at 500/s); in-job pacing
is required (R17), because the window is fixed and all jobs start at its edge; throttle uses global `worker.rateLimit`.
`attemptsMade` on a normal thrown error still to be shown in the FE-50 test (P-7). Arch v4.10 (`5f299e3`).

### SA-32: IE-25 (`infra.md` v0.14, `8d51999`), 2026-10-28

Agreed: event contract and samples (§6.1), dedupe key, Reject uses `mail.timestamp`, the read-fields table, SNS raw
delivery and queue settings (60 s, 20 s wait, maxReceiveCount 10, DLQ 14 days), ingest on worker-jobs with 4 receive
loops, one-by-one retry after a failed batch transaction, no raw body in logs, configuration sets (tracking for
campaigns, as legacy `email.class.ts:28`), allowlist row per D-101, `APP_ORIGIN` required on worker, `SQS_ENDPOINT`,
metrics in §7.1. Changed on my side: P-8 (IE-25's open ops point is right; events now apply to `sending` rows).
Raised: limiter max is `floor`, 7 jobs/s (SA-31), not 7.2 with even spreading; `SEND_JOB_CONCURRENCY` 4 caps one task
at about 200 msg/s with paced 1 s jobs, below 350; `SEND_CHUNK_SIZE` must divide materialise's 10,000-row batch;
add E18's metric to §7.1.

### SA-34 part 1: FE-53 at `d246ba3`, `64a13b1`, 2026-10-28

Unit tests 9/9 pass (run by me).
- E1 **pass with two fixes**: shapes match infra §6.1 (`packages/testkit/src/fake-ses.ts:194-264`, tags as arrays
  `:197-198`). (a) `suppressionlist@` gives sub-type `OnAccountSuppressionList` (`:240`); the real simulator gives
  `Suppressed` (§6.1 table). Both are Permanent, so ingest is unaffected, but the fake should match. (b) `mail.sourceArn`
  is missing (`:201-209`); §6.1's fake specifics list it. Nothing reads it, so minor.
- E2 pass: daily quota 400 `LimitExceededException` "Daily message quota exceeded." (`:88-92`); rate 429
  `TooManyRequestsException` (`:93-97`).
- E3 pass: Permanent, Transient, complaint with and without a feedback type, Reject (`:233-262`).
- E4 pass: 1,000 messages kept (`:61`, `:170-171`), delivery-id set about 10 MB at 100k (`:77-78`).
- Note for FE-54, not this range: `docker/elasticmq.conf` has `maxReceiveCount = 5`; IE-25 §6.2 says 10.

### SA-33 part 1: FE-48 (no allowlist yet) at `ef60eb3`, `3be2d93`, `ebfa202`, `ddf8967`, `62a1794`, `21d08cf`, `3205429`, `6610067`, 2026-10-28

`send.int` and `materialise.int` 14/14 pass (run by me).
- P-1 pass: `0007` adds the four run columns and the `import_id` FK.
- R1 pass: order 404 → `already_sent` (+status) → `version_conflict` (+`currentVersion`) → `send_blocked`
  (`packages/core/src/campaigns/send.ts:29-50`); owner policy on the route (`apps/api/src/send.ts:14`).
- R2 pass: lock 4002 then `FOR UPDATE` (`send.ts:24-27`); the flip takes the same lock (`recipients/import.ts`
  `lockCampaignImports`).
- R3 pass: flip supersedes when the campaign isn't a draft (`import.ts` flip, `campaign?.status !== 'draft'`); test
  shown failing without the fix.
- R4 pass: one `draftBlockers(…, 'test' | 'send')` (`campaigns/blockers.ts:48-57`); send adds `no_receiving_rows`,
  `test_needed`, `test_changed` (`send.ts:44-49`).
- R5, R6 pass: one `withTx` for run, status, `sent_at`, audit with exactly the P-5 keys (`send.ts:52-65`); `add`
  failure logged, still 202 (`apps/api/src/send.ts:20-21`).
- R7 pass: `packages/contracts/src/send.ts`; 202 body is a superset (`status`, `startedAt`). R8 pass: `config.ts:80`.
- R9 **fail (cost at 1M)**: every batch runs `count(*)` over the run's rows so far (`delivery/materialise.ts:88-91`),
  and new pages aren't all-visible, so it heap-reads them: about 100 batches × 500k rows on average = ~50M reads
  for a 1M send. FE-51's 100k run won't show it. Fix: keep the running total on the locked run row
  (`recipient_count = recipient_count + inserted` in each batch's transaction) and take `done` from it; `last` stays
  `max(import_row_no)` (one descent of the unique index). The end step (`:106-108`) uses the same column. Then
  record a 1M-row materialise time in FE-51's note.
- R10, R11, R12 pass: crash/resume and redelivery tests; zero eligible ends `done`/`sent` (`materialise.ts:110-113`);
  `addBulk` of 1,000 with P-6 options (`:37-54`), materialise job options per P-4 (`:24-30`).
- Allowlist (P-12): ruled (D-101, `9cfb838`); review when built.
- R9 re-check at `b71f809`: **pass**. Running `recipient_count` updated under the run row lock in each batch
  (`delivery/materialise.ts`), `last` from the unique index; 1M-row file (771,427 eligible) materialised in 11.1 s
  (engineer's machine, env-gated test).
- P-9 helper at `d6db696`: pass. `applyStatusDeltas` (`delivery/stats.ts:44-54`) takes old/new from the caller's
  `RETURNING`, nets them, one upsert on a random shard; column names only from the fixed set (`:11-24`, `:47`). A
  shard can go negative; only sums are read. Used by R20/E6 when those land.

### SA-33 part 2: allowlist at `de78cf6`, 2026-10-28

- P-12 / D-101 **pass**. Parse and match: exact addresses and `*@domain` (that domain only), lower-cased, `*` alone is
  everyone, a mixed `*,…` value is refused (`packages/core/src/allowlist.ts:10-30`). Production requires a non-empty
  value for api and worker (`config.ts`, PRODUCTION list). The route's count uses the same rule in SQL
  (`split_part(…, '@', 2)` = the JS `lastIndexOf('@')` domain, since `recipient_normalised` has one `@`) in the same
  query as will-receive (`recipients/review.ts` `eligibleCount`); `not_allowlisted` with `count`
  (`campaigns/send.ts`). Test send refuses per address, 400 with `body.to.N` (`campaigns/test-send.ts`). OTP not
  checked, as ruled. R18 (worker backstop) waits for FE-49.
- R14 note: `template()` has no compile step; rendering per row through the exported `themedFor` is accepted.
- Also in this commit, for IE-27: `SEND_CHUNK_SIZE` must divide 10,000 (as SA-32 asked); `SEND_JOB_CONCURRENCY`
  default 8; `SEND_INFLIGHT_PER_JOB` default 10 (matches infra §9.1 since `5b5901e`; my note of 25 read older text); `APP_ORIGIN` required for
  worker.

### SA-34 part 2: FE-56 at `620f0f2`, `0cb4cfd`, `9fe435b`, 2026-10-28

- E15 **pass**: one statement, latest run plus a lateral sum of the 16 shard rows, on the writer
  (`packages/core/src/delivery/run-status.ts:12-34`); `notFinished = recipient_count − counted`; the int test checks
  that `deliveries` partitions see no scans across reads (`apps/api/src/run.int.test.ts`). Owner-only, 404 without a run
  (`apps/api/src/run.ts:8-19`). Migration `0008` indexes `campaign_runs(campaign_id)`: right, the poll and the list's
  `max(finished_at)` both use it.
- E16 pass: `materialising` shows Starting; send and run are written in one transaction, so a `sending` campaign always
  has a run.
- E17 pass (D-102 (6)): 5 s, then 60 s for 24 h, paused while hidden (`apps/web/src/campaigns/RunStatus.tsx:19-21`,
  `:88-125`); `touch: false` on the route.
- **Fix:** `/api/auth/config` hard-codes `recipientAllowlist: false` (`apps/api/src/auth.ts`, "until FE-48's key
  lands"). The key landed in `de78cf6`: it should be `config.RECIPIENT_ALLOWLIST !== null`, else staging never shows
  the D-102 (4) notice.
- Later, not this sprint: shards are per campaign but `recipient_count` is per run. When S-056 retry runs land,
  `notFinished` needs the campaign's rows, not the latest run's (note for SA-35 / S-056).

### SA-33 part 3: FE-49 at `3013ed5`, `d6db696`, `450f15e`, `e2d76a6`, `4989127`, 2026-10-28

`core/delivery/send.int` and `worker/send.int` 14/14 pass (run by me).
- R13 pass: run read with the message in one query, nothing sent unless `running`, claim as §6.2 step 2
  (`packages/core/src/delivery/send.ts:78-94`).
- R14 pass: `campaigns.themedFor` per row (`send.ts:147`). R15 pass: placeholder link, no List-Unsubscribe, S-070
  comment (`:145-146`), asserted on the captured message.
- R16 pass: `maxAttempts: 1`, keep-alive sockets = concurrency × inflight, 3 s connect / 15 s request timeout so a
  hung call ends `ambiguous` (`:28-35`); tags and `ConfigurationSetName` (`:155-158`).
- R17 pass: send i at `t0 + i × 1000/C` across lanes (`:102-112`); test shows ≥ 900 ms span.
- R18 pass: `allows()` before SendEmail, row `failed`/`not_allowlisted` (`:144`).
- R19 **pass with one addition (my table's gap, P-11 amended)**: `classify.ts:18-29` matches P-11 as written, but an
  unknown 4xx from SES (an `AccessDeniedException` after an IAM mistake) and `CredentialsProviderError` fall through
  to `ambiguous`, so a wrong IAM policy would leave a whole campaign `unconfirmed` without sending anything. Both
  become `account_blocked` (queue paused, alarm). Add two rows to the table test.
- R20 pass: CTE locks rows still `sending`/`unconfirmed` at the claim's attempt, `RETURNING old, new` into
  `applyStatusDeltas`, requeue in the same transaction (`:171-201`); 120 s retry except SQLSTATE 22/23/42
  (`:204-218`); event-moved row skipped with no counter change (test).
- R21 pass (`:110`). R22 pass: sequential and concurrent re-runs, zero duplicate `delivery_id`s in the fake's stats.
- R30 pass: invariant in `afterEach` of `send.int.test.ts`.
- Worker (`apps/worker/src/send.ts`): limiter `floor(72 × rate / (100 × C))` in integers (`:7`, D-103); throttle and
  blocked use global `rateLimit` + `RateLimitError` (`:47-55`, SA-31); queue paused on `account_blocked`; P-7
  last-attempt (`:36`); `send_result{class}` and `job_failed` (`:43`, `:61-64`). Pass.
- Finish after a chunk reads 16 shard rows, then the finish transaction (`send.ts:226-247`): pass (P-10).
- P-11 amended again (IE-27, infra-expert): a connect timeout is `not_sent_transient`, not `ambiguous`; the request
  timeout stays `ambiguous`. **Fix found while checking it:** in the installed `@smithy/node-http-handler` 4.12.1
  (what `@aws-sdk/client-sesv2` resolves to), `requestTimeout` only logs a warning unless `throwOnRequestTimeout:
  true` is set (`dist-cjs/index.js:83-98`), so R16's "a hung call ends ambiguous after 15 s" doesn't hold today:
  `createCampaignSes` (`send.ts:33`) must set `throwOnRequestTimeout: true`, with a test that a stalled fake ends the
  call as `ambiguous`.

### SA-33 part 4: FE-50 at `04d52d3`, 2026-10-28

`reconcile.int` and `worker/send.int` 11/11 pass (run by me). R23-R26 were reviewed with FE-49.
- R27 **pass**: `packages/core/src/delivery/reconcile.ts:41-79`. Materialising runs over 1 min re-added, over 5 min
  counted stalled (`:47-55`); running runs probed through the 16 shard rows against `progress` (`:58-70`); only a run
  idle for 2 min is swept, has missing chunks re-added (checked with `getJob` first, so `reconciler_reenqueued`
  counts real losses, `:98-106`) and finished; an unfinished stalled run is looked at again 2 min later (`:76`).
  Scheduler `upsertJobScheduler('reconciler', every 60 s)`, heartbeat only after a successful tick
  (`apps/worker/src/jobs.ts`). A tick that overruns a minute can overlap the next; every step is idempotent, so
  accepted.
- R28 pass: sweep is a `FOR UPDATE` CTE, `sending` with expired lease → `unconfirmed`, deltas applied (`:82-95`);
  tests: killed worker's chunk (lease expired), unexpired lease untouched, live job not re-added, finish idempotent.
- R29 pass: 1,500 recipients, Redis flushed after ≥ 300 accepted, all accepted, zero duplicate `delivery_id`s.
- P-7 shown: last attempt fails the not-sent row with `attempt` 2, earlier attempt requeues. Pass.
- R30, R31 pass.
- Note for IE-27: `run_unconfirmed_pct` comes from `worker-send` when a chunk finishes the run and from
  `worker-jobs` when the reconciler does, so the alarm must not filter on one `service` value.

### SA-34 part 3: FE-54 at `e49ffa1`, `488aeac`, `e9a5d22`, 2026-10-28

Unit 84/84, `core/delivery/events.int` 5/5, `worker/events.int` 1/1 (run by me).
- E5 pass: four long-poll loops, one transaction per receive, delete after commit, one-by-one retry, unreadable
  bodies left for the DLQ (`apps/worker/src/events.ts:39-96`).
- E6 pass: P-13 identity and `occurred_at` (`packages/core/src/delivery/events.ts:58-111`, `:104`); insert
  `ON CONFLICT DO NOTHING RETURNING`, only fresh events apply (`:211-220`).
- E7 pass: `nextStatus` (`:116-130`), every cell asserted in `events.test.ts`.
- E8, E9 pass: `sending`/`unconfirmed` rank with `accepted`; message id and `sent_at` filled where null (`:228-230`).
  Rows locked `FOR UPDATE` in id order (`:188-192`), so the worker's result write waits and then skips the row.
- E10 pass: permanent bounces and complaints (from `complainedRecipients`, any type but `not-spam`), every kind,
  `normaliseEmail`, `source_event_id`, first reason wins (`:76-94`, `:161-167`).
- E11, E12, E18 pass.
- Choices (a)-(e) accepted: (a) unexpected-state events stored (forensics), metric counted; (b) `other` types deleted
  unstored; (c) `raw` keeps the event block (that recipient only) and drops headers, source and destination; it lives
  in weekly partitions dropped after 30 days (arch §5.2), inside the D-022 window; (d) row lookup by the first run's
  `created_at` as `queued_at` (P-4) with one-partition pruning, the right fix; (e) error name and pg code only in logs.
- Minor, for fullstack-engineer (no rework of FE-54): the worker's result-write CTE (`delivery/send.ts:182-184`) and
  the sweep (`reconcile.ts:85-87`) lock rows in no set order while ingest locks in id order, so a deadlock between
  them is possible. Postgres aborts one (40P01), and both sides retry (result write: not a 22/23/42 code; ingest: the
  one-by-one pass), so nothing is lost, but `ORDER BY d.id` in both `FOR UPDATE` CTEs avoids it.
- Stale comment: `docker/elasticmq.conf:9` still says "deferred events"; P-8 no longer defers.
- **Correction (infra-expert, IE-28):** E5 should have failed. `DeleteMessageBatch` (`apps/worker/src/events.ts:90-96`)
  isn't in a try/catch and `loop` awaits `handleBatch` unguarded (`:52`), so one SQS error rejects the loop's promise,
  which nothing awaits until `stop`: an unhandled rejection takes worker-jobs down. Fix: catch it like the receive
  (`:45-49`); the messages come back and dedupe absorbs them. E5 open until the fix; I missed it.

### SA-33 part 5: FE-49 fixes at `5579e7a`; partition maintenance at `365bf5a`, 2026-10-28

- R19 **pass**: `classify.ts:24-35`: `CredentialsProviderError` and any other 4xx → `account_blocked`; 5xx and the
  connect timeout (`/did not establish a connection/`) → `not_sent_transient`; request and socket timeouts stay
  `ambiguous`. Throttle names are matched before the 4xx rule, so a 429 is still `throttled`. Table test uses the
  three timeout messages verbatim from `@smithy/node-http-handler` 4.12.1 (27/27).
- R16 **pass**: `throwOnRequestTimeout: true` in `createCampaignSes`; int test with a server that never answers ends
  the chunk with the row `sending` (ambiguous).
- Test-only fixes (throttle window tolerance, R25 race wait, timeouts) accepted.
- Partition maintenance (PM add-on to FE-50): hourly `upsertJobScheduler('partition-maintenance')` calling
  `ops.run_partition_maintenance()` on the writer pool, heartbeat after success (`apps/worker/src/jobs.ts`); matches
  arch §5.2 and infra §7.1. Pass.
- Still open (minor, from SA-34 part 3): `ORDER BY` in the result-write and sweep `FOR UPDATE` CTEs, not in `5579e7a`.
- Lock order **pass** at `dc975b3`: `writeResults` locks every row it may touch in id order first, then the CTE also
  orders by id; the sweep CTE orders by id; matches the ingest's id-order lock. FE-49 and FE-50 have no open items.

### SA-34 part 4: FE-55 at `b8490d1`, `611f77a`, `55e88d9`, `61c74ec`, 2026-10-28

Reviewed for E13/E14 (route use); layout and copy are UX-36's.
- E13 **pass**: the dialog sends `{ version }` through `withSavedVersion`, which flushes pending autosaves and runs the
  send in the save queue, so the version is the one the officer's edits produced (`CampaignLayout.tsx:223-232`).
  `failureOf` maps every route answer (`SendDialog.tsx:46-57`): `already_sent`, `version_conflict`, `send_blocked`
  (with `not_allowlisted` alone, D-102 (3)), other errors and no reply. A 30 s no-reply leaves the request running and
  shows 8e; Try again is safe because the route is one-shot, and a send that did start lands in `already_sent` → status
  (`:80-90`). Stack e2e drives 8f, 8g, 8h through the real route.
- E14 pass: count is the review's `willReceive`, file the ready import's name; real-send e2e sees each recipient once.
- Minor: if the pre-send flush fails, `withSavedVersion` throws `Error('unsaved')` (`CampaignLayout.tsx:225`), which
  `failureOf` shows as 8d "service busy". The save's own error (conflict banner or save failure) is already on the
  page, so the officer isn't misled about the send, but the dialog's wording is off. Copy/state choice is the PM's.
- Ruled D-102 (11): the dialog stays open with "We couldn't save your latest changes, so nothing was sent." and Try
  again; fix in FE-57. Re-check when it lands.
- E5 **pass** at `d0c9509`: the loop catches any `handleBatch` failure, logs name and code, waits 1 s, carries on
  (`apps/worker/src/events.ts`); unit test. `elasticmq.conf:9` comment reworded. FE-56 `recipientAllowlist` fix
  confirmed at `b8490d1` (`apps/api/src/auth.ts:86`, int test for set, `*` and unset). FE-54 and FE-56 have no open items.

### SA-33 part 6: FE-51 note (`docs/rewrite/notes/fullstack-engineer-s052b-load.md`, `1eb0925` +1), 2026-10-28

- R32 **pass**: 100k through compose at 350/s, 15 s throttle at 200/s, `SIGKILL` mid-chunk: 0 duplicate
  `delivery_id`s, 0 `failed`, 99,993 `delivered` + 7 `unconfirmed`, and the 7 are exactly the killed job's claimed,
  unsent rows (fake accepted 100,000 − 7). Rows SES accepted before the kill reached `delivered` from their events
  with no result write: P-8 as revised, shown end to end. R30 holds at the end.
- R33 pass: 299 s sending (334/s), `done` at 511 s (the stall + lease tail after a kill, expected under P-10), Redis
  peak 4 MiB, worker 286 MiB, CPU median 29 % / peak 47 % of a core, 1 stall, 0 re-adds; 1M materialise 11.1 s.
- Known, by design (arch §7.1): a worker killed mid-chunk leaves its claimed-but-unsent rows `unconfirmed`, never
  re-sent automatically; they become retryable by the officer with S-056. Not a defect.
- **SA-33 complete:** FE-48..FE-51 have no open items.

### SA-33/34 follow-ups: `f92b401` (FE-57), `3488747` (D-104), 2026-10-28

- D-102 (11) **pass**: `failureOf` maps `Error('unsaved')` to its own `unsaved` state (`SendDialog.tsx`), dialog stays
  open with the ruled copy and Try again; unit test updated.
- D-104 concurrency **pass**: `SEND_JOB_CONCURRENCY` default 12 (`config.ts`), config test; keep-alive `maxSockets`
  follows (12 × 10 = 120). With `DB_POOL_MAX` 10, a job may wait briefly for a connection at its claim or result write;
  each holds one only for those statements, so no change. Load script gains `--no-throttle` for the clean run.
- Waiting: the D-104 (4a) worker commit and the clean run's numbers.
- D-104 (4a) **pass** at `ae709f1`: an `ambiguous` outcome joins the forward-only finals as `unconfirmed` with
  `error_class = 'ambiguous'`, code and detail, `sent_at` null (`delivery/send.ts` sendChunk, writeResults); same CTE
  guard and RETURNING deltas, so an event that already advanced the row wins. The never-answering-server test ends the
  row `unconfirmed` and the run `done` without the reconciler. Ingest unchanged (P-13 ranks `unconfirmed` with `accepted`).
- Clean run 3 (D-104, FE-51 note): 349/s, `done` at 292 s, 0 duplicates, 0 failed. Above the ~345/s threshold, so
  the 25-minute AC stands (500k ≈ 23.9 min).

### SA-36: D-106 (test optional with acknowledgement), items before FE-58/FE-59

- T1 `POST …/send` body `{ version, sendWithoutTest?: boolean }` (strict schema; any other value 400). Without
  `sendWithoutTest: true`, a missing or outdated test still adds `test_needed` / `test_changed` (409 `send_blocked`).
- T2 With it, **only** those two codes are dropped; every other blocker (message, recipients, `field_missing`,
  `no_receiving_rows`, `not_allowlisted`, `recipients_checking`) still blocks. Int test: `sendWithoutTest` plus another
  blocker is still 409 with that blocker.
- T3 Order unchanged: 404 → `already_sent` → `version_conflict` → `send_blocked`.
- T4 `campaign.send_started` details add `test: 'current' | 'none' | 'outdated'`, computed on the server from
  `testStatus` in the same transaction, never taken from the client; `hash` stays the message hash sent. A
  `sendWithoutTest: true` with a current test records `current`.
- T5 Test send itself unchanged (limits, blockers, audit, hash).
- T6 UI (FE-59): the checkbox is required only when the page's test status isn't current; the flag is sent only then;
  a `test_needed`/`test_changed` 409 (an old tab, or the message changed under the dialog) shows the warning, never a
  silent send. Section flags: Test is "Recommended", not a blocker; nothing else in `blockersFor` changes.
- FE-58 at `1b92f09`, `8f73eb9`: **pass** T1-T5. Strict body with `sendWithoutTest: z.boolean().optional()` (a
  non-boolean is 400, `apps/api/src/send.ts`); only `test_needed`/`test_changed` are skipped and only when the flag is
  true (`packages/core/src/campaigns/send.ts`); order unchanged; audit `test` from the server's `testStatus`
  (`changed` → `outdated`); test send untouched. Int tests cover the flag with a subject blocker, stale version and a
  sent campaign. architecture.md v4.12 updated (4.2, 5.1, 6.1, 8.3). T6 waits for FE-59.
- FE-59 at `061abaa`, `1ce8e5e`: **pass** T6. `needsAck` when the page's test isn't current or the server said so;
  `sendWithoutTest: true` only then; Send gated until ticked, and an unticked press makes no request (e2e counts 0
  POSTs) (`apps/web/src/campaigns/SendDialog.tsx`). A 409 with only `test_needed`/`test_changed` shows the warning with
  the box unticked and "Nothing was sent."; mixed with other codes, the other blockers are listed and the next attempt
  gets the warning if still needed, so nothing sends silently. `blockersFor` changes only the Test entries (kind
  `rec`); the all-combinations test shows Send is available exactly when To, From and Message are done
  (`blockers.ts`, `blockers.test.ts`). **SA-36 complete.**

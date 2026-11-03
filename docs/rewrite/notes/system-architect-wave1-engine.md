# Wave 1 run-engine note: stop, resume, auto-halt, report, retention (SA-54)

Owner: system-architect. Cross-review: infra-expert (IE-48). Rules on: `main` (PM-7). Builds: fullstack-engineer (FE-94..FE-99).
Stories: S-055, S-057, S-062. Inputs: arch §6.1-§6.5, §7; D-022, D-098 (3), D-124 (9), D-146 (b)(d)(e)(f); infra.md §1.3 (IE-47 draft);
SA-53 (`notes/system-architect-wave1-suppression.md`, whose §8 adds `queued_count` and the skipped rows this note relies on).
Status: **ruled in D-147 (2026-11-03).** The sections below are updated to the ruling; §9 lists it.

## 1. What legacy did

- **Stop and retry.** Stop set the job `STOPPED` and the logger worker finalised it. "Resuming the job is exactly the same as
  retrying": messages with no `message_id` were sent again (`legacy/docs/sending.md:99-105`).
- **Auto-halt.** Halt was checked on every bounce **and** complaint callback (`legacy/backend/src/email/utils/callback/update-status.ts:44,65`).
  It halted when hard bounces were > `MIN_HALT_NUMBER` (10) **and** hard bounces divided by messages with any status were
  > `MIN_HALT_PERCENTAGE` (0.1), counted campaign-wide (`legacy/backend/src/email/utils/callback/query.ts:139-212`; defaults
  `legacy/backend/src/core/config.ts:594-605`). It set `campaigns.halted` and called `stop_jobs`.
- **A halted campaign could never be sent again** (`legacy/backend/src/core/services/job.service.ts:47-55`) unless ops set
  `halted = NULL` by hand (`legacy/backend/src/core/models/campaign.ts:86`).
- **Report.** The api streamed JSON in 10,000-row OFFSET pages from the replica, with a 0.5 s pause between pages
  (`legacy/backend/src/core/services/stats.service.ts:297-350`). The **browser** built the CSV in memory, with columns
  `recipient, status, unsubscribeReason, errorCode, updatedAt`, and `UNSUBSCRIBED` replacing the status of anyone who had
  unsubscribed (`legacy/frontend/src/components/common/export-recipients/ExportRecipients.tsx:85-123`).
- **Retention.** Reports were kept 30 days. A Monday 09:00 SGT digest listed campaigns expiring in 7-14 days
  (`legacy/sst/packages/functions/src/cron-jobs/redaction-digest/helper.ts:16-17,42-62`; `legacy/sst/stacks/MyStack.ts:45-47`).

## 2. Run and campaign states

As today, `campaign_runs.status` is one of `materialising | running | stopped | halted | done`, and campaigns are
`draft | scheduled | sending | stopped | halted | sent`. Both CHECKs already allow every value
(`packages/core/src/delivery/schema.ts:39`, `packages/core/src/campaigns/schema.ts:36`). **No new stored state.**

```mermaid
stateDiagram-v2
  [*] --> materialising: Send (route tx)
  materialising --> running: materialise done
  materialising --> done: nobody to send
  running --> done: every row counted
  running --> stopped: Stop (officer)
  running --> halted: hard-bounce threshold (system)
  stopped --> [*]: stop job sets finished_at
  halted --> [*]: stop job sets finished_at
```

- **A stopped or halted run is final.** Resume creates a new `retry` run (§4). The old run and its BullMQ group are never
  resumed (arch §6.2, FE-2 A2).
- **Campaign status follows** in the same transaction: `sending` becomes `stopped` or `halted`, a resume moves it back to
  `sending`, and the latest run `done` makes it `sent`.
- **"Stopping" and "Halting" are derived, not stored:** the run is `stopped` or `halted` and `finished_at IS NULL`. In that
  state the stop job is still marking rows and in-flight SES calls are finishing. `GET …/run` returns `status: 'stopping'`
  for a stopped run with no `finished_at`. A halted run reads `halted` at once (the officer didn't act; counts settle
  under it). Resume is offered only once `finished_at` is set.
- **What the status page shows** (D-147; UX-58 and FE-98 build to this; `RunStatus.tsx`'s `phaseOf` stops mapping
  stopped and halted to Sending):

  | Run | Shows | Stop | Resume | Report |
  |---|---|---|---|---|
  | `materialising` | Starting | — | — | — |
  | `running` | Sending | yes | — | — (PM ruling: no Download while sending) |
  | `stopped`, no `finished_at` | Stopping | — | — | — (UX-58 mockup, as built in 02a209a) |
  | `stopped` | Stopped | — | yes | yes |
  | `halted`, no `finished_at` | Halted, counts still settling | — | — | yes |
  | `halted` | Halted, with H and S and the next steps (§5) | — | yes | yes |
  | `done` | Sent, or Sent with problems (D-124 (9)) | — | — | yes |

  After redaction: no Resume and no report; the page says the report was deleted after 30 days.
- **New column `campaign_runs.stopped_at`**, set in the transaction that stops or halts the run. It drives the "Stopped at …
  SGT" line and the 5 s measurement (§3.4).

## 3. Stop (S-055)

### 3.1 Route

`POST /api/campaigns/:campaignId/stop` takes a session, `ownCampaign`, the CSRF header and no body. In one `withTx`:
lock the campaign `FOR UPDATE`, then its latest run `FOR UPDATE`. The order is campaign, then run, then deliveries, as
everywhere (§3.3).

| Latest run | Result |
|---|---|
| `running` | Run → `stopped` with `stopped_at = now()`; campaign → `stopped`; audit `campaign.stopped` `{ runId }`. After commit, add `jobs:stop-run`. Answers 202 |
| `stopped` or `halted` | 200 with the current state (a double click) |
| `materialising` | **409 `not_stoppable_yet`** (§9 Q-E1) |
| `done` | 409 `already_finished` |

### 3.2 How the worker holds every message not yet handed to SES

Nothing new is needed for the hold itself; the worker already does it (`packages/core/src/delivery/send.ts`):

- **A job that starts after Stop sends nothing.** Step 1 reads the run status (`send.ts:87-88`).
- **A job already sending stops within about 200 ms.** One lane re-reads the status every 10 messages, and every lane
  checks `stop` before its next call (`send.ts:114-117`). At C = 50, 10 messages are paced 200 ms apart (SA-31).
- **A call already in flight is "handed to SES".** Its result is written as today (accepted, failed or unconfirmed) and
  reported (S-055 AC).

**One change, which closes a race:** `writeResults` puts unattempted rows back to `queued` (`send.ts:205-212`). If the
stop job has already passed that chunk, those rows would be stranded as `queued` in a stopped run. So `writeResults`
first reads `SELECT status FROM campaign_runs WHERE id = $run FOR SHARE`. That lock serialises it against the Stop
`UPDATE`.
- If the run is not `running`, **every row the write would have returned to `queued`** goes to **`unsent`** instead:
  unattempted, throttled, account-blocked and non-final `not_sent_transient` rows (`send.ts:129-140`). The move is
  `sending` → `unsent`, counted, with deltas. A throttle during Stop must not strand rows.
- If the run is `running`, they go back to `queued` as now.
- Either way, no `queued` row survives the stop job. Either the write committed first, and the stop job (added after
  Stop's commit) sees its rows, or Stop committed first, and the write sees `stopped`.

### 3.3 Stop job

`jobs:stop-run` runs on the `jobs` queue with `jobId = stop-<runId>`, a fixed 5 s backoff and 40 attempts, which is
longer than the 180 s lease. `removeOnComplete` and `removeOnFail: true`. One function serves Stop and halt:

1. `send.deleteGroup(String(runId))` (bullmq-pro 7.49, `queue-pro.d.ts:215`) is best effort. The run's waiting chunk jobs
   would otherwise each take a global limiter slot as no-ops, slowing every other campaign for up to 48 min on a 1M run.
   A job already fetched is still a no-op by step 1.
2. **`queued` → `unsent`** in ranges of 200 chunks: `WHERE active_run_id = $run AND chunk_no BETWEEN $a AND $b AND
   status = 'queued'`, on the `(active_run_id, chunk_no)` index. Rows are locked in id order (`ORDER BY id FOR UPDATE`, as
   the sweep, `reconcile.ts:85-98`), with deltas and `status_at`. Each range is its own transaction.
3. Expired leases (`sending` past `lease_until`) become `unconfirmed`, the same sweep the reconciler runs.
4. If the counters still show unfinished rows (`recipient_count − counted > 0`, 16 shard rows, no scan), the job
   **throws**, and BullMQ retries it in 5 s. In-flight calls finish within the 15 s request timeout; a dead worker's rows
   wait out the lease.
5. When none are left: `UPDATE campaign_runs SET finished_at = now() WHERE id = $run AND finished_at IS NULL`, then
   `deleteGroup` once more. A Stop that lands between materialise's `running` commit and its `enqueueChunks`
   (`materialise.ts:116-122`) can add the chunk jobs after step 1. Those jobs are no-ops, but they would still take
   limiter slots.

**Reconciler:** it also re-adds `stop-<runId>` for runs that are `stopped` or `halted`, have `finished_at IS NULL`, and
were stopped more than a minute ago (`reconcile.ts:46-55`, the same pattern as materialise). Today it looks only at
`running` runs, so without this a lost stop job would leave the run in "Stopping" for good. `finishRun` stays
`running`-only.

**Lock order.** Every path takes the campaign, then the run, then the delivery rows in id order:
- Stop route: campaign → run.
- `writeResults`: run (`FOR SHARE`) → deliveries.
- Materialise: run → deliveries (`materialise.ts:61-65`).
- Resume: campaign → run → deliveries.
- The halt check takes the run row only, in its own transaction after the ingest commits (§5).

A chunk claim (`send.ts:92-97`, no `ORDER BY`) can still deadlock with the stop job's range update. Postgres aborts one
side and both retry (job retry, job backoff); no row is lost.

### 3.4 Measuring "no SES call later than 5 s after Stop (p95)" on the stack

- **Server side.** `stopped_at` is the commit time of the Stop. Fake SES records `receivedAt` and the `run_id` tag on every
  call (`packages/testkit/src/fake-ses.ts:11-23`, `GET /messages`). Fake SES needs no change.
- **Spec** (`stop.stack.spec`, FE-95). A 5,000-row campaign at the local rate. When ≥ 200 are accepted, POST stop. Wait
  until `finished_at` is set, then compute `max(receivedAt for run_id) − stopped_at`. **20 cycles** in one spec, each a
  fresh campaign. **Pass: at least 19 of 20 are ≤ 5 s, and none is over 15 s** (the request timeout).
  - `stopped_at` comes back from `GET …/run` as `stoppedAt`. Both clocks are containers on the same Docker VM.
  - Expected value: about 0.2-0.5 s.
- **One cycle with slow SES:** a fake latency of 2 s per call. Calls already in flight finish after Stop, and their start
  times must still be within 5 s.
- **Unit test** (fake clock, `send.int.test.ts`): after the run is set `stopped` mid-chunk, the job starts at most
  `STATUS_CHECK_EVERY + inflight` more calls, and every unattempted row ends `unsent`. The same test covers the §3.2 race:
  the stop job runs before the chunk's result write.
- **Production** (IE-48, D-147 (6)): each chunk job emits `stop_latency_ms` itself when it sees its run is no longer
  `running`. It reads `stopped_at` and emits its own last `SendEmail` start minus `stopped_at`, or 0 if it started no
  call after it. There is no shared state and no scan. The alarm is p95 > 5 s (infra.md §1.3 item 9).

## 4. Resume (S-055, D-022, D-146 (d))

`POST /api/campaigns/:campaignId/resume` takes a session, `ownCampaign`, CSRF and no body. In one `withTx`, lock the
campaign, then the latest run.

| Check | Answer |
|---|---|
| Campaign not `stopped` or `halted` | 409 `not_resumable` |
| Latest run `finished_at IS NULL` (still stopping) | 409 `still_stopping` |
| `campaigns.redacted_at` set (30 days passed) | 409 `report_deleted`: the rows are gone |

If the checks pass:
1. Insert a run with `kind 'retry'`, `status 'materialising'` and the same `import_id`.
2. Set `recipient_count` = the **initial** run's `recipient_count`. This is the campaign Total, so `finishIfDone`, `runStatus`,
   `problemsSql` and the reconciler, which compare it with campaign-wide shard sums (`send.ts:238-244`,
   `run-status.ts:38-56`, `reconcile.ts:59-63`), stay right with no change. arch §5.1 flagged this ("Retry runs will need a
   campaign-wide total").
3. Set `queued_count = 0`, and the halt baselines from the current shard sums (§5).
4. Campaign → `sending`. Audit `campaign.resumed` `{ runId, fromRunId }`. After commit, add `materialise-<runId>`.

**Retry materialise** (the same job, branching on `kind`):
- Keyset over the campaign's rows on the existing unique key: `WHERE first_run_id = $first AND queued_at = $q AND
  import_row_no > $last AND status IN ('unsent', 'failed') ORDER BY import_row_no LIMIT 10000`. These rows become:
  - `skipped_blacklisted` or `skipped_unsubscribed` (`chunk_no = -1`) if the address is now on the blacklist or has an
    active officer-scope suppression (the same joins as `classifiedRows`, SA-53 §8);
  - otherwise `queued`, with `active_run_id = $run`, `chunk_no` from `queued_count`, and `status_at`.
- Then running and chunks as for an initial run. A re-run is safe: moved rows are no longer `unsent` or `failed`, and each
  batch holds the run lock.
- **Who gets it:** everyone not yet sent, which means `unsent` (held by Stop or halt) and `failed` (SES said no, or a transient
  error ran out of attempts; legacy also retried everything with no message id, `sending.md:101`).
- **Excluded:** `unconfirmed` (D-022, D-146 (d); there is no opt-in in wave 1), anything already accepted or with an event,
  and the hard-bounced rows themselves (`bounced`). Addresses blacklisted since then are skipped by the re-check
  (D-146 (b)).
- The confirm dialog's count is `unsent + failed` from `GET …/run`. It can be a little higher than what goes out, because
  of the re-check.
- **A halted run is never resumed unasked.** Only this route creates a retry run. The reconciler and the stop job never
  change `stopped` or `halted`.

## 5. Auto-halt (S-057)

**Rule (D-147 (5)).** It halts when **H > 10 and H × 20 > S**: more than 10 hard bounces **and** more than 5%. That keeps
legacy's strict comparisons (`query.ts:165-168`) but halves legacy's 10%, because SES reviews the shared account at
5% (infra.md §7). A halt is recoverable with Resume, and the baseline below stops a resumed run re-halting.
- **H** = hard bounces since this run started;
- **S** = rows SES accepted since this run started: `accepted + delivered + opened + bounced + complained + rejected`.
  Skipped, unsent, failed and unconfirmed rows never reached a mailbox, so they are left out.

**Counting H.**
- **Why a new counter.** A soft bounce also makes a row `bounced` (`packages/core/src/delivery/events.ts:117`), so the
  `bounced` column can't tell the two apart. Add a counter `campaign_stats_shards.hard_bounced`. The ingest
  (`events.ts:241-247`) adds +1 when a row moves into `bounced` with `error_code = 'hard_bounce'`.
- **Account-level suppression-list bounces** (`errorDetail` `Permanent/OnAccountSuppressionList`) are left out of H.
  SES doesn't count them in `Reputation.BounceRate` (IE-48). They still blacklist. **Global-list bounces
  (`Permanent/Suppressed`) count**: SES still tries those addresses, and their bounces do count. Legacy counted every
  `Hard bounce`.
- **Constants.** `HALT_MIN_HARD_BOUNCES = 10` and `HALT_HARD_BOUNCE_ONE_IN = 20` are code constants, not config: nobody
  has asked to tune them.

**Per run, with a baseline.**
- **Why a baseline.** The counters are campaign-wide. Without one, a resumed campaign would halt again on its first hard
  bounce, because the old bounces still exceed the threshold.
- **Columns.** `campaign_runs.halt_base_hard` and `halt_base_sent` take the shard sums of H and S when the run is
  created: 0 for an initial run, the current sums for a retry. The rule uses H − base and S − base.

**When it is evaluated.**
- **(1) After every ingest batch that commits a hard bounce,** for each campaign concerned, in its own transaction:
  `UPDATE campaign_runs … SET status = 'halted', stopped_at = now() WHERE campaign_id = $c AND status = 'running' AND <rule
  over the 16 shard rows> RETURNING id`. In the same transaction: campaign → `halted`, and audit `campaign.halted` with no
  actor, `{ runId, hardBounces, sent }`. After commit, add `jobs:stop-run`, which is the same stop path as §3.3.
- **(2) In the reconciler's per-minute probe** of running runs, which already reads the shard sums (`reconcile.ts:58-63`).
  This catches two concurrent ingest batches that each saw the threshold not yet crossed.
- **Only `running` runs halt.** A `done` run has nothing left to stop.

**What the officer sees** (UX-58). The status page shows the run Halted, with H and S. Next steps: download the report,
which has the bounced rows; the bounced addresses are already blacklisted, so other campaigns skip them; Resume sends to
the rest (D-146 (b)). The report is the full CSV; the next step tells the officer to filter the Status column for
Bounced (D-147 (7)). **No email** to the officer in wave 1: it comes with S-058 (D-147 (5), amends arch §6.2). Ops get the
`run_halted` notification.

## 6. Report CSV (S-062)

**Route.** `GET /api/campaigns/:campaignId/report.csv` takes a session and `ownCampaign`. It is a plain link (`<a href
download>`), so it needs no JS. As infra.md §1.3 item 6 recommends, it is **streamed, with no S3 object**, so UX-58's
"preparing" state isn't needed.
- 404 with no run; 410 `report_deleted` once `campaigns.redacted_at` is set.
- Available from the moment a run exists. The file is a snapshot, and its name says when it was taken.
- Audit `campaign.report_exported` `{ runId }` in its own transaction before the first byte.
- At most 2 streams per api task (IE-47).

**Reads.** On the **reader**, one short transaction per page, retrying a page on SQLSTATE 40001 (arch §5.2, §5.4). Pages
are keyset on the existing unique key `(first_run_id, import_row_no, queued_at)`:
`WHERE first_run_id = $first AND queued_at = $q AND import_row_no > $last ORDER BY import_row_no LIMIT 10000`. That gives
spreadsheet-row order with no new index. Each page is written with backpressure (await `drain`) and stops on `close`,
reusing S-041's streaming and `csvCell` (`apps/api/src/recipients.ts:135-160`, `packages/core/src/recipients/review.ts:194`).
1M rows is about 100 pages and 80-100 MB.

**Columns** (the words are the PM's; codes shown):

| Column | From |
|---|---|
| `Row` | `import_row_no` (the spreadsheet row, D-126) |
| `Recipient` | `recipient` |
| `Status` | `status` mapped to the status page's words (`apps/web/src/campaigns/RunStatus.tsx:51-53`): Sent, Delivered, Opened, Bounced, Complained, Failed, Not sent (stopped or halted = `unsent`), Not sent: unsubscribed, Not sent: blocked address (`skipped_*`), Unconfirmed, Not sent yet (`queued`/`sending`) |
| `Reason` | Plain words from `error_code`/`error_class` and `error_detail`: hard or soft bounce plus sub-type, complaint feedback type, SES rejection; blank when none |
| `Time (SGT)` | `status_at`, written `YYYY-MM-DD HH:mm:ss` |
| `Unsubscribed` | `yes` if an active officer-scope suppression for this address has `source_campaign_id` = this campaign (left join on `suppressions_active_key`) |
| `Unsubscribe reason` | That row's `reason` words and `reason_detail` (citizen text, through `csvCell`) |

- **Unsubscribes get their own columns.** Legacy overwrote the status with `UNSUBSCRIBED`. Keeping the delivery status
  truthful and adding columns loses nothing.
- **`skipped_*` rows are in the file** (SA-53 §8).
- **Invalid and dropped duplicate rows are not.** They were never recipients, and Review's downloads list them.
- **`status_at`** is a new column on `deliveries`. Every statement that changes `status` sets it in the same `UPDATE`: the
  result write, the ingest (the event's `occurredAt`), materialise, the stop job, the sweep and resume. It is not indexed,
  so status updates stay HOT.

## 7. Retention and the weekly digest (S-062, D-022, D-146 (e))

**`jobs:redaction`** runs nightly at 03:00 SGT on the writer (infra.md §1.3 item 7).

*Which campaigns:*
- status `sent`, `stopped` or `halted`;
- `redacted_at IS NULL`;
- the latest run's `finished_at < now() − 30 days`.

For a stopped or halted campaign that is never resumed, the 30 days count from the stop job's `finished_at` (D-147 (6)).
That is seconds after the run's last send. From then on it can't be resumed (§4).

*Time budget* (IE-48, D-147 (9)): the job starts no new campaign after 05:00 SGT and carries on the next night, so a
backlog never runs into office hours. It emits its heartbeat every night, even when nothing is due.

*What it deletes:*
- `deliveries` rows of the campaign, keyset on `(first_run_id, queued_at, import_row_no)`, 10k per transaction;
- `import_rows` of the campaign's imports, 10k per transaction.

Then it sets `campaigns.redacted_at = now()`.

*What survives:* the counts in `campaign_stats_shards`. `suppressions`, `email_blacklist`, `audit_log` and
`protected_messages` are never touched. Legacy's equivalent check was `isCampaignRedacted`
(`legacy/backend/src/core/middlewares/campaign.middleware.ts:163`).

**`jobs:report-digest`** runs Monday 09:00 SGT, as legacy.
- **Who gets it.** One email per officer listing campaigns that will be redacted within the next 14 days, with
  `report_expiry_notified_at IS NULL`. The send goes through `rl:ses:other` and the no-tracking configuration set.
- **After sending,** it sets `report_expiry_notified_at` for those campaigns.
- **Why a marker.** Legacy recomputed a 7-14 day window each week (`redaction-digest/helper.ts:59-62`), so a missed or
  retried run skipped a campaign or emailed twice. With the marker, a crash between the send and the mark gives at most
  one duplicate.
- **Allowlist.** It goes through `RECIPIENT_ALLOWLIST`, like every outbound email except the sign-in code (D-147 (8)). In
  staging, an officer outside the allowlist gets no digest.
- **Copy:** the PM's.

## 8. Migration `0011` (fullstack-engineer, after `0010`)

| Change | Section |
|---|---|
| `campaign_runs.stopped_at timestamptz` | §2, §3.4 |
| `campaign_runs.halt_base_hard integer NOT NULL DEFAULT 0`, `halt_base_sent integer NOT NULL DEFAULT 0` | §5 |
| `campaign_stats_shards.hard_bounced bigint NOT NULL DEFAULT 0` | §5 |
| `deliveries.status_at timestamptz` (nullable; a partitioned table takes it as metadata only) | §6 |
| `campaigns.redacted_at timestamptz`, `campaigns.report_expiry_notified_at timestamptz` | §7 |

- **No new index and no new status value.** `queued_count` comes in `0010` (SA-53 §9).
- **Contracts:**
  - `RunState` gains `'stopping'` (derived);
  - `CampaignRunStatus` gains `stoppedAt`, `canResume` (stopped or halted, `finished_at` set, not redacted) and, for
    halted runs, `halt: { hardBounces, sent }`;
  - `RunCounts` is unchanged.
- **Ownership.** `events.ts` and `materialise.ts` are shared files (D-146 (5)). The `hard_bounced` increment and the
  `status_at` writes in `events.ts` are announced to fullstack-engineer-2. The halt check (§5 (1)) needs the jobs queue in
  the ingest loop (`apps/worker/src/events.ts`), which is now a shared file too (D-147 (10)): announce the change.

## 9. Rulings (D-147)

| # | Question | Ruled |
|---|---|---|
| Q-E1 | Stop while Starting | 409 `not_stoppable_yet`; Stop shows only once Sending |
| Q-E2 | Halt email | None in wave 1, it comes with S-058; arch §6.2 amended |
| Q-E3 | Suppression-list bounces in H | Only `OnAccountSuppressionList` is left out; `Suppressed` counts (IE-48) |
| Q-E4 | Bounced download | The full report; the halt's next step says to filter Status for Bounced |
| Q-E5 | "Preparing" report state | Dropped |
| — | Halt rate | > 10 and > 5% (H × 20 > S), not legacy's 10% |
| — | 30-day clock for stopped or halted | The stop job's `finished_at` |
| — | Digest and the allowlist | Through the allowlist |
| — | `stop_latency_ms` | Emitted per chunk job (§3.4) |
| — | `apps/worker/src/events.ts` | Joins the shared-files list (D-147 (10)) |

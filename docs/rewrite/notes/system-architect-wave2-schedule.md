# Wave 2 schedule and progress note: schedule, reschedule, cancel, live counts (SA-60)

Owner: system-architect. Cross-review: infra-expert (IE-54). Rules on: `main` (PM-11). Builds: fullstack-engineer (FE-106,
FE-107, FE-110). Stories: S-054, S-061. Inputs: arch §6, §7; D-022, D-106, D-147, D-152, D-153 (c)(f); wave 1 engine note.
Status: **draft, revised after IE-54 (96ea2f4) and fullstack-engineer's review (2026-11-19)**, awaiting the PM's ruling.

## 1. What legacy did

- **Schedule** is the send call with `scheduledTiming` (`legacy/backend/src/core/middlewares/job.middleware.ts:18-40`). It
  inserts a `job_queue` row with `visible_at = scheduled_timing::timestamptz`
  (`legacy/backend/src/database/migrations/20230512043333-fix-insert-jobs-scheduled-timezone.js`; before that fix it cast to
  `timestamp` and lost the zone). Workers poll `get_next_job`, which takes `READY` jobs with `visible_at <= clock_timestamp()`
  (`legacy/backend/src/database/migrations/20221116075840-update-get-next-job.js:23`). So legacy starts scheduled sends by a
  **database poll**, not a timer.
- **Reschedule** updates `visible_at` if a `READY` job exists (`legacy/backend/src/core/services/job.service.ts:115-134`).
- **Cancel** is `JobQueue.destroy({ where: { campaignId } })` with no status check
  (`job.service.ts:136-138`; route `legacy/backend/src/core/routes/campaign.routes.ts:83`), the missing check SA-1 noted.
- **"In the future"** is checked only in the browser, in the browser's own time zone, not SGT
  (`legacy/frontend/src/components/dashboard/create/scheduling-modal/SchedulingModal.tsx:21-33, 61-66`); the server takes any
  date (`Joi.date().optional()` / `Joi.string()` in the channel routes).
- **Progress** polls `/stats` every 2 s (`legacy/frontend/src/components/custom-hooks/use-poll-campaign-stats.ts:36`), shown by
  `legacy/frontend/src/components/common/progress-details/ProgressDetails.tsx`. The UX-1 pain point: it could show "has been
  sent" before the first poll.

## 2. Postwoman today

- `campaigns.status` already allows `scheduled`, and `campaigns.scheduled_at` exists (`0000_init.sql:21-30`). There is no
  `cancelled` status: cancel returns to `draft` (arch §5.1). Nothing writes either yet.
- The send transaction is `startSend` (`packages/core/src/campaigns/send.ts:21-86`): flip lock `(4002, campaign)`, campaign
  `FOR UPDATE`, then 404, `already_sent`, `version_conflict`, `send_blocked`, then run + `sending` + audit; materialise is
  enqueued after commit and the reconciler re-adds it if lost (`delivery/reconcile.ts:49-58`).
- Message saves on a non-draft are 409 `not_editable` (arch §5.1), and the import flip refuses a non-draft
  (`recipients/import.ts:326-334`). So a scheduled campaign is already frozen.
- Job schedulers are upserted when a jobs-role worker starts (`apps/worker/src/jobs.ts:75-85`).
- **S-061 is nearly built.** `GET /api/campaigns/:id/run` returns the latest run's `counts` (every counted status),
  `recipientCount`, `notFinished` and `asOf` from one run row plus 16 shard rows (`packages/core/src/delivery/run-status.ts:40-70`),
  and `RunStatus.tsx` polls it every 5 s while Starting or Sending, every 60 s for 24 h after (`apps/web/src/campaigns/RunStatus.tsx:23-25,139-183`).

## 3. How a scheduled send starts: a database poll

**Ruling proposed:** Postgres is the only record of a schedule. A `scheduled-sends` BullMQ job scheduler on `jobs` runs
**every 15 s** and starts every campaign that is due:

```sql
SELECT id FROM campaigns WHERE status = 'scheduled' AND scheduled_at <= now() AND deleted_at IS NULL ORDER BY scheduled_at LIMIT 100
```

served by a new partial index `campaigns (scheduled_at) WHERE status = 'scheduled'` (`0013`). Each due campaign is started in
its own transaction by the same code as Send now (§4). There is no per-campaign BullMQ job.

Why a poll and not a delayed job per campaign (arch §6.1 said "delayed job", amended here):
- **Redis loss and worker restart need nothing extra.** The schedule lives only in Postgres. A delayed job would also need the
  reconciler to recreate lost jobs from `scheduled_at` (arch §6.5 promised that; `reconcile.ts` never built it), plus job removal
  on reschedule and cancel, plus a guard against stale jobs. The poll is one query and one code path; legacy did the same.
- **Precision is fine.** A send starts 0-15 s after its time, plus materialise. Officers pick minutes.
- **Cost:** one index-only probe every 15 s.

The scheduler itself lives in Redis, like the reconciler's. If Redis is flushed without a worker restart, every scheduler is
gone until the next jobs-worker start. Proposed: the jobs worker re-runs its `upsertJobScheduler` calls every 5 minutes
(idempotent), which heals the reconciler, redaction and digest schedulers too. Plus each scheduler's existing heartbeat alarm.
FE-107 adds one test that re-upserting the cron schedulers (`redaction`, `report-digest`) doesn't run them early or twice.

**Each tick** (fullstack-engineer, IE-54):
- Starts each due campaign in its own try and transaction, so one failure doesn't stop the rest. A start that hits the
  lock timeout (55P03) is skipped and retried next tick, not a failed tick.
- Re-reads the status under the lock; "no longer scheduled or not yet due" is a silent skip, so overlapping ticks (two jobs
  workers, or a tick longer than 15 s) are safe. FE-107 tests the overlap.
- Doesn't count recipients (no `eligibleCount`): a tick of 100 starts must not do 100 passes over 1M rows.

**Metrics and alarms** (IE-54, infra.md §1.4 item 2): `scheduled_start_lag_ms` (start − `scheduled_at`), max > 120 s
notifies; `job_heartbeat{job=scheduled_sends}` after each successful tick, missing for 2 min pages; `scheduled_overdue` =
campaigns still `scheduled` more than 2 min past their time, emitted every tick (0 when none), > 0 for 3 minutes pages (a
start failing every tick while the tick succeeds).

**Restore guard** (IE-54): worker-jobs config `SEND_STARTS_PAUSED` (default false). When true, the poller starts nothing and
the reconciler re-adds no send chunks, so a point-in-time restore doesn't re-email citizens whose campaign had started after
the restore point. The restore runbook starts with it on and the `send` queue paused until ops reconciles with SES.

## 4. Schedule, reschedule, cancel, start (lock order D-152: campaign first)

All four take the same locks in the same order as `startSend`: flip lock `(4002, campaign)`, campaign `FOR UPDATE`, and for a
list campaign the list `FOR KEY SHARE` (SA-59 §7; the global order is flip → campaign → list → run → deliveries). The start
**enters through that sequence**: the poller never locks the campaign row before calling it, which would invert the order
against the import flip (`recipients/import.ts:326`). In code, Send now and the start share one tail after the checks
(create run, status, audit). Each re-reads the status under the lock, so whichever commits first wins
and the other gets a clean 409.

| Action | Route | Allowed from | Effect | Audit |
|---|---|---|---|---|
| Schedule | `POST /api/campaigns/:id/schedule { version, scheduledAt, sendWithoutTest? }` | `draft` | **Every Send-now check** (404, `already_sent`, `version_conflict`, `send_blocked` with the same blockers and D-106 test rule, the allowlist count), then the time check (§5); `status = 'scheduled'`, `scheduled_at`. No run | `campaign.scheduled { scheduledAt, version, hash, importId \| listId, willReceive, keepDuplicates, test }` |
| Reschedule | `PUT /api/campaigns/:id/schedule { scheduledAt }` | `scheduled` | Time check; new `scheduled_at`. No version: the campaign can't change while scheduled | `campaign.rescheduled { from, to }` |
| Cancel | `DELETE /api/campaigns/:id/schedule` | `scheduled` | `status = 'draft'`, `scheduled_at = NULL`. Version unchanged | `campaign.schedule_cancelled { scheduledAt }` |
| Start | the poller (§3) | `scheduled` and `scheduled_at <= now()` | Run (`materialising`), `status = 'sending'`, `sent_at`, then materialise after commit, exactly as Send now. `scheduled_at` is kept (the page can say "Scheduled for …" and the lag metric reads it) | `campaign.send_started { runId, importId \| listId, scheduled: true }`, no actor user (system). `willReceive`, `hash`, `test` aren't recounted; they are in the `campaign.scheduled` row |

- Reschedule or cancel of a campaign that already started: 409 `already_started` (status `sending` or later). Of a draft:
  409 `not_scheduled`. Send now on a scheduled campaign: 409 `already_sent` with `status: 'scheduled'` (unchanged rule:
  only a draft can be sent); the page offers "Send now" as cancel then send, if UX wants it.
- **The run is created at the start, never at schedule time.** A run's `created_at` is every row's `queued_at` and the page's
  `startedAt`; creating it early would backdate both. So the run status endpoint is 404 while scheduled (as for a draft).
- **What the start re-checks.** The message and a CSV import can't change while scheduled (§2). A list can (SA-59: members
  are taken at the start). The start does **not** re-run the blockers: the officer passed them when scheduling, and the
  allowlist is re-checked per row by worker-send anyway. A start whose list has nobody left to send to ends Sent with 0, the
  existing "nobody eligible" path (D-101 (5)). See Q-S2.
- **Suppressions arriving before the start count** (D-153 (c)): they apply at materialise, which runs after the start. FE-106
  writes the test (unsubscribe after schedule, before start: the row is `skipped_unsubscribed`); nothing is rebuilt.
- **Two-connection tests (FE-107):** cancel vs start, reschedule vs start, schedule vs list delete. Each ends in exactly one
  consistent state with no deadlock.

## 5. Time: UTC stored, SGT shown, "in the future"

- **Storage and API:** `scheduled_at timestamptz`; the API takes and returns ISO 8601 with an offset (`2026-11-20T09:00:00+08:00`
  in, `…Z` out). A string without an offset is 400 (`api_validation`), so nobody's browser zone leaks in, unlike legacy.
- **Display:** always Singapore time, whatever the browser's zone: `Intl.DateTimeFormat('en-SG', { timeZone: 'Asia/Singapore' })`,
  labelled "SGT". The date and time inputs are read as SGT and sent with `+08:00` (Singapore has no daylight saving).
- **"In the future"** is decided by the server, on the database clock (the same clock the poller compares against):
  `scheduledAt > now()` when the request is handled, else 400 `schedule_in_past`. A time a few seconds ahead is fine: it simply
  starts at the next poll, like Send now. The page's minimum is the next whole minute in SGT; a time that passes while the dialog
  is open gets the 400 and the page asks for a later time.
- **Upper bound:** `scheduledAt <= now() + 1 year`, else 400 `schedule_too_far` (input sanity; see Q-S3).
- **Late starts** (every jobs worker down past the time): the campaign starts when the poller next runs, however late, as in
  legacy; the lag metric alarms. See Q-S1.

## 6. Campaign list and page while scheduled

- `GET /api/campaigns` and `GET /api/campaigns/:id` add `scheduledAt` (null unless scheduled). The list's status filter
  gains Scheduled (UX-63).
- The status page while scheduled reads the campaign, not the run. It doesn't poll before the time; once `scheduledAt` has
  passed it polls the campaign every 5 s until the status leaves `scheduled`, showing "Starting", then switches to the run poll.

## 7. Progress counts (S-061)

**No new endpoint.** The run status API already returns every count from `campaign_stats_shards` (arch §5.1, SA-30 P-9). The
story's names map to it:

| Story count | Source (`counts` from `GET …/run`) |
|---|---|
| Sent | The page's existing `sentTo` = `accepted + delivered + opened + complained` (D-100 (2), `RunStatus.test.ts:19`), so the page has one "sent" number; bounced and rejected show on their own rows. (The halt's S, `delivery/control.ts:21-24`, is a different, internal sum.) |
| Delivered | `delivered + opened` |
| Bounced | `bounced` (and `complained` shown on its own, as today) |
| Invalid | **not in the run**: invalid rows get no delivery row. Add `invalid` = the run's import `invalid_count` to the run status response (one more column in the same query); 0 for a list campaign |
| Unsubscribed / suppressed | `skippedUnsubscribed + skippedBlacklisted` |
| Unconfirmed | `unconfirmed` |
| Waiting to send | `notFinished` (already shown) |

The shard column `invalid` is never written by materialise; the API's `counts.invalid` stays 0 and the new field is separate,
so nothing double counts.

- **Never "sent" before the first update.** The page shows Starting until the run is `running`, and counts only from a
  response; before the first response it shows no number at all. The run's status, not the counts, decides the word "Sent"
  (`done`). This is already how `RunStatus.tsx` works; the test that pins it is FE-106's.
- **Poll interval:** keep 5 s while Starting or Sending, 60 s for 24 h after (as built). Legacy's 2 s adds load for no visible
  gain at 350 emails/s.
- **Cost at 1M:** each poll reads 1 run row, 16 shard rows and the import's `invalid_count`, on the writer; it never touches
  `deliveries`, so it is the same at 1k or 1M recipients. 200 officers watching = 40 small reads/s.
- The live-updating look and Refresh button stay S-065 (D-153 (f)).

## 8. Migration `0013` (fullstack-engineer, after `0012`)

```sql
CREATE INDEX campaigns_scheduled_due_idx ON campaigns (scheduled_at) WHERE status = 'scheduled';
ALTER TABLE campaigns ADD CONSTRAINT campaigns_scheduled_check CHECK (status <> 'scheduled' OR scheduled_at IS NOT NULL);
```

(SA-61's `0013` changes for API keys and transactional join the same migration.) Check the constraint holds on existing rows
before adding it (no row has `scheduled_at` today).

## 9. Invariants for the checklist (section L)

- L11 A scheduled campaign starts within 15 s of its time while a jobs worker is up, and after a Redis flush plus a worker
  restart (no lost schedule).
- L12 Cancel or reschedule racing the start ends in exactly one state: started (409 to the officer) or not started; never both,
  never a deadlock (two-connection tests).
- L13 Cancel returns the campaign to `draft` with `scheduled_at` NULL and its version unchanged; it can be edited and sent again.
- L14 A schedule in the past (database clock) is refused; no offset is refused.
- L15 An unsubscribe or blacklisting after scheduling and before the start skips the recipient (D-153 (c)).
- L16 No run row exists for a scheduled campaign; the run's `created_at` is the start.
- L17 The status page never shows a sent count or "Sent" before a run response says so.
- L18 The run status read never touches `deliveries` (constant cost at 1M).
- L18a Overlapping poll ticks start a campaign once; a start blocked by a lock is retried next tick.
- L18b With `SEND_STARTS_PAUSED` on, the poller starts nothing and the reconciler re-adds no send chunks.

## Questions for PM

- **Q-S1** Late start: if Postman was down past the scheduled time, start whenever it recovers (legacy, recommended, with an
  alarm), or return the campaign to draft after some delay (the officer isn't told until S-058's email exists)?
- **Q-S2** A list campaign whose list has nobody to send to at the start time ends "Sent to 0" (today's rule for an empty
  run). Accept (recommended, it's rare and visible on the status page), or block emptying a list used by a scheduled campaign?
- **Q-S3** Furthest ahead an officer can schedule: 1 year proposed (legacy had no limit). Any reason for less?
- **Q-S4** "Send now" on a scheduled campaign: offer it on the page (cancel then send, one click), or only Cancel then the
  normal Send? A UX call; the API needs nothing new either way.

# Wave 3 campaign actions note: delete, duplicate, BCC me, retry, completion email, key expiry reminders (SA-68)

Owner: system-architect. Cross-review: infra-expert (IE-59). Rules on: `main` (PM-16). Builds: fullstack-engineer-3 (FE-137:
S-022, S-035) and fullstack-engineer (FE-126: S-056, S-058; FE-127: S-081). Inputs: arch §5.1, §6, §7, §8.3; D-022, D-065,
D-101, D-147, D-152, D-155 (4a); SA-34; `notes/system-architect-wave2-schedule.md`; `infra.md` §1.5 items 8-9 (IE-58).
Status: **draft for PM-16.**

## 1. What legacy did

- **Delete** is `Campaign.destroy` plus removing the job queue rows, with no status check, so a sending campaign could be
  deleted mid-send (`legacy/backend/src/core/middlewares/campaign.middleware.ts:184-204`, route
  `legacy/backend/src/core/routes/campaign.routes.ts:69-73`).
- **Duplicate** copies the channel type, `protect` and the template (body, subject, reply-to, from) under a name the officer
  types, "Copy of …" by default; never recipients (`legacy/backend/src/email/services/email.service.ts:413-460`,
  `legacy/frontend/src/components/dashboard/create/duplicate-campaign-modal/DuplicateCampaignModal.tsx`).
- **BCC me** is a checkbox saved on the campaign (`legacy/frontend/src/components/dashboard/create/email/EmailTemplate.tsx:234-270`),
  but read **at upload**: each message row gets `params.bcc = <officer>` (`email.service.ts:313-328`), and the worker adds
  that address as Bcc to **every** recipient's email (`legacy/worker/src/core/loaders/message-worker/email.class.ts:162`).
  Ticking it after the upload did nothing (F-25).
- **Retry** sets `dequeued_at = NULL` for messages without a `message_id` and puts the job back to `READY`
  (`legacy/docs/sending.md#retrying-a-job`; route `POST …/retry`, `legacy/backend/src/email/routes/email-campaign.routes.ts:143-147`).
- **Completion email** only for scheduled or halted campaigns (`legacy/worker/src/core/loaders/message-worker/index.ts#sendFinalizedNotification`, `:337-380`).
- **Expiry reminders**: a Lambda at 00:00 UTC (08:00 SGT) selects keys whose expiry **day** is exactly 28, 14, 3 or 1 days away
  and calls the public transactional API with an API key (`legacy/sst/stacks/MyStack.ts:20-35`,
  `legacy/sst/packages/functions/src/cron-jobs/api-key-expiry/cron.ts`). A missed day loses that reminder, a re-run sends it
  twice, and deleted keys aren't filtered. Recipients are the key's notification contacts, or the owner when there are none
  (`…/api-key-expiry/helper.ts:69-104`).

## 2. Postwoman today

- `campaigns.deleted_at` and `bcc_me` exist; nothing writes either (`0000_init.sql:25,22`). Rename is built (`PUT …/name`,
  D-096). Every officer read filters `deleted_at IS NULL` (`campaigns/index.ts`, `apps/api/src/access.ts`).
- **Redaction skips deleted campaigns**: `due()` has `c.deleted_at IS NULL` (`packages/core/src/delivery/retention.ts:17`), and
  the digest reuses it. So without a change here, deleting a sent campaign would keep its recipients forever.
- **Resume is already a retry run** (`packages/core/src/delivery/control.ts#resumeCampaign`): stopped or halted, stop job
  finished, not redacted; a `retry` run with the campaign total as `recipient_count` and halt baselines; materialise moves
  `unsent` and `failed` rows to it with the blacklist and suppressions re-checked (`delivery/materialise.ts#requeueBatch`).
  Lock order: campaign `FOR NO KEY UPDATE`, run `FOR UPDATE`, deliveries in id order (D-152).
- A run ends `done` in `finishRun` (`delivery/send.ts:284-296`); the campaign becomes `sent`. Halt is `haltIfOver` (`control.ts`).
- System email today is the weekly digest: send, then mark the campaign, so a crash repeats at most once; outside production
  through `RECIPIENT_ALLOWLIST` (`delivery/digest.ts`). Job schedulers are upserted at start and every 5 minutes (`apps/worker/src/jobs.ts:97-109`).
- `api_keys(valid_until NOT NULL, notification_contacts[], deleted_at)` (`0014`).

## 3. Delete (S-022)

`DELETE /api/campaigns/:campaignId` (`auth: 'session'`, `ownCampaign`), no body. One transaction, in the D-152 order:
flip lock `(4002, campaign)` (so it can't interleave with an import flip, a send or a schedule), then the campaign
`FOR NO KEY UPDATE` (as Stop: SES events keep inserting counter rows, whose foreign key takes `KEY SHARE`), then the latest run
`FOR SHARE`. Re-read under the lock:

| State | Answer |
|---|---|
| `draft`, `sent`; `stopped` or `halted` with the stop job finished | `deleted_at = now()`, audit `campaign.deleted { status, name }`; 204 |
| `scheduled`, `sending` | 409 `not_deletable` (S-022 AC; cancel the schedule or stop first) |
| `stopped`/`halted` still stopping (`finished_at` null) | 409 `still_stopping` |
| already deleted, someone else's, missing | 404 (the policy) |

What keeps working after delete, because citizens hold the links: unsubscribe (tokens don't read `deleted_at`), protected
links (D-049), attachment and image links (SA-67 §8), SES events and their counts, the blacklist and suppressions. What
stops: every officer view and action (404), the report, Resume and retry, the digest.

**Redaction must not skip deleted campaigns** (D-022: recipient data goes after 30 days, whatever the officer did):
- `retention.ts`: the redaction query drops `c.deleted_at IS NULL`; the digest query keeps it (a deleted campaign isn't
  named in the digest).
- A **deleted draft** has no run, so it is redacted on the next night: its `import_rows` and its imports' `protected_messages`
  deleted in 10k batches, `redacted_at` set. Owner: fullstack-engineer (`delivery/retention.ts`).
- The import flip refuses a deleted campaign, as it refuses a non-draft (`recipients/import.ts#flip` reads `deleted_at`; the
  import becomes `superseded`). Owner: fullstack-engineer-2.

## 4. Duplicate (S-022)

`POST /api/campaigns/:campaignId/duplicate { name? }` (`ownCampaign`, any status) → 201 `{ id, name, kind, version }`.
- `name` defaults to `"Copy of " + name`, cut to 100 characters (D-065); a given name is validated as create's.
- One transaction: the new campaign (`kind` from the source, `status 'draft'`, `target_type 'import'`), its `email_templates`
  row with the source's `subject`, `preview_text`, `body_html`, `from_name`, `reply_to` and `params`, and audit
  `campaign.created { kind, duplicatedFrom }` (no new action). The source isn't locked: a concurrent autosave gives either
  version, both valid drafts.
- **Not copied:** recipients (imports, a list target), `keep_duplicates`, `bcc_me`, schedule, test status, report. The dialog
  says what is copied (S-022 AC). Uploaded files are referenced by URL, not copied (SA-67 §8). A protected campaign's
  duplicate gets Message A only; Message B never reached the server (SA-66).
- A body with problems (foreign image, another officer's file) is copied as is; the blockers show them.

### 4.1 Rename in every state (FE-136 input, legacy parity)

Legacy lets the owner rename any campaign, sent ones included (`legacy/backend/src/core/routes/campaign.routes.ts:76-81`:
`PUT /:campaignId` checks ownership only). Ours is draft-only (D-096, `campaigns/index.ts#renameCampaign`,
`apps/api/src/rename.int.test.ts:72`). **Recommended: allow rename in every non-deleted state** (Q-A6). Nothing depends on the
name staying fixed: it never reaches citizens (the From name is a separate field); audit rows record ids, and
`campaign.renamed { name }` keeps the history; the report CSV, the digest, the completion email and the list read the name
when they run, so they show the current one; no job, lock or key uses it. The rename still checks and bumps `version` (two tabs
can't silently overwrite each other); a non-key `UPDATE`, so it doesn't conflict with Stop's or the ingest's locks. The
`status = 'draft'` condition and its test change; owner fullstack-engineer-3.

## 5. BCC me (S-035)

Setting: `PUT /api/campaigns/:campaignId/bcc { bccMe }`, drafts only, an absolute value without a version bump (as
`keepDuplicates`, SA-23 P-2). The flag lives on the campaign (`campaigns.bcc_me`, as legacy's `should_bcc_to_me`), not in the
message, so changing it doesn't change the message hash or the test status. The campaign can't change once sent, so reading it
when sending is "at send time" (F-25's fix). It is read once, by whatever sends the officer's copy: with (B) the `notify`
tick; with (A) worker-send per chunk. A **test send ignores it**: a test already goes to addresses the officer typed.
`campaign.send_started` details gain `bccMe`.

Owners: fullstack-engineer-3 the route, the setting and the toggle on the From section (`packages/core/src/campaigns/`);
fullstack-engineer the send side (`campaigns/send.ts` audit detail, the `notify` copy or, with (A), `delivery/send.ts` and
`events.ts`). The (B) copy is tagged `kind=bcc_copy` with no `delivery_id`, so ingest treats its events like a test send's and
they can't touch a citizen's row (IE-59).

**What legacy's behaviour costs at Postwoman's scale (the reason for Q-A1):**
1. **Event attribution.** SES events are applied to the delivery row by message id, without checking which address the
   event is about (`delivery/events.ts:190-260`). With the officer as Bcc, the officer's own Delivery or Bounce would change
   the citizen's row: a full officer mailbox would mark citizens bounced and count toward the halt. Parity needs `events.ts`
   to apply a campaign event to a row only when the event's recipients include the row's recipient (the field already
   parsed, `events.ts:35,109`); a Bcc-only event becomes a metric. A shared file, fullstack-engineer's.
2. **SES quota.** SES counts each Bcc address as a recipient, so every message costs two: the campaign sends at half the rate
   and uses twice the daily quota. The limiter must take two slots per Bcc'd message.
3. **The officer's inbox** gets one copy per recipient (1M for a 1M campaign), each carrying that citizen's own unsubscribe
   link and `List-Unsubscribe` header; an officer clicking it unsubscribes the citizen.

Options: **(A)** parity, with 1 and 2 built; **(B)** one copy: when the run starts, worker-jobs sends the officer one copy of
the first receiving row's email, rendered as a test send (no live unsubscribe token), through `rl:ses:other`; **(C)** parity
up to 1,000 receiving recipients, (B) above. **Recommended (B)**: it gives the officer the record of what went out, needs no
engine change, and can't harm a citizen's row. With (B), the `notify` tick (§7) sends it for an initial run that is `running`
or `done` with `queued_count > 0` and `bcc_copy_sent_at` null, then marks it: once per campaign, never per retry run, and none
for a run that sends nobody.

## 6. Retry errored (S-056)

**Ruling proposed: widen `resumeCampaign`, don't add a second path.** The same route `POST /api/campaigns/:campaignId/resume`
takes `{ includeUnconfirmed?: boolean }` and is allowed when:
- the campaign is `stopped`, `halted` **or `sent`**, and its latest run has `finished_at` (else 409 `still_stopping`, or
  `not_resumable` for draft, scheduled and sending);
- it isn't redacted (409 `report_deleted`);
- something is left to send: `failed + unsent > 0`, or `unconfirmed > 0` with the flag, from the shard sums already read in
  the transaction (else 409 `nothing_to_retry`).

Everything else is as built: a `retry` run, `recipient_count` = the initial run's (the campaign total, D-147), halt baselines
from the sums now, campaign `sending`, audit `campaign.resumed { runId, fromRunId, includeUnconfirmed }`, materialise added
after commit, reconciler on demand. The run stores the flag (`campaign_runs.include_unconfirmed`), and `requeueBatch` takes
`status IN ('unsent', 'failed')` plus `'unconfirmed'` when it is set, so a materialise re-run after a crash picks the same set.

- **Never re-sent:** accepted, delivered, opened, bounced, complained, **rejected**, skipped and invalid rows. `rejected` is
  SES refusing the content (a Reject event, usually a virus finding): it would be refused again. The status page's "Failed"
  row is failed + rejected (D-155 (3)), so the retry count must not be read from it: the run status gains
  `canRetry` and `retryable { failedOrUnsent, unconfirmed }` (from the counts it already reads; no new query).
- **Unconfirmed is opt-in** (D-022): SES may have accepted those emails. A Delivery event for the first attempt that arrives
  after the row was moved back to `queued` is `unexpected` (`events.ts:136-150`, queued has no rank) and is dropped, so that
  person gets the email twice. The sheet says so (UX-72's words). Q-A5.
- **Counts and totals agree across runs** (SA-34): shards count the campaign's rows now, each move is a delta, and every run's
  `recipient_count` is the campaign total, so "Sent to N of M" keeps M and the counted sum equals M once the retry is `done`.
- **`recipient_count` on a retry run is the campaign total again, not the requeued rows** (as built for Resume, D-147;
  `control.ts#resumeCampaign` copies the initial run's). The status page and the halt read the latest run only, so this keeps
  them right with no join. `queued_count` on the retry run is what it requeued. **R30 changes to match** (FE-124's check in
  `send.int.test.ts:46-52`): "total" is the initial run's `recipient_count` (or the latest run's; they are equal), not the sum
  over runs, and it adds that every run's `recipient_count` equals the initial run's.
- **One-shot:** only a draft can be sent (`already_sent`); a retry never touches rows SES accepted.
- **Lock order** unchanged (campaign, run, deliveries). Two-connection tests (FE-126): retry vs a late SES event on a failed
  row; retry vs redaction starting the same night; a double click (second gets `not_resumable`, the campaign is `sending`).
- After a retry the 30-day clock restarts from the retry's `finished_at` (`retention.ts` reads the latest run), as for Resume.

## 7. Completion email (S-058)

**Triggers** (D-022: every campaign; backlog S-058):
1. A run reaches `done`: initial or retry, including "nobody left to send to" (Sent to 0, D-101 (5)).
2. A run is **halted**: emailed when it halts (`status = 'halted'`), not when its stop job finishes.
3. A **scheduled send that didn't start**: still `scheduled` 15 minutes after `scheduled_at` (Q-A3). Ops are paged at 2
   minutes (SA-60 §3); the officer hears at 15 so a short blip doesn't email them.
Not on an officer's own Stop (Q-A2).

Why not hang dedupe off `finishRun`'s once-only `true` (pinned in `control.int`): it is the right moment but not durable. A
crash or Redis loss between that commit and the send loses the email, and halts and failed starts have no `finishRun`. The
marker stays the dedupe. `finishRun` returning `true` may add an on-demand `notify` tick (`jobId` `notify-<runId>`), purely
for latency.

**Mechanism: a Postgres marker and a poll, not an after-commit job.** A `notify` job scheduler on `jobs` every 60 s. Redis
loss or a crash between commit and enqueue can't lose an email, the same reasoning as the scheduled-start poll (SA-60 §3).
IE-58 item 8 proposed enqueuing `completion:<runId>` after commit; that id has a `:`, which BullMQ ids must not contain
(arch §6.2), and a lost job would need this poll as a backstop anyway.
- Each tick holds a session advisory lock `pg_try_advisory_lock(4003, 0)` on its own connection (the `LOCK_IMPORT` pattern in
  `import.ts`), no transaction across SES calls; a tick that can't take it exits, so overlapping ticks can't double-send.
- Runs: `notified_at IS NULL AND status IN ('done', 'halted')`, served by a partial index; campaigns: `status = 'scheduled'
  AND scheduled_at < now() - interval '15 minutes' AND (schedule_failed_notified_at IS NULL OR schedule_failed_notified_at < scheduled_at)`.
  Nothing resets the marker (FE-126): a reschedule or a cancel-then-schedule must pick a time after now, and the mark was
  set before now, so a later failure of the same campaign emails again; a start leaves `scheduled`. `schedule.ts` is untouched.
- Per item: send, then set the marker (the digest's order: a crash repeats at most one email). An SES failure leaves it
  unmarked for the next tick; after 2 days it is marked with a log line and `notify_gave_up` metric.
- Recipient: the campaign owner's `users.email`, nobody else (campaigns have no notification contacts; IE-58 item 8 assumed
  they did). Outside production, an owner off `RECIPIENT_ALLOWLIST` is marked without sending (D-147 (8)), so a staging run
  doesn't retry every minute. A blacklisted owner address is marked without sending.
- Sent like the digest: `rl:ses:other`, the no-tracking configuration set, tags `kind=completion` (IE-58 item 8). One SES
  message per item.
- Content (UX-72 words it): campaign name (HTML-escaped as `digest.ts#esc`), what happened, time in SGT, counts as the status
  page (Sent to N of M, Failed, Not sent), and a link to `<APP_ORIGIN>/campaigns/<id>`; for a halt, the bounce numbers; for a
  failed start, "it hasn't started". No recipient data, no message content.
- Heartbeat `job_heartbeat{job=notify}` after every tick, including ticks that find nothing; alarms on it missing for 5
  minutes and on `notify_gave_up` > 0 (IE-59). The tick holds one worker-jobs connection through its SES calls; it is the only
  session-lock job that sends mail, so the 30/s reserve, not the pool, bounds it.
- After a point-in-time restore, runs that ended after the restore point email again (`notified_at` is null in the restored
  rows). Accepted: one repeat per run, to the officer only.
- A retry that finishes sends its own email. A campaign deleted before its email goes still gets it (it finished; the link
  then 404s).

## 8. API key expiry reminders (S-081)

- Job scheduler `api-key-expiry`, `0 8 * * *` in `Asia/Singapore` (IE-58 item 9), re-upserted every 5 minutes with the others.
  Internal job with the mailer; never the public API (S-081 AC).
- **Stage, not exact day.** `api_keys.reminded_days` holds the last stage sent (28, 14, 3, 1). For each key with
  `deleted_at IS NULL AND valid_until > now() AND valid_until <= now() + interval '28 days'`:
  `days_left = ceil((valid_until - now()) / 1 day)`; `stage` = the smallest of 28, 14, 3, 1 that is `>= days_left`;
  send when `reminded_days IS NULL OR reminded_days > stage`, then set `reminded_days = stage`. A missed day sends the current
  stage late (never two at once); a re-run sends nothing twice. IE-58 suggested a row per key and stage; one column does the
  same job.
- Recipients: the key's `notification_contacts`, or the owner when it has none (legacy `helper.ts`). One SES message per
  address (contacts don't see each other). Allowlist outside production; blacklisted addresses skipped.
- Send to every address, then mark. If any address failed, the key stays unmarked and the next day's run sends that stage
  to all its addresses again (one repeat for those who got it; a contact never silently misses a stage).
- Content (UX-72): label (escaped), last five characters, expiry date and time in SGT, the owner's address, a link to the API
  keys page and the docs site's rotation page (S-103). On stage 1, that it is the last reminder (legacy).
- Metrics: `api_key_reminders_sent{stage}`, heartbeat `job_heartbeat{job=api_key_expiry}` (IE-58). No audit rows (system email).

## 9. Migrations

`0016` (fullstack-engineer-3) needs nothing from this note: delete, duplicate and BCC use existing columns.

`0017` (fullstack-engineer, after `0016`):

```sql
ALTER TABLE campaign_runs ADD COLUMN include_unconfirmed boolean NOT NULL DEFAULT false;
ALTER TABLE campaign_runs ADD COLUMN notified_at timestamptz;
ALTER TABLE campaign_runs ADD COLUMN bcc_copy_sent_at timestamptz;            -- only if Q-A1 is (B)
-- Runs that ended before S-058 don't email anyone on deploy (dev and staging have such runs).
UPDATE campaign_runs SET notified_at = now() WHERE status IN ('done', 'halted');
CREATE INDEX campaign_runs_notify_idx ON campaign_runs (id) WHERE notified_at IS NULL;
ALTER TABLE campaigns ADD COLUMN schedule_failed_notified_at timestamptz;
ALTER TABLE api_keys ADD COLUMN reminded_days smallint CHECK (reminded_days IN (28, 14, 3, 1));
```

## 10. Invariants (checklist section M)

- M23 Delete is refused for `scheduled` and `sending` (409) and for a run still stopping; a deleted campaign is 404 on every
  officer route; deleting writes `campaign.deleted`.
- M24 A deleted sent campaign is redacted 30 days after its last run like any other; a deleted draft's import rows and
  protected messages are gone after the next redaction; a deleted campaign is never in the digest.
- M25 After delete, the campaign's unsubscribe link, protected links and file links still work.
- M26 Delete racing a send or an import flip ends in one consistent state, no deadlock (two-connection tests).
- M27 Duplicate copies exactly kind, subject, preview text, body, sender name and reply-to; no import, list, settings or
  test status; the name is "Copy of …" cut to 100 characters.
- M28 BCC (per Q-A1): with (B), one copy per campaign at the first run's start and none for a run that sends nobody; with (A),
  no officer event changes a citizen's row and each Bcc'd message takes two limiter slots.
- M29 Retry from `sent` requeues only `failed` and `unsent` rows (plus `unconfirmed` when asked); `rejected` and every
  accepted status are never requeued; with nothing to retry it is 409 `nothing_to_retry`.
- M30 Across an initial run and any number of retries, the counted sum equals `recipient_count` once the latest run is
  `done`, and `recipient_count` never changes.
- M31 Each `done` or halted run emails its owner exactly once, across restarts, overlapping ticks and a Redis flush; a
  scheduled campaign 15 minutes overdue emails once; an officer's Stop emails nobody (per Q-A2); runs that ended before
  `0017` email nobody.
- M32 Expiry reminders: with a fake clock, a key created today gets exactly four emails (at 28, 14, 3 and 1 days left), one
  per address; a missed day sends that stage late; a re-run sends nothing; deleted and expired keys get none.
- M33 Completion and reminder emails go through `rl:ses:other` and the allowlist, never `rl:ses:tx`, and contain no recipient data.

## Questions for PM

- **Q-A1 BCC me:** (B) one copy of the first recipient's email to the officer when sending starts (recommended); (A) legacy
  parity, Bcc on every email: halves the send rate, doubles SES quota use, puts one copy per citizen with that citizen's
  unsubscribe link in the officer's inbox, and needs an event-matching change; or (C) parity up to 1,000 recipients, (B) above.
- **Q-A2** Does an officer's own Stop send a completion email? Recommended no: they just did it and the page shows it.
- **Q-A3** "A scheduled send fails" = not started 15 minutes after its time (recommended), or another threshold.
- **Q-A4** Delete is allowed for sent, stopped and halted campaigns (recommended); deleting a stopped one gives up Resume, which
  the confirm dialog says.
- **Q-A6** Rename in every state, sent included (legacy parity, recommended; §4.1), or keep it draft-only (D-096).
- **Q-A5** Retry of unconfirmed emails is offered as soon as the run finishes, with the "some may already have it" warning
  (recommended), or only an hour after it finishes, so late SES events can settle first (fewer doubles, one more state to show).

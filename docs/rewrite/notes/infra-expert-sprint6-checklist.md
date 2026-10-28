# infra-expert Sprint 6 checklist (IE-27, IE-28) and review log (IE-25..IE-30)

Owner: infra-expert. Date: 2026-10-28. Branch `build/sprint-6`.

Checked against `infra.md` v0.14 §6, §6.1, §6.2, §7.1, §9, §9.1, §12 (IE-25), SA-30 (`notes/system-architect-sprint6-checklists.md`)
and D-099, D-101. Same protocol as Sprint 5 (`notes/infra-expert-sprint5-checklist.md`): **Blocking** fails the review
until fixed or disputed to the PM; **Advisory** doesn't. Evidence marked **(self)** when I ran it.

## A. FE-48..FE-51 pipeline, infra-facing (IE-27)

| # | Check | Kind |
|---|---|---|
| A1 | `MAIL_FROM` production check is exactly `info@mail.postman.gov.sg` for api and worker (D-099); tests cover a look-alike (`info@mail.postman.gov.sg.evil`, display name, other local part) | Blocking |
| A2 | `RECIPIENT_ALLOWLIST` in the schema; required for api and worker when `NODE_ENV=production`; `*` = everyone; unset locally = everyone; entries lower-cased exact addresses or `*@domain` (D-101 (1), §9.1) | Blocking |
| A3 | `APP_ORIGIN` production check covers `worker`, not only `api` (§9.1) | Blocking |
| A4 | `SES_MAX_SEND_RATE`, `SEND_CHUNK_SIZE` (must divide 10,000), `SEND_JOB_CONCURRENCY` (8), `SEND_INFLIGHT_PER_JOB` (10), `SES_CONFIGURATION_SET_TRACKING` from the schema with the §9.1 defaults; production refuses the local config-set default; limiter max = `floor(0.72 × rate / chunk)` per 1 s, at least 1 (D-103) | Blocking |
| A5 | SES client for campaigns: `maxAttempts: 1`, keep-alive agent with `maxSockets` ≥ concurrency × in-flight, `endpoint: config.SES_ENDPOINT`; `ConfigurationSetName` set; `EmailTags` `delivery_id`, `run_id`, `kind=campaign`, no address | Blocking |
| A6 | Compose: `worker` and `worker-send` get `SES_ENDPOINT`, `AWS_REGION`, dummy credentials and `depends_on: ses`; `docker compose config -q` parses; `--profile split-workers` still starts | Blocking |
| A7 | EMF metrics per §7.1 with the exact names and dimensions: `send_result{class}`, `job_heartbeat{job}`, `reconciler_reenqueued`, `unconfirmed_marked`, `run_unconfirmed_pct`, `runs_stalled`, `send_waiting`/`send_active`/`send_delayed`, `job_failed{queue,job}`; no id as a dimension | Blocking |
| A8 | Every BullMQ queue and job sets `removeOnComplete` and a bounded or `true` `removeOnFail` (noeviction, §9; SA-30 P-4, P-6); `addBulk` in batches ≤ 1,000 | Blocking |
| A9 | SIGTERM closes the send worker so a chunk in flight finishes within 120 s (ECS `stopTimeout`, §9) | Advisory |
| A10 | FE-51 note records peak Redis memory, worker RSS, duration, deferred-event count; peak Redis memory well under 60% of `cache.t4g.small` (1.37 GB) scaled to 1M | Advisory (sizing input for IE-29) |

## B. FE-53, FE-54 events, infra-facing (IE-28)

| # | Check | Kind |
|---|---|---|
| B1 | Fake event body is the bare SES JSON (no SNS envelope) with `eventType`, `mail.messageId` (= the `MessageId` returned), `mail.timestamp`, `mail.destination`, `mail.tags` as **arrays** incl. `ses:configuration-set` and the request's `EmailTags`; type blocks shaped as §6.1 | Blocking |
| B2 | No event when the request names no `ConfigurationSetName` (real SES behaviour) | Advisory |
| B3 | Simulator mapping as §6.1: `complaint@` gives Delivery then Complaint; `suppressionlist@` gives Bounce `Permanent`/`Suppressed`; `+label` honoured; Reject only from the fake-only address | Blocking |
| B4 | Fake writes by full queue URL `http://sqs:9324/000000000000/provider-events` (`SES_EVENTS_QUEUE_URL`), never `GetQueueUrl`; compose `ses` depends on `sqs` | Blocking |
| B5 | `docker/elasticmq.conf` `maxReceiveCount = 10`, visibility 60 s (§6.2) | Blocking |
| B6 | Consumer on the jobs role only; `MaxNumberOfMessages` 10, `WaitTimeSeconds` 20, 4 loops; delete only after commit; batch failure retried one by one; SIGTERM aborts the long poll and finishes the batch | Blocking |
| B7 | `SES_EVENTS_QUEUE_URL`, `SQS_ENDPOINT` from the schema; production refuses `SQS_ENDPOINT`; no `AWS_ENDPOINT_URL_SQS` left in code or compose | Blocking |
| B8 | No raw event body or address in logs; logged fields limited to `eventType`, `mail.messageId`, `delivery_id` | Blocking |
| B9 | Metrics `ses_events{type,kind}`, `ses_event_unmatched`, `ses_event_unexpected_state` (§7.1; `ses_event_deferred` dropped with SA-30 P-8 revised) | Blocking |
| B10 | api sends OTP and test mail with `ConfigurationSetName` = `SES_CONFIGURATION_SET_NO_TRACKING` | Blocking |

## Review log

| Date | Range | Result | Notes |
|---|---|---|---|
| 2026-10-28 | IE-25 spec | `infra.md` v0.14 (8d51999, 85578ce, 85bfebb) | Sent to both engineers, system-architect (SA-32) and the PM. Aligned with SA-30 (d69608d) and D-101 after they landed |
| 2026-10-28 | IE-26: SA-30 for ops | Sent to system-architect + PM | Agree: Redis memory for 20k jobs, `removeOnFail: true`, lease vs failover, P-10 reconciler cost. Disagree: worker-jobs DB pool 10 → 15 (applied in infra §9, §13); P-8 deferral with P-10's stalled-only sweep sends a dead worker's events to the DLQ on long runs (proposed: treat expired-lease `sending` as `unconfirmed` in ingest). Asked: `job_failed` metric, materialising runs in `runs_stalled`, result-write retry through a failover |
| 2026-10-28 | SA-32 replies, IE-26 settled | infra.md 5b5901e | SA agreed all five IE-26 points (4c71a99); P-8 revised: ingest applies events to `sending` rows, so `ses_event_deferred` dropped. Applied SA-32: 350/s with paced jobs (D-103), `SEND_JOB_CONCURRENCY` 8 / `SEND_INFLIGHT_PER_JOB` 10, chunk size divides 10,000. No open disagreements |
| 2026-10-28 | IE-28 part 1: FE-53 `d246ba3`, `64a13b1`, `aed988f` | **Pass** (B1-B5) | B1 `packages/testkit/src/fake-ses.ts:194-217` bare event JSON, `mail.messageId` = returned `MessageId` (`:156,178`), tags as one-element arrays plus `ses:configuration-set`/`ses:from-domain` (`:197-200`), `sourceArn`/`sendingAccountId` per §6.1 (`:205-206`); B2 `:180` no event without a configuration set; B3 `:66,241-270` bounce Permanent/General, complaint Delivery then Complaint, suppressionlist Permanent/Suppressed, `+label`, reject fake-only (plus fake-only `transientbounce@`, `complaintnotype@` for SA-30 E3); B4 `fake-ses-main.ts:8`, `fake-ses.ts:294-300` SendMessageBatch to the full URL, `docker-compose.yml:112-115`; B5 `docker/elasticmq.conf:9` = 10. Throttle 429 `TooManyRequestsException` (`:93-97`) and daily-quota 400 `LimitExceededException` (`:88-92`). `docker compose config -q` OK, unit 9/9, int 1/1 against ElasticMQ 1.6.14 **(self)**. Deviation accepted: the fake needs no `SQS_ENDPOINT`/credentials (fetch, no SDK in the runtime image); §12 updated. **Advisory:** (1) `elasticmq.conf:9` comment still cites deferral, gone with P-8 revised: "10 × 60 s rides out a DB outage"; (2) `fake-ses.ts:238` `reportingMTA` `'dns; …'` should be `'dsn; …'`; (3) the fake emits no Open or DeliveryDelay, so FE-54's tests must inject those bodies directly (§6.1 samples); (4) `:248` suppressionlist diagnostic text says "your account" while the sub-type is the global `Suppressed` (cosmetic) |
| 2026-10-28 | IE-27 part 1: FE-48 `62a1794`, `ddf8967`, `21d08cf`, `ebfa202` | **Pass** (A1, A8; A2-A7 wait for FE-49/FE-50) | A1 `packages/core/src/config.ts:66,77` exact `info@mail.postman.gov.sg` for api and worker; `config.test.ts:85-100` refuses display name, case variants, other local parts, look-alike domains; 19/19 **(self)**. A8 `packages/core/src/delivery/materialise.ts:28` materialise `removeOnComplete`/`removeOnFail: true`, 5 attempts; `:37-53` send jobs `send-<runId>-<chunkNo>`, group = run, 3 attempts, both removes true, `addBulk` in 1,000s (`:13,38`). `SEND_CHUNK_SIZE` in the schema (`config.ts:36`, 1..1000, default 50). Worker roles: materialise on the jobs role with a send producer on the worker's connection (`apps/worker/src/main.ts`); compose unchanged, `docker compose config -q` OK **(self)**. A2 (`RECIPIENT_ALLOWLIST`, D-101 final; infra §9.1 has no `APP_ENV`) and A3-A7 come with FE-49/FE-50. **Advisory:** (1) `materialise.ts:88-90` reads `count(*)` and `max(import_row_no)` over the run's rows in every 10k batch: about n²/20k index entries in total, about 50 M for a 1M run, many with heap visits because fresh rows aren't all-visible. Keeping the running count on `campaign_runs.recipient_count`, updated in each batch's transaction and read under the run lock, makes it O(1) and stays restart-safe. Please time a 1M materialise (FE-51 or an int test) before deciding; (2) chunk numbering uses the run's running count, so chunks stay continuous even when `SEND_CHUNK_SIZE` doesn't divide 10,000. Infra §9.1's "must divide" rule (SA-32) is harmless but not needed for this code; system-architect's call |
| 2026-10-28 | IE-27 part 2: `de78cf6` (config keys), `b71f809` (materialise advisory) | **Pass** (A2, A3, A4) | A2 `packages/core/src/config.ts` `RECIPIENT_ALLOWLIST` validated and parsed (`packages/core/src/allowlist.ts:10-29`: exact addresses or `*@domain`, case-insensitive, `*` or unset = everyone, empty entries refused), required for api and worker in production. A3 `APP_ORIGIN` production check now covers `worker`. A4 `SES_MAX_SEND_RATE` 500, `SEND_JOB_CONCURRENCY` 8, `SEND_INFLIGHT_PER_JOB` 10, `SES_CONFIGURATION_SET_TRACKING` (production refuses `pw-local-tracking` for the worker), `SEND_CHUNK_SIZE` refuses non-divisors of 10,000. Config + allowlist tests 35/35, `docker compose config -q` OK **(self)**. Advisory (1) from part 1 fixed in `b71f809`: running `recipient_count` on the run, updated in each batch's transaction under the run lock; engineer measured 1M rows (771k eligible) materialised in 11.1 s. Still to come with FE-49/FE-50: A5 (SES client, agent, tags), A6 (worker-send compose), A7 (metrics), limiter formula with a floor of 1 |


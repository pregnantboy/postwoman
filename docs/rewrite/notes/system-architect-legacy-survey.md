# Legacy backend, worker and serverless survey (SA-1)

Owner: system-architect. Source: read-only clone in `legacy/` (HEAD `a06cbe6`, shallow clone, so no
history to date when features were last touched). All paths below are relative to `legacy/`.

Scope: `backend/src`, `worker/src`, `sst/`, `shared/src`, `docs/`. Frontend is only cited where it
confirms whether a backend capability is still reachable.

---

## 0. Shape of the system in one paragraph

Three deployables plus crons. **Backend** (`backend/src/server.ts`) is one Express app on `/v1` that
serves the officer UI, the public API (API key), provider callbacks, the recipient-CSV processor
(bee-queue on Redis, in-process) and public citizen pages (unsubscribe, password-protected email).
**Worker** (`worker/src/server.ts`) is one image run as two ECS services: *sender* and *logger*
(`worker/src/core/config.ts` `MESSAGE_WORKER_SENDER` / `MESSAGE_WORKER_LOGGER`), both polling
Postgres. The job queue, enqueueing, rate selection and finalisation logic live in **plpgsql
functions** created by migrations in `backend/src/database/migrations/`. **SST** (`sst/stacks/MyStack.ts`)
deploys three weekly/daily cron Lambdas that email officers by calling Postman's own transactional
email API. State: Postgres (+ read replica), five Redis logical stores (OTP, session, rate limit,
credential cache, upload queue), S3 (CSV uploads, common attachments), AWS Secrets Manager (Twilio
and Telegram credentials), plus an external "Flamingo" Postgres DB read for WhatsApp routing.

---

## 1. Every backend-exposed capability

Router assembly: `backend/src/core/routes/index.ts`. Express setup, body limits, log redaction:
`backend/src/core/loaders/express.loader.ts`. Auth types: `Cookie` (express-session in Redis) and
`ApiKey` (`Authorization: Bearer <name>_<version>_<key>`), see `backend/src/core/middlewares/auth.middleware.ts`.

### 1.1 Health, public and citizen-facing

| Method | Path | Auth | Purpose | File |
|---|---|---|---|---|
| GET | `/` | none | LB health (200) | `core/loaders/express.loader.ts` |
| ANY | `/v1/ping` | none | DB health (`SELECT 1+1`) | `core/routes/index.ts` |
| GET | `/v1/stats` | none | Global total sent count (landing page counter) | `core/routes/stats.routes.ts`, `core/services/stats.service.ts#getTotalSentCount` |
| PUT | `/v1/unsubscribe/:campaignId/:recipient` | HMAC `h`,`v` in body | Citizen unsubscribes from a campaign, with reason | `core/routes/unsubscriber.routes.ts`, `core/services/unsubscriber.service.ts` |
| DELETE | `/v1/unsubscribe/:campaignId/:recipient` | HMAC | Citizen re-subscribes ("cancel request") | same |
| POST | `/v1/protect/:id` | `password_hash` in body | Fetch encrypted payload of a password-protected email | `core/routes/protected.routes.ts`, `core/middlewares/protected.middleware.ts` |
| GET | `/v1/attachments/:attachmentId/:fileName` | **none** (UUID is the secret) | Stream a "common attachment" (file hosted for campaign emails) | `core/routes/common-attachment.routes.ts`, `core/middlewares/file-attachment.middleware.ts#streamCampaignEmbed` |

### 1.2 Auth and session

| Method | Path | Auth | Purpose | File |
|---|---|---|---|---|
| POST | `/v1/auth/otp` | none | Request email OTP (whitelist + 30 s resend check) | `core/routes/auth.routes.ts`, `core/services/auth.service.ts` |
| POST | `/v1/auth/login` | none | Verify OTP, create session, find-or-create user | same |
| GET | `/v1/auth/userinfo` | cookie (soft) | Current user + `experimental_data` (feature flags) | `core/middlewares/auth.middleware.ts#getUser` |
| GET | `/v1/auth/logout` | cookie | Destroy session; returns `{oneGovSg}` so UI can do central logout | same |
| GET | `/v1/auth/one-gov-sg/login` | none, 5 req/s/IP | Start one.gov.sg OIDC (PKCE, private_key_jwt). Only mounted if `ONE_GOV_SG_CLIENT_ID` set | `core/routes/auth.routes.ts`, `core/services/one-gov-sg.service.ts` |
| POST | `/v1/auth/one-gov-sg/callback` | tx cookie | Complete OIDC, whitelist check, session regenerate | same |

### 1.3 API keys (officer self-service)

| Method | Path | Auth | Purpose | File |
|---|---|---|---|---|
| POST | `/v1/api-key` | cookie | Create key (`label`, `notification_contacts`), valid 6 months, plaintext returned once | `core/routes/api-key.routes.ts`, `core/services/credential.service.ts#generateApiKey` |
| GET | `/v1/api-key` | cookie | List keys (last five chars, label, expiry, contacts) | `core/middlewares/api-key.middleware.ts` |
| PUT | `/v1/api-key/:apiKeyId` | cookie | Update notification contacts | same |
| DELETE | `/v1/api-key/:apiKeyId` | cookie | Soft-delete key (`api_keys` is paranoid) | same, `core/models/user/api-key.ts` |

### 1.4 Settings and channel credentials

| Method | Path | Auth | Purpose | File |
|---|---|---|---|---|
| GET | `/v1/settings` | cookie | `has_api_key`, saved credential labels, demo counters, announcement version | `core/routes/settings.routes.ts`, `core/middlewares/settings.middleware.ts` |
| DELETE | `/v1/settings/credentials` | cookie | Delete a saved credential label (row only; secret stays in Secrets Manager) | same |
| GET | `/v1/settings/:channelType/credentials` | cookie | List SMS or Telegram labels | same |
| PUT | `/v1/settings/demo` | cookie | Hide/show demo bar | same |
| PUT | `/v1/settings/announcement-version` | cookie | Record which in-app announcement the user dismissed | same; content defined in frontend, see `docs/creating-announcements.md` |
| POST | `/v1/settings/sms/credentials` | cookie | Save Twilio creds under a label (validated by sending test SMS) | `sms/routes/sms-settings.routes.ts` |
| POST | `/v1/settings/sms/credentials/verify` | cookie | Re-send test SMS with saved label | same |
| POST | `/v1/settings/telegram/credentials` | cookie | Save Telegram bot token under a label; sets webhook + bot commands | `telegram/routes/telegram-settings.routes.ts`, `telegram/services/telegram.service.ts` |
| POST | `/v1/settings/telegram/credentials/verify` | cookie | Send validation message to a phone number | same |
| POST | `/v1/settings/email/from/verify` | cookie | Verify custom From address (DKIM in two SES regions + DNS CNAME), send confirmation email, store | `email/routes/email-settings.routes.ts`, `email/services/custom-domain.service.ts` |
| GET | `/v1/settings/email/from` | cookie | List allowed From addresses for this user | same |

### 1.5 Campaigns (cookie **or API key**, except GovSG)

Generic (`core/routes/campaign.routes.ts`, `core/middlewares/campaign.middleware.ts`):

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/campaigns` | List own campaigns: paging, filter by type/status/name, sort by created/sent |
| POST | `/v1/campaigns` | Create (`type`, `name`, `protect` email-only, `demo_message_limit` must be null) |
| PUT | `/v1/campaigns/:campaignId` | Rename, toggle `should_bcc_to_me` |
| DELETE | `/v1/campaigns/:campaignId` | Soft delete (`campaigns` paranoid) and delete job rows |
| POST | `/v1/campaigns/:campaignId/cancel` | Cancel a scheduled campaign (deletes its `job_queue` rows) |
| ANY | `/v1/campaign/:campaignId/*` | 307 redirect to `/campaign/:id/<type>/*` based on campaign type (`core/routes/index.ts#redirectToChannelRoute`) |

Per channel, mounted at `/v1/campaign/:campaignId/{email|sms|telegram|govsg}`. Files:
`email/routes/email-campaign.routes.ts`, `sms/routes/sms-campaign.routes.ts`,
`telegram/routes/telegram-campaign.routes.ts`, `govsg/routes/govsg-campaign.routes.ts`.

| Method | Sub-path | Email | SMS | Telegram | GovSG | Purpose |
|---|---|---|---|---|---|---|
| GET | `/` | y | y (+ Twilio cost per SMS in SGD) | y | y | Campaign details, template, stats summary |
| PUT | `/template` | subject, body, reply_to, from, show_logo | body | body | template_id, for_single_recipient | Save template; email validates From and protected-mode keywords |
| GET | `/upload/start` | y | y | y | y | Presigned S3 PUT (180 s) + JWT-signed transaction id |
| POST | `/upload/complete` | y | y | y | y | Enqueue CSV processing job (bee-queue) |
| GET/DELETE | `/upload/status` | y | y | y | y | Poll CSV processing / clear error |
| GET | `/protect/upload/start`, POST `/protect/upload/complete` | y | | | | Multipart S3 upload of client-encrypted CSV for protected campaigns |
| POST | `/credentials` | test email to `recipient`, sets `EMAIL_DEFAULT` | use saved label + test SMS | use saved label | | Attach credential to campaign |
| POST | `/new-credentials` | | Twilio SID/key/secret/messaging service | bot token | | Attach new credential (optionally save label) |
| POST | `/credentials/verify` | | | y | | Send Telegram validation message |
| GET | `/preview` | y | y | y | y | Hydrate first recipient row |
| POST | `/send` | (no body validation; rate fixed) | `rate` (default 10, no max), `scheduledTiming` | `rate` <= 30, `scheduledTiming` | `rate` fixed 100, `scheduledTiming` | Create job(s) or reschedule |
| POST | `/send-single` | | | | y | GovSG single-recipient send with params |
| POST | `/retry` | y | y | y | y | Re-queue errored/unsent after all jobs LOGGED |
| GET | `/stats`, POST `/refresh-stats` | y (+ unsubscribed count) | y | y | y | Stats |
| GET | `/export` | y | y | y | y | Stream delivery report JSON; 403 if campaign redacted (>30 days) |
| POST | `/duplicate` | y | y | y | y | Copy campaign + template (no recipients) |
| GET | `/messages`, POST `/resend` | | | | y | GovSG per-recipient list with passcodes; resend one message |

GovSG campaign routes are **cookie only** and gated by `ExperimentMiddleware.experimentalUserOnly(GOVSG)`
(`core/middlewares/experiment.middleware.ts`). `GET /v1/govsg/templates` lists templates the user
has access to (`govsg/routes/govsg-template.routes.ts`, table `govsg_templates_access`).

### 1.6 Common attachments (email campaign file hosting)

| Method | Path | Auth | Purpose | File |
|---|---|---|---|---|
| POST | `/v1/attachments` | cookie | Upload one file (<= 50 MB, any type) to S3 bucket `COMMON_ATTACHMENT_BUCKET_NAME`, returns UUID | `core/routes/common-attachment.routes.ts`, `core/middlewares/file-attachment.middleware.ts#storeCampaignEmbed` |
| GET | `/v1/attachments/:id/:fileName` | none | Public download link officers paste into emails | same |

### 1.7 Transactional APIs

| Method | Path | Auth | Notes | File |
|---|---|---|---|---|
| POST | `/v1/transactional/email/send` | cookie or API key | recipient, subject, body (<= 1 MiB), from, reply_to (defaults to officer email), attachments (multipart, <= 10 MB total, extension allowlist), cc/bcc (<= 49 total), `classification` URGENT/FOR_ACTION/FOR_INFO, `tag`, `disable_tracking`. **Per-user rate limit** (Redis, 1 s window, `users.rate_limit` default 10/s; cookie users get 10). Blacklisted main recipient rejected; blacklisted cc/bcc silently dropped. | `email/routes/email-transactional.routes.ts`, `email/middlewares/email-transactional.middleware.ts`, `email/services/email-transactional.service.ts`, `core/services/file-extensions.service.ts` |
| GET | `/v1/transactional/email` | cookie or API key | List own messages: paging (<= 1000), status, tag, created_at range, sort | same |
| GET | `/v1/transactional/email/:emailId` | cookie or API key | Get one | same |
| POST | `/v1/transactional/sms/send` | cookie or API key | body, recipient, `label` of a saved Twilio credential. No per-user limiter (only maps Twilio's own rate-limit error) | `sms/routes/sms-transactional.routes.ts`, `sms/middlewares/sms-transactional.middleware.ts` |
| GET | `/v1/transactional/sms`, `/:smsId` | cookie or API key | List / get | same |
| POST | `/v1/transactional/govsg/send` | **API key only** | recipient, template_id, language_code, params. No limiter | `govsg/routes/govsg-transactional.routes.ts`, `govsg/services/govsg-transactional.service.ts` |
| GET | `/v1/transactional/govsg`, `/:messageId` | API key only | List / get | same |

Note: API keys are also accepted on all campaign routes except GovSG (`core/routes/index.ts`), so the
API supports full programmatic campaign creation and sending, not just transactional.

A Bruno API collection exists for email: `bruno/postman-email/`.

### 1.8 Provider callbacks / webhooks

| Path | Provider | Verification | Effect | File |
|---|---|---|---|---|
| POST `/v1/callback/email` | AWS SES via SNS (HTTP) | Basic auth `CALLBACK_SECRET`; per-record `X-SMTPAPI` header `auth.hash` = SHA256(`EMAIL_CALLBACK_HASH_SECRET`, random username); falls back to SNS signature v1 verification. SNS SubscriptionConfirmation is logged and 202'd (manual confirm) | Delivery/Bounce/Complaint/Open update `email_messages` (campaign) or `email_messages_transactional` (`isTransactional` flag in header). Hard bounce or non-"not-spam" complaint adds to `email_blacklist`. Bounces can halt the campaign (see 2.6). Out-of-order guard via `received_at` | `email/routes/email-callback.routes.ts`, `email/middlewares/email-callback.middleware.ts`, `email/utils/callback/parsers/ses.ts`, `email/utils/callback/query.ts`, `shared/src/clients/mail-client.class/index.ts` |
| POST `/v1/callback/email` | SendGrid event webhook (fallback provider) | ECDSA signature headers `X-Twilio-Email-Event-Webhook-*` | delivered/bounce/blocked/spamreport mapped to same updates | `email/utils/callback/parsers/sendgrid.ts` |
| POST `/v1/callback/sms/:campaignId/:messageId` | Twilio (campaign) | Basic auth in callback URL: password = SHA256(`TWILIO_CALLBACK_SECRET`, username+messageId+campaignId), bcrypt legacy fallback | Final statuses update `sms_messages` | `sms/routes/sms-callback.routes.ts`, `sms/services/sms-callback.service.ts`, `worker/src/sms/services/twilio-client.class.ts` |
| POST `/v1/callback/sms` | Twilio (transactional) | Basic auth, password = SHA256(secret, username) | Updates `sms_messages_transactional` by `MessageSid` | same |
| POST `/v1/callback/telegram/:botToken` | Telegram Bot API webhook | botId (prefix of token) must exist in `credentials`; token checked with `getMe`. Always returns 200 | Runs bot: `/start`, `/updatenumber`, `/help`, contact share -> upsert `telegram_subscribers`, `bot_subscribers` | `telegram/routes/telegram-callback.routes.ts`, `telegram/services/telegram-callback.service.ts`, `telegram/utils/callback/handlers/*.ts` |
| POST `/v1/callback/govsg?auth=&id=` | WhatsApp On-Premises API clients 1/2 | `auth` query equals `WHATSAPP_CALLBACK_VERIFY_TOKEN`; returns 200 even on auth failure | Status webhooks update `govsg_messages`/`govsg_ops`/`govsg_messages_transactional` with monotonic status guard; inbound citizen text triggers an auto-reply "We are unable to receive replies at the moment." | `govsg/routes/govsg-callback.routes.ts`, `govsg/services/govsg-callback.service.ts`, `core/constants.ts#shouldUpdateStatus` |

### 1.9 Background work

| What | Where it runs | Trigger | File |
|---|---|---|---|
| Recipient CSV processing (parse, validate keys, bulk insert into `*_messages`, set `valid`) | Backend process, bee-queue on `REDIS_UPLOAD_URI`, concurrency 3, Postgres advisory lock per campaign, retries 3 on S3 NoSuchKey | `/upload/complete` | `core/loaders/upload-queue.loader.ts`, `core/services/upload.service.ts`, `core/services/parse-csv.service.ts` |
| Sender loop | Worker ECS service (`MESSAGE_WORKER_SENDER`) | poll every 2 s | `worker/src/core/loaders/message-worker/index.ts#enqueueAndSend` |
| Logger loop (finalise jobs, completion emails, GovSG error alert to Slack-style webhook `sgcCampaignAlertChannelWebhookUrl`) | Worker ECS service (`MESSAGE_WORKER_LOGGER`) | poll every 2 s | `worker/src/core/loaders/message-worker/index.ts#finalize` |
| Dead worker takeover (compare `workers` table with ECS `listTasks`) | Sender start-up | start | `worker/src/core/loaders/message-worker/util/assignment.ts`, `util/ecs.ts` |
| Cron: API key expiry reminders at 28/14/3/1 days | SST Lambda, daily 08:00 SGT | EventBridge | `sst/packages/functions/src/cron-jobs/api-key-expiry/*` |
| Cron: redaction digest (delivery reports expiring in 7-14 days) | SST Lambda, Mon 09:00 SGT | EventBridge | `sst/packages/functions/src/cron-jobs/redaction-digest/*` |
| Cron: unsubscribe digest (new unsubscribers per campaign, marks `sent_at`) | SST Lambda, Mon 09:30 SGT | EventBridge | `sst/packages/functions/src/cron-jobs/unsub-digest/*` |

All three crons send email by calling `https://api.postman.gov.sg/v1/transactional/email/send` with a
Postman API key (`sst/packages/core/src/util/email.ts`), wrapped in Cronitor monitoring. The rewrite
must keep or replace this self-dependency.

Ops scripts (run by hand): `backend/src/scripts/whitelisting/*.ts` and
`backend/src/scripts/insert_experimental_govsg_user.ts` (bulk-whitelist officers, grant GovSG
experimental access and template access from a CSV).

---

## 2. Sending pipeline end to end

Design doc: `docs/sending.md`. Goals stated there: each message sent exactly once, stoppable and
resumable, strict per-credential rate limiting with under-sending preferred.

### 2.1 Create and populate

1. `POST /campaigns` creates `campaigns` row with `valid=false` (`core/services/campaign.service.ts`).
2. `PUT /template` stores template; params extracted from `{{mustache}}` keys, lowercased
   (`shared/src/templating/template-client.ts`).
3. CSV upload: browser PUTs straight to S3 via presigned URL; `upload/complete` enqueues a bee-queue
   job keyed by campaign id. Processor streams the S3 object (ETag-checked) through PapaParse, headers
   lowercased and zero-width chars stripped, `recipient` column mandatory, first row test-hydrated,
   existing rows for the campaign deleted, rows bulk-inserted in ~100 MB batches inside **one
   transaction**, then `statistics.unsent` set and `campaigns.valid=true`
   (`core/services/upload.service.ts`, `email/services/email.service.ts#uploadCompleteOnChunk`).
   Email recipients are trimmed and lowercased; if `should_bcc_to_me`, the officer's email is put in
   each row's `params.bcc`.
4. Credential attach: email always uses `EMAIL_DEFAULT` after a successful test email; SMS/Telegram
   use a Secrets Manager secret (name stored in `credentials` and `campaigns.cred_name`).

### 2.2 Send

`POST /send` -> `JobMiddleware.sendCampaign` (`core/middlewares/job.middleware.ts`,
`core/services/job.service.ts`):

- Preconditions: `valid`, `cred_name` set, not `halted`; no LOGGED job exists (campaigns are
  **one-shot**; `CampaignMiddleware.canSendCampaign`); no job in progress and no CSV processing
  (`canEditCampaign`).
- Email: one job at `EMAIL_DEFAULT_RATE` (225/s). Any `rate` in the body is ignored.
- SMS/Telegram/GovSG: `rate` split into `ceil(rate / MAX_RATE_PER_JOB)` jobs (150 per job default),
  so several workers send one campaign in parallel.
- `scheduledTiming` sets `job_queue.visible_at`; re-sending with a new time on a READY job reschedules.
- Job rows inserted by SQL `insert_job` (`migrations/20230512043333-fix-insert-jobs-scheduled-timezone.js`).

### 2.3 Job state machine (Postgres-as-queue)

`READY -> ENQUEUED -> SENDING -> SENT -> LOGGED`, plus `STOPPED -> LOGGED` (`core/constants.ts#JobStatus`).

- **Pick**: `get_next_job(worker)` (`migrations/20221116075840-update-get-next-job.js`) takes the
  oldest READY job whose `visible_at <= now`, whose credential exists, and where
  `is_credential_used` is null, with `FOR UPDATE SKIP LOCKED`; a worker holds at most one job.
  `is_credential_used` (`migrations/20220711025216-update-is-credential-used-function.js`): a
  non-email credential is exclusive to one campaign at a time (several jobs of the same campaign are
  allowed); the shared email credential allows at most two concurrent email campaigns.
  Priority = job id order (older first), which is why retry reuses job rows.
- **Enqueue**: `enqueue_messages_<channel>(job)` sets job SENDING, marks ground-truth rows
  `dequeued_at`, copies rows with `status IS NULL OR 'ERROR'` and `dequeued_at IS NULL` into
  `<channel>_ops`. Email joins `email_blacklist` and marks matches `INVALID_RECIPIENT` instead of
  enqueueing (`migrations/20210501133459-create-enqueue-messages-email-function.js`). Telegram
  joins `telegram_subscribers` + `bot_subscribers` and marks non-subscribers invalid
  (`migrations/20210502052853-create-enqueue-messages-telegram-function.js`).
- **Rate-limited send loop** (`worker/src/core/loaders/message-worker/index.ts#enqueueAndSend`):
  `get_messages_to_send_<channel>(job, rate)` claims up to `rate` ops rows with
  `FOR UPDATE SKIP LOCKED`, sets `sent_at`; worker sends all in parallel, then sleeps the remainder of
  1 s. When none are left the function flips the job to SENT
  (`migrations/20210701040855-create-get-messages-to-send-email-with-agency-function.js`).
  Rate limit is therefore "N messages per second per job", enforced by the DB claim, not a token bucket.
- **Per channel send** (`worker/src/core/loaders/message-worker/*.class.ts`):
  - Email: validate address, mustache-hydrate subject/body, wrap in agency theme
    (`shared/src/theme/email-theme.mustache`), add HMAC unsubscribe link and `List-Unsubscribe`
    header, send via **SES SMTP** (nodemailer) with `X-SMTPAPI` (message id + callback hash) and
    `X-SES-CONFIGURATION-SET` (`shared/src/clients/mail-client.class/index.ts`). Writes
    `status='SENDING', delivered_at` (meaning "provider accepted") or `ERROR`.
  - SMS: normalise to E.164 (default SG), Twilio Messaging Service with per-message signed status
    callback URL; retries once with `forceDelivery` for `+65802...` numbers; or AWS SNS when
    `SMS_FALLBACK_ACTIVATE` (`worker/src/sms/services/*.ts`).
  - Telegram: send via bot token from Secrets Manager; success is final (`SUCCESS`), no callbacks.
  - GovSG: look up which of two WhatsApp on-prem clients the number belongs to in the external
    Flamingo DB (`shared/src/clients/flamingo-db-client.class/index.ts`), send approved template with
    positional params (`shared/src/clients/whatsapp-client.class/index.ts`).
- **Finalise**: logger calls `log_next_job_<channel>()`; for SENT jobs it waits until every ops row
  has `delivered_at`; for STOPPED, every row with `sent_at`. `log_job_email` copies ops back to
  ground truth (COALESCE so callbacks that arrived first win), deletes ops rows, refreshes
  `statistics` (`migrations/20230301104113-recreate-log-job-email-fn.js`).
- **Notify**: after logging, emails the officer only if the campaign was **halted** or was
  **scheduled** (`worker/src/core/services/notification.service.ts`,
  `worker/src/core/loaders/message-worker/index.ts#sendFinalizedNotification`).

### 2.4 Retry, stop, cancel

- Retry (`retry_jobs`, `migrations/20221117032235-update-retry-jobs.js`): only if all jobs LOGGED;
  sets jobs back to READY, keeping their priority. Re-enqueue picks rows still `NULL`/`ERROR`, so
  sent and invalid messages are never resent.
- Stop: `stop_jobs` sets STOPPED; called by auto-halt (2.6). No officer-facing "pause" route was found.
- Cancel scheduled: `POST /campaigns/:id/cancel` deletes job rows.
- Graceful shutdown: SIGTERM stops claiming new batches; unclaimed rows remain for the next worker.
  Dead worker takeover re-assigns a dead task's `workers` row and `resume_worker` resumes its job
  (`migrations/20210501120241-create-resume-worker-function.js`).

### 2.5 Status after send (callbacks)

Ground-truth `status`: `SENDING`, `ERROR`, `SUCCESS` (delivered), `READ` (opened), `INVALID_RECIPIENT`
(`core/constants.ts#MessageStatus`). GovSG has its own richer set (UNSENT/ACCEPTED/SENT/DELIVERED/
READ/ERROR/INVALID_RECIPIENT/DELETED) with a monotonic guard. Stats come from `statistics` (archived)
or live from ops while sending, including an estimated wait time behind other campaigns on the same
credential (`core/services/stats.service.ts#getCurrentStats`).

### 2.6 Safety valves

- Auto-halt: after each bounce/complaint, if hard bounces > 10 **and** > 10 % of processed, set
  `campaigns.halted=true` and `stop_jobs` (`email/utils/callback/query.ts#haltCampaignIfThresholdExceeded`,
  config `MIN_HALT_NUMBER`, `MIN_HALT_PERCENTAGE`). `halted = null` is a manual override that
  prevents halting.
- Global email blacklist (hard bounce, complaint) applies to campaigns and transactional.
- Provider fallbacks, both env-flag switched: `EMAIL_FALLBACK_ACTIVATE` (SendGrid SMTP, forces default
  From, custom From returns 503), `SMS_FALLBACK_ACTIVATE` (AWS SNS, sender id "Postman", Twilio
  credential validation disabled) (`backend/src/core/config.ts`, `email/middlewares/email.middleware.ts`,
  `sms/middlewares/sms.middleware.ts`).

---

## 3. Data model summary

Models: `backend/src/core/models/**`, `backend/src/{email,sms,telegram,govsg}/models/*.ts`. Schema
history: 140+ migrations in `backend/src/database/migrations/`. Postgres; business logic in plpgsql.

**Identity and org**
- `users` (email unique, lowercase; `email_domain` FK to `domains`; `rate_limit` default 10). Hooks:
  on create, email must match whitelist and the domain row is auto-created under the default agency
  "Singapore Government" (`core/models/user/user.ts`).
- `domains` (e.g. `@moe.gov.sg` or `.gov.sg`) -> `agencies` (name, `logo_uri`). Drives login whitelist
  and email branding (`core/utils/validate-domain.ts`).
- `api_keys` (user, label, bcrypt hash with fixed salt, `last_five`, `valid_until`,
  `notification_contacts[]`, paranoid).
- `user_credentials` (user, label, type, `cred_name`) -> `credentials` (name only; secret in AWS
  Secrets Manager).
- `user_demos` (num demos SMS/Telegram, is_displayed), `user_features` (announcement version),
  `user_experimental` (user, feature, metadata JSON) = per-user feature flags.
- `email_from_address` (email, display name): verified custom From addresses
  (`email/models/email-from-address.ts`).

**Campaigns**
- `campaigns` (user, type EMAIL/SMS/TELEGRAM/GOVSG, name, `cred_name`, `valid`, `protect`,
  `halted`, `demo_message_limit`, `should_bcc_to_me`, `s3_object` JSON for upload state, paranoid).
- One template per campaign: `email_templates` (subject, body, params[], reply_to, from, show_logo),
  `sms_templates`, `telegram_templates`, or `campaign_govsg_template` -> `govsg_templates` (central,
  managed by OGP: WhatsApp label, params, param metadata, multilingual) with `govsg_templates_access`.
- `statistics` (unsent, errored, sent, delivered, read, invalid) one row per campaign.
- `job_queue` (campaign, worker, send_rate, status, visible_at) and `workers` (ECS task ids).
- Ground truth / ops pairs: `email_messages`/`email_ops`, `sms_messages`/`sms_ops`,
  `telegram_messages`/`telegram_ops`, `govsg_messages`/`govsg_ops`. Columns: recipient, params JSONB,
  message_id, status, error_code, error_sub_type, dequeued_at, sent_at, delivered_at, received_at.
- `protected_messages` (uuid id, campaign, recipient, encrypted payload, password hash, version).
- `govsg_verification` (govsg_message, 4-digit passcode, user_clicked_at).

**Recipients and compliance**
- `email_blacklist` (recipient), global.
- `unsubscribers` (campaign, recipient, reason, sent_at for digest, paranoid).
- `telegram_subscribers` (phone_number <-> telegram_id, global) and `bot_subscribers` (bot_id,
  telegram_id).

**Transactional**
- `email_messages_transactional` (+ `email_messages_transactional_cc`), `sms_messages_transactional`,
  `govsg_messages_transactional`. Each scoped by `user_id` and stores the full body/params.

**Uploads and files**
- `common_attachments` (uuid, original name, size/hash/type, user). Files in S3.

**Orphans** (in DB, no model or code): `managed_list_campaigns` (created by
`migrations/20230710101423-create_managed_list_campaigns.js` after `20230710095720-remove-managed-list.js`
dropped `lists`/`user_lists`).

**External**: Flamingo DB `whatsapp_subscribers(phoneNumber, apiClientId)` read-only
(`FLAMINGO_DB_URI`).

---

## 4. Auth

- **Officer login, email OTP** (`core/services/auth.service.ts`): 8-char OTP from
  `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, bcrypt-hashed in Redis keyed by email, 10 min expiry, 4 tries,
  30 s resend wait; sent from SES SMTP and includes the requester IP. Allowed if email ends in a
  whitelisted domain (`domains` table or `DOMAIN_WHITELIST`, default `.gov.sg`) **or** the user row
  already exists (manually inserted users bypass the domain check, `core/models/user/user.ts`).
- **one.gov.sg OIDC** (`core/services/one-gov-sg.service.ts`): authorization code + PKCE, signed
  client assertion, state/nonce in Redis 10 min, single-use; `sub` is the email; same whitelist
  check; session regenerated; `oneGovSgSid` kept for future central logout. Only active when
  `ONE_GOV_SG_CLIENT_ID` is set; the frontend has the matching pages (`frontend/src/components/login/OneGovSgStart`).
- **Sessions**: express-session in Redis, cookie `postmangovsg`, httpOnly, secure, SameSite=Strict,
  24 h, domain `postman.gov.sg` (`core/loaders/session.loader.ts`, `core/config.ts`). CORS restricted
  to `*.postman.gov.sg`.
- **API keys** (`core/services/api-key.service.ts`): format `<emailLocalPart>_v1_<44 base64 chars>`;
  stored as `name_v1_<bcrypt(key, API_KEY_SALT_V1)>` so lookup is a deterministic hash match; 6-month
  validity; no scopes (a key acts as the user for everything except settings and API-key management);
  reminder crons in 1.9.
- **Authorisation**: everything is owner-only (`campaigns.user_id`, transactional `user_id`). No
  teams, roles or sharing. No admin UI; ops run scripts or SQL.
- **Callbacks**: see 1.8. **Citizen links**: unsubscribe HMAC of `campaignId.recipient`
  (`UNSUBSCRIBE_HMAC_*`); protected email via password hash.
- **Logging hygiene**: request logs redact `Authorization`, `Cookie`, `body.body`, attachment data;
  one.gov.sg callback excluded; Sentry redaction (`core/loaders/express.loader.ts`,
  `core/utils/one-gov-sg-logging.ts`).

---

## 5. User-facing features the PM may miss

Officer-facing

1. **Unsubscribe does not suppress future sends.** `enqueue_messages_email` excludes only
   `email_blacklist`; `unsubscribers` only feeds the stats count, the export (`reason` column) and
   the weekly digest email, which tells officers to "exercise your best judgment"
   (`migrations/20210501133459-...`, `email/services/email-stats.service.ts`,
   `sst/packages/functions/src/cron-jobs/unsub-digest/helper.ts`). **Product decision needed** for
   the rewrite (keep advisory vs. enforce suppression, per officer/agency/global).
2. **Auto-halt on bounces** and the "your scheduled campaign was not sent" email (2.6, 2.3 Notify).
   Completion email is only sent for scheduled or halted campaigns, not immediate sends.
3. **Delivery report redaction after 30 days**: export returns `campaign redacted`; computed from the
   last job update, not stored (`core/services/campaign.service.ts`, `core/middlewares/campaign.middleware.ts#isCampaignRedacted`).
   Monday reminder email lists reports expiring in 7-14 days.
4. **API key lifecycle**: 6-month expiry, notification contacts, reminders at 28/14/3/1 days.
5. **Custom From address** is only the officer's own address, requires OGP to set up SES DKIM for
   the domain in both SES regions; display name gets " via Postman" appended when it differs from the
   registered name (`email/services/custom-domain.service.ts`, `email/services/email-template.service.ts#storeTemplate`).
   `donotreply@mail.postman.gov.sg` is also accepted as a default (`core/utils/from-address.ts`).
6. **Agency branding**: agency logo from `domains -> agencies` with a per-template `show_logo`
   toggle; Singapore Government masthead only when the sender's email ends in `.gov.sg`
   (`SHOW_MASTHEAD_DOMAIN`); Postman/OGP footer and unsubscribe link always.
7. **BCC me** on email campaigns (`should_bcc_to_me`), stored into every row's params at upload time,
   so toggling after upload has no effect until re-upload.
8. **Password-protected email**: email-only campaign type; CSV is encrypted in the browser
   (`frontend/src/services/protect-csv.service.ts`, `crypto.service.ts`) and uploaded with
   `recipient,payload,passwordhash,id`; template must contain `{{protectedlink}}`; citizens open
   `/p/1/<id>` and enter a password to decrypt (`core/services/protected.service.ts`,
   `frontend/src/services/decrypt-mail.service.ts`).
9. **Common attachments**: officers upload files (<= 50 MB) and get a public link to paste in
   campaign emails. Separate from transactional attachments (extension allowlist, <= 10 MB, inline
   `cid:` images supported).
10. **Scheduled sends**, reschedule and cancel; queue wait-time estimate when a credential is busy.
11. **Duplicate campaign** (template only), **retry** errored messages, **one-shot** campaigns
    (cannot resend a sent campaign).
12. **SMS cost estimate** shown from Twilio pricing x `USD_TO_SGD_RATE` 1.4 (`sms/services/sms.service.ts`).
13. **Saved credentials with labels** for SMS and Telegram, reused across campaigns and by the
    transactional SMS API (`label` parameter).
14. **Programmatic campaigns**: API keys work on campaign routes (create, upload, send), not just
    transactional. Officers may depend on this.
15. **Transactional email extras**: `classification`, `tag` filtering, cc/bcc, `disable_tracking`
    (separate SES configuration set without open tracking), open tracking statuses.
16. **Demo campaigns** (SMS/Telegram with Postman-owned default credentials and message limits):
    UI remains (`frontend/src/components/dashboard/demo/`), but see section 7.
17. **In-app announcements** with per-user dismissal (`docs/creating-announcements.md`,
    `PUT /settings/announcement-version`).
18. **Feature flags per user** via `user_experimental`, surfaced in `/auth/userinfo`; currently
    gates GovSG.
19. **Telegram bot hosting**: Postman sets each officer bot's webhook and commands; Telegram is
    closed to new bot credentials when `TELEGRAM_DISABLE_NEW_CREDENTIALS` is on
    (`telegram/middlewares/telegram.middleware.ts#canValidateCredentials`).

Citizen-facing

20. **Unsubscribe page** with reason and "changed my mind" undo; `List-Unsubscribe` header.
21. **Telegram subscription flow**: citizen must `/start` the agency bot and share their phone
    contact; mapping is global across bots; `/updatenumber`, `/help` with support links
    (`telegram/utils/callback/handlers/*.ts`). Unsubscribed numbers show as invalid recipients.
22. **GovSG WhatsApp** ("Gov.sg" sender): OGP-managed templates with multilingual variants,
    single-recipient mode for officers, 4-digit **passcode** generated for the pre-call template so
    citizens can verify an officer's call, per-message list/search and resend, inbound auto-reply
    (`govsg/services/govsg.service.ts`, `govsg/middlewares/govsg-verification.middleware.ts`,
    `govsg/services/govsg-callback.service.ts`).
23. **Email theme** preheader text (first 200 chars) and responsive layout (`shared/src/theme/index.ts`).
24. **Templating rules** citizens see the result of: `{{keys}}` case-insensitive, values for keys
    ending `_url`/`_link` auto-linked, HTML allowlist sanitisation per channel
    (`shared/src/templating/*.ts`). FE-1 covers parity detail.

---

## 6. Security and correctness observations (for SA-2 and FE-1; verify before acting)

- `POST /v1/campaigns/:campaignId/cancel` appears to have no `isCampaignOwnedByUser` check, so any
  authenticated user or API key could delete another campaign's scheduled jobs (`core/routes/campaign.routes.ts`).
- GovSG `POST /campaign/:id/govsg/resend` looks up `govsg_message_id` without checking it belongs to
  `:campaignId` (`govsg/middlewares/govsg-verification.middleware.ts#resendMessage`).
- Common attachments: upload accepts any file type and download serves the stored `Content-Type`
  `inline` from the API origin, unauthenticated (`core/middlewares/file-attachment.middleware.ts`).
- Request logger records `req.url`; Telegram webhook path contains the full bot token, and Twilio
  callback credentials are in the URL userinfo (`core/loaders/express.loader.ts`).
- GovSG callback compares token with `===` and returns 200 on auth failure; SES callback logs the
  decoded wrong secret (`email/services/email-callback.service.ts`).
- `log_job_email` updates `email_messages` from **all** rows in `email_ops`, not only the campaign
  being logged (`migrations/20230301104113-recreate-log-job-email-fn.js`). Verify whether this can
  reset `dequeued_at` for another in-flight campaign.
- Halt notification template uses `{{campaignTitle}}` but passes `campaignName`, so the name is blank
  (`worker/src/core/services/notification.service.ts`).
- Delivery export paginates with `LIMIT/OFFSET` without `ORDER BY` (`core/services/stats.service.ts#getDeliveredRecipients`).
- Transactional SMS and GovSG have no per-user rate limit (email does).

---

## 7. Dead, unused or flag-gated code (evidence)

Dead (code citation):
- **Demo campaign creation**: `demo_message_limit: Joi.number().default(null).valid(null)` in
  `core/routes/campaign.routes.ts` blocks creating demos; `createDemoCampaign`
  (`core/services/campaign.service.ts`), `user_demos`, `PUT /settings/demo` and the frontend demo
  components only serve pre-existing demo campaigns.
- **Managed lists**: `lists`/`user_lists` dropped (`migrations/20230710095720-remove-managed-list.js`),
  `managed_list_campaigns` created afterwards with no code reference.
- **Worker `userUniqueLink` / custom `unsubLink`**: fields on `worker/src/core/loaders/message-worker/interface.ts`
  and branches in `email.class.ts` / theme, never populated by any SQL function.
- `worker/src/core/loaders/script.loader.ts` only authenticates a DB connection.
- SendGrid callback parser is reachable only when the SendGrid fallback is used.

Flag-gated (alive but off by default): one.gov.sg login (`ONE_GOV_SG_CLIENT_ID`), SendGrid email
fallback (`EMAIL_FALLBACK_ACTIVATE`), SNS SMS fallback (`SMS_FALLBACK_ACTIVATE`), Telegram new
credentials (`TELEGRAM_DISABLE_NEW_CREDENTIALS`), GovSG per-user (`user_experimental`).

At risk: **GovSG/WhatsApp** uses WhatsApp On-Premises API endpoints (`v1/users/login`, `v1/messages`
in `shared/src/clients/whatsapp-client.class/index.ts`) on two self-hosted clients plus the external
Flamingo DB. Confirm with the team whether this integration is still live before planning it.

---

## 8. Notes captured for SA-5 (migration)

- Twilio/Telegram secrets live in AWS Secrets Manager under names derived with `SECRET_MANAGER_SALT`
  (Telegram uses raw bot id); `credentials`/`user_credentials` only hold names.
- API key hashes use bcrypt with fixed salt `API_KEY_SALT_V1`; keys survive migration only if the
  salt and hashing scheme are reproduced.
- Already-sent emails contain unsubscribe links signed with `UNSUBSCRIBE_HMAC_KEY_V1` and protected
  links `/p/1/<id>`; both must keep working after cutover (or redirect).
- In-flight SES/Twilio callbacks carry `EMAIL_CALLBACK_HASH_SECRET` / `TWILIO_CALLBACK_SECRET`
  hashes and legacy URL shapes; keep secrets and paths during the overlap window.
- Telegram bot webhooks point at `TELEGRAM_WEBHOOK_URL/<token>`; each bot must be re-pointed.
- Sessions and OTPs are Redis-only (no migration needed; users re-login).
- Agencies/domains whitelist, `email_from_address`, `email_blacklist`, `unsubscribers`,
  `telegram_subscribers`/`bot_subscribers` are the long-lived reference data to carry over.

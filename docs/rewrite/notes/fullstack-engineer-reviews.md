# fullstack-engineer reviews (FE-2, FE-3, D-019, useSend study)

Owner: fullstack-engineer. Legacy paths refer to `opengovsg/postmangovsg@a06cbe6` (D-005).
Scope: **email only via SES, BullMQ Pro, pnpm, Pulumi by the human** (CLAUDE.md, D-015..D-022).

Severity: **blocker** = the design must change; **change** = fix before stack lock; **nit**.

Verification note: Context7 was not available in this session. Library facts were checked against
published packages and docs instead: npm registry metadata, type definitions on unpkg, and the
BullMQ docs source (`github.com/taskforcesh/bullmq/docs/gitbook`). Versions are as of 2026-10-15.

---

## FE-2: Buildability review of architecture.md v2 + ADR 0001 (BullMQ Pro) .. 0004

Date: 2026-10-15. This supersedes my review of the v1 draft (Postgres-as-queue). v1 points that were
fixed in v2 are listed at the end.

### A. BullMQ Pro usage (architecture 6.2, 6.5, ADR 0001)

API names checked against the BullMQ docs source:

| Name in the doc | Real API | Status |
|---|---|---|
| Groups | `queue.add(name, data, { group: { id } })` on `QueuePro`, processed by `WorkerPro`. Round-robin across groups. Per-group concurrency is unlimited by default (`group.concurrency` to cap). | correct |
| Pause group | `QueuePro.pauseGroup(id)` / `resumeGroup(id)`. Both return `false` if already in that state. Active jobs of the group run to completion. | correct |
| Global rate limiter | Either the worker option `limiter: { max, duration }` (global across all workers of the queue) or `queue.setGlobalRateLimit(max, duration)`. | correct, pick one |
| Manual rate limit | `await worker.rateLimit(ms)` **followed by `throw Worker.RateLimitError()`** (Pro: `WorkerPro.RateLimitError()`). The job goes back to waiting without counting as a failure. Per-group variant: `worker.rateLimitGroup(job, ms)`. | correct, but the throw is mandatory |
| Job schedulers | `queue.upsertJobScheduler(id, { every \| pattern, tz }, template)`, BullMQ >= 5.16. Scheduler jobs can't have custom job ids. | correct |
| Delayed jobs | `add(..., { delay })`; reschedule with `job.changeDelay(ms)`; cancel with `job.remove()` (useSend does both: `apps/web/src/server/service/email-queue-service.ts`). | correct |

| # | Sev | Point | Proposal |
|---|---|---|---|
| A1 | **blocker** | **Job ids contain `:`**. `send:<runId>:<chunkNo>`, `materialise:<runId>` and `import:<target>` are invalid. The BullMQ docs (Job Ids) say custom ids "must not contain the **:** separator" and must not be all digits. | `send-<runId>-<chunkNo>`, `materialise-<runId>`, `import-<targetType>-<id>`. |
| A2 | **blocker** | **Paused or stopped chunks get stranded.** On pause, an active chunk "stops early, leaving the rest `queued`" and the job completes. On resume, `resumeGroup` only releases *waiting* jobs, so that completed chunk never runs again. The reconciler's re-add uses the same `jobId`, and BullMQ silently ignores an add whose id still exists (completed jobs count unless removed). | Set `removeOnComplete: true` on `send` jobs, so a completed id can be re-added. On resume: `resumeGroup` **and** run the reconciler for that run straight away, so the officer doesn't wait up to a minute. The reconciler must skip runs that aren't `running`. |
| A3 | **blocker** | **Throttling strands claimed rows.** Step 1 marks the whole chunk `sending` before any SES call. If SES throttles halfway, the worker calls `rateLimit()` and the job is redelivered, but the remaining rows are no longer `queued`, so step 1 skips them and the sweeper later makes them `unconfirmed`. SES throttling means "not accepted", so they are safe to send. | Before `throw RateLimitError()`, set the chunk's not-yet-attempted rows (and throttled rows) back to `queued` in one UPDATE. Unit-test it. |
| A4 | **blocker** | **The AWS SDK auto-retries ambiguous sends.** SDK v3 defaults to `DEFAULT_MAX_ATTEMPTS = 3` and classes `ECONNRESET`, `ETIMEDOUT` and `TimeoutError` as transient (`@smithy/core` retry module). That is the "sent, outcome unknown" window, so the SDK alone can send twice and break the 7.1 guarantee. | The SES client used for sends is built with `maxAttempts: 1`, and our code classifies errors (A5). A unit test asserts the client config. |
| A5 | change | 7.1 says "network failure before the request was sent" is retried, but Node errors don't say that directly. | Add an error-class table to 7.1. `ECONNREFUSED`, `ENOTFOUND`, SES `Throttling`/`TooManyRequestsException`, `MessageRejected` (no retry) = not sent. Timeout, `ECONNRESET` and socket hang-up = ambiguous, so `unconfirmed`. Unit-test the classifier with recorded SDK errors. |
| A6 | change | Do the queue-level global limiter and Pro groups combine (grouped jobs still counted by the queue limiter)? The docs don't say so explicitly. | Verify in the spike with a trial licence: one test with 3 groups and limiter `max=2/s` asserts <= 2 jobs/s overall. |
| A7 | change | **Licence token in Docker.** The BullMQ Pro install docs suggest `ADD .npmrc` in the Dockerfile. That bakes the token into an image layer. | Use a BuildKit secret mount (`RUN --mount=type=secret,id=npmrc pnpm install`) and a CI secret. `.npmrc` uses `${NPM_TASKFORCESH_TOKEN}` and is never committed with the value. |
| A8 | change | Result write must be forward-only. A SES `Delivery` event can commit before step 3's batched UPDATE, and the sweeper may have moved a row to `unconfirmed`. | Step 3: `WHERE status IN ('sending','unconfirmed') AND attempt = $n`. Never overwrite a state an event advanced (same rule useSend applies with an ordered enum, `apps/web/src/server/service/ses-hook-parser.ts:117-124`). |
| A9 | nit | The 20 % transactional reserve is wasted when no transactional traffic exists. | Fine for MVP (under-sending is preferred). Revisit if campaign throughput matters. |
| A10 | nit | "Spreading sends across each second inside a job": pacing inside the job plus the limiter is two mechanisms. | Bounded concurrency (e.g. 10) inside the job is enough. The limiter does the pacing. |

### B. SES v2 facts (architecture 6.2, 7.1)

Checked against `@aws-sdk/client-sesv2@3.1152.0` type definitions.

| Claim | Result | Evidence |
|---|---|---|
| `SendEmail` has no idempotency/client token | **Confirmed** | `SendEmailRequest` fields: `FromEmailAddress, FromEmailAddressIdentityArn, Destination, ReplyToAddresses, FeedbackForwardingEmailAddress(+Arn), Content, EmailTags, ConfigurationSetName, EndpointId, TenantName, ListManagementOptions, ConfigurationOverrides`. |
| Simple content accepts custom headers | **Confirmed (field exists)** | `Message { Subject, Body, Headers?: MessageHeader[], Attachments?: Attachment[] }`. Header name: printable ASCII except `:`, max 126 chars. Value: printable ASCII, max 995 chars. Simple also carries attachments, so no hand-built MIME is needed. |
| EmailTags | **Field confirmed** | `MessageTag` name and value: only `[A-Za-z0-9_-]`, max 256 chars. Numeric `delivery_id`/`run_id` work. An email address can't be a tag. |
| Message id returned | Confirmed | `SendEmailResponse.MessageId`. The SDK notes SES can accept without sending (e.g. virus in attachment). |

Not checkable from types; one sandbox send in the spike:
- SES keeps our `List-Unsubscribe` and `List-Unsubscribe-Post` headers in Simple `Headers`.
- `mail.tags` is present on every event type we consume. useSend also adds a custom
  `X-Usesend-Email-ID` header as a fallback correlation key
  (`apps/web/src/server/service/ses-hook-parser.ts:59-80`). We could do the same with `X-Postwoman-Delivery-ID`.

Nits: set `Charset: 'UTF-8'` on Subject and Body (the SDK doc says Subject is 7-bit unless encoded).
Enable the `Send` event on the configuration set so `unconfirmed` rows reconcile in seconds.

### C. Data model (5.1) and suppression (ADR 0003 v2)

| # | Sev | Point | Proposal |
|---|---|---|---|
| C1 | change | **Keep-duplicates toggle vs unique constraint.** Wireframe 02 frame 5 has "Keep duplicates" (D-008 opt-out), but `deliveries` is unique on `(run_id, recipient)`. | Either uniqueness on `(run_id, import_row_no)` with no recipient uniqueness, or drop the toggle. PM/SA/UX call; I recommend the first. |
| C2 | change | **Retry runs duplicate recipient rows.** A retry run inserts new `deliveries` rows, so export, stats and "who got it" need latest-row-per-recipient logic. Stop/resume (D-022) reuses retry semantics, so this hits every stopped campaign too. | Reuse the row: back to `queued`, `attempt+1`, `last_run_id = $retry`. History stays in `delivery_events`. Reports read one row per recipient. |
| C3 | change | **`statistics` hot row.** Every chunk result and every event updates one row per campaign in its own transaction. At 400 msg/s with 1-3 events each, that row is contended. | The SQS ingest applies a whole receive batch (10) per transaction and increments counters once, or a `statistics_deltas` table rolled up every few seconds. Load-test in staging. |
| C4 | nit | `suppression_policy` as an admin-editable table means admin UI, audit and tests for a two-row config that changes about never. | A typed constant in code (with tests) for MVP. Promote it to a table if the human wants it editable. |
| C5 | nit | `protected_messages` v2 should store KDF parameters per row (`kdf_params jsonb`), so the cost can rise without a v3. | Add the column. |
| C6 | change | Module boundary: materialise is one `INSERT ... SELECT` reading `import_rows`/`mailing_list_members`, `suppressions` and `email_blacklist` (recipients) and writing `deliveries` (delivery). That breaks "modules don't read each other's tables" on day one. | `recipients` owns a SQL function or view `eligible_recipients(campaign)`. `delivery` calls only that. Document it as the one exception. |
| C7 | change | `admin.audit()` "in the same transaction" means every module write method takes a transaction handle. | Convention: write methods take `tx` first. |

### D. Security and sessions (8.1, 4.2)

| # | Sev | Point | Proposal |
|---|---|---|---|
| D1 | **blocker** | `SameSite=Strict` session cookie (4.2, 8.1). The one.gov.sg OIDC callback is a top-level cross-site navigation, so a Strict cookie holding login state or the PKCE verifier isn't sent. Login fails. | `SameSite=Lax` for the session cookie, or a separate short-lived `Lax` login-transaction cookie. Keep the custom-header CSRF check. |
| D2 | change | RFC 8058 one-click: act on POST only. GET must never unsubscribe, because mail scanners prefetch links. useSend's route is POST-only too (`apps/web/src/app/api/unsubscribe-oneclick/route.ts`). | State it in ADR 0003; one test each for GET and POST. |
| D3 | change | Public API error bodies are part of the kept contract. Legacy validation errors come from `celebrate`/Joi (`legacy/backend/src/email/routes/email-transactional.routes.ts:63-96`); Express 5 + Zod (D-037) produce a different shape by default. | Custom Express error handler for `/v1/*`, driven by contract tests; or record that error shapes change. |
| D4 | — | v2 unsubscribe token is now AES-GCM over `(version, scope, scope_id, source_campaign_id, recipient_normalised)` (ADR 0003 decision 5). That survives redaction. | Agreed; v1 point resolved. |

### E. Stack (section 3)

| # | Sev | Point | Proposal |
|---|---|---|---|
| E1 | change | The rich-text editor is now D-020 (survey). The doc still says "TipTap 2", but TipTap is at 3.32. | Point the stack table at `ux/editor-survey.md`. My technical notes: `fullstack-engineer-editor-notes.md`. |
| E2 | change | Templating "byte-compatible port": legacy pins cheerio `1.0.0-rc.10` and xss `1.0.13`; current are cheerio 1.2.0 and xss 1.0.15. Cheerio serialiser changes in `xmlMode` alter `postProcessTemplate` output (`legacy/shared/src/templating/template-client.ts:203-239`). | Vendor the module with legacy-pinned deps in its own workspace. Upgrade only with the golden corpus test green. |
| E3 | — | DB access: see the D-019 recommendation below (Drizzle). | — |
| E4 | nit | Versions today (Fastify since replaced by Express 5, D-037): React 19.3, Vite 8, Vitest 5, Zod 4, Node 24 LTS. | Say "current major at lock time". |

### F. Legacy compatibility (section 9, ADR 0004)

| # | Sev | Point | Proposal |
|---|---|---|---|
| F1 | change | **For SA-5:** the v1 unsubscribe HMAC covers `${campaignId}.${recipient}` (`legacy/backend/src/core/services/unsubscriber.service.ts`). Legacy campaign ids must be kept, or mapped, for links to validate. | Keep legacy ids; start Postwoman sequences above the max legacy id. |
| F2 | — | v1 protected unlock runs in the browser; the server only compares `passwordHash` (`legacy/frontend/src/services/crypto.service.ts`, `legacy/backend/src/core/services/protected.service.ts`). Known-answer tests are frontend crypto tests. | Agreed. |
| F3 | — | v1 API keys (bcrypt with a fixed salt) and v2 keys (SHA-256 lookup): buildable. | Add a test for legacy key names containing `_` (legacy splits on `_`). |

**F4. KDF pick for protected v2:** PBKDF2-SHA256 via WebCrypto, iterations stored per message
(`kdf_params`), default 600,000 (OWASP figure), encryption in a Web Worker pool with progress and
ETA. Reject Argon2id/WASM for MVP.
- Encryption runs per CSV row in the officer's browser (`legacy/frontend/src/services/protect-csv.service.ts:22-52`),
  so KDF cost scales with recipient count. Measured with Node `pbkdf2Sync` on an Apple M5 Pro:
  4,000 iterations = 0.6 ms/row (legacy), 100,000 = 7.4 ms, 600,000 = 43 ms. A 50,000-row campaign
  at 600k is about 36 min single-threaded on that machine, less with a worker pool, more on a
  government laptop. Fix the default after a browser benchmark.
- WebCrypto is native on citizens' phones for unlock, with no WASM bundle and no CSP change.
- With low-entropy passwords (DOB, NRIC-like), no KDF stops an offline attack by someone holding the
  DB. The unlock rate limit and access control matter more. **Open to PM/UX:** what password guidance do officers get?

### v1 review points resolved in v2

Officer-scoped suppression (now `suppressions` with `scope_type 'officer'`); v2 unsubscribe token
survives redaction (AES-GCM); claim-loop lock (BullMQ chunks replace it); Twilio items (SMS dropped).

### FE-2 outcomes

Recorded 2026-10-15 from system-architect (logged in architecture.md §12).

| # | Outcome |
|---|---|
| A1 | Fixed: `send-<run>-<chunk>`, `materialise-<run>`, `import-<type>-<id>` |
| A2 | Fixed: `removeOnComplete` on all queues; resume = retry run reusing the same `deliveries` rows, with fresh jobs in a new group; the reconciler runs only for `running` runs and on demand after a resume |
| A3 | Fixed: on throttle, un-attempted, throttled and not-sent rows go back to `queued` (`WHERE status='sending' AND attempt=$n`), then `rateLimit` + `RateLimitError`; re-claims pass the limiter again |
| A4, A5 | Fixed: `maxAttempts: 1`; error-class table in §7.1 |
| D1 | Fixed: `SameSite=Lax` + CSRF header check |
| A6, A7, A8, C1, C2, C3, C5, C6, C7, D2, D3, E1, E2, F1, F4 | Adopted (C1 as unique `(first_run_id, import_row_no, queued_at)`; C3 as sharded + batched increments) |
| C4 | Partial: `suppression_policy` stays a table because the lead asked for the scope to be data, but it is seeded by migration with **no admin UI** in MVP (S-093 is P2). Accepted; not escalated |
| A9, A10 | Nits, no change needed |

FE-2 closed. Compose asks (postgres:17 + pg_partman, redis:7.2 noeviction until Q-017) were already
applied in FE-5.

---

## D-019: Drizzle vs Prisma

**Recommendation: Drizzle ORM on `node-postgres`**, with raw SQL (typed `sql` templates) for the
send-pipeline hot paths and `pg-copy-streams` for CSV import. Versions today: `drizzle-orm` 0.45.4
(1.0 in beta), `drizzle-kit` 0.31; Prisma 7 stable (`@prisma/adapter-pg` 7.10; 8.0 in RC).

| Criterion | Drizzle | Prisma | Edge |
|---|---|---|---|
| **1M-row CSV import** in one transaction with an advisory lock (atomic re-upload, FE-1 2.5) | Open a `pg` client, `BEGIN`, `pg_advisory_xact_lock`, `COPY ... FROM STDIN` via `pg-copy-streams`, then wrap **the same client** with `drizzle(client)` for typed queries, `COMMIT`. One connection, one transaction. | Interactive transactions don't expose their connection, so COPY can't run inside them. Workaround: COPY into a staging table on a separate connection, then swap inside a Prisma transaction. That's more moving parts and cleanup on failure. | **Drizzle (decisive)** |
| Suppression anti-join / `INSERT ... SELECT` materialise (arch 6.1) | `sql` template with typed table and column references; result types declared next to the query. | `$queryRaw`/`$executeRaw`, or TypedSQL (`.sql` files with generated types). Workable. | Drizzle, slightly |
| Migrations | `drizzle-kit generate` from the TS schema plus hand-written custom SQL migrations. Partitioned tables (arch 5.2) must be hand-written either way. Less mature drift detection. | Prisma Migrate is more mature: shadow DB, drift detection. Partitions are also hand-edited (`--create-only`). | Prisma |
| Type safety | Types come from the TS schema; no codegen step. | Strong, but needs `prisma generate` in dev, CI and the Docker build, with pnpm-monorepo output paths. | Drizzle (simpler build) |
| BullMQ workers / RDS Proxy IAM auth | `pg.Pool` with `password: async () => signer.getAuthToken()`; a pool per process sized to worker concurrency. | v7 driver adapter takes a `pg.Pool` too. | Tie |
| Testcontainers | `migrate(db, { migrationsFolder })` in-process, fast per test file. | Shell out to `prisma migrate deploy` per container. Slower, extra process. | Drizzle |
| Importing legacy Postgres data (SA-5) | Done in SQL (dump/`COPY`/`INSERT ... SELECT`) either way. `drizzle-kit pull` can type the legacy schema for migration scripts. | `prisma db pull` does the same. | Tie |
| Precedent | Legacy SST code already uses Drizzle (`legacy/sst/packages/core/src/models/`). | useSend uses Prisma 6 (`apps/web/prisma/schema.prisma`) with ~10 raw-SQL call sites (status ordering, dashboards). It sends campaigns by cursor-paginated batches, not bulk COPY, so its pattern doesn't test our 1M-row path. | Drizzle |

Risks with Drizzle: still pre-1.0, so pin it and expect a migration when 1.0 lands, and the
migration tooling is less polished, so add a CI check that the schema and migrations agree
(`drizzle-kit check`). If the human prefers Prisma for familiarity, it's workable with the
staging-table import. Budget about +2 engineer-days for that path.

---

## useSend study (reference only; AGPL-3.0, no code copied, D-021)

Read: `reference/usesend/apps/web/src/server/service/email-queue-service.ts`, `ses-hook-parser.ts`,
`campaign-service.ts`, `queue/queue-constants.ts`, `aws/ses.ts`, `app/api/unsubscribe-oneclick/route.ts`,
`docker/dev/compose.yml`, `packages/email-editor/**`.

| Area | What useSend does | Take / avoid |
|---|---|---|
| Send queue | Plain BullMQ (not Pro). One job per email (`jobId = emailId`). Separate transactional and marketing queues per region, splitting the SES quota by a percentage. `removeOnComplete: true`, failed jobs kept 30 days. | **Take:** split quota by traffic type (matches SA's 80/20), `removeOnComplete` (see A2). **Avoid:** "rate" enforced by worker `concurrency = quota`, which caps in-flight calls, not calls per second. One job per email doesn't fit 1M-row campaigns. |
| SES call | Builds raw MIME with nodemailer's composer and sends `SendEmail` with `Content.Raw`. SES client has default retries (no `maxAttempts` set). | **Avoid** raw MIME: Simple content now has `Headers` and `Attachments` (section B). **Avoid** default SDK retries (A4). |
| Event correlation | Looks up by `mail.messageId`, falls back to a custom `X-Usesend-Email-ID` header to resolve the race where the event beats the DB write. | **Take** the fallback header idea alongside EmailTags. |
| Status precedence | One SQL `UPDATE ... SET latestStatus = CASE WHEN new > current ...` using an ordered Postgres enum. | **Take** the forward-only rule (A8). An ordered enum is a neat way to express it. |
| Suppression | Hard bounce and complaint add only the affected recipients (`bouncedRecipients`/`complainedRecipients`) to a team-wide suppression list. | Same as our D-006 fix. Confirms the legacy bug is worth fixing. |
| Unsubscribe | Link `?id=<contactId>-<campaignId>&hash=sha256(id + secret)`, compared with `!==`. One-click endpoint is POST-only. A campaign can't be sent without an unsubscribe placeholder. | **Take** POST-only one-click and "must include unsubscribe" validation. **Avoid:** hash-with-secret instead of HMAC, non-constant-time compare, and a lookup-based id (would break after our redaction). Our AES-GCM token is better. |
| Dev stack | `docker/dev/compose.yml`: Postgres 16, Redis 7 with `--maxmemory-policy noeviction`, a local SES+SNS emulator image that posts events to the app, MinIO for S3. | **Take** the service list and the `noeviction` flag (FE-5 compose list). Build our own SES stand-in in `testkit` instead of depending on their image. |
| Editor | TipTap 2, stores TipTap JSON, renders email HTML server-side with `jsx-email` (`packages/email-editor/src/renderer.tsx`). Variable node with fallback value. | Pattern noted in the editor notes. Package metadata says ISC but the repo is AGPL-3.0; treat it as AGPL and don't use it. |

---

## FE-3: Buildability review of UX wireframes + components.md

Date: 2026-10-15. Reviewed: `ux/wireframes/01-create-and-send.html`, `02-choose-recipients.html`,
`03-track-delivery.html`, `ux/components.md`, `ux/journeys.md` §2-§5. Email only (SMS frames are out).

### 1. SGDS mapping (components.md §1)

Adopt **SGDS v3 web components, `@govtechsg/sgds-web-component` 3.30.0** (MIT, released 2026-10-14;
Lit-based, ships React wrappers under `@govtechsg/sgds-web-component/react`). The React-specific
package `@govtechsg/sgds-react` (2.7.7) was last released in May 2025, so don't use it.
Checked against the package's `custom-elements.json`.

| components.md entry | SGDS v3 element | Verdict |
|---|---|---|
| Masthead | `sgds-masthead` | exists |
| Top navigation | `sgds-mainnav` (+ `-item`, `-dropdown`, `-profile`) | exists |
| Footer | `sgds-footer` | exists |
| Button | `sgds-button`, `sgds-icon-button` | exists. 44 px target is a theme/CSS check. |
| Text input, textarea | `sgds-input`, `sgds-textarea` | exists. Verify `aria-describedby` wiring for hint plus error. |
| Select | `sgds-select`, `sgds-combo-box` | exists |
| Checkbox, radio | `sgds-checkbox(-group)`, `sgds-radio(-group)` | exists |
| Toggle | `sgds-switch` | exists |
| Alert | `sgds-alert` | exists |
| Modal dialog | `sgds-modal` | exists, **with a gap**: role is fixed to `dialog` (no `alertdialog`). The `sgds-close` event (close button, overlay, Esc) is cancelable, so P-5 "backdrop does nothing" and "no Esc while in flight" are buildable with `preventDefault()`. Accept `role="dialog"` + `aria-describedby` for confirmations, or wrap. |
| Table | `sgds-table`, `sgds-data-table` | exists |
| Pagination | `sgds-pagination` | exists |
| Tabs | `sgds-tab-group`, `sgds-tab`, `sgds-tab-panel` | exists. Verify arrow-key nav. |
| Badge | `sgds-badge` | exists |
| Progress bar | `sgds-progress-bar` (`value`, `ariaLabel`) | exists |
| Skeleton | `sgds-skeleton` | exists |
| Date and time input | `sgds-datepicker` (date only) | **partial**: no time picker. Use native `<input type="time">` styled with SGDS tokens, labelled SGT. |
| File upload | `sgds-file-upload` | exists. Verify it renders a real button (WCAG 2.5.7). |
| Side navigation | `sgds-sidenav` | exists |
| Toast | `sgds-toast` | exists |
| Also useful | `sgds-description-list` (confirm summary), `sgds-system-banner` (F-91 banners), `sgds-stepper` (`orientation`, `clickable`, `linear`) | `sgds-stepper` can't show the per-step badges CampaignStepper needs, so build CampaignStepper ourselves. |

All a11y notes in components.md need a component-level check in the first sprint (axe + manual
keyboard test per SGDS element we use). I have only checked that the elements and attributes exist.

### 2. Specific questions

| # | Question | Answer |
|---|---|---|
| 1 | SGDS | See table above. |
| 2 | Auto-save every field, free navigation, vs template save model | **Buildable with changes.** Legacy re-validates the whole template on save and may invalidate the campaign or delete uploaded recipients when keys change (`legacy/backend/src/email/services/email-template.service.ts:96-163`). With auto-save that would fire on every keystroke pause. Split it: (a) `PATCH /campaigns/:id/draft` saves raw fields with no recipient side effects, using `If-Match` on a version number so two tabs can't overwrite each other (409 + "reload"); (b) the template parse/sanitise and field check runs as a separate read-only `GET .../checks` used by the field check and Review. **Never delete recipients on save** (legacy did). Sanitise is still applied on save, so stored HTML stays parity-safe (F-23). |
| 3 | Field picker from recipient columns, unknown-field check on both steps | **Buildable.** Columns come from `import_rows` header metadata or the list's column set (store `columns text[]` on `imports` and `mailing_lists`). The check is `parseTemplate().variables` (legacy, lowercased) minus columns; one shared function in `templating`, run by the server and reused in the browser for instant feedback. |
| 4 | Server-computed review counts, dedupe toggle, invalid rows download | **Buildable with changes.** Counts come from the import job (`import_rows.problem`). Unsubscribed and blacklisted must be **recomputed at view time** (cheap anti-join), not frozen at upload, so they match what materialise will do. The "Keep duplicates" toggle conflicts with the current unique constraint (FE-2 C1); resolve it first. The invalid-rows CSV is generated from `import_rows` (streamed). |
| 5 | Preview recipient N with Previous/Next/Find | **Buildable.** `GET .../preview?row=N` or `?find=<email>` renders server-side with the real templating + theme, returned as HTML in a sandboxed `iframe srcdoc` (no scripts). Find is an indexed lookup on `(import_id, recipient_normalised)`. For list campaigns, order by `recipient_normalised`. |
| 6 | Stale test send | **Buildable.** Store `content_hash` (subject + body + from + reply-to + fallbacks) on the campaign and on each test send. Stale = hashes differ. Server-enforced at send (409), not just UI. |
| 7 | One "will receive" count everywhere | **Buildable with a caveat.** Review and confirm call the same server function `eligibleCount(campaign)`, the same SQL as materialise (FE-2 C6). For a scheduled list campaign the number can drop by send time (unsubscribes), which the wireframe already says. Campaign page after start shows `deliveries` totals, identical by construction. |
| 8 | Starting state, polling, stale-but-kept numbers | **Buildable.** "Starting" = campaign `sending` with run `materialising`, or no `sent` count yet. TanStack Query `refetchInterval` (5 s) with `placeholderData: keepPreviousData` gives stale-but-kept. Show `updated_at` from the server, not the client clock. |
| 9 | Stop / resume | **Buildable with changes.** BullMQ Pro `pauseGroup(runId)` stops new chunks. Active chunks check `campaign_runs.status` before each SES call, so messages already handed to SES finish, as the copy says. "Stopping…" ends when no row of the run is `sending`. Resume needs the FE-2 A2 fix (`removeOnComplete` + immediate reconcile), or the stopped chunk's rows are stranded. The "2,672 won't be sent" figure must come from `deliveries` at confirm time. |
| 10 | Report states with expiry | **Buildable.** Expiry = `run.finished_at + 30 days` (redaction job, arch 5.2), computed server-side and shown in SGT. "Preparing" = an export job (BullMQ `jobs`) writing CSV to S3; download via a short-lived presigned URL. |

### 3. Per-wireframe verdicts

| Wireframe | Verdict | Reasons / required changes |
|---|---|---|
| **01 Create and send** | **buildable with changes** | (1) Auto-save via a draft PATCH with version check; no recipient deletion on save (Q2). (2) **Fallback values (`{{name\|there}}`)**: the legacy parser rejects `\|` (`legacy/shared/src/templating/template-client.ts:91-97`: only `\w` allowed), so this is new syntax that legacy templates never contain. It's backward-compatible, but needs a templating change outside the byte-parity port. **Recommend P1 (post-parity), not P0**: build it as a separate pre-pass that resolves `{{key\|fallback}}` before the legacy client runs, so the parity fixtures stay untouched. (3) Stale test enforced server-side. (4) Confirm dialog: SGDS modal is `role="dialog"`, not `alertdialog`; `preventDefault` on `sgds-close` while starting. (5) Schedule: SGDS datepicker plus native time input; store UTC, render SGT. (6) Error "from address no longer verified" needs a `from_addresses` check at send. Already in the model. |
| **02 Choose recipients** | **buildable with changes** | (1) Keep-duplicates toggle blocked on FE-2 C1. (2) Unsubscribed and bounced tiles recomputed at view time. (3) `.xlsx` detection: check the first bytes (`PK\x03\x04` = zip/xlsx) before upload in the browser and again on the server; the message copy is fine. (4) Row-count error (1.2M rows) is only known after parsing: the server aborts at row 1,000,001 (D-022 cap) and reports the total "more than 1,000,000" (exact count not known without a full scan). Change copy to "more than 1,000,000 rows". (5) "Row 2 has 5 columns" maps to papaparse `FieldMismatch` (legacy `parse-csv.service.ts:75-81`). Report up to N row errors, not only the first. (6) "Checking 12,400 rows… 7,100 done": the total is unknown while streaming unless the browser sends a row estimate. Show "7,100 rows checked" until done, or estimate from file size. (7) Upload cancel = abort the S3 PUT; nothing to clean up server-side because the import job only starts after upload completes. |
| **03 Track delivery** | **buildable with changes** | (1) Stop/resume needs FE-2 A2. (2) "About 3 minutes left" = remaining / observed rate over the last 30 s; hide it when the rate is 0 (paused, throttled). (3) Halted: "Resume sending" skips bounced via the blacklist anti-join at re-materialise. Fine. "Remove bounced addresses from list" is a list member delete, audited. (4) Retry copy "Nobody who already received it gets a second copy": true only for `failed` rows. `unconfirmed` rows are excluded by default (arch 7.1), so the copy is accurate. Add a line if any `unconfirmed` exist. (5) Breakdown "Sent = handed to the provider, waiting for confirmation" = `accepted`. Map the statuses explicitly in contracts. (6) Report expiry and states fine (Q10). |

### 4. Confirmed buildable

- **01-create-and-send.html: confirmed buildable**, with the changes listed above (fallback values recommended P1).
- **02-choose-recipients.html: confirmed buildable**, with the changes listed above (keep-duplicates depends on FE-2 C1).
- **03-track-delivery.html: confirmed buildable**, with the changes listed above (stop/resume depends on FE-2 A2).

### FE-3 outcomes

Recorded 2026-10-15 from ux-designer's review log (`docs/rewrite/ux/components.md` §4). All 17 points applied or accepted.

| Point | Outcome |
|---|---|
| SGDS v3 web components 3.30.0, element names | Adopted (components.md §1) |
| Modal: `role="dialog"` + `aria-describedby`; backdrop/Esc blocked via cancelable `sgds-close` | Adopted |
| Date: `sgds-datepicker` + native time input (SGT); CampaignStepper custom | Adopted |
| Auto-save: draft PATCH with version check; never deletes recipients | Adopted in P-1; UX added a "changed in another tab" state with Reload (01 f2) |
| Fallback values | P1 pre-pass after the parity port (D-025); Variable node carries the attribute from day one |
| 02 copy: "more than 1,000,000 rows", "7,100 rows checked so far" | Applied |
| 02 row errors | First 20 rows shown + download of all |
| 03: unconfirmed row in breakdown, unconfirmed line in retry confirm, minutes-left hidden at rate 0, stop figure from server | Applied |
| Keep-duplicates (needs FE-2 C1), resume (needs FE-2 A2) | Kept in design; dependencies flagged to the lead |
| **Confirmed buildable** | 01, 02, 03: confirmed buildable (with the changes above) |

Editor survey (`ux/editor-survey.md`): my notes merged as §4. Joint recommendation §5: TipTap 3 storing HTML,
allowlist schema, after a 2-3 day spike; `@react-email/editor` second. UX added two spike exit criteria
(keyboard/screen-reader toolbar run; Word-paste retention). Accepted.

§6 legacy bodies that don't import cleanly: **I withdraw "edit as HTML" and agree with ux-designer**:
read-only preview + "Copy into a new message" listing what was dropped; any HTML mode only in the admin
console. It's safer (officers can't hand-write HTML that the sanitiser then strips) and less to build.

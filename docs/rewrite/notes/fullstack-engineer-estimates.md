# fullstack-engineer estimates and repo layout (FE-4, FE-5, FE-6)

Owner: fullstack-engineer. Text only; nothing is created under `apps/` or `packages/` (D-001).

---

## FE-5: Proposed workspace layout

Date: 2026-10-15. Inputs: `docs/rewrite/architecture.md` section 4, ADR 0002 (modular monolith, two
deployables), FE-2 review item 6.4.

**Package manager: pnpm workspaces** (CLAUDE.md, D-015..D-022). Email only via SES; BullMQ Pro on Redis.

### Principle: fewer workspaces than modules

ADR 0002 lists 7 domain modules and 2 libraries. Making each one a workspace package means 9
`package.json` files, 9 build configs and cross-package version bumps, for one engineer. Instead:
**the domain modules are folders inside one `core` package**, and an import-boundary lint rule keeps them
apart. A workspace package is only created where there is a real reason: a separate deployable, code
shared with the browser, or code that must stay byte-frozen.

```
postwoman/
├── package.json              # root scripts only: lint, typecheck, test, build (no runtime deps)
├── pnpm-workspace.yaml       # apps/*, packages/*
├── tsconfig.base.json        # strict; project references
├── eslint.config.js          # includes the module-boundary rule
├── .npmrc                    # @taskforcesh registry; token from ${NPM_TASKFORCESH_TOKEN}, never committed
├── docker-compose.yml        # full local stack (list below)
├── .github/workflows/ci.yml  # lint, typecheck, unit, integration (Testcontainers), e2e
├── apps/
│   ├── api/                  # Express 5 server: routes, Zod validation middleware, pino-http (redacted). Thin; calls core
│   ├── worker/               # sender loops, event ingest, background jobs. Thin; calls core
│   └── web/                  # React + Vite SPA (officer app + citizen pages: unsubscribe, protected unlock)
├── packages/
│   ├── core/                 # all domain modules and DB access (server-only)
│   │   └── src/
│   │       ├── identity/     # each module: index.ts (public interface), repo.ts, schema.ts, *.test.ts
│   │       ├── campaigns/
│   │       ├── recipients/   # owns eligible_recipients() (FE-2 6.1)
│   │       ├── delivery/
│   │       ├── transactional/
│   │       ├── providers/    # SES client (maxAttempts: 1), error classification (FE-2 A4, A5)
│   │       ├── admin/        # audit(), notices
│   │       └── db/           # Drizzle client, migrations, tx helper
│   ├── contracts/            # Zod schemas + types shared by api and web (request/response, enums)
│   ├── templating/           # vendored legacy template client + XSS options + theme, pinned deps (FE-2 1.2)
│   ├── crypto-protected/     # protected email v1/v2 encrypt/decrypt + known-answer fixtures (browser + Node)
│   └── testkit/              # Testcontainers (Postgres + Redis), fake SES v2 server + event emitter, factories
└── docs/                     # existing
```

Why each workspace exists:

| Workspace | Reason it is separate |
|---|---|
| `apps/api`, `apps/worker` | Separate deployables and Docker images (ADR 0002). |
| `apps/web` | Browser build, different toolchain (Vite). |
| `packages/core` | Server-only domain code. One package = one build, one test config. |
| `packages/contracts` | Imported by the browser and the server. Must not pull in server deps. |
| `packages/templating` | Used by web (preview), api (save-time sanitise) and worker (send). Pinned legacy deps (cheerio `1.0.0-rc.10`, xss `1.0.13`, mustache `4.2.0`) must not drift with the rest of the repo. |
| `packages/crypto-protected` | Runs in the browser (encrypt, unlock) and in tests. Byte-compatible v1 must be frozen and covered by known-answer tests (ADR 0004). |
| `packages/testkit` | Dev-only. Keeps test helpers out of production bundles. |

### Rules

1. **Module boundary lint rule** (e.g. `eslint-plugin-boundaries` or `import/no-restricted-paths`): code
   in `core/src/<module>/` may import another module only through `core/src/<other>/index.ts`. Raw
   table access across modules is not allowed, except the documented `eligible_recipients()` (FE-2 6.1).
   If a module later needs to be split out, it becomes `packages/<module>` without code changes.
2. **Write methods take `tx` first** (FE-2 6.2), so `admin.audit()` runs in the caller's transaction.
3. `apps/*` contain no business logic: route/handler wiring, config loading, process lifecycle.
4. One config schema (Zod) in `core`, read once at startup by each app (fixes the two legacy config
   schemas, `legacy/backend/src/core/config.ts` vs `legacy/worker/src/core/config.ts`).
5. TypeScript project references for incremental builds. Apps bundle with `tsup` (or `tsc`) to a
   single output for their Docker image.
6. Tests sit next to the code (`*.test.ts`). Integration tests that need Postgres are `*.int.test.ts`
   and use `testkit`. E2E (Playwright) lives in `apps/web/e2e/`.

### docker-compose services (D-018; file created only when code starts)

One command (`docker compose up`) runs the whole stack. Service list:

| Service | Image | Purpose |
|---|---|---|
| `postgres` | `postgres:17` + pg_partman: a 3-line local Dockerfile `FROM postgres:17` that `apt-get install`s `postgresql-17-partman` (the official image already has the PGDG apt repo) | App DB, same major version and partition manager as prod (infra.md §12). Migrations run by a one-shot `migrate` service before api/worker start |
| `redis` | `redis:7.2` with `--maxmemory-policy noeviction` | BullMQ Pro, sessions, OTPs, rate limits. Prod is ElastiCache for Redis OSS 7.1 until BullMQ Pro's Valkey support is confirmed (Q-017), then `valkey/valkey:8` here and in prod together. TLS and RBAC username/password are config-driven (off locally, on in prod) |
| `s3` | MinIO | Uploads, attachments, exports; buckets created by an init step |
| `ses` | our fake SES v2 server from `packages/testkit` | Accepts `SendEmail`, stores messages (web UI to view them), emits **only the event types prod subscribes to: Delivery, Bounce, Complaint, Reject, DeliveryDelay, Open**, written to the `sqs` queue in **SNS raw-delivery format** (SES event JSON as the SQS body). Test hooks force bounce/complaint/throttle per address |
| `sqs` | ElasticMQ (`softwaremill/elasticmq-native`) | `provider-events` queue + DLQ, as in prod |
| `migrate` | app image, `pnpm db:migrate` | One-shot |
| `api` | app image, `node apps/api` | Express 5 on :3000 |
| `worker` | app image, `node apps/worker --role=all` | Default runs both roles in one process. `--role=send` and `--role=jobs` match the two prod ECS services; a compose profile `split-workers` runs them separately |
| `web` | `pnpm --filter web dev` (Vite) | :5173, proxies `/api` to `api` |

Agreed with infra-expert 2026-10-15 (D-026): MinIO, ElasticMQ and our fake SES instead of LocalStack/Mailpit.
Note: with no SES `Send` event, `unconfirmed` rows reconcile only on Delivery/Bounce/Reject (seconds to
minutes later), which is acceptable for arch 7.1.

Notes:
- The app image build needs the BullMQ Pro token as a **BuildKit secret** (`--mount=type=secret`),
  not a copied `.npmrc` (FE-2 A7).
- useSend's dev compose (`reference/usesend/docker/dev/compose.yml`) uses the same shape (Postgres 16,
  Redis `noeviction`, MinIO, a local SES/SNS emulator). We write our own SES stand-in rather than
  depending on their image.
- SES fake vs LocalStack: LocalStack's SES v2 coverage and event publishing are *unverified*. Our own
  fake (small HTTP server implementing `SendEmail` + an event emitter) also serves the integration
  tests, so it pays for itself.

### What I'm deliberately not adding

- No `packages/ui` component library: there is only one web app. Add it if a second frontend appears.
- No separate `packages/db`: migrations live in `core/src/db` because only `core` touches the DB.
- No per-module packages (see principle above). Split a module out only when it gets its own
  deployable or owner.

---

## FE-4: Effort estimates (reconciled with backlog v1.0 in FE-6)

Date: 2026-10-15. Source: `docs/rewrite/backlog.md` v0.1 (E0-E12). Scale: S <= 2, M 3-5, L 6-10
engineer-days.

### Assumptions

1. **One** fullstack engineer, full-time, who knows the stack. Days are focused engineering days,
   including the story's tests (unit + integration with Testcontainers; Playwright where the story is a
   UI journey), lint and typecheck, per backlog conventions.
2. Stack locked (D-037): Express 5 + Zod validation middleware + pino-http, React + Vite + React Router, no OpenAPI, SGDS v3 web components, TipTap 3 (D-020), **Drizzle** (D-019),
   BullMQ Pro, SES v2. **If Prisma is chosen: +2 days on S-040.** If the editor changes: re-estimate S-031.
3. Design is ready: wireframes and components.md, plus the FE-2 and FE-3 fixes accepted.
4. Pulumi/AWS (S-006, S-113) is the human's. FE time assumes dev/staging environments exist when needed:
   S-052b needs staging SES at >= 500/s; S-036 needs the malware-scan hook.
5. **Not included:** code review by others, meetings, security assessment (pen test) fixes, production
   incident support, and the legacy-side work for cutover. **Add 20 % contingency** for planning.
6. Estimates move when the editor spike (S-031s) and ORM decision land (FE-6).

### Estimates

| ID | Story | Pri | Size | Days | Notes |
|---|---|---|---|---|---|
| S-001 | pnpm monorepo + CI | P0 | M | 4 | FE-5 layout; boundary lint rule; BullMQ Pro registry secret in CI; D-037: Express 5 app skeleton with Zod `validate()` middleware, central error handler (legacy-shaped `/v1` errors), pino-http with redaction, helmet, Redis rate-limit store (+1) |
| S-002 | docker-compose full stack | P0 | M | 4 | Includes building the fake SES v2 server + event emitter (reused by tests) |
| S-003 | Migrations + seed | P0 | S | 2 | |
| S-004 | Audit log | P0 | M | 3 | Insert-only role; `tx`-first convention |
| S-005 | Observability hooks | P1 | M | 3 | |
| S-010 | Email OTP login | P0 | M | 4 | Redis OTP, per-IP and per-email limits, whitelist |
| S-011 | Sessions + logout | P0 | M | 3 | `SameSite=Lax` (FE-2 D1); D-034: 30-min idle timeout + warning, synced across tabs, 12 h absolute (+1) |
| S-012 | one.gov.sg OIDC | P1 | M | 4 | PKCE + private_key_jwt; needs a one.gov.sg test tenant |
| S-013 | Owner-only access | P0 | M | 3 | `canAccess` + test that every route registers a policy |
| S-020 | Campaign list | P0 | M | 4 | |
| S-021 | Create campaign | P0 | S | 1 | |
| S-022 | Rename, delete, duplicate | P1 | S | 2 | |
| S-023 | Auto-save + free navigation | P0 | M | 5 | Draft PATCH with version check, read-only checks endpoint, stepper, blocker summary (FE-3 Q2) |
| S-030 | Email message fields | P0 | M | 3 | |
| **S-031** | **Rich-text editor** | P0 | **> L** | **15** | **Split** (below) |
| S-031s | Editor spike: legacy HTML import corpus + allowlist test | P0 | M | 3 | *New.* Gate for the editor choice |
| S-031a | Editor core: toolbar (SGDS), marks, lists, links with variables, images by URL, Variable node, a11y (Tab leaves editor) | P0 | L | 7 | |
| S-031b | Tables, Word paste (legacy fixtures), legacy-HTML load without loss | P0 | M | 5 | Most uncertain story; may grow after S-031s |
| S-032 | Templating parity | P0 | M | 4 | Vendor legacy module with pinned deps; golden fixtures; shared field check |
| S-033 | Server-side image hosts | P0 | S | 1 | |
| S-034 | Theme + branding | P0 | M | 3 | Port `legacy/shared/src/theme` + byte-compare |
| S-035 | BCC me at send time | P1 | S | 1 | |
| S-036 | File attachment links | P1 | M | 5 | Upload, scan-status hook, download host, 410 on infected |
| S-037 | Protected email v2 (message A/B, crypto package v1 KAT + v2) | P1 | M | 5 | PBKDF2 600k in a Web Worker pool (D-023) |
| S-040 | CSV upload + async processing | P0 | L | 7 | Presigned PUT with size cap, streaming parse with legacy header rules, COPY, advisory lock, row cap, error copy per wireframe 02 |
| S-041 | Recipient review | P0 | M | 5 | Counts, invalid-rows CSV, dedupe toggle (blocked on FE-2 C1), view-time recompute of suppressed |
| S-042 | Mailing lists | P0 | L | 8 | CRUD, add/replace import with diff, member removal, unsubscribed tab, export; D-034: paste input, detail page with recent campaigns/used-by, delete block (+2) |
| S-043 | List or one-off target | P0 | M | 3 | |
| S-044 | Protected-email recipients | P1 | M | 5 | Browser encryption pipeline + multipart upload, progress/ETA |
| S-050 | Test send | P0 | M | 3 | Content-hash staleness, server-enforced |
| S-051 | Send confirmation + **recipient preview N / Find** | P0 | M | 5 | Preview (J5, wireframe 01 f5) is **missing from the backlog**; added here (+2) |
| **S-052** | **Send pipeline on BullMQ Pro** | P0 | **> L** | **12** | **Split** (below) |
| S-052a | Materialise, chunk jobs, groups, global limiter, claim, SES send, forward-only result write | P0 | L | 7 | |
| S-052b | Throttle handling, error classes, sweeper -> `unconfirmed`, reconciler, staging 500k load test | P0 | M | 5 | Needs staging SES quota (S-006) |
| S-053 | Suppression at send start | P0 | M | 3 | `eligible_recipients()` (FE-2 C6) |
| S-054 | Schedule / reschedule / cancel | P0 | M | 3 | |
| S-055 | Stop + resume | P0 | M | 4 | Needs FE-2 A2 fix |
| S-056 | Retry errored | P1 | M | 3 | |
| S-057 | Auto-halt | P0 | M | 3 | D-034: bounced download + audited remove-from-list action (+1) |
| S-058 | Completion email | P1 | S | 2 | |
| S-060 | SES events via SNS -> SQS | P0 | M | 5 | |
| S-061 | Live progress | P0 | M | 4 | |
| S-062 | Delivery report export + 30-day deletion + digest | P0 | L | 6 | Includes the nightly redaction job for `deliveries`/`import_rows` (not a separate story today) |
| S-063 | Global blacklist | P0 | S | 2 | |
| S-070 | Unsubscribe v2 + one-click | P0 | M | 5 | AES-GCM token, POST-only one-click, reason, resubscribe |
| S-071 | Legacy unsubscribe links | P0 | S | 2 | |
| S-072 | Protected unlock v1 + v2 | P0 | M | 4 | Includes D-023 lockout (5 tries / 15 min) and per-IP limits |
| S-073 | Legacy attachment links | P0 | S | 2 | |
| S-080 | API keys | P0 | M | 4 | v1 + v2 schemes |
| S-081 | API key reminders | P1 | S | 2 | |
| S-082 | Transactional email API | P0 | L | 8 | Contract tests from legacy, attachments, cc/bcc, rate limit, idempotency key, list/get, legacy error bodies |
| S-083 | Campaign API via API key | P1 | M | 4 | D-037: no OpenAPI to publish (-1) |
| S-090 | Custom from addresses | P0 | M | 5 | D-034: used-by column, periodic SES identity check blocks Review when unverified (+1) |
| S-091 | Admin: whitelist + agencies | P1 | M | 4 | |
| S-092 | Admin: site banner | P1 | S | 2 | |
| S-038 | Fallback values pre-pass (D-025) | P1 | M | 3 | Added in backlog v1.0 |
| S-093 | Admin: suppression policy | P2 | S | 2 | Moved to P2 per pushback (backlog v1.0); not counted |
| S-100 | Landing page | P1 | S | 1 | |
| S-101 | Navigation + error page | P0 | S | 2 | |
| S-102 | Accessibility pass (axe in CI + manual keyboard/screen-reader audit of the 3 journeys) | P0 | M | 3 | *New.* No story covers it today |
| **S-110** | **Import legacy data** | P0 | **L+** | **10** | **Split** (below) |
| S-110a | Officers, agencies, domains, campaigns + templates, API key hashes, blacklist, unsubscribes -> suppressions; legacy ids kept (FE-2 F1) | P0 | M | 5 | |
| S-110b | Delivery history (30 days), protected payloads, attachment objects, reconciliation report, staging dry run | P0 | M | 5 | |
| S-111 | Cutover runbook + rollback (FE part) | P0 | M | 3 | Human owns DNS/infra steps |
| S-114 | Pilot support (FE part: triage, fixes, mid-pilot release) | P0 | M | 5 | Accepted by PM after FE-6 |

### Totals (split stories counted, parents not)

| Bucket | Days | With 20 % contingency |
|---|---|---|
| **P0** | **185** | ~222 |
| **P1** | **46** | ~55 |
| **MVP (P0 + P1)** | **231** | **~277** (about 55 engineer-weeks for one engineer) |

Matches backlog v1.0 (D-031) plus S-114 (M 5), accepted after FE-6, plus D-034 AC deltas (+5 P0).

### Stories over L (proposed splits)

S-031 -> S-031s/a/b; S-052 -> S-052a/b; S-110 -> S-110a/b (above).

### Missing stories / AC

| Where | Issue | Proposal |
|---|---|---|
| J5, wireframe 01 f5 | Recipient preview N with Previous/Next/Find has no story | Added to S-051 (+2 days) |
| arch 5.2 | Nightly redaction of `deliveries`/`import_rows` after 30 days isn't a story; S-062 only mentions report deletion | Folded into S-062 |
| — | No accessibility verification story | New S-102 (P0, 3 days) |
| — | No editor spike before committing to S-031 | New S-031s (P0, 3 days) |
| ux journeys J2 | Field fallback values `{{name\|there}}` | New S-038 P1, M 3: pre-pass before the parity templating (FE-3) |
| S-031 | "loads legacy saved HTML without loss" is untestable as worded | "The S-031s corpus (legacy Word fixtures + >= 20 stored bodies) round-trips with only the diffs listed and accepted in the spike report" |
| S-052 | "completes on staging at the target rate" | "500k recipients at 400/s: finishes <= 25 min, zero SES throttling failures left in `failed`, zero duplicate sends (checked against the fake/real SES message log), Redis memory < X" |
| S-055 | "within seconds" | "No new SES call for the run later than 5 s after Stop is confirmed (p95)" |
| S-060 | "idempotently and in order" | "Replayed events are no-ops; out-of-order events never move a delivery backwards (precedence table in arch 6.4)" |
| S-041 | Dedupe opt-out depends on the data-model fix | Blocked on FE-2 C1 (SA) |
| S-053 | "policy is data, audit logged" | If S-093 goes to P2: "policy is a typed constant with tests" |
| S-070, S-072, S-073 | Per-IP rate limits on public citizen routes not in AC | Add: per-IP limit returns 429 with a friendly page |
| S-082 | "same contract" | Name the source of contract fixtures: legacy route tests (`legacy/backend/src/email/routes/tests/email-transactional.routes.test.ts`) and the Bruno collection (`legacy/bruno/postman-email`) |
| S-058 | D-022 changes legacy's rule (email only for scheduled/halted) to every finish | Fine; cite the change in AC so parity tests don't flag it |

### Backlog items implied by FE-2 / FE-3 findings (for PM to add)

Most are AC additions to existing stories, not new stories; days are already inside the estimates above.

| # | Item | Add to | Source |
|---|---|---|---|
| B1 | Editor spike: legacy HTML import corpus + allowlist property test, before S-031 (D-020) | new S-031s | editor notes §4 |
| B2 | Session cookie `SameSite=Lax` (or a Lax login-transaction cookie) so one.gov.sg callback works; CSRF custom-header check | S-011, S-012 AC | FE-2 D1 |
| B3 | SES send client `maxAttempts: 1`; error-class table (not sent / ambiguous / throttled) with unit tests | S-052a AC | FE-2 A4, A5 |
| B4 | BullMQ job ids without `:` (`send-<run>-<chunk>`); `removeOnComplete` on send jobs; reconcile immediately on resume | S-052a, S-055 AC | FE-2 A1, A2 |
| B5 | On SES throttle, put un-attempted rows back to `queued` before `RateLimitError` | S-052b AC | FE-2 A3 |
| B6 | Forward-only result write and event application (`status IN ('sending','unconfirmed') AND attempt = n`) | S-052a, S-060 AC | FE-2 A8 |
| B7 | Spike test: queue global limiter also limits grouped jobs (BullMQ Pro trial licence) | S-052a AC | FE-2 A6 |
| B8 | BullMQ Pro token as BuildKit secret, never in an image layer | S-001 AC | FE-2 A7 |
| B9 | Keep-duplicates: uniqueness on `(run_id, import_row_no)` instead of `(run_id, recipient)` | S-041 AC (SA data model) | FE-2 C1 |
| B10 | Retry/resume reuse the delivery row (one row per recipient) | S-055, S-056 AC | FE-2 C2 |
| B11 | Statistics: batched ingest or deltas table; load-tested | S-060, S-052b AC | FE-2 C3 |
| B12 | `eligible_recipients()` owned by recipients module, used by review count, confirm count and materialise (one number everywhere) | S-053, S-041, S-051 AC | FE-2 C6, FE-3 Q7 |
| B13 | `/v1/*` error bodies match legacy `celebrate` shape (or documented change) | S-082 AC | FE-2 D3 |
| B14 | One-click unsubscribe acts on POST only; GET shows page | S-070 AC | FE-2 D2 |
| B15 | Templating vendored with legacy-pinned cheerio `1.0.0-rc.10`, xss `1.0.13`, mustache `4.2.0` | S-032 AC | FE-2 E2 |
| B16 | Legacy campaign ids preserved in migration (v1 unsubscribe HMAC) | S-110a AC | FE-2 F1 |
| B17 | `kdf_params` per protected message; Web Worker pool with progress/ETA; D-023 guidance copy | S-037, S-044 AC | FE-2 F4, D-023 |
| B18 | Draft save never deletes recipients; version check (409) on concurrent edits | S-023 AC | FE-3 Q2 |
| B19 | Test-send staleness by content hash, enforced server-side | S-050 AC | FE-3 Q6 |
| B20 | Recipient preview N / Find | S-051 (added) | FE-3 Q5 |
| B21 | Upload copy: "more than 1,000,000 rows"; report up to N row errors; xlsx detection by magic bytes | S-040 AC | FE-3 wireframe 02 |
| B22 | SGDS v3 web components (`@govtechsg/sgds-web-component`); native time input for schedule; modal `sgds-close` cancel while in flight | S-001 / S-054 / S-051 AC | FE-3 §1 |
| B23 | Accessibility pass | new S-102 | FE-3 |
| B24 | Fallback values pre-pass (D-025, P1) | new S-038 | FE-3 |
| B25 | Fake SES emitting prod event set in SNS raw format; worker `--role` split | S-002 AC | infra-expert, D-026 |

### Priority pushback

- **S-093 -> P2**: a two-row policy that never changes doesn't need an admin UI for MVP.
- **S-062 digest (F-95)** could be P1 inside a P0 story. Split the digest out if time is tight.
- **S-083 campaign API (P1)**: keep P1 until Q-002 usage numbers show who uses it. If nobody does, P2.
- **S-012 one.gov.sg (P1)**: if most officers already log in with one.gov.sg (Q-002), it should be P0.

---

## FE-6: Reconciliation with backlog v1.0

Date: 2026-10-15. Checked every story ID, priority and estimate in `docs/rewrite/backlog.md` v1.0 against
the FE-4 table above (scripted comparison).

- All FE stories match on priority and days. Totals match: **P0 174, P1 47, MVP 221 (~265 with 20 %
  contingency)**.
- Fixed on my side: S-093 moved to P2, S-038 added, totals updated.
- Raised with PM: **S-114 pilot (P0, PM + FE)** has no FE estimate. Proposed: **M 5 days** of FE time for
  pilot support (triage, fixes, a mid-pilot release). It would make the MVP **226 (~271)**. **Accepted by PM; tables above updated.**

### D-034 AC deltas (2026-10-15)

S-011 +1, S-042 +2, S-057 +1, S-090 +1. No change: S-010, S-022, S-040, S-041, S-050, S-080.
New totals: P0 184, P1 47, MVP 231 (~277).

### D-037 deltas (2026-10-16): Express 5, no OpenAPI

S-001 +1 (P0): Express needs explicit wiring that Fastify had built in (validation, error formatting, logging).
S-083 -1 (P1): no OpenAPI publication. Net MVP unchanged: P0 185, P1 46, MVP 231 (~277).
No other story changes. Contract tests (S-082) were always from legacy fixtures, not from OpenAPI.

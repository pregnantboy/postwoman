# Sprint 1 review checklists (SA-7)

Owner: system-architect. Date: 2026-10-16. Used for SA-8 (S-001) and SA-9 (S-003).
Sources: `architecture.md` §3, §4.1, §4.2, §5, §5.1, §5.2 (v3.1 + SA-11 edits of 2026-10-16), ADR 0001-0004,
FE-5 layout and rules (`notes/fullstack-engineer-estimates.md`), `infra.md` §4.3, §9, decisions D-019, D-033, D-037.

How the review works: I review only `git diff <range>`. Each item gets **pass**, **fail** (with
`file:line` and the fix wanted) or **n/a this range** (the code that would be judged isn't in the
range yet; it is carried to the next range, not failed). Items are phrased as observable outcomes:
how you get there is your call unless the item names a mechanism.

---

## Checklist A: S-001 monorepo + Express 5 skeleton (FE-7)

### A.1 Layout and config

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| A1 | Workspaces exactly as FE-5: `apps/{api,worker,web}`, `packages/{core,contracts,templating,crypto-protected,testkit}`; domain modules are **folders** in `packages/core/src/` (`identity`, `campaigns`, `recipients`, `delivery`, `transactional`, `providers`, `admin`, `db`), each with an `index.ts` public interface | FE-5; ADR 0002 | | |
| A2 | `tsconfig.base.json` has `strict: true` (and `noUncheckedIndexedAccess` is welcome, not required); every workspace extends it | S-001 AC | | |
| A3 | `.npmrc` reads the BullMQ Pro token from `${NPM_TASKFORCESH_TOKEN}`; no token value anywhere in the diff | FE-5; ADR 0001 consequences | | |
| A4 | **One** Zod config schema, in `packages/core`, parsed once at startup by each app; apps don't read `process.env` elsewhere. Invalid config fails fast at boot with the failing key named (value not printed) | FE-5 rule 4; legacy has two schemas: `legacy/backend/src/core/config.ts` vs `legacy/worker/src/core/config.ts` | | |
| A5 | Config includes `recipient_allowlist` (or a placeholder for it) so S-050/S-052 don't add a second config path. Not blocking if absent in S-001 | arch §8.2 | | |
| A6 | `apps/*` are thin: wiring, config load, process lifecycle. No SQL, no business rules in `apps/api` or `apps/worker` | FE-5 rule 3; ADR 0002 | | |
| A7 | `apps/worker` accepts `--role=all\|send\|jobs` (may be a stub that logs the role) | arch §4.3; FE-5 compose | | |

### A.2 `route()` helper and enforcement

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| A8 | Every route is declared through one helper with fields `method`, `path`, `auth` (`'session' \| 'apiKey' \| 'public'`), `access` (a `canAccess`-style policy), `body`, `query`, `params` (Zod schemas), `handler`. `auth` and `access` are required in the type | arch §4.2 | | |
| A9 | Routes with no input still declare schemas explicitly (e.g. an empty strict object), so "no schema" is never the default. Unknown keys: `body` schemas are `.strict()` or strip; say which in the helper doc comment | arch §4.2 | | |
| A10 | Validation runs before the handler; the handler receives parsed (typed) values, not raw `req.body` | arch §4.2 | | |
| A11 | **Enforcement test**: a test walks the registered app and fails if any route lacks schemas or an access policy. It must catch a route registered **around** the helper (raw `app.get()` / `router.post()`), not only a helper call with a missing field. A type-level required field is not this test. Evidence wanted: a test case that registers a raw route and asserts the check fails | arch §4.2, §8.1; D-037 trade-off | | |
| A12 | Health endpoint goes through `route()` with `auth: 'public'` and an explicit named allow-all policy (e.g. `access: publicAccess`). I'll accept a documented exemption list instead only if it's a single constant the enforcement test reads | S-001 AC | | |
| A13 | No async wrapper (`express-async-handler` etc.): Express 5 forwards rejected promises. A test throws in an async handler and gets the central error response, not a hang | arch §4.2 | | |

### A.3 Error handling

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| A14 | One central error middleware, registered last. Domain code throws typed errors (status + code + message); the middleware maps them | arch §4.2; legacy `legacy/backend/src/core/errors/rest-api.errors.ts` | | |
| A15 | `/v1` validation failure: **400 `{ code: 'api_validation', message: string }`**, exactly two keys | `legacy/backend/src/core/loaders/express.loader.ts:70-82`, `:105-119`; `legacy/backend/src/email/routes/tests/email-transactional.routes.test.ts:401-405` | | |
| A16 | `/v1` malformed JSON body: **400 `{ code: 'malformed', message: 'Malformed request body' }`** | `express.loader.ts:84-103`; `rest-api.errors.ts` (`ApiMalformError`) | | |
| A17 | Unexpected error: **500 `{ code: 'internal_server', message }`**; no stack, SQL or internal message in the body; full error logged | `express.loader.ts:262-283` | | |
| A18 | Officer `/api` uses the same `{ code, message }` envelope; validation errors on `/api` may add `fields: [{ path, message }]` for forms. `/v1` never gets `fields` | arch §4.2 (SA-11 edit 2026-10-16) | | |
| A19 | Scope note: S-001 checks the **shape and `code`** only. Per-field legacy message text (e.g. "body is a required string whose size must be...") is S-082's contract tests. Don't build a Joi-message emulator now | FE-2 D3; backlog S-082 | n/a | |

### A.4 Logging (pino-http)

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| A20 | Test: a request with `Authorization: Bearer x` and `Cookie: s=y` produces a log line containing neither value; same for a response `Set-Cookie` | arch §4.2, §8.2 | | |
| A21 | Request and response bodies are never logged (no serializer adds `req.body`/`res.body`). Test with a body containing a marker string | arch §4.2 | | |
| A22 | Citizen routes (`/unsubscribe/*`, `/p/*`, `/v1/attachments/*`): the logged URL has **no query string**. Test: `GET /unsubscribe/v1?c=1&r=x@example.com` logs no `r=` and no `x@example.com`. (This needs a serializer on `url`, not a redact path.) If citizen routes don't exist yet, the test may hit a stub route under one of those prefixes | arch §8.2; D-027; legacy v1 links carry `r=<email>` | | |
| A23 | A request id is generated per request and appears in logs and the 500 body (legacy put a trace id in the 500 message, `express.loader.ts:268-272`) | legacy parity | | |

### A.5 Module boundaries and data access

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| A24 | Lint rule: code in `core/src/<module>/` imports another module only via `core/src/<other>/index.ts`; `apps/*` import `core` only via its package entry. Evidence wanted: a fixture or test with a deliberate deep import (`../delivery/repo`) that **fails** lint | FE-5 rule 1; ADR 0002 | | |
| A25 | The only documented exception is `recipients.eligible_recipients()` used by `delivery`; it is exported from `recipients/index.ts`, not reached by path | FE-5 rule 1; FE-2 C6; arch §6.1 | n/a until S-053 | |
| A26 | `core/src/db` exports the Drizzle client and a `withTx(fn)` helper; pool size from config (default about 10) | arch §5.2; infra.md §4.3 | | |
| A27 | Every module **write** method takes `tx` as its first parameter (read methods may take a db handle or tx) | arch §4.1; FE-5 rule 2; FE-2 C7 | n/a until a write method exists | |
| A28 | No session `SET statement_timeout`/`SET ...` in app code; timeouts belong to `ALTER ROLE` (infra.md) | arch §5.2; IE-4 #1 | | |

### A.6 CI and scripts

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| A29 | Root scripts `lint`, `typecheck`, `test` (unit), `test:int` (Testcontainers), `build`; CI runs all of them. Output of a clean-clone `pnpm i && pnpm build && pnpm test` pasted to PM | S-001 AC; D-038 | | |
| A30 | Node 24 pinned (`engines` and/or `.nvmrc`), pnpm version pinned (`packageManager`) | D-037 | | |

Not reviewed in S-001 (later stories): CSRF header check and session cookie (S-011), Redis rate-limit
store, helmet settings, `canAccess` real policies (S-013), audit log (S-004). Compose, Dockerfile and
CI secrets are infra-expert's review (IE-8, IE-9).

---

## Checklist B: S-003 migrations + seed (FE-9)

Conventions for every table: `snake_case`, `bigint` ids, `timestamptz`, FKs declared unless an item
says otherwise. Status-like columns: `text` + `CHECK` preferred over Postgres enums (adding a value
to an enum is awkward in migrations); enums aren't a fail.

### B.1 Identity

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| B1 | `users(id, email, domain_id, rate_limit_per_s default 10, is_admin default false, created_at, disabled_at null)`; email uniqueness is case-insensitive: unique index on `lower(email)` (or `citext` unique). A plain unique on `email` fails | arch §5.1; `legacy/backend/src/core/models/user/user.ts` | | |
| B2 | `agencies(id, name, logo_s3_key null, ses_tenant null)` | arch §5.1 (Q-018) | | |
| B3 | `domains(id, pattern, agency_id fk)`; `allowed_emails(email pk, added_by, reason)` | arch §5.1; F-01, F-05 | | |
| B4 | `api_keys(id, user_id fk, label, scheme 'v1'\|'v2', client_id null, secret_hash, last_five, valid_until, notification_contacts text[], last_used_at, deleted_at)`; **unique index on `client_id` where `scheme = 'v2'`** (or unique non-null) | arch §5.1; ADR 0004 §4 | | |
| B5 | `feature_flags(key, scope 'global'\|'user'\|'agency', scope_id null, value jsonb)` with a unique key over `(key, scope, scope_id)` that treats NULL `scope_id` as equal (`NULLS NOT DISTINCT`, PG 15+) | arch §5.1 | | |
| B6 | `from_addresses(email pk, display_name, verified_at, verified_by)` | arch §5.1; F-80 | | |
| B7 | No `sessions` or `otps` tables (Redis) | arch §5.1, §3 | | |

### B.2 Campaigns

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| B8 | `campaigns(id, owner_user_id fk, team_id null, name, kind 'standard'\|'protected', status 'draft'\|'scheduled'\|'sending'\|'stopped'\|'halted'\|'sent', target_type 'list'\|'import', mailing_list_id null fk, bcc_me, scheduled_at, last_test_sent_hash, deleted_at, created_at)`. **No `cancelled` status** | arch §5.1; S-054 | | |
| B9 | `CHECK`s: `target_type='list'` ⇔ `mailing_list_id IS NOT NULL`; `kind='protected'` ⇒ `target_type='import'` | arch §5.1; D-024 | | |
| B10 | `team_id` is nullable with **no FK** (no teams table yet) on `campaigns` and `mailing_lists` | arch §5; D-014 | | |
| B11 | `email_templates(campaign_id pk/fk, subject, body_html, from, reply_to, show_logo, params text[])` | arch §5.1 | | |
| B12 | `imports(id, campaign_id null, mailing_list_id null, s3_key, etag, filename, status 'processing'\|'ready'\|'failed'\|'superseded', counts..., error, created_at)` with `CHECK (num_nonnulls(campaign_id, mailing_list_id) = 1)` | arch §5.1 | | |
| B13 | `import_rows(import_id, row_no, recipient_normalised, params jsonb, problem null\|'invalid'\|'duplicate'\|'blacklisted'\|'unsubscribed')`, PK `(import_id, row_no)` | arch §5.1 | | |
| B14 | `protected_messages(id uuid, campaign_id, recipient, payload, password_hash, version 1\|2, kdf_params jsonb)` | arch §5.1; ADR 0004 §2; D-023 | | |
| B15 | `common_attachments(id uuid, owner_user_id, original_name, content_type, size, sha256, scan_status 'pending'\|'clean'\|'infected' default 'pending', s3_key)` | arch §5.1; F-22, F-58 | | |

### B.3 Lists and suppression

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| B16 | `mailing_lists(id, owner_user_id, team_id null, name, member_count default 0, created_at, deleted_at)` | arch §5.1; ADR 0003 §1 | | |
| B17 | `mailing_list_members(list_id, recipient_normalised, params jsonb, added_at, source_import_id)`, **PK `(list_id, recipient_normalised)`** | arch §5.1 | | |
| B18 | `suppressions(id, scope_type 'list'\|'officer', scope_id, recipient_normalised, source_campaign_id null, reason null, via 'link_v1'\|'link_v2'\|'one_click'\|'migrated', created_at, digest_sent_at null, lifted_at null)`. `scope_id` has no FK (polymorphic) | arch §5.1; ADR 0003 §3 | | |
| B19 | **Partial index** `(scope_type, scope_id, recipient_normalised) WHERE lifted_at IS NULL`. Unique is acceptable and preferred (one active suppression per scope and address) | arch §5.1; ADR 0003 §5 | | |
| B20 | `suppression_policy(campaign_target_type pk, records_scope, enforced)` **seeded by migration** with exactly `('list','list',true)` and `('import','officer',true)`; not by the seed script, so every environment has it | arch §5.1; ADR 0003 §4; D-033 | | |
| B21 | `email_blacklist(recipient_normalised pk, reason 'hard_bounce'\|'complaint'\|'manual', source_event_id null, created_at)` | arch §5.1; D-006 | | |

### B.4 Sending

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| B22 | `campaign_runs(id, campaign_id fk, kind 'initial'\|'retry', status 'materialising'\|'running'\|'stopped'\|'halted'\|'done', chunk_count, materialised_at, finished_at)` | arch §5.1 | | |
| B23 | `deliveries` has every §5.1 column: `id, campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, params jsonb, status, attempt default 0, lease_until, provider_message_id, error_class, error_code, error_detail, queued_at not null, sent_at, delivered_at, opened_at` | arch §5.1 | | |
| B24 | `deliveries.status` allows exactly: `queued, sending, accepted, delivered, opened, bounced, complained, rejected, failed, unsent, skipped_blacklisted, skipped_unsubscribed, invalid, unconfirmed` | arch §5.1, §7.1 | | |
| B25 | `deliveries` is **`PARTITION BY RANGE (queued_at)`**, managed by pg_partman with a **1 month** interval and premade future partitions (≥ 3) | arch §5.1; infra.md §9 | | |
| B26 | `deliveries` has **at most 3 indexes**, exactly: PK `(id, queued_at)`; `(active_run_id, chunk_no)`; `UNIQUE (first_run_id, import_row_no, queued_at)`. No index on `status`, `recipient` or `campaign_id`. | arch §5.1; FE-2 C1, C2; IE-4 #5 | | |
| B27 | `deliveries` storage params: `fillfactor=85`, `autovacuum_vacuum_scale_factor=0.01`, `autovacuum_vacuum_cost_limit=2000`. They must reach the **partitions** (a partitioned parent holds no storage): create the template table with these reloptions **before** `create_parent` and pass `p_template_table` (template changes don't reach already-premade children). A test reads `pg_class.reloptions` on a premade child **and** on a child created by a `run_maintenance()` call in the test | arch §5.2; infra.md §9 | | |
| B28 | FKs from `deliveries` to `campaigns` and `campaign_runs` are fine (partitioned table referencing a plain table) | arch §5.1 | | |
| B29 | `delivery_events(provider_event_id, occurred_at, delivery_id null, transactional_id null, type, raw jsonb)`, **`PARTITION BY RANGE (occurred_at)`**, pg_partman **1 week** interval, retention **30 days** with tables dropped (not detached-and-kept) | arch §5.1, §5.2 | | |
| B30 | `delivery_events` **`UNIQUE (provider_event_id, occurred_at)`** (the partition key must be in every unique key) | arch §5.1; §6.4 dedupe | | |
| B31 | `delivery_events.delivery_id` has **no FK**: `deliveries` is partitioned (an FK would need `(id, queued_at)`), events can outlive redacted rows, and weekly drops must not cascade. Same for `transactional_id` | arch §5.1 (SA-11 edit 2026-10-16) | | |
| B32 | `campaign_stats_shards(campaign_id, shard, counters...)`, PK `(campaign_id, shard)`, `CHECK (shard BETWEEN 0 AND 15)`; one counter column per delivery status the UI shows, `bigint default 0` | arch §5.1 | | |
| B33 | Partition maintenance is **not** pg_cron. Migrations create the partman config (`create_parent`, v5 syntax) with premake **≥ 3** monthly / **≥ 4** weekly and default partitions kept. A migration creates `ops.run_partition_maintenance()`: `SECURITY DEFINER`, owned by `migrator`, `SET search_path` fixed, `SET lock_timeout = '5s'`, body only `PERFORM partman.run_maintenance()` (the function, not `run_maintenance_proc()`); `EXECUTE` granted to `jobs` only. The hourly BullMQ scheduler can land later. A test calls the wrapper **as `jobs`** and it succeeds | D-040; arch §5.2, §7.2 | | |

### B.5 Transactional and admin

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| B34 | `transactional_emails` carries the legacy columns: `id, user_id, from, recipient, params jsonb, attachments_metadata jsonb[], status, error_code, error_sub_type, accepted_at, sent_at, delivered_at, opened_at, classification, tag, created_at, updated_at`, plus `body_deleted_at` or equivalent for the 30-day body deletion | arch §5.1; `legacy/backend/src/email/models/email-message-transactional.ts:47-109`; D-022 | | |
| B35 | `transactional_email_recipients(email_id, email, kind 'cc'\|'bcc', error_code)`, PK/unique `(email_id, email, kind)` | arch §5.1; `legacy/backend/src/email/models/email-message-transactional-cc.ts:18-50` | | |
| B36 | `audit_log(id, at, actor_user_id, actor_api_key_id, actor_ip, action, resource_type, resource_id, details jsonb)`; no `updated_at`, no FK that would block deleting a user (actor ids are plain columns). Grants (insert-only) are S-004 / infra.md §4.3, not this range | arch §5.1, §8.3 | | |
| B37 | `notices`, `notice_dismissals` exist; columns are under-specified in architecture.md, so I accept a reasonable proposal (`notices(id, title, body, starts_at, ends_at, created_by)`, `notice_dismissals(notice_id, user_id)` PK both) and will copy it into §5.1 | arch §5.1 (gap, SA-11) | | |

### B.6 Ids and sequences

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| B38 | `users.id`, `campaigns.id`, `transactional_emails.id` are `bigint GENERATED BY DEFAULT AS IDENTITY` (or a plain sequence default). **Not `GENERATED ALWAYS`**, or the legacy import can't insert legacy ids | arch §5; migration.md §1 | | |
| B39 | Those three sequences start at **legacy max + 10,000,000**, from a named placeholder (one constant or migration parameter with a comment saying it is replaced from the legacy export before the pilot), not a bare magic number repeated in three places. Other tables' ids start at 1 | arch §5 | | |

### B.7 Process and tests

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| B40 | Migrations are SQL files generated by drizzle-kit and hand-edited where Drizzle can't express it (partitioning, partman, partial indexes, storage params); `drizzle-kit check` is clean; the Drizzle schema doesn't fight the SQL (no drift reported) | D-019; arch §3.1 | | |
| B41 | Two commits: tables, then partitioning (FE-9 DoD) | tasks.md FE-9 | | |
| B42 | `*.int.test.ts` runs migrations forward from empty against Testcontainers **Postgres 17 with pg_partman** (the FE-5 image, not stock `postgres:17`) and asserts: partitions exist (`pg_inherits` / `partman.part_config` rows for both tables), the `deliveries` index count is 3, child-partition reloptions (B27), and the two `suppression_policy` rows | S-003 AC; FE-9 DoD | | |
| B43 | **No `CREATE EXTENSION`, `CREATE ROLE` or `ALTER ROLE` in Drizzle migrations.** One bootstrap SQL file (roles `api`, `worker`, `jobs`, `migrator`, `readonly`; their `ALTER ROLE` timeouts; `partman` schema; `CREATE EXTENSION pg_partman SCHEMA partman`; `GRANT USAGE ON SCHEMA partman` + DML on `partman.part_config`/`part_config_sub` to `migrator`). The migrations don't `CREATE EXTENSION`; they assume the bootstrap did. `migrator` never gets `rds_superuser` is the single source used by compose (`/docker-entrypoint-initdb.d`), the Testcontainers setup, and the per-environment bootstrap run by the RDS master user. Values for the timeouts come from infra.md §4.3 | D-040; arch §5.2; infra.md §4.3 | | |
| B46 | The integration test runs the bootstrap as superuser, then the migrations **as `migrator`** (not superuser), so a migration that needs superuser fails in CI rather than first in staging | infra-expert 2026-10-16 | | |
| B44 | Seed script (dev only, refuses to run when `NODE_ENV=production` or env is staging/prod) creates an agency, a domain and a whitelisted officer that can log in by OTP locally | S-003 AC | | |
| B45 | No table for dropped channels (SMS, Telegram, GovSG), no `*_ops` tables, no `statistics` hot row | arch §1, §6.2; D-015 | | |

---

## Review log

| Date | Range | Story | Result | Findings sent |
|---|---|---|---|---|
| 2026-10-16 | `58f8d27..a96c0e2` | S-001 | **2 fails** (A11, A22), rest pass or n/a. Lint, typecheck, 23 unit tests green in a clean worktree (pnpm 11.21.0, Node 24.18.0) | engineer + PM, 2026-10-16 |
| 2026-10-16 | `84c58a0..52e059f` | S-003 | **2 fails** (B2, B27 test), 3 should-fix, rest pass. Lint, `db:check`, 25 unit and 14 int tests green in a clean worktree; my probe confirmed maintenance-created children get the reloptions and app-role grants | engineer + PM, 2026-10-16 |
| 2026-10-16 | `7cccb8d`, `a8b7eed` (fix commits) | S-001, S-003 | **All fails closed** (A11, A22, B2, B25, B27) plus the 3 should-fixes and IE-10's bootstrap items. At `a8b7eed`: lint, typecheck, `db:check`, 109 unit, 15 int tests green in a clean worktree | engineer + PM, 2026-10-16 |

### SA-8: S-001 `58f8d27..a96c0e2` (commit `a96c0e2`)

| ID | Verdict | Evidence |
|---|---|---|
| A1 | pass | 5 packages, 3 apps; `packages/core/src/{identity,campaigns,recipients,delivery,transactional,providers,admin,db}/index.ts` |
| A2 | pass | `tsconfig.base.json:7-8` (`strict`, `noUncheckedIndexedAccess`) |
| A3 | pass, deviation accepted | `.npmrc:1-3` registry only; auth line goes in user-level `~/.npmrc` (pnpm 11 won't expand env vars in a project `.npmrc`). Docker and CI must mount it there: sent to infra-expert (IE-8/IE-9) |
| A4 | pass | `packages/core/src/config.ts:5-21`; used by `apps/api/src/main.ts:5`, `apps/worker/src/main.ts:13` |
| A5 | n/a | lands with the first story that needs it |
| A6 | pass | `apps/api/src/*` is wiring only |
| A7 | pass | `apps/worker/src/main.ts:6-12` |
| A8 | pass | `apps/api/src/route.ts:33-46` |
| A9 | pass | `route.ts:22-31` (`noParams`/`noQuery` strict, `noBody = z.undefined()`, convention stated) |
| A10 | pass | `route.ts:65-71` |
| A11 | **fail** | `route.ts:96-112` walks only route layers and routers. A responder mounted with `app.use('/v1/sneaky', fn)` is not reported (reproduced). Fix: any non-route, non-router layer must be in a named allowlist; add that case to `app.test.ts:60-71`. Cosmetic: an `app.all()` route is labelled with its last expanded method (`unsubscribe /allroute`) |
| A12 | pass | `app.ts:41-50` |
| A13 | pass | `app.test.ts:114-125` |
| A14 | pass | `packages/core/src/errors.ts:3-13`, `app.ts:75-93` registered last |
| A15 | pass | `app.test.ts:90-98`, `app.ts:84` |
| A16 | pass | `app.ts:62-80`, `app.test.ts:107-112` |
| A17 | pass | `app.ts:88-92`, `app.test.ts:114-125` |
| A18 | pass | `app.ts:84`, `app.test.ts:100-105`, `packages/contracts/src/index.ts:2-7` |
| A19 | n/a | message text is S-082 |
| A20 | pass | `app.ts:33-35`, `app.test.ts:144-157` |
| A21 | pass | `app.ts:26-32` (no body in serializer), `app.test.ts:154` |
| A22 | **fail** | URL query is stripped (`app.ts:29`), but request headers are logged whole (`app.ts:30`), so `Referer: .../unsubscribe/v1?r=citizen@example.com` lands in the log verbatim (reproduced). helmet's `Referrer-Policy` doesn't bind link scanners, other origins or old clients. Fix: add `req.headers.referer` to `redact` (`app.ts:35`) and to the logging test |
| A23 | pass | `app.ts:21`, `:91` |
| A24 | pass | `eslint-rules/module-boundaries.js`, `eslint-rules/module-boundaries.test.ts:18-26`, `eslint.config.js:7-31` |
| A25, A27 | n/a | no cross-module or write code yet |
| A26 | n/a | FE-9 |
| A28 | pass | no `SET` in the range |
| A29 | pass for scripts; CI n/a for SA | `package.json:9-15`. `ci.yml` (`1602967`) reviewed and passed by infra-expert as IE-9; SA-10 agreed with every IE-9 finding (2026-10-16) |
| A30 | pass | `package.json:5-8`, `.nvmrc` |

### SA-9: S-003 `84c58a0..52e059f` (`50ac5cf` tables, `52e059f` partitioning)

| ID | Verdict | Evidence |
|---|---|---|
| B1 | pass | `0000_tables.sql:199-207`, `:353` unique `lower(email)`; int test `migrate.int.test.ts:68-70` |
| B2 | **fail** | `0000_tables.sql:156` column is `logo_s_3_key` (drizzle snake_case split `logoS3Key`); `identity/schema.ts:9`. Fix: `text('logo_s3_key')`, regenerate 0000 (never applied anywhere) |
| B3 | pass | `0000:183-188` (`pattern` unique, used by seed), `:160-165` |
| B4 | pass | `0000:167-181`, `:352` partial unique `client_id WHERE scheme='v2'` |
| B5 | pass | `0000:190-197` `UNIQUE NULLS NOT DISTINCT` |
| B6, B7 | pass | `0000:209-214`; no session/OTP tables |
| B8, B9, B10 | pass | `0000:30-49`; no `cancelled`; both CHECKs; `team_id` no FK. Default `target_type='import'` accepted (choice 4) |
| B11-B15 | pass | `0000:64-84`, `:224-251`, `:51-62` |
| B16-B21 | pass | `0000:253-293`, `:216-222`, `:354` (unique partial, preferred); `0001_suppression_policy_seed.sql:3-5` |
| B22-B24 | pass | `0000:86-97`, `:118-141` |
| B25 | **fail (IE-10, agreed)** | `0002_partitioning.sql:15-30` monthly/weekly, premake 3/4, default kept, but `infinite_time_partitions` is not set (default false), so premake counts from the newest row. Fix: set it true for both tables, and assert it in `migrate.int.test.ts:98-106` |
| B26 | pass | 3 indexes only: `0000:138-139`, `:351`; test `migrate.int.test.ts:122-129` |
| B27 | **fail (test only)** | Template before `create_parent` (`0002:7-22`) and every existing child checked (`migrate.int.test.ts:131-140`), but no child created by a `run_maintenance()` call is checked, as B27 asks. Behaviour is right: my probe (premake 6, wrapper as `jobs`) gave new children with all three reloptions, readable by `api`. Fix: add that case |
| B28 | pass | `0000:336-338` |
| B29, B30 | pass | `0002:24-34`, `0000:143-151`; test `:98-106` |
| B31 | pass | no FK on `delivery_events` |
| B32 | pass | `0000:99-116` |
| B33 | pass | `0002:40-52` (definer, `search_path = partman, pg_temp`, `lock_timeout 5s`, revoke PUBLIC, grant `jobs`); test `migrate.int.test.ts:155-170` incl. `jobs` has no DDL of its own |
| B34 | pass, doc gap | `0000:304-325`. `body_deleted_at` exists but there's no body column: legacy never stored bodies. architecture §5.1 now specifies `subject`/`body_html`/`reply_to`, added with S-082 |
| B35, B36 | pass | `0000:295-302`, `:1-11` (actor ids plain columns) |
| B37 | pass | `admin/schema.ts`, `0000:13-28`; copied into §5.1 |
| B38, B39 | pass | `0000:31,200,305` `BY DEFAULT ... START WITH 10000000`; `db/columns.ts:4-14` named placeholder; tests `:52-66` |
| B40 | pass | `pnpm db:check` "Everything's fine"; 0000 edited by hand for `PARTITION BY` (choice 3, accepted: never applied outside test containers) |
| B41 | pass | two commits |
| B42 | pass except B27 item | `migrate.int.test.ts` on `docker/postgres/Dockerfile` (17.11 + partman 5.5.0) |
| B43 | pass | `bootstrap.sql`; no `CREATE EXTENSION/ROLE` or `ALTER ROLE` in migrations. Timeout values marked PROPOSED (IE-10) |
| B44 | pass | `seed.ts:28-30` refuses `NODE_ENV=production` |
| B45 | pass | none present |
| B46 | pass | `migrate.int.test.ts:12-20` migrates as `migrator`, twice |
| A26 (carried) | pass | `db/client.ts:9-24` |

Should-fix (not blocking): `migrate.ts:11` comment says migrator needs no CREATE on the database, contradicting `bootstrap.sql:32-35`; `bootstrap.sql:50` grants `USAGE` on `ops` to `api`/`worker`/`readonly`, only `jobs` needs it; add a comment at `0000:141,151` that `PARTITION BY` is hand-written (drizzle-kit can't express it) so a regenerate doesn't drop it.
Accepted choices: schema-to-schema FK imports (now in arch §4.1); `CREATE ON DATABASE` + pg_partman README grants for migrator (passed to infra-expert, IE-10); broad DML until S-004, which must also make `suppression_policy` read-only for app roles (arch §8.2).

IE-10 cross-review (2026-10-16): agreed with all of it: `infinite_time_partitions` (B25 now fail), `--passWithNoTests` removal (blocking, as in SA-10), `GRANT migrator TO CURRENT_USER` before `AUTHORIZATION migrator` / `ALTER DEFAULT PRIVILEGES FOR ROLE migrator` (PG16+ CREATEROLE master), PG17 `transaction_timeout` values, B27 test gap (same finding).

### Re-review of fix commits (2026-10-16)

| ID | Verdict | Evidence |
|---|---|---|
| A11 | pass | `7cccb8d`: `apps/api/src/route.ts` `middleware()` marker; unmarked `app.use()` layers reported as `use <name>`, `app.all()` as `all`; `app.ts` marks helmet, pino-http, both parsers, 404, error handler; `app.test.ts` expects `use sneaky` and `all /every` |
| A22 | pass | `7cccb8d`: `req.headers.referer` in `redact` (`app.ts`); logging test sends a Referer with `r=<email>` |
| B2 | pass | `a8b7eed`: `identity/schema.ts:9` `text('logo_s3_key')`; `0000_tables.sql` and snapshots updated |
| B25 | pass | `a8b7eed`: `0002_partitioning.sql` `infinite_time_partitions = true` for both; asserted in the part_config test |
| B27 | pass | `a8b7eed`: `migrate.int.test.ts` "partitions made later by maintenance..." (premake 6, wrapper as `jobs`, ≥ 3 new children with all reloptions, readable by `api`) |
| Should-fixes | pass | `migrate.ts:11` comment corrected; `bootstrap.sql` `USAGE ON SCHEMA ops TO jobs` only; hand-written comments at `0000` `PARTITION BY` lines |
| IE-10 items | pass (infra-expert owns the verdict) | `GRANT migrator TO CURRENT_USER`, conditional `rds_iam`, `transaction_timeout` values, `test:int` without `--passWithNoTests` |

S-001 and S-003 have no open SA findings. Carried, outside these stories: C-13 IAM password provider (before first AWS deploy), grant narrowing and read-only `suppression_policy` (S-004), transactional body columns (S-082).

## Next-sprint schema simplifications allowed by D-045 (proposals, no code this sprint)

| # | Where (S-003 code) | Change | Why it's safe |
|---|---|---|---|
| P1 | `packages/core/src/db/columns.ts:4-14` (`LEGACY_ID_START`, `legacyId()`); `0000_tables.sql:31,200,305` | Delete `LEGACY_ID_START`/`legacyId()`; `users`, `campaigns`, `transactional_emails` use `id()` (START 1). Keep `GENERATED BY DEFAULT` (tests and seed insert explicit ids) | No legacy ids exist to collide with or to keep apart |
| P2 | `identity/schema.ts:46,57,59`; `0000:167-181,352` | Drop `api_keys.scheme` and its CHECK; `client_id` `NOT NULL` with a plain unique index (not partial) | One key format (`pw_<clientId>_<secret>`); no bcrypt/salt v1 path |
| P3 | `campaigns/schema.ts:56,60`; `0000:74-84` | Drop `protected_messages.version` and its CHECK; `kdf_params NOT NULL` | One format (D-023); `kdf_params` already carries the iteration count, so a future KDF change needs no version column |
| P4 | `recipients/schema.ts:82,89`; `0000:280-293` | `suppressions.via` CHECK becomes `('link','one_click')` | No `link_v1` or `migrated` rows can exist |
| P5 | `db/migrate.int.test.ts:52-66,72-79` | Remove "starts legacy-id sequences at the placeholder" and "accepts explicit legacy ids"; seed test expects id 1 | Tests for removed behaviour |
| P6 | S-110b plan (`legacy_campaigns`, `protected_messages.legacy_campaign_id`, `suppressions.source_legacy_campaign_id`) | Never built | D-045 drops it |
| P7 | `packages/crypto-protected` (stub) | No v1 decrypt or legacy known-answer fixtures; v2 only | ADR 0004 superseded |

| P8 | `identity/schema.ts` (`domains`, `agencies`, `allowed_emails`, `users.domain_id`, `users.is_admin`); `providers/schema.ts` (`from_addresses`); `admin/schema.ts` (`notices`, `notice_dismissals`); `feature_flags` scope CHECK | Drop now: the three identity tables, both `users` columns, `from_addresses`, `notices`, `notice_dismissals`; `feature_flags.scope` CHECK becomes `('global','user')` (D-052) | Nothing reads or writes them in MVP and the database is empty; re-adding a table post-MVP is one migration, while keeping unused tables invites code against them |
| P9 | `campaigns/schema.ts` `email_templates` | Rename `from` to `from_name` (display name only); drop `show_logo` | One sender address, no agency logos in MVP (D-052) |
| P10 | `db/seed.ts`, `migrate.int.test.ts` seed test | Seed creates only a dev user (or nothing, since first OTP login creates the user); remove the agency/domain/whitelist inserts | No whitelist tables (D-052) |

How to land P1-P4 and P8-P9: a new `0003` migration (0000 is already in local compose volumes), plus `drizzle-kit
generate` for the schema.ts changes, `db:check` clean. No data to convert anywhere. Unchanged on purpose:
partitioning, bootstrap/roles (D-040), `transactional_emails` legacy-shaped columns (the /v1 contract is
kept, S-082), templating parity package (it backs the kept transactional contract).

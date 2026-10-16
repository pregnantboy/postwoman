# infra-expert Sprint 1 parity checklist (IE-7) and review log (IE-8, IE-9, IE-10)

Owner: infra-expert. Date: 2026-10-16. Branch `build/sprint-1`.

Covers docker-compose, the Dockerfile(s) and CI for **S-001/S-002** (FE-7, FE-8), checked against
`infra.md` §4.2 (CI/CD), §5 (secrets), §12 (local development), `architecture.md` §4.3 and the FE-5
compose list (`notes/fullstack-engineer-estimates.md`, authoritative per D-026). Stack per D-037.

How it is used:
- **Blocking** = fails the story's review until fixed or disputed to PM. **Advisory** = recommended,
  does not block Sprint 1.
- I review only the commit range the engineer sends (D-038). Verdict, `file:line` and commit are
  filled in per item at review time, in the log at the bottom.
- Reviewer limitation (PM, 2026-10-16): running `pnpm install` or token-using image builds was denied
  by the permission system. Until the human says otherwise, I run `docker compose config` and the
  stand-in services myself, and the engineer pastes the full image build and `docker compose up`
  output, which I review as evidence. Each log row marks its evidence as **(self)** or **(pasted)**.

## Out of scope this sprint (not failed if absent)

- Fake SES **event emission** to ElasticMQ, SNS raw-delivery format, force-bounce/complaint/throttle
  hooks: S-060 prerequisite (FE-8 DoD). §12 points 3-4 are checked only for the parts below.
- The SQS consumer in `worker-jobs` (S-060).
- Any deploy job, ECR push, OIDC role use (no AWS accounts yet; §4.2 roles are the human's Pulumi).
- Per-service app roles in compose (C-14, app part) is advisory; with the engineer for sizing.

## A. docker-compose (`docker-compose.yml`, FE-8)

| ID | Check | Source | Blocking | How to verify |
|---|---|---|---|---|
| C-1 | `postgres` is built `FROM postgres:17` (pin a 17.x minor, ideally matching the RDS target minor) with `postgresql-17-partman`. The installed pg_partman version is recorded in the Dockerfile and its **major is 5** (RDS PG17 ships 5.2.4 on 17.6-17.9 and 5.4.3 on 17.10+, `docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-extensions.html`). Migrations use v5 `create_parent` syntax (`p_type => 'range'`) | §12.1, §1 | yes | read Dockerfile; `docker compose exec postgres psql -c "select extversion from pg_extension where extname='pg_partman'"` |
| C-2 | One bootstrap SQL file (`packages/core/src/db/`, arch §5.2, infra §9) runs as superuser from `/docker-entrypoint-initdb.d` and in the Testcontainers setup: creates roles `api`/`worker`/`jobs`/`migrator`/`readonly`, their `ALTER ROLE` timeouts, `partman` schema and `CREATE EXTENSION pg_partman`. **No migration contains `CREATE EXTENSION` or `CREATE ROLE`** (on RDS they need `rds_superuser`/`CREATEROLE`, which `migrator` lacks) | §9, §4.3, arch §5.2 | yes | grep migrations for `CREATE EXTENSION`/`CREATE ROLE` = fail; `ls` initdb mount |
| C-3 | `redis:7.2` with `--maxmemory-policy noeviction` on the command line | §12.2, §1 | yes | `docker compose exec redis redis-cli config get maxmemory-policy` |
| C-4 | Redis connection (BullMQ Pro, sessions) takes TLS and username/password **from config** (`rediss://user:pass@host` URL or explicit flags), not a hardcoded plain-TCP host/port. Prod is ElastiCache TLS + RBAC user `app` | §12.2, §4.3 | yes | read the config schema and the connection factory |
| C-5 | `sqs` is ElasticMQ with a config file defining `provider-events` with `deadLettersQueue { name = "provider-events-dlq", maxReceiveCount = 5 }` and `defaultVisibilityTimeout = 60 seconds`, matching §1. Nothing writes to it yet; that's fine | §12.3 (scoped), §1 | yes | read the ElasticMQ conf; `aws --endpoint-url http://localhost:9324 sqs list-queues` against **ElasticMQ only** |
| C-6 | Fake SES accepts SES v2 `SendEmail` (`POST /v2/email/outbound-emails`), returns a `MessageId`, stores and lists the message; the smoke script sends via `@aws-sdk/client-sesv2` with the endpoint override and the message appears in the sink. The app records the returned `MessageId` (S-060 correlates on it, plus the `delivery_id` tag) | §12.4 (scoped), FE-8 DoD | yes | run `scripts/smoke-email.*`; check the sink lists it |
| C-7 | Fake SES does **not** emit `Send` events when emission is added later (only Delivery, Bounce, Complaint, Reject, DeliveryDelay, Open). Recorded now so S-060 doesn't regress it | §12.4 | no (S-060) | — |
| C-8 | S3 stand-in is **SeaweedFS, pinned to a version** (D-041; MinIO images are gone). An init step creates **`uploads`, `attachments`, `exports`, `audit`** under the names the config uses. The smoke script proves, via the AWS SDK with `AWS_ENDPOINT_URL_S3` and path-style: presigned PUT; presigned GET with the `response-content-disposition` override (infra §1); multipart upload; a CORS preflight for a browser PUT from the web origin. Path-style only via an explicit local-only flag | §1, §12, D-041 | yes | run the smoke script; read the init step |
| C-9 | **One image.** `build:` is declared once; `migrate`, `api` and `worker` (+ split-workers services) reuse it via `image:` and differ only by `command`. Three separate builds = fail | §1 worker row, §4.2 migrations | yes | `docker compose config` and count `build:` keys |
| C-10 | **Worker roles.** Default `docker compose up` runs one `worker --role=all`. Profile `split-workers` runs `--role=send` and `--role=jobs`. The two modes are **mutually exclusive**: an unprofiled `worker` plus `--profile split-workers` would start three consumers. Acceptable shapes: `worker` in a default profile that `split-workers` doesn't enable, or a documented `docker compose --profile split-workers up worker-send worker-jobs …` | §12.5 | yes | `docker compose config --services` and `docker compose --profile split-workers config --services` |
| C-11 | Startup order: healthchecks on postgres, redis, minio, elasticmq, ses; `migrate` `depends_on` them with `condition: service_healthy`; `api`/`worker` depend on `migrate` with `condition: service_completed_successfully` | FE-5 (migrate before api/worker) | yes | read compose; `docker compose up` from empty volumes twice |
| C-12 | **Env var names.** One config schema (Zod, in `packages/core`, SA checklist A "one config schema"); compose uses exactly those names; no compose-only names. Local-only variables are an explicit, documented list and are unset in prod. AWS endpoint overrides use the SDK-standard **`AWS_ENDPOINT_URL_SESV2`, `AWS_ENDPOINT_URL_SQS`, `AWS_ENDPOINT_URL_S3`**, which SDK for JavaScript v3 reads natively (`docs.aws.amazon.com/sdkref/latest/guide/feature-ss-endpoints.html`, identifiers from `.../ss-endpoints-table.html`), so prod simply omits them and code has no endpoint branch. Proposed names below | §12.6, §5 | yes (single schema, no compose-only names); names themselves negotiable | grep compose env keys vs the schema |
| C-13 | **DB auth is config-driven.** Locally a password; in prod an RDS IAM auth token per new connection over TLS (§5 point 4). The DB client must accept discrete `PG*` settings plus a password provider (node-postgres accepts an async `password` function), not only a static URL with an embedded password. Overlaps IE-10 | §5.4, §1 | yes | read the Drizzle/pg client factory |
| C-14 | `migrate` connects as `migrator` (the bootstrap creates it); `api`/`worker` connect as their own roles. Matches SA B46 (int test runs migrations as `migrator`). Per-service app roles in compose are with the engineer for sizing | §4.3, arch §5.2 | yes for `migrate` as `migrator`; advisory for app roles | read compose env per service |
| C-15 | Maintenance is `ops.run_partition_maintenance()` (SECURITY DEFINER, owned by `migrator`, fixed `search_path`, `SET lock_timeout`, body only `partman.run_maintenance()`, EXECUTE to `jobs` only). Premake ≥ 3 monthly / ≥ 4 weekly; default partitions kept. No pg_cron, no `pg_partman_bgw` in the local postgres config. The BullMQ scheduler itself may land later than S-003; the function must land with the partitioning commit | §9, arch §5.2 | yes (IE-10) | read migration; `\df+ ops.run_partition_maintenance` |
| C-16 | Secrets in compose are dev-only placeholder values (no real keys), plain env vars; no Secrets Manager stand-in | §12.6 | yes | read compose |
| C-17 | Ports bound to `127.0.0.1` for stand-ins (Postgres, Redis, MinIO, ElasticMQ) | good practice | advisory | read compose |

### Proposed env var names (C-12)

Proposed, not decided. The final list goes into `infra.md` §12 at IE-11 so the human's Pulumi task
definitions use the same names.

| Name | Local | Prod (ECS) |
|---|---|---|
| `NODE_ENV`, `LOG_LEVEL` | plain | plain |
| `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` | plain | plain (RDS endpoint; user per service) |
| `PGPASSWORD` | plain (local only) | **unset**; IAM token instead |
| `DB_IAM_AUTH` | `false` | `true` |
| `PGSSLMODE` (or equivalent flag) | `disable` | `verify-full` with the RDS CA bundle |
| `REDIS_URL` | `redis://redis:6379` | `rediss://app:<secret>@<primary-endpoint>:6379` (password from Secrets Manager) |
| `AWS_REGION` | `ap-southeast-1` | `ap-southeast-1` |
| `AWS_ENDPOINT_URL_SESV2`, `AWS_ENDPOINT_URL_SQS`, `AWS_ENDPOINT_URL_S3` | stand-in URLs (local only) | **unset** |
| `S3_FORCE_PATH_STYLE` | `true` (local only) | unset |
| `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` | dummy values for the stand-ins (local only) | **unset**; task role |
| `S3_BUCKET_UPLOADS`, `S3_BUCKET_ATTACHMENTS`, `S3_BUCKET_EXPORTS`, `S3_BUCKET_AUDIT` | MinIO names | real bucket names |
| `SQS_PROVIDER_EVENTS_URL` | ElasticMQ URL | SQS URL |
| `SES_CONFIGURATION_SET` | any | `postwoman-<env>` set |
| Secrets (`SESSION_SECRET`, `UNSUBSCRIBE_HMAC_KEY_V1`, `UNSUBSCRIBE_HMAC_ALGO_V1`, `API_KEY_SALT_V1`, …) | dev placeholders | ECS `secrets` from Secrets Manager (§5) |

## B. Dockerfile(s) (FE-8)

| ID | Check | Source | Blocking | How to verify |
|---|---|---|---|---|
| D-1 | BullMQ Pro token arrives only as a **BuildKit secret mount** consumed in the same `RUN` as `pnpm install` (`RUN --mount=type=secret,id=npm_token,…`). The committed `.npmrc` containing `${NPM_TASKFORCESH_TOKEN}` (no literal token) may be copied; what must never exist is an `ARG`/`ENV` holding the token, a generated `.npmrc` with the literal token, or a layer containing it | §5, §12.7 | yes | `docker history --no-trunc <img> \| grep -i token`; grep Dockerfile for `ARG NPM`/`ENV NPM` |
| D-2 | Compose wires the secret: top-level `secrets: npm_token: environment: NPM_TASKFORCESH_TOKEN` and `build.secrets: [npm_token]`, so `docker compose build` works without a manual `--secret` flag. If the Dockerfile uses the `env=` mount form, its `# syntax=docker/dockerfile:1.x` line must be recent enough for it (verify at review, don't assume) | §12.7 | yes | `docker compose build` with the env var set |
| D-3 | Multi-stage: build stage has dev deps and pnpm store; **runtime stage** is `node:24-*-slim` (or alpine/distroless), production deps only (`pnpm deploy --prod` or equivalent), no pnpm store, no source maps of secrets, no `.git` | D-037, §1 Images | yes | `docker image ls` size; `docker run --rm <img> ls` |
| D-4 | Runtime runs as **non-root** (`USER node` or a numeric UID); app files not writable by that user | §4.3 (least privilege) | yes | `docker run --rm <img> id` |
| D-5 | **One image for api + worker + migrate**, entry chosen by command (`node apps/api/…`, `node apps/worker/… --role=…`, migrate script). No per-app Dockerfile | §1, §4.2 | yes | Dockerfile count; compose `command:` |
| D-6 | No AWS CLI and no entrypoint that fetches secrets or writes `.env` (legacy `legacy/backend/docker-entrypoint.sh:4` pattern) | §5 points 1-2 | yes | read Dockerfile/entrypoint |
| D-7 | `.dockerignore` excludes `.git`, `node_modules`, `legacy/`, `reference/`, `docs/`, `.env*` | hygiene, image size | yes (`legacy/`, `reference/`, `.env*`); others advisory | read `.dockerignore` |
| D-8 | Handles SIGTERM (exec-form `CMD`, or `tini`/`--init`) so ECS stops drain BullMQ workers cleanly | §9 (scale-in), arch §8 leases | advisory | read `CMD` |
| D-9 | Base images pinned by tag at least; digest pinning recommended | supply chain | advisory | read `FROM` |

## C. CI (`.github/workflows/ci.yml`, FE-7)

| ID | Check | Source | Blocking | How to verify |
|---|---|---|---|---|
| I-1 | **No static AWS keys**: no `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` anywhere in workflows or repo secrets references | §4.2 | yes | `grep -rn AWS_ .github/` |
| I-2 | Top-level `permissions: contents: read`. `id-token: write` appears only on a future deploy job (none should exist yet; pass if absent). Any future AWS step uses `aws-actions/configure-aws-credentials` with `role-to-assume` (the §4.2 `gha-*` roles) | §4.2 | yes | read workflow |
| I-3 | BullMQ Pro token only as `${{ secrets.NPM_TASKFORCESH_TOKEN }}`, exposed as env to the install step only; never echoed; not passed to steps that run untrusted PR code with `pull_request_target` (don't use `pull_request_target`) | §5 | yes | read workflow |
| I-4 | `pnpm install --frozen-lockfile`; Node 24 via `actions/setup-node` with pnpm cache | D-037, S-001 | yes | read workflow |
| I-5 | Steps: lint, typecheck, unit tests, **integration tests with Testcontainers** (Postgres 17 + pg_partman image, Redis 7.2) on the runner's Docker, not via compose | FE-7 DoD, D-037 | yes | read workflow |
| I-6 | **`drizzle-kit check`** runs (D-019) | D-019, §12 | yes | read workflow |
| I-7 | Each CI step calls the **same root `pnpm` script** the engineer runs locally; no CI-only logic. Since GitHub Actions can't run this sprint (D-038), the engineer pastes local output per step | D-038 | yes | compare workflow steps to root `package.json` scripts; pasted output |
| I-8 | Image build job (optional this sprint) uses `docker/build-push-action` with `secrets: npm_token=…` and **does not push** | §5, §4.2 | yes if present | read workflow |
| I-9 | Secret scanning kept from legacy (`detect-secrets` or gitleaks; `legacy/.github/workflows/ci.yml`) | §13 | advisory | read workflow |
| I-10 | Actions pinned (major tag minimum; full SHA recommended, common in government repos) | supply chain | advisory | read workflow |
| I-11 | `concurrency` group cancels superseded runs; job `timeout-minutes` set | cost hygiene | advisory | read workflow |

## Review log

| Date | Task | Range | Item | Verdict | file:line | Notes |
|---|---|---|---|---|---|---|
| 2026-10-16 | IE-7 | — | Checklist written and sent to fullstack-engineer; C-2 and C-15 sent to system-architect + PM | — | — | |
| 2026-10-16 | IE-10 (pre-code) | — | C-2, C-14, C-15 | agreed with system-architect (arch 2b469b8, infra 9) | — | Bootstrap SQL for roles/timeouts/extension; definer wrapper for maintenance; default partitions + 2 alarms |
| 2026-10-16 | IE-9 | a96c0e2..1602967 | I-1 no AWS keys | pass | `.github/workflows/ci.yml` (whole file) |  |
| 2026-10-16 | IE-9 | a96c0e2..1602967 | I-2 permissions | pass | ci.yml:8-9 | `contents: read`; no `id-token`, no deploy job |
| 2026-10-16 | IE-9 | a96c0e2..1602967 | I-3 token handling | pass | ci.yml:28-31, 47-50 | Secret only in install-step env; `pull_request` not `_target`. ~/.npmrc holds the `${...}` placeholder, not the token. pnpm 11 env expansion in user config verified by the engineer, not by me |
| 2026-10-16 | IE-9 | a96c0e2..1602967 | I-4 frozen install, Node 24 | pass | ci.yml:22-24, 29; package.json `packageManager` pnpm@11.21.0; .nvmrc `24` |  |
| 2026-10-16 | IE-9 | a96c0e2..1602967 | I-5 Testcontainers integration | pass (provisional) | ci.yml:37-52; package.json `test:int` | `--passWithNoTests` must be removed in the FE-9 commit that adds the first `*.int.test.ts` (blocking then) |
| 2026-10-16 | IE-9 | a96c0e2..1602967 | I-6 drizzle-kit check | open | — | Lands with FE-9 |
| 2026-10-16 | IE-9 | a96c0e2..1602967 | I-7 same root scripts; local output | pass (shape) / output pending | ci.yml:29-35, 48-52 | Every step is a bare root `pnpm` script. My own clean-clone run was denied by the permission system, so local output must be pasted by the engineer |
| 2026-10-16 | IE-9 | a96c0e2..1602967 | I-8 image build job | n/a | — | Recommend after FE-8: build (no push) with the BuildKit secret, so Dockerfile breakage shows in CI |
| 2026-10-16 | IE-9 | a96c0e2..1602967 | I-9 secret scanning | fail (advisory) | — | Recommend gitleaks or detect-secrets this sprint, given the token handling |
| 2026-10-16 | IE-9 | a96c0e2..1602967 | I-10 action pins | pass | ci.yml:20-22, 41-43 | SHA pins with version comments; SHAs not independently checked by me |
| 2026-10-16 | IE-9 | a96c0e2..1602967 | I-11 concurrency/timeouts | pass, one advisory | ci.yml:11-13, 18, 39 | `cancel-in-progress` also cancels `main` runs; suggest `${{ github.event_name == 'pull_request' }}` |
| 2026-10-16 | IE-9 | a96c0e2..1602967 | extra: checkout credentials | advisory | ci.yml:20, 41 | `persist-credentials: false` on checkout |
| 2026-10-16 | IE-9 | a96c0e2..1602967 | extra: infra.md §5/§12.7 drift | infra-expert action | infra.md §5 | FE-5 `.npmrc` env-expansion design replaced by a user-level placeholder line; I update infra.md §5 and §12 |
| 2026-10-16 | SA-10 on IE-9 | a96c0e2..1602967 | all items | system-architect agrees with every finding | — | I-7 evidence (system-architect's run, not mine): clean frozen install, lint, typecheck, 23 unit tests, build and test:int (0 tests) all green on pnpm 11.21.0 / Node 24.18.0. No `@taskforcesh` package installed yet, so the user-level npmrc token path stays engineer-verified until FE-8 adds bullmq-pro. I-9: prefer the gitleaks binary (or a pinned action) over detect-secrets: no baseline to maintain, and no GITLEAKS_LICENSE question if the repo moves to an org |
| 2026-10-16 | IE-10 | 84c58a0..52e059f | P-1 infinite_time_partitions | **fail (blocking)** | 0002_partitioning.sql:15-34 | Not set, so it defaults to false: pg_partman premakes relative to the newest row, not now(). Any quiet stretch longer than premake (dev, staging, prod before the pilot) sends inserts to the default partition, and then that range's partition can't be created. Set `infinite_time_partitions = true` for both tables (the AWS doc example does) (self) |
| 2026-10-16 | IE-10 | 84c58a0..52e059f | P-2 bootstrap acting as migrator on RDS | **fail (fix now, one line)** | bootstrap.sql:36, 51-55 | `CREATE SCHEMA … AUTHORIZATION migrator` and `ALTER DEFAULT PRIVILEGES FOR ROLE migrator` need the caller to be able to SET ROLE / have the privileges of `migrator`. On PG16+ a CREATEROLE creator (the RDS master is not a superuser) gets only ADMIN OPTION by default. It passes locally as a real superuser. Couldn't confirm the RDS behaviour in AWS docs; the fix is harmless either way: `GRANT migrator TO CURRENT_USER;` right after the role loop (self) |
| 2026-10-16 | IE-10 | 84c58a0..52e059f | P-3 rds_iam | advisory | bootstrap.sql:4-5 | Grant `rds_iam` inside the bootstrap behind `IF EXISTS (SELECT FROM pg_roles WHERE rolname='rds_iam')`, so the human's runbook has no extra step (self) |
| 2026-10-16 | IE-10 | 84c58a0..52e059f | P-4 timeouts | values sent | bootstrap.sql:17-30 | Engineer's values accepted. Add `transaction_timeout` (PG17) for api/worker 60 s, jobs 10 min, readonly 10 min; add `idle_in_transaction_session_timeout` 60 s for readonly and migrator. Recorded in infra.md §3 (self) |
| 2026-10-16 | IE-10 | 84c58a0..52e059f | P-5 extension / partman grants / no rds_superuser / no CREATEROLE | pass | bootstrap.sql:7-15, 38-46 | CREATE/TEMPORARY on the database for migrator is acceptable (drizzle's CREATE SCHEMA IF NOT EXISTS checks the privilege before checking existence). The comment at migrate.ts:11 contradicts it; fix the comment (self) |
| 2026-10-16 | IE-10 | 84c58a0..52e059f | P-6 create_parent v5, template first, premake 3/4, retention drop, definer wrapper | pass | 0002_partitioning.sql:7-52 | search_path, lock_timeout 5 s, EXECUTE revoked from PUBLIC and granted to jobs only; tests cover the wrapper's privileges (migrate.int.test.ts:155-167) (self) |
| 2026-10-16 | IE-10 | 84c58a0..52e059f | P-7 pg_partman version | pass | docker/postgres/Dockerfile:4-7; migrate.int.test.ts:93-96 | Local 5.5.0 vs RDS 5.4.3, same major. infra.md §1 now requires RDS engine ≥ 17.10 (17.6-17.9 ship 5.2.4); target 17.11 to match `postgres:17.11` (self) |
| 2026-10-16 | IE-10 | 84c58a0..52e059f | P-8 migrations as migrator; bootstrap in Testcontainers | pass | packages/testkit/src/postgres.ts:23-48; migrate.int.test.ts:10-29 | Builds the compose Dockerfile, runs bootstrap and passwords as superuser, then migrations as migrator. Optional: run the bootstrap as a NOSUPERUSER CREATEROLE role to simulate the RDS master and catch P-2-type issues (self) |
| 2026-10-16 | IE-10 | 84c58a0..52e059f | P-9 IAM-auth readiness (C-13) | open | packages/core/src/db/client.ts:9-17 | Static password, no TLS option. Must land before the first AWS deploy (an async password provider using `@aws-sdk/rds-signer`, plus TLS with the RDS CA). Not blocking S-003 (self) |
| 2026-10-16 | IE-10 | 84c58a0..52e059f | P-10 long transactions | advisory (future) | packages/core/src/db/migrate.ts:12 | Drizzle runs pending migrations in one transaction, so a future `CREATE INDEX CONCURRENTLY` (which partitioned tables need per partition, then ATTACH) can't go through it. Plan a non-transactional migration path before the first index change on `deliveries` (self) |
| 2026-10-16 | IE-10 | 84c58a0..52e059f | I-5 --passWithNoTests | **fail (blocking)** | package.json:14 | Still present although migrate.int.test.ts now exists (agreed blocking at FE-9) (self) |
| 2026-10-16 | IE-10 | 84c58a0..52e059f | I-6 drizzle-kit check | pass | ci.yml (check job, `pnpm db:check`); packages/core/package.json:14 | (self) |
| 2026-10-16 | IE-10 x SA-9 | 84c58a0..52e059f | SA-9 (68f86e3) bootstrap items | agree | bootstrap.sql:17-50 | Timeouts: decided in P-4. CREATE ON DATABASE: acceptable (P-5). partman README grants: acceptable (P-5). SA's nit agreed (advisory): `USAGE ON SCHEMA ops` only for `jobs` (needed for the wrapper), not api/worker/readonly (bootstrap.sql:50). SA's evidence (their run): children created by maintenance inherit the template reloptions and the default privileges on 5.5.0/17.11. My P-1/P-2 findings are not in SA-9 and stand |
| 2026-10-16 | SA cross-review of IE-10 | 84c58a0..52e059f | P-1, P-2, P-4, I-5, P-9 | system-architect agrees with all (e32b90b) | — | B25 now a fail in SA's log; B27 test to raise premake, run the wrapper as jobs, and assert on the new child (also guards P-1) |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | D-3 runtime deps | **fail (blocking)** | Dockerfile:23-25 | `pnpm install --prod --offline` over the build stage's node_modules removed the links but left the dev toolchain in `node_modules/.pnpm` (testcontainers, vitest, vite, eslint, typescript; 288 MB of the 490 MB image). Fix: `rm -rf node_modules apps/*/node_modules packages/*/node_modules` before the prod install, or start prod-deps from a clean stage (self: `docker run … ls /app/node_modules/.pnpm`) |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | C-11 startup race | **fail (blocking, one flag)** | docker-compose.yml:42-45 | `pg_isready` without `-h` uses the Unix socket, which the official image's temporary init server answers while `/docker-entrypoint-initdb.d` (the bootstrap) is still running and TCP is closed. `migrate` can then start early, fail, and api/worker never start. Use `pg_isready -h 127.0.0.1 -U postgres -d postwoman`. Passed twice for the engineer (pasted), so it's a race, not a constant failure (self, by reading) |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | C-8 S3 stand-in | **open (PM decision)** | — | MinIO images gone (self: `docker manifest inspect minio/minio` fails; `bitnamilegacy/minio` and `chrislusf/seaweedfs` resolve). Recommend SeaweedFS, pinned; acceptance below |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | D-1/D-2 token | pass | Dockerfile:14-18; docker-compose.yml:68-70, 140-142 | Self: 0 hits in `docker history --no-trunc`; literal token absent from the whole image filesystem; no /root/.npmrc |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | D-4 non-root | pass | Dockerfile:30-32 | Self: uid 1000(node); /app not writable |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | D-5/C-9 one image | pass | docker-compose.yml:9-11, 66-70, 127-132 | One app build (on `ses`); `web` uses the build stage for Vite dev only, accepted (self: `docker compose config`) |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | D-6/D-7/D-9 | pass | Dockerfile; .dockerignore | No AWS CLI or .env entrypoint; ignores legacy/reference/docs/.env*; pinned tags (self) |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | D-8 signals | pass locally / note for ECS | docker-compose.yml:12 | `init: true` is compose-only; ECS task definitions need `linuxParameters.initProcessEnabled = true` (added to infra.md §13) |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | C-1/C-2 | pass | docker/postgres/Dockerfile:4; docker-compose.yml:36-40 | Self: pg_partman 5.5.0; bootstrap via initdb.d |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | C-3 | pass | docker-compose.yml:49 | Self: `config get maxmemory-policy` = noeviction |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | C-4 | pass (TLS in S-007) | docker-compose.yml:18 | REDIS_URL from config |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | C-5 | pass | docker/elasticmq.conf:4-13 | Self: both queues listed; VisibilityTimeout 60; RedrivePolicy to the DLQ with maxReceiveCount 5 |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | C-6 | pass | packages/testkit/src/fake-ses.ts:45-88; scripts/smoke-email.mjs | Self: smoke script OK against the running stack (MessageId 68d0e2e8…). Advisory: a malformed JSON body throws in the async handler (fake-ses.ts:46) and can crash the server; wrap in try/catch and return 400 |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | C-10 | pass | docker-compose.yml:104-125 | Documented `--profile split-workers up --scale worker=0` (accepted shape). Split run pasted, not run by me |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | C-12 | pass | docker-compose.yml:13-18, 41, 96 | Only schema names on app services; host-port overrides are compose interpolation only. When S3/SES code lands, app services need `AWS_REGION`, `AWS_ENDPOINT_URL_*` and dummy credentials |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | C-13 | open → S-007 | — |  |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | C-14 | pass | docker-compose.yml:20-23, 82-85, 92-95, 121-124 | Each service connects as its own role (self: config) |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | C-16/C-17 | pass | docker-compose.yml | Placeholder secrets only; all ports on 127.0.0.1 (self) |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | advisory: api ← redis | advisory | docker-compose.yml:97-98 | api uses Redis but depends only on migrate; add `redis: service_healthy` |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | advisory: runtime contents | advisory | Dockerfile:31 | Runtime carries sources, tests, testkit (fake SES), docs files. Fine for now; trim when convenient |
| 2026-10-16 | IE-8 | 7afe2ee..bddbed9 | evidence | — | — | Not run by me: `down -v` + `up` from empty volumes, split-workers run (both pasted). I didn't restart the engineer's running stack; checks ran against it read-only |
| 2026-10-16 | IE-8 (C-8) | ff36241..1e42af9 | C-8 SeaweedFS | pass | docker-compose.yml:66-91; docker/seaweedfs/s3.json; scripts/smoke-s3.mjs | Self: pinned `chrislusf/seaweedfs:4.48`; s3-init exited 0; I ran `pnpm smoke:s3` against the running stack and all 5 checks passed (buckets, presigned PUT, presigned GET with content-disposition, 5 MiB multipart, CORS preflight). Port on 127.0.0.1; master not published |
| 2026-10-16 | IE-8 (C-8) | ff36241..1e42af9 | C-8 local-only differences | noted | docker-compose.yml:69 | CORS is server-wide (prod: per-bucket CORS, now in infra.md §1); static admin identity local/localsecret (prod: task roles) |
| 2026-10-16 | IE-8 (C-8) | ff36241..1e42af9 | C-8 follow-up | advisory | docker-compose.yml | When the first S3 story lands: app services `depends_on: s3-init: service_completed_successfully`, and config keys `S3_BUCKET_*`, `S3_FORCE_PATH_STYLE`, `AWS_ENDPOINT_URL_S3` |
| 2026-10-16 | IE-8 (C-8) | ff36241..1e42af9 | checksum finding | adopted | scripts/smoke-s3.mjs:21-23 | `requestChecksumCalculation: 'WHEN_REQUIRED'` for presigning clients, recorded in infra.md §1 |
| 2026-10-16 | IE-10 re-review | a8b7eed | P-1, P-2, P-3, P-4, P-5, I-5, SA nit | **pass** | 0002_partitioning.sql:32-35; bootstrap.sql:17-50; package.json:14 | Self, on a fresh `iereview` compose project (Postgres from docker/postgres + the built image's migrate): part_config shows infinite_time_partitions = t for both, premake 3/4, events 30 days dropped; role settings match infra §3; postgres is a member of migrator; ops USAGE for jobs only; `ops.run_partition_maintenance()` runs as jobs; check_default = 0. Project torn down with `down -v` |
| 2026-10-16 | IE-8 re-review | e660317 | D-3, C-11, fake SES 400 | **pass** | Dockerfile:24-27; docker-compose.yml:42-44; fake-ses.ts | Self: image 318 MB, 0 dev packages in node_modules/.pnpm, uid 1000, 0 token hits in history. Fake SES fix seen in the diff only |
| 2026-10-16 | IE-9 re-review | e660317 | I-8, I-9, I-11, persist-credentials | **pass** | ci.yml:13, 20-21, 59-81; package.json:19-21 | Image job builds via a root script with the BuildKit secret, no push; gitleaks v8.30.1 over history with --redact. Advisory: the `image` and `secrets` jobs have no setup-node, so pnpm runs on the runner's default Node; add setup-node as in the other jobs. Watch the first real run for git's 'dubious ownership' check inside the gitleaks container on Linux runners |
| 2026-10-16 | deferred, accepted | — | api ← redis (with S-010); runtime trimming; NOSUPERUSER bootstrap test (not possible locally); C-13/P-9 (S-007); P-10 (future) | accepted | — | Reasons given by the engineer are fine |
| 2026-10-16 | evidence | dd0c013 | full clean-clone up, smoke:email, smoke:s3, split-workers | pasted | — | From the engineer. I ran smoke:email and smoke:s3 myself earlier, against bddbed9 and 1e42af9 |
| 2026-10-16 | IE-11 | — | infra.md §12 | done | infra.md §12 | Rewritten to match the built compose, image and CI |

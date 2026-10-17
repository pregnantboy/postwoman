# infra-expert Sprint 2 checklist (IE-13, IE-14) and review log (IE-13..IE-16)

Owner: infra-expert. Date: 2026-10-17. Branch `build/sprint-2`.

Covers **S-008** (FE-13: compose, testkit, local init script, config keys) and **S-007** (FE-14: TLS
DB/Redis clients, URL secret format), checked against `infra.md` §3, §5, §9, §12, `architecture.md`
§5.4, §7.3, §8.2 and D-046, D-050, D-051, D-052. Same protocol as Sprint 1
(`notes/infra-expert-sprint1-checklist.md`): **Blocking** fails the review until fixed or disputed to
PM; **Advisory** doesn't. I review only the commit range the engineer sends; verdicts with `file:line`
go in the log at the bottom, evidence marked **(self)** or **(pasted)**.

## 0. One fact that drives S-008 and S-007

`node_modules/.pnpm/pg@8.23.1/node_modules/pg/lib/connection-parameters.js:57-60` merges the parsed
`connectionString` **over** the explicit config (`Object.assign({}, config, parse(connectionString))`).
So a URL carrying `?options=…` or `?sslmode=…` silently overrides whatever the app passes as
`options` or `ssl`. `infra.md` §3 promises `DB_OPTIONS` overrides the URL; that only holds if the
client strips those params, or parses the URL into discrete fields and never passes
`connectionString`. Also `pg-connection-string@2.14.1` (`index.js:139-153`) aliases `require`/`verify-ca`
to `verify-full` but accepts `no-verify`, so a hand-edited secret could turn off certificate checks
and `rds.force_ssl = 1` would not notice (it only requires TLS, not verification).

## Out of scope this sprint

- IAM DB auth (dropped, D-051). Per-service DB roles (dropped, D-046/D-050).
- `audit_log` / `suppression_policy` grants (S-004, FE-15; SA-14 reviews). I only check they are in
  migrations, not in the init script.
- WAF and Redis key design for OTP (IE-15, after SA-15).

## A. S-008 local users, pg_partman script, compose, testkit (IE-13)

| ID | Check | Source | Blocking | How to verify |
|---|---|---|---|---|
| D-1 | `packages/core/src/db/bootstrap.sql` and `docker/postgres/local-passwords.sql` are gone (or emptied of roles): no `CREATE ROLE` for `migrator`/`api`/`worker`/`jobs`/`readonly`, no `ALTER ROLE … SET` timeouts, no `rds_iam` | D-046, D-050(1,5), D-051(3) | yes | `git grep -nE "rds_iam\|ALTER ROLE .* SET\|'(api\|worker\|jobs\|readonly\|migrator)'"` over the range |
| D-2 | Two init files, in this order, mounted into `/docker-entrypoint-initdb.d`: (1) a **local-only** users file that creates `migrator_user` and `server_user` with `LOGIN PASSWORD` (local passwords, marked local-only; these users already exist in AWS); (2) the pg_partman script. Order matters: the script grants to `migrator_user` | D-050, infra §12 | yes | read compose mounts and file names |
| D-3 | The pg_partman script is **one file** whose SQL equals the `infra.md` §9 block (same statements; comments may differ). Compose mounts it and the Testcontainers setup reads the same path. Its repo path is reported to me so §9 and §12 can name it (IE-16) | infra §9, D-051(2) | yes | `diff` the file against the §9 block; grep testkit for the path |
| D-4 | The local users file is the only thing the human does **not** run in AWS. It holds no grants, no extension, no schema; it must not grant `rds_superuser`-like powers (no `SUPERUSER`, `CREATEROLE`, `CREATEDB`). Optional: make `migrator_user` own the database locally only if the human confirms the same in AWS (otherwise rely on the §9 `GRANT CREATE, TEMPORARY ON DATABASE`, which is what AWS gets) | D-050(1), infra §9 "Check first" | yes | read file; `\du` locally |
| D-5 | No migration contains `CREATE EXTENSION`, `CREATE ROLE`, `ALTER ROLE` or `ALTER SYSTEM`. Schema `ops`, `create_parent`, the `ops.run_partition_maintenance()` wrapper (owned by `migrator_user`, `EXECUTE` to `server_user`), DML grants and `ALTER DEFAULT PRIVILEGES IN SCHEMA public` (no `FOR ROLE`) are in migrations run as `migrator_user` | D-050(3,4), infra §9 | yes | `git grep -nE "CREATE EXTENSION\|CREATE ROLE\|ALTER ROLE\|ALTER SYSTEM" packages/core/src/db/migrations` = empty |
| D-6 | Migrations apply from scratch as `migrator_user` on a database where only the §9 script has run (the AWS starting state). The int test proves it: superuser runs users + script, then `migrate.ts` as `migrator_user`, then queries as `server_user` | D-050, FE-13 DoD | yes | read `migrate.int.test.ts`; pasted int output |
| D-7 | pg_partman major is still asserted as 5 (Aurora 17.10+ ships 5.4.3; the local image has 5.5.0) | infra §1, §12 | yes | int test assertion |
| D-8 | Testkit `client()` accepts `'postgres' \| 'migrator_user' \| 'server_user'` only; no leftover role names | D-046 | yes | read `packages/testkit/src/postgres.ts` |
| D-9 | **Config keys:** `DATABASE_URL`, `DATABASE_READ_URL`, `DB_OPTIONS`, `DB_POOL_MAX` in the one Zod schema; `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` removed from the schema and compose. URLs are required (no localhost default in production) and never printed in errors | infra §3, §5, §12; FE-13 DoD | yes | read `packages/core/src/config.ts`; `config.test.ts` |
| D-10 | **`DB_OPTIONS` really wins.** It is passed as `options` to both pools and overrides any `options` in either URL (see §0). Test: `DATABASE_URL=…?options=-c%20statement_timeout%3D1s` plus `DB_OPTIONS=-c statement_timeout=30s` gives `SHOW statement_timeout` = `30s` on the writer **and** reader pool | infra §3, §0 | yes | int test, or pasted `SHOW` output |
| D-11 | Compose sets `DB_OPTIONS` per service to the `infra.md` §3 values exactly: `api` and `worker-send` the api value; `worker` (`--role=all`) and `worker-jobs` the jobs value; `migrate` the migrate value. `migrate` uses the `migrator_user` URL; every other app service uses `server_user` URLs | infra §3, §12 | yes | `docker compose config` and `docker compose --profile split-workers config` (self) |
| D-12 | Locally `DATABASE_READ_URL` points at the same server as `DATABASE_URL`, and the reader pool **exists** (arch §5.4: same code path everywhere; no "if no read URL use writer" branch that hides a missing reader in AWS) | arch §5.4 | yes | read `core/db/client.ts`, compose |
| D-13 | Pool sizes from config: writer about 10, reader about 5 per task (SA C17). Totals stay inside infra §3 sizing (about 160 writer connections at max scale against about 1,700 `max_connections`) | infra §3, §9 | advisory | read client |
| D-14 | Compose still: one image, postgres healthcheck on TCP, ports on `127.0.0.1`, `POSTGRES_HOST_PORT` override, placeholder secrets only | infra §12, Sprint 1 C-9/C-16/C-17 | yes | `docker compose config` (self) |
| D-15 | Seed creates no agency, domain or whitelist rows (D-052) and still refuses to run in production | D-052, infra §12 | yes | read `seed.ts` |
| D-16 | **Squash (D-054(1)):** migrations 0000-0003 are one fresh `0000` naming only `migrator_user`/`server_user`; the old files and their journal entries are gone (drizzle `meta/_journal.json` has one entry); `drizzle-kit check` clean. README and the PR message tell developers to run `docker compose down -v` once (initdb.d only runs on an empty volume; old volumes hold the `migrator`-owned tables). From an empty volume, `docker compose up` succeeds **twice in a row** (second run: `migrate` is a no-op) | D-054(1), SA C1, C4 | yes | read `migrations/`, journal, README; pasted `up` output from `down -v` |

## B. S-007 TLS clients and the URL secret format (IE-14)

### Proposed secret format (to agree with the engineer; final goes in `infra.md` §5 at IE-16)

| Config key | Kind (prod) | Value |
|---|---|---|
| `DATABASE_URL` | Secrets Manager, **plain string** (not JSON) | `postgresql://server_user:<percent-encoded password>@<cluster endpoint>:5432/postwoman` (for `migrate`: `migrator_user`, same endpoint) |
| `DATABASE_READ_URL` | same | `postgresql://server_user:<pw>@<reader endpoint>:5432/postwoman` |
| `DB_SSL_ROOT_CERT` (name to agree) | plain env | Path of the RDS CA bundle in the image. Set → `ssl: { ca, rejectUnauthorized: true }` (verify-full, Node checks the hostname); unset → no TLS (local default). The schema **requires it when `NODE_ENV=production`** |
| `DB_OPTIONS` | plain env | per service, `infra.md` §3 |
| `REDIS_URL` | Secrets Manager, plain string | `rediss://<rbac user>:<percent-encoded password>@<primary endpoint>:6379`. Replaces the separate "ElastiCache RBAC password" secret in §5 |

Why TLS in config, not in the URL: §0 (URL params override the config, and a secret edited to
`sslmode=no-verify` would disable verification without any server-side error), and the secret
shouldn't need to know a file path inside the image. This differs from `architecture.md` §8.2 ("the
URLs use `sslmode=verify-full` … `sslrootcert`"); if agreed, system-architect aligns §8.2.

Notes for the human (go into `infra.md` §5 at IE-16):
- Percent-encode the generated password when building the URL, or generate it without `@:/?#%&=`.
- ECS `secrets.valueFrom` is the secret ARN with no `:json-key::` suffix.
- Confirm the **existing** Aurora cluster's CA (`describe-db-instances` → `CACertificateIdentifier`).
  The default for new instances is `rds-ca-rsa2048-g1`; the regional bundle covers all three G1 CAs.
- ElastiCache: disable the `default` user; the app's RBAC user gets the access string agreed in E-7.

### Checks

| ID | Check | Source | Blocking | How to verify |
|---|---|---|---|---|
| E-1 | The image ships the **ap-southeast-1 regional bundle** (`https://truststore.pki.rds.amazonaws.com/ap-southeast-1/ap-southeast-1-bundle.pem`, root CAs only, per `docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/UsingWithRDS.SSL.html`), committed to the repo (public file; no build-time download), copied into the runtime stage, readable by uid 1000 | infra §1, arch §8.2, S-007 AC | yes | read Dockerfile; `docker run … ls -l <path>` (pasted) |
| E-2 | Config rejects either DB URL if it has **any query string** (`?`), with an error naming the key, not the value. No denylist of param names: a percent-encoded password never contains a raw `?`, so a URL can't weaken TLS or override `DB_OPTIONS`/`PGOPTIONS` (agreed with system-architect, arch §8.2) | §0 | yes | unit test: `…/postwoman?sslmode=no-verify` is refused |
| E-3 | With `DB_SSL_ROOT_CERT` set, both pools use `rejectUnauthorized: true` and the bundled CA; no `rejectUnauthorized: false` anywhere in `packages/` or `apps/` | arch §8.2 | yes | `git grep rejectUnauthorized` |
| E-4 | TLS test against a TLS-enabled local Postgres: a test CA signs a server cert for the container hostname; (a) connect succeeds with that CA; (b) **fails** with a different CA; (c) **fails** when the hostname doesn't match the cert (proves verify-full, not verify-ca). Server forces TLS (`hostssl` only, like `rds.force_ssl`) so a plain connect fails | S-007 AC | yes | int test + pasted output |
| E-5 | SQLSTATE `25006` on a pooled client: the client is released with an error (`client.release(err)`, so the pool destroys it) and the query is retried once on a fresh client; other errors aren't retried. Writes only retry when the whole transaction is retried (no half-done transaction replay) | arch §7.3 | yes | unit test with a fake 25006 |
| E-6 | `REDIS_URL` with `rediss://` enables TLS with Node's default trust store (ElastiCache in-transit certs chain to public roots, so **no Redis CA config key in prod**). The local TLS test injects its self-signed CA test-only (factory option or `NODE_EXTRA_CA_CERTS`), not through a prod config key | infra §1, §5 | yes | read Redis factory and test |
| E-7 | Local TLS Redis test runs `noeviction`, `requirepass` off, an ACL user with the **same access string** the human will give the ElastiCache RBAC user (proposed `on ~* &* +@all`; narrow later), and the `default` user disabled. BullMQ Pro queue add + worker process + a session `SET`/`GET` succeed as that user; a connect without the password fails | infra §1, §4.3 | yes | int test + pasted output |
| E-8 | One Redis factory for BullMQ and sessions/rate limits; workers use `maxRetriesPerRequest: null` (BullMQ requirement for blocking connections), the api's non-blocking client doesn't | BullMQ, infra §1 | yes | read factory |
| E-9 | Errors and logs never print URLs or passwords (config errors name keys only, as today) | infra §5 | yes | read config, logger redaction |
| E-10 | Compose stays plain TCP by default (TLS is config-driven, off locally); the TLS containers exist only in tests or an opt-in profile | S-007 AC, infra §12 | yes | `docker compose config` (self) |

## C. IE-15: ops view of S-010/S-011 (SA checklist F, D-054(2))

D-054(2) limits: per email 5 sends and 10 failed verifies per hour; per IP 100 sends and 200 verifies
per 15 min. I agree with the numbers. These are ops additions; they are checked in FE-16/FE-17 ranges.

| ID | Check | Source | Blocking | How to verify |
|---|---|---|---|---|
| R-1 | **Client IP.** `trust proxy` comes from config as a hop count (proposed key `TRUST_PROXY_HOPS`: `1` in AWS for the ALB, `0` locally). The WAF adds no hop. Without it every request has the ALB's IP, so the per-IP limit becomes one global bucket, and `express-session` won't set a `Secure` cookie because `req.secure` is false behind the TLS-terminating ALB (SA F6, F12) | infra §1, §3 | yes | config schema; test with a forged `X-Forwarded-For` |
| R-2 | **Check order.** Per-IP and global counters are checked **before** any per-email key or `otp:` key is written, so a flood over many random addresses creates no per-email keys. The `.gov.sg` check (SA F4) also runs before any per-email key; a rejected address counts only against the per-IP limit. Every key is set with its TTL in the same atomic step (`SET … EX NX` + `INCR`, or Lua); a key without a TTL never leaves Redis under `noeviction` | infra §1 (`noeviction`), §7 memory alarm | yes | read limiter; test that a 429 at the IP limit leaves no `otp:`/per-email key |
| R-3 | **Global OTP ceiling** (ruled D-056: config, default 3,000 sends per 10 min, PROPOSED until Q-012; alarm in infra §7). OTP mail shares `rl:ses:other` (90/s) with the transactional API, test sends and digests (infra §9). With D-052 anyone can mail an OTP to any `.gov.sg` address, and a botnet spread over many IPs gets past the per-IP limit. Then OTP floods starve transactional integrators, and hard bounces from made-up `.gov.sg` addresses build up on the **one shared sender**. An SES bounce-rate review or pause stops every campaign. At the ceiling, send-OTP returns 429 with the normal copy; existing sessions are unaffected. | infra §6, §9; D-052, D-056 | yes | config; unit test |
| R-4 | **Metrics.** The app emits an `otp_sent` count and a `rate_limited` count by limiter (ip, email, global). Alarms (infra §7, IE-16): `otp_sent` over 5× its 7-day same-hour baseline; the global ceiling hit; SES bounces on OTP mail (OTP sends carry SES message tag `kind=otp`, so ingest can count them) | infra §7 | advisory (alarms are the human's Pulumi) | read emitter |
| R-5 | **Keys hold no raw emails.** Per-email keys and `otp:` use `sha256(normalised email)` (SA F4 normalisation first), so `MONITOR`, slowlog and RDB snapshots carry no addresses. Same idea as SA F11 for session ids | infra §11 (personal data) | advisory | read key builders |
| R-6 | **OTP HMAC key** (SA F2) is its own Secrets Manager secret `postwoman/<env>/api/otp-hmac-key`, injected into `api` only; not the session signing key. Rotation drops OTPs in flight (10 min), which is acceptable | infra §5 | yes | config schema names it |
| R-7 | **Memory bound.** Each OTP key and limiter key is about 100-200 B. At the WAF cap (R-8) and the global ceiling, the OTP state stays in the low MB. Sessions are about 1 KB each, with TTL ≤ 12 h and `user_sess:*` bounded (SA F18). No resize needed; the existing ElastiCache memory alarm (> 60%) covers it | infra §1, §7, §9 | no | estimate |
| R-8 | **WAF** (infra §1, the human's Pulumi): one rate-based rule on the OTP routes. Aggregate by IP, evaluation window 300 s (WAF allows 60/120/300/600 s and a limit ≥ 10, `docs.aws.amazon.com/waf/latest/developerguide/waf-rule-statement-type-rate-based-high-level-settings.html`), limit **300**, scope-down `POST` and path prefix `/api/auth/` (exact path from FE-16), action Block with a custom 429. The app allows at most 100 + 200 = 300 OTP requests per IP per 15 min, so WAF never blocks an IP the app would still serve, and the user sees the app's friendly 429 first. The custom 429 has a JSON body; no CAPTCHA or Challenge action, which breaks SPA `fetch` calls. Also add one looser site-wide per-IP rate rule. Run both in **Count** mode in staging first, then Block. WAF can't do 15-minute windows or per-email keys, so it is only an outer flood cap | infra §1 | no (Pulumi) | — |

## Review log

| Date | Item | Range | Verdict | Findings (file:line) | Evidence |
|---|---|---|---|---|---|
| 2026-10-17 | IE-13 S-008 | 1947258, 0bbe68f | **Pass except D-16** | **Pass:** D-1 (bootstrap.sql, local-passwords.sql removed). D-2 (`docker-compose.yml:44-45`: 01 local-users, 02 pg-partman). D-3 (`packages/core/src/db/pg-partman.sql` statements identical to the infra §9 block by diff; `packages/testkit/src/postgres.ts` reads both files). D-4 (`docker/postgres/local-users.sql:3-4`: plain `CREATE USER`, no attributes or grants). D-5 (`0000_init.sql` has no CREATE EXTENSION/ROLE, ALTER ROLE/SYSTEM; wrapper `:352-364`, grants `:368-376`). D-6/D-7 (`migrate.int.test.ts:16-21` migrations twice as `migrator_user`, `:134` partman major 5). D-8 (`postgres.ts:17`). D-9/D-10 (`config.ts:5` rejects any `?`, `config.test.ts:20` covers sslmode/sslrootcert/options; `migrate.int.test.ts:105-117` DB_OPTIONS on both pools, reader read-only). D-11 (compose config table below). D-12 (`client.ts` `createDb` throws without the read URL). D-13 (writer 10, reader 5). D-14 (ports 127.0.0.1, one app image). D-15 (`seed.ts:15`). **Fail D-16:** `0001_suppression_policy_seed.sql`, `0002_partitioning.sql`, `0003_d052_cleanup.sql` and `meta/0001-0003_snapshot.json` are still tracked. They are harmless at runtime because the journal has one entry, but they mislead anyone reading the migrations. Fix: `git rm` them (the engineer's sandbox denied it; needs main or the human). **Advisory A-1:** `DB_OPTIONS` is optional (`config.ts:19`). A task definition that forgets it runs api/workers with no statement or transaction timeout (only the cluster-wide 60 s idle-in-transaction remains). Require it when `NODE_ENV=production`, like `DB_SSL_ROOT_CERT` (SA D5); can land with S-007 | (self) `docker compose --profile split-workers config`: api/worker-send = api value, worker/worker-jobs = jobs value, migrate = migrate value + `migrator_user` URL, the others `server_user` with both URLs. (pasted) lint, typecheck, db:check, unit 27, int 34, `up --wait` from empty + second migrate no-op |
| 2026-10-17 | IE-14 S-007 | 9867d60 | **Pass** | E-1: `packages/core/certs/rds-ap-southeast-1-bundle.pem` holds exactly 3 self-signed roots (`CN=Amazon RDS ap-southeast-1 Root CA RSA2048 G1` to 2061, `RSA4096 G1` and `ECC384 G1` to 2121), sha256 `3c696020…ee979`; `Dockerfile` prod-deps `chmod -R a+rX packages/core/certs`. E-2: `config.ts:5`, `config.test.ts`. E-3: `client.ts` `ssl()` `rejectUnauthorized: true`, production requires `DB_SSL_ROOT_CERT` (`config.ts` superRefine). E-4: `client.int.test.ts` (right CA, wrong CA, hostname mismatch, plain refused under `hostssl`). E-5: `client.ts` `healOnFailover`/`retryStale` evict the client on 25006, `withTx` retries the whole transaction, other errors are not retried. E-6: `redis.ts`: `rediss://` gives `tls: true` in ioredis 6 (`Redis.js:707-719`), so Node's trust store and SNI from the host; `ca` is a factory option for tests only. E-7: `packages/testkit/src/redis.ts`: TLS-only, noeviction, `default off`, `app on ~* &* +@all`; `apps/worker/src/redis.int.test.ts` covers a wrong password and the default user. E-8: `blocking` gives `maxRetriesPerRequest: null`, the request path gets 1 retry and a 2 s command timeout. E-9, E-10 pass. **Advisory:** A-1 still open (`DB_OPTIONS` not required in production). A-2: `pool.on('error', () => {})` swallows idle-client errors; log them at `warn` without the URL so a failover shows up in the logs. A-3: I can't fetch `truststore.pki.rds.amazonaws.com` (fetch is limited to AWS docs), so the human should check the committed bundle's sha256 against a fresh download | (self) cert inspection with openssl, ioredis source read. (pasted) lint, typecheck, db:check, unit 27, int 34, image `ls -l` of the bundle |
| 2026-10-17 | CI `e2e` job (editor engineer, S-031a) | 247e046 | **Pass** | `.github/workflows/ci.yml` e2e job: the action SHAs are the same pins as `check`, `persist-credentials: false`, the workflow-level `contents: read` applies, `timeout-minutes: 15`, and the token is only on the install step. `apps/web/playwright.config.ts`: `vite preview` on 127.0.0.1:4173, no secrets or AWS in env; web has no workspace-package deps, so no prior build is needed. **Advisory:** E2E-1 `trace: retain-on-failure` is lost in CI without an `actions/upload-artifact` step (pinned SHA, `if: failure()`, short `retention-days`). E2E-2 optionally cache `~/.cache/ms-playwright` keyed on the Playwright version | (self) read only; CI not run |
| 2026-10-17 | CI `e2e` follow-up | c71d9e1 | **E2E-1 closed** | `ci.yml`: `actions/upload-artifact` pinned by SHA (v7.0.2), `if: failure()`, `apps/web/test-results`, 7 days. E2E-2 deferred by the engineer (add if install is slow) | (self) read |
| 2026-10-17 | IE-13 D-16 re-check | 4c4461c | **Pass; IE-13 closed** | Only the six orphaned paths removed; `migrations/` now holds `0000_init.sql`, `meta/0000_snapshot.json`, `meta/_journal.json` (one entry); no references to 0001-0003 left in `packages/` or `README.md` | (self) `git ls-tree`, `git grep` |

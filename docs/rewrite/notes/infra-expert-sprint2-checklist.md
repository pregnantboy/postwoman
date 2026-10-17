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
| D-13 | Both pools use `DB_POOL_MAX` (10 per task, infra §3 sizing assumes 10 writer per task; the reader pool adds up to 10 more on the reader, which is fine against ~1,700 `max_connections`) | infra §3, §9 | advisory | read client |
| D-14 | Compose still: one image, postgres healthcheck on TCP, ports on `127.0.0.1`, `POSTGRES_HOST_PORT` override, placeholder secrets only | infra §12, Sprint 1 C-9/C-16/C-17 | yes | `docker compose config` (self) |
| D-15 | Seed creates no agency, domain or whitelist rows (D-052) and still refuses to run in production | D-052, infra §12 | yes | read `seed.ts` |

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

## C. IE-15 placeholder

Filled in after SA-15 lands in `notes/system-architect-sprint2-checklists.md`: rate-limit key design
and TTLs, Redis memory under `noeviction` (every OTP/rate-limit/session key must carry a TTL), WAF
rate-based rules on the OTP endpoints (infra §1).

## Review log

| Date | Item | Range | Verdict | Findings (file:line) | Evidence |
|---|---|---|---|---|---|

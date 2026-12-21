# FE-151: buildability review of the Railway demo plan (SA-75)

**Verdict: buildable with changes.**

- Reviewed: `docs/rewrite/notes/system-architect-demo-railway.md` (SA-75, commit 177671cc), for S-165 and D-221.
- Read: `Dockerfile`, `Dockerfile.vercel`, `vercel.json`, `packages/core/src/demo/vercel-files.test.ts`,
  `packages/core/src/config.ts` and `config.test.ts`, `apps/api/src/demo.int.test.ts`, `apps/api/src/main.ts`,
  `apps/api/src/app.ts`, `apps/worker/src/main.ts`, `apps/worker/src/jobs.ts`, `packages/core/src/db/migrate.ts`,
  `packages/core/src/demo/seed.ts`, `packages/core/src/redis.ts`, `packages/core/certs/README.md`, `docs/vercel-demo.md`.
- Railway docs I re-read on 2026-12-21 (as markdown, `https://docs.railway.com/<page>.md`): `deployments/restart-policy`,
  `networking/public-networking/specs-and-limits`, `builds/dockerfiles`, `deployments/start-command`, `variables/reference`.
- No code or config changed. One local proof build ran (see §3). Its image is deleted.

The plan's shape is right. Two services, one Dockerfile, a start script, Neon and Tigris kept. The build works without
cache mounts: I proved it locally. The changes below are mostly about tests, checks the owner can't read, and things the
file list missed.

## Findings

### P0

None. Nothing in the plan stops the build or the start.

### P1

**P1-1. The client IP check (B-d) can pass while per-IP limits are open to forgery.** `apps/api/src/app.ts:57`
sets `trust proxy` to `TRUST_PROXY_HOPS` (1). Express then takes `req.ip` from the last `X-Forwarded-For` entry. Railway
documents only `X-Real-IP` (`networking/public-networking/specs-and-limits`, "Request Headers"). There are three cases:
- The edge appends the client to `X-Forwarded-For`. Today's code works.
- The edge sends no `X-Forwarded-For`. `req.ip` is the edge's address, so every tester shares one OTP bucket. B-d fails,
  as the plan says.
- The edge passes the client's own `X-Forwarded-For` through unchanged. `req.ip` is whatever the client wrote. B-d
  **passes** for a normal browser, but anyone can skip the per-IP OTP limit with one header.

The third case is the dangerous one, and the plan's B-d can't see it. **Fix (checklist):** replace B-d with a header
check the owner can read. The api logs request headers (`app.ts:61-75`).
1. Run `curl -s -H 'X-Forwarded-For: 203.0.113.9' -H 'X-Real-IP: 203.0.113.8' https://<name>.up.railway.app/api/auth/config`.
2. In the api's Railway log, find that request (`url: "/api/auth/config"`) and read `x-forwarded-for` and `x-real-ip`.
3. Pass: `x-real-ip` is your own IP, not `203.0.113.8`, **and** `x-forwarded-for` ends with your own IP.
4. If `x-real-ip` is right but `x-forwarded-for` is missing or ends with `203.0.113.9`: fail. Report it. It needs the
   code change below (Q5).

**Fix (code, only if B-d fails, Q5):** one middleware in `apps/api/src/app.ts`, right after line 57, under
`auth?.config.DEMO_MODE` only. It sets `req.headers['x-forwarded-for']` to `X-Real-IP`, or deletes it when `X-Real-IP` is
missing. With `TRUST_PROXY_HOPS=1`, `req.ip` is then Railway's value. Every caller reads `req.ip`, so this one place covers
OTP limits, unsubscribe limits and every audit row. Test: one case in `apps/api/src/demo.int.test.ts` (a forged
`X-Forwarded-For` is ignored, `X-Real-IP` lands in `audit_log.actor_ip`), plus one case with `DEMO_MODE` off that still
reads `X-Forwarded-For`. 2 files. Risk: low, demo only. It relies on Railway overwriting a client's `X-Real-IP`, which
step 3 above checks.

**P1-2. The sync test pins a file name that doesn't exist.** `Dockerfile.vercel:7` says `dockerfile-sync.test.ts`
keeps it in step. No such file is in git. The real test is `packages/core/src/demo/vercel-files.test.ts`. **Fix:** the
new header in `Dockerfile.railway` names `railway-files.test.ts`. The plan's rework of that test is right. One detail:
the cache-mount line in the `Dockerfile` follows the secret line (`Dockerfile:14-15`) but leads the other two `RUN`s
(`Dockerfile:23`, `:29`). So the test should compare the `Dockerfile` with every
`--mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store` fragment removed, and allow only the secret line to
become `ARG NPM_TASKFORCESH_TOKEN`. Keep both token checks (the `ARG` before `FROM build AS prod-deps`; no token in the
shipped stage).

**P1-3. The file list misses some files that describe Vercel mechanics.** These say things that will be false on
Railway. They aren't optional:
- `packages/core/src/config.ts:112-113` and `:247` (the `VERCEL_REGION` guard comments).
- `packages/core/src/demo/seed.ts:5` ("run by the Daemon's start command").
- `packages/core/src/demo/reset.ts:6` and `apps/worker/src/jobs.ts:26`, `:83-84`, `:135` (the plan names only `:83-84`).
- `packages/core/certs/README.md:9` and `:11` (the Neon PEM is "the Vercel demo's", with steps in the old setup note).
- `packages/core/src/config.test.ts:206` says "five production rules flip or relax". `PRODUCTION` already has six that
  read `DEMO_MODE`: `MAIL_FROM`, `S3_ENDPOINT`, `S3_PRESIGN_ENDPOINT`, `SES_ENDPOINT`, `MIGRATOR_DATABASE_URL`, `SCANNER`.
  So the Redis rule would be the **seventh**, not the sixth (SA-75 §2.2).
- `docs/vercel-demo.md` §6 (Deployment Protection) and §7 point at the old checklist IDs. The new page replaces both.

The rest, about 20 comments that only say "the Vercel demo" (`apps/api/src/app.ts:107`, `auth.ts:90`, `demo.ts:8`,
`spa.ts:45`, `unsubscribe-page.ts:36,180`, `apps/web/src/contact.ts:18`, `shell.tsx:69`, `routes.tsx:112`,
`LoginPage.tsx:26`, `demo/InboxPage.tsx:17`, `apps/worker/src/demo-sqs.ts:5`, `packages/contracts/src/demo.ts:1`,
`packages/core/src/demo/fake-ses.ts:4`, `demo/index.ts:1`, `demo/transport.ts:7`, `src/index.ts:24`,
`providers/mail.ts:147`, `config.task-envs.test.ts:83`, `scripts/demo-check-storage.mjs:1`, and the `vercel.app` fixture
in `apps/web/e2e/demo-screens.spec.ts:99`): one sweep commit, "the Vercel demo" to "the demo". No behaviour changes.

**P1-4. Three owner checks can't be read as written (§7).** See §9 below for each one. In short:
- A1-a: the docs show a banner only for the root `Dockerfile`. They don't say what Railway prints for a custom path.
- B-j: neither `SIGTERM` handler logs anything (`apps/api/src/main.ts:34-40`, `apps/worker/src/main.ts:112-119`).
  "The old one's log ends cleanly" has nothing to look for.
- B-l: "still in the scheduler list" gives no command.

### P2

**P2-1. During migrate and seed, `sh` is PID 1 and ignores `SIGTERM`.** I proved this in the image: a `docker stop -t 3`
during a non-`exec` step waited the full 3 s and ended with exit 137 (killed). Vercel's Daemon had the same gap. A
migration runs in a transaction, so a kill only rolls it back. No fix needed. I note it so B-j isn't run while the worker
is still migrating.

**P2-2. The start command may get the image's `CMD` appended.** Railway says the start command replaces the image's
`ENTRYPOINT` (`deployments/start-command`). The image has `ENTRYPOINT ["docker-entrypoint.sh"]` (from `node:24`) and
`CMD ["node","apps/api/dist/main.js"]`. Docker clears `CMD` when you replace the entrypoint. Railway doesn't say what it
does. The sketch is safe either way, because it reads only `$1`. **Fix:** keep it that way, and say so in a comment.

**P2-3. B-k is less risky than the plan says.** The restart-policy page says `Always` restarts "every time it stops,
regardless of the reason". So a clean `exit(0)` is covered on paper. Keep B-k as a check, but it is no longer one of the
"least sure" items.

**P2-4. B-h ("idle Redis use") was about Upstash's per-command billing.** With Railway Redis it's just memory and CPU on
the usage page. Reword it, or drop it if the PM agrees on Q2.

## Answers to the nine questions

### 1. The list of changes

Complete after P1-2 and P1-3. Files I would touch:

| # | File | Change | Risk |
|---|---|---|---|
| 1 | `packages/core/src/config.ts` | `VERCEL_REGION` guard becomes `RAILWAY_REPLICA_REGION`. The Redis rule if Q2 is yes. Comments | Medium: production config path. Covered by tests 2-3 |
| 2 | `packages/core/src/config.test.ts` | Guard tests, Redis tests, fixture origin, the "five" comment | Low |
| 3 | `apps/api/src/demo.int.test.ts` | `VERCEL_REGION` becomes `RAILWAY_REPLICA_REGION`, `vercel.app` becomes `up.railway.app` | Low |
| 4 | `Dockerfile.vercel` to `Dockerfile.railway` | `git mv`, drop three cache mounts, new header | Low: AWS never uses it. Proven locally (§3) |
| 5 | `packages/core/src/demo/vercel-files.test.ts` to `railway-files.test.ts` | Rework (P1-2), plus checks on the start script | Low |
| 6 | `scripts/railway-start.sh` | New (§2) | Medium: it starts both services. Tested by 5 and by B-a |
| 7 | `vercel.json` | Delete | Low |
| 8 | `apps/worker/src/main.ts` | Comment at `:53`. A shutdown log line (P1-4). `exit(1)` only if Q6 goes that way | Low |
| 9 | `apps/api/src/main.ts` | A shutdown log line (P1-4) | Low |
| 10 | `apps/worker/src/jobs.ts`, `packages/core/src/demo/seed.ts`, `packages/core/src/demo/reset.ts` | Comments (P1-3) | None |
| 11 | `packages/core/certs/README.md` | Neon PEM row and steps point at the new page | None |
| 12 | `packages/core/certs/neon-root.pem` | New, once the owner gives the Neon host (§8) | Low: if wrong, the demo fails closed with a TLS error |
| 13 | `docs/vercel-demo.md` to `docs/railway-demo.md` | Rewrite as the owner's page (SA-75 §7, with §9 below) | None |
| 14 | `README.md:41-44` | Section name and link | None |
| 15 | `docs/rewrite/notes/fullstack-engineer-demo-setup.md` | A "replaced by `docs/railway-demo.md`" line at the top | None |
| 16 | `apps/api/src/app.ts` | Only if B-d fails (P1-1, Q5) | Low |
| — | about 20 comment-only files (P1-3) | One sweep commit | None |

Count: 17 files for S-165 itself (18 with the X-Real-IP change), plus the comment sweep. Tests: 3 test files change
(`config.test.ts`, `demo.int.test.ts`, `railway-files.test.ts`). About 6 test cases change and about 5 are new: 3 for
Redis, 2 for the start script, and 2 more in `demo.int.test.ts` if P1-1's code is needed.

Owned by others, to pass on: `docs/rewrite/ux/demo-screens.md:7,40` (ux-designer), as the plan says. `../postwoman-infra`
has no `VERCEL_REGION` (I grepped), so nothing there.

### 2. `scripts/railway-start.sh`

- **Matches today.** The worker branch is the `vercel.json` Daemon command word for word: the same
  `DATABASE_URL="$MIGRATOR_DATABASE_URL"`, the same `DB_OPTIONS`, `demo/seed.js`, then `exec node apps/worker/dist/main.js
  --role=all`. Splitting the `&&` chain over lines under `set -e` acts the same. The api branch is the image's `CMD`
  (`Dockerfile.vercel:44`), plus the `unset`.
- **`set -u` helps.** A missing `MIGRATOR_DATABASE_URL` stops the script before migrate, with the variable's name. That
  fails closed. `unset` of a variable that isn't set is fine in dash.
- **Signals work.** I ran an `sh -c 'set -eu; unset …; exec node -e …'` container from the built image. `docker stop -t 30`
  delivered `SIGTERM` to Node as PID 1. Node's handler ran, waited 2 s, and exited 0. Total: 3 s. Both apps install a
  `SIGTERM` handler (`apps/api/src/main.ts:34`, `apps/worker/src/main.ts:112`). So Node as PID 1 doesn't ignore it. The 30 s
  window then comes from `RAILWAY_DEPLOYMENT_DRAINING_SECONDS=30` (default 0, `variables/reference`).
- **A shell is there.** `/bin/sh` is `/usr/bin/dash` in the final image. The user is `node`. `/app/scripts/` ships, because
  `.dockerignore` doesn't exclude `scripts`. All four entry files (`apps/api/dist/main.js`, `apps/worker/dist/main.js`,
  `packages/core/dist/db/migrate.js`, `packages/core/dist/demo/seed.js`) and the migrations folder are in `/app`.
- **Start it with `sh scripts/railway-start.sh …`, as the plan says.** Then the file needs no exec bit. It only needs to be
  readable by `node`, and a git checkout gives 644.

### 3. `Dockerfile.railway` without cache mounts

- **The offline install works without the mount. Proven.** I made a scratch copy of `Dockerfile.vercel` with the three
  `--mount=type=cache` fragments removed. I built it from the repo with
  `docker build -f <scratch>/Dockerfile.railway --build-arg NPM_TASKFORCESH_TOKEN .`, with the token taken from my shell's
  env, the way CI gets it. A bare `--build-arg NAME` reads the value from the env, so it never appears on the command line.
  - `pnpm fetch` downloaded 1,006 packages into `/root/.local/share/pnpm/store` in the build layer.
  - `pnpm install --frozen-lockfile --offline` and the build passed, and so did both greps.
  - `prod-deps` ran `install --prod --offline`: "reused 342, downloaded 0".
  - Exit 0.
- **The token didn't leak.** Counted, never printed: 0 matches for its value in the build log, and 0 matches in the
  final image's `docker history --no-trunc` (for the value and for `TASKFORCE`). The final image's env has no token. I
  then deleted the image. The local BuildKit cache still holds the build stage. That is the same machine and token as the
  env it came from.
- **Limits of the proof.** It ran on arm64 with Docker 29. Railway may build for amd64, with its own builder. I didn't check the lockfile for native modules, so
  A1-a is still the real check. Without the mount, every Railway build downloads the store cold.
  That took about 11 s here.
- **The test:** see P1-2.
- **How anyone can repeat it without Railway:** the command above, with `NPM_TASKFORCESH_TOKEN` exported. Without the
  token, `pnpm fetch` fails with a 401. That is the same fail-closed result Railway would give.

### 4. Guard swap: `VERCEL_REGION` to `RAILWAY_REPLICA_REGION`

- Code: `packages/core/src/config.ts:248`, one line.
- Tests that change: `packages/core/src/config.test.ts:212` (fixture), `:271` (test name), `:275` (the refusal now names
  `RAILWAY_REPLICA_REGION`), and `apps/api/src/demo.int.test.ts:26`.
- **ECS refusal, both ways:**
  - Demo on ECS: `config.test.ts:274` sets `ECS_CONTAINER_METADATA_URI_V4` on a base that already has the Railway variable.
    It must still throw `ECS_CONTAINER_METADATA_URI_V4` alone. Unchanged by the swap, in production and development.
  - Not demo on ECS: `config.test.ts:279`. With `DEMO_MODE` off, ECS plus Singpass loads. Unchanged.
  - `config.task-envs.test.ts:84` (no AWS task sets `DEMO_MODE`) is unchanged.
- The variable is documented (`variables/reference`, "Railway-provided variables"). Whether Railway ignores a user-set
  value is unverified, as the plan says. The ECS guard and the opposite `MAIL_FROM` rule don't depend on it.

### 5. Redis: `redis://` for `*.railway.internal` only

- **Where:** `packages/core/src/config.ts:188`, the `REDIS_URL` row in `PRODUCTION`. `packages/core/src/redis.ts` needs
  nothing: ioredis connects in plain text for `redis://`.
- **How small:** one line. Compare the **parsed host name**, never the string, so `redis://evil.example/#.railway.internal`
  can't pass:
  `ok: (c) => c.REDIS_URL.startsWith('rediss://') || (c.DEMO_MODE && new URL(c.REDIS_URL).hostname.endsWith('.railway.internal'))`.
- **Tests (in `config.test.ts`, DEMO_MODE block), 3 new cases:**
  1. Demo with `redis://default:pw@redis.railway.internal:6379` loads for api, worker-send and worker-jobs.
  2. Demo with `redis://…@x.railway.internal.evil.example:6379`, and with `redis://…@demo.upstash.io:6379`, throws
     `REDIS_URL`.
  3. **Production still demands `rediss://`:** the same Railway URL with `DEMO_MODE` off throws, and the error list
     includes `REDIS_URL`.

  Keep the shared `demo` fixture on `rediss://`, so the existing error lists at `config.test.ts:249-253` don't change.
- **Compared with Upstash:** Upstash needs no code. But it leaves SA-72 §1.5 open (BullMQ Pro groups on Upstash's Lua, and
  the cost of idle polling). Railway Redis is plain Redis, which BullMQ is tested against. I'd take the one-line rule. It
  is a scope call: **Q2, to the PM**, and infra-expert should agree first.

### 6. Nightly reset: `Always` or `exit(1)`

- **`Always`, keeping `exit(0)`, is the smaller and safer change: no code at all.** The docs now say `Always` restarts
  "every time it stops, regardless of the reason" (`deployments/restart-policy`).
- **`exit(1)` is one character** in `apps/worker/src/main.ts:56`. No test covers `demoReset.exit`, so none changes.
- **The 3 attempts:** the exit code doesn't touch them. The job's `attempts: 3` (`jobs.ts:137`) retries only when
  `resetDemo()` throws. The exit runs after it succeeds, and `FLUSHDB` has already removed the job, so BullMQ records
  nothing either way.
- **Alerting:** the demo has none of ours (no CloudWatch). Railway marks a non-zero exit as a crash. Whether it emails the
  owner is unverified. The real risk is elsewhere. `On Failure` defaults to **at most 10 restarts**. Paid plans can raise
  that, but the page doesn't say whether the count resets after a healthy run. If it doesn't, a nightly `exit(1)` leaves
  the worker down on about day 11. So the fallback also needs the owner to set a high maximum, and B-k must be re-run after
  more than 10 nights. Prefer `Always`.

### 7. Client IP

Today: `apps/api/src/app.ts:57` sets `trust proxy` to `TRUST_PROXY_HOPS`. Express reads `X-Forwarded-For`, and every
handler uses `req.ip`. `apps/api/src/unlock-main.ts:20` does the same, but the demo never runs unlock. Reading `X-Real-IP`
under `DEMO_MODE` takes one middleware in `app.ts` plus 2 test cases (P1-1). The forged-header case in P1-1 is the reason
B-d must change, whatever the PM decides on Q5.

### 8. Neon root PEM

From the owner, either one of these:
- the Neon **host name** only, for example `ep-….ap-southeast-1.aws.neon.tech`. It isn't a secret: no user, password or
  database name; or
- the output of step 1 in `packages/core/certs/README.md`
  (`openssl s_client -starttls postgres -connect <host>:5432 -showcerts </dev/null`), or just the last certificate's
  `issuer=` line.

With that, I download the root from its owner's own site, not from the chain the server sent. I commit it as
`packages/core/certs/neon-root.pem` and the owner runs README step 3 (`psql … sslmode=verify-full`) to confirm. Until
then, every Railway start fails closed with a TLS error. That is safe, but B-a can't pass.

### 9. The owner's checklist (SA-75 §7)

| Check | Can the owner run it and read it alone? | Fix |
|---|---|---|
| A1-a Build | **Vague.** The docs show "Using detected Dockerfile!" only for the root file. Nothing says what a custom path prints | Pass: the build ends without an error, and its log has **no** "Using detected Dockerfile!" banner. (The root `Dockerfile` would fail: its secret mount gets no secret, so `pnpm fetch` gets a 401. An `ARG` line is not a build step, so it isn't a marker.) |
| A1-b Cache mounts | Not needed | Delete it: the mounts are dropped (§3) |
| A1-c Region | Yes | — |
| A1-d Main only | Nearly | Add: "wait 2 minutes. Neither service's Deployments list shows a new entry" |
| A1-e Token sealed | Yes | — |
| A3-a to A3-f | Yes, given the CLI | Add the setup step: install the Railway CLI and run `railway login` first |
| B-a Both start | Yes | — |
| B-b Railway signal | Yes, but it isn't a separate action | Say "passes when B-a passes" |
| B-c | Yes | — |
| **B-d Your IP** | **No: it misses forgery** | Use P1-1's curl and log check. If needed, confirm with `SELECT actor_ip, at FROM audit_log WHERE action = 'auth.login' ORDER BY at DESC LIMIT 1;` |
| B-e to B-i | Yes | B-h: see P2-4 |
| **B-j Clean stop** | **No: nothing is logged** | Code: one log line at the start and end of each `SIGTERM` handler (P1-4). Pass: after "Redeploy worker", the old deployment's log shows `shutting down`, then `shut down`, less than 30 s apart. Don't run it until B-a's `worker started` is showing (P2-1) |
| B-k Nightly reset | Nearly | Railway's log times may be in UTC: 03:00 SGT is 19:00 UTC. Pass: the log shows `demo reset: tables and Redis emptied; exiting for a fresh start`, then `migrations applied`, `demo seed done`, `worker started`. Signed in as `demo@example.gov.sg`, you see only the sample list and campaign |
| **B-l Redis restart** | **No: no command** | In `railway connect redis`, run `ZRANGE bull:jobs:repeat 0 -1` (queue `jobs`, `packages/core/src/queues.ts:6`, BullMQ's default prefix; I read this key from the local compose Redis). Pass: `demo-reset` is in the list now, or within 5 minutes (the worker re-adds schedulers every 5 minutes, `apps/worker/src/main.ts:107`) |

## For the PM (scope, not ruled here)

- **Q1, Neon or Railway Postgres:** this conflicts with D-221's text. I agree with Neon. Railway Postgres would also
  need a CA file I can't get from the docs, on top of pg_partman.
- **Q2, the Redis rule:** recommended, one line and 3 tests (§5).
- **Q5, X-Real-IP:** decide after the new B-d. But B-d must use the forged-header form either way (P1-1).
- **Q6, reset restart:** `Always`, no code (§6).
- **B-j log lines:** a small code change that SA-75 didn't list. I'd put it in S-165.

## Commits for S-165, in order, once approved

1. `feat(core): DEMO_MODE accepts Railway's RAILWAY_REPLICA_REGION, still refuses on ECS (S-165)`: `config.ts:248` and
   its comments, `config.test.ts`, `demo.int.test.ts`.
2. `feat(core): DEMO_MODE allows redis:// for *.railway.internal only (S-165)`: only if Q2 is yes. `config.ts:188`, plus
   the 3 tests and the "seven rules" comment.
3. `build: Dockerfile.vercel becomes Dockerfile.railway, without cache mounts (S-165)`: `git mv`, header, and
   `railway-files.test.ts` (the Dockerfile part).
4. `build: scripts/railway-start.sh for the api and worker services; vercel.json removed (S-165)`: the script, the
   start-script checks in `railway-files.test.ts`, and the deleted `vercel.json`.
5. `feat(api,worker): log the start and end of graceful shutdown (S-165)`: both `main.ts` files. Comments at
   `worker/main.ts:53`, `jobs.ts`, `seed.ts`, `reset.ts`.
6. `docs: docs/railway-demo.md replaces docs/vercel-demo.md (S-165)`: the new page with §9's checks, `README.md`,
   `packages/core/certs/README.md`, and the "replaced" line in the old setup note.
7. `chore: "the Vercel demo" becomes "the demo" in comments (S-165)`: the sweep in P1-3.
8. Later, `feat(core): Neon root CA for the demo (S-165)`: once the owner sends the host (§8).
9. Only if B-d fails and the PM agrees on Q5: `fix(api): under DEMO_MODE, req.ip comes from Railway's X-Real-IP (S-165)`.

Each commit runs lint, typecheck and the tests it can break. Commits 1, 2 and 4 also run `demo.int.test.ts`. Commit 3
runs the local `docker build` from §3.

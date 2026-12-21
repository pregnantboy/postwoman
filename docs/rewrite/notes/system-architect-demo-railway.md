# SA-75: the Postwoman demo on Railway (D-221)

- Status: plan for review by infra-expert and fullstack-engineer, 2026-12-21. No code until the owner approves it
  (D-221, S-165).
- Replaces the hosting parts of SA-72 (`notes/system-architect-demo-vercel.md` §1, §6 D-0, §7) and drops SA-74 (§9). The
  rest of SA-72 stands: the demo transport, `DEMO_MODE`, the demo screens, the nightly reset (§3 to §5), and D-214 to D-220.
- Sources: Railway's docs, read on 2026-12-21 as markdown from `https://docs.railway.com/<page>.md`. Context7 was not
  available in this session. Each Railway claim names its page, written here as `rw:<page>`, for example
  `rw:builds/dockerfiles` is `https://docs.railway.com/builds/dockerfiles`. Anything marked **Unverified** is a pass or fail
  check the owner runs (§7).

## 0. Summary

- Two Railway services build from one Dockerfile in this repo: **api** (the api plus the built web app) and **worker**
  (migrate, demo seed, then `--role=all`). Both run in Singapore.
- **Postgres: keep Neon.** Railway's Postgres image doesn't ship pg_partman, and our first migration needs it. This
  goes against D-221's "Railway Postgres". It is question Q1 for the PM (§8).
- **Redis: Railway Redis**, as D-221 says. But it has no TLS on the private network, and our production check requires
  `rediss://`. So it needs one new, narrow `DEMO_MODE` exception (Q2).
- **Files: keep Tigris.** Railway buckets can't be public, and email images need a public-read bucket.
- **Build:** set `RAILWAY_DOCKERFILE_PATH=Dockerfile.railway` (renamed from `Dockerfile.vercel`) on both services. The
  token arrives as a build `ARG`. Railway has its own rule for cache mount ids, and one file can't meet it for two
  services. So the plan drops the cache mounts.
- **Settings live in the dashboard.** `railway.json` / `railway.toml` are deprecated, and new services can't use them.
  The one script that matters goes in the repo: `scripts/railway-start.sh`.
- **Worker restart policy: Always.** The nightly reset exits with code 0, and Railway's default policy only restarts on
  failure.

## 1. Where each piece runs

| Piece | Railway | Start command (dashboard, Settings → Deploy) |
|---|---|---|
| api + built web app | service `api`, public domain `<name>.up.railway.app`, port 3000 | `sh scripts/railway-start.sh api` |
| worker | service `worker`, no public domain | `sh scripts/railway-start.sh worker` |
| Postgres 17 | Neon, Singapore (unchanged from SA-72) | — |
| Redis | Railway Redis service, same project | — |
| Files | Tigris, four buckets (unchanged from SA-72) | — |

**Two services, one repo, one Dockerfile.** This is Railway's "shared monorepo": each service points at the same repo
and gets its own start command (rw:deployments/monorepo, "Deploying a shared monorepo"). Create both as **empty services**
first, set their variables, then connect the repo. That way the first build already has `RAILWAY_DOCKERFILE_PATH` and the
token (rw:deployments/monorepo walkthrough, step 1). Don't use the JavaScript monorepo auto-import: it stages one service
per package with `pnpm --filter` commands (rw:deployments/monorepo, "Automatic import").

**Where the start command goes.**
- Not in `railway.json` or `railway.toml`. Config as Code is deprecated, "new services cannot opt into" it, and those files
  stop being read on **2027-01-01** (rw:infrastructure-as-code, "IaC vs Config as Code").
- Its replacement, `.railway/railway.ts`, is applied by the owner with `railway config apply`; Railway doesn't read it
  during deploys (rw:infrastructure-as-code, "Multi-repo projects"). It would add the `railway` npm package to the repo.
  Its reference shows no field for the restart policy or the draining time (rw:infrastructure-as-code/reference), so the
  dashboard would still be needed. **Not worth it for two services.**
- So: dashboard settings, written down in the setup page, plus one script in the repo. A Dockerfile start command
  replaces the image's entrypoint in exec form, so `$VARS` need a shell (rw:deployments/start-command). The script gives
  us that shell, and keeps the long command out of a dashboard text box where nested quotes are easy to get wrong.

`scripts/railway-start.sh` (the engineer writes it; sketch):

```sh
#!/bin/sh
set -eu
# The BullMQ Pro token is a build ARG, but Railway also puts it in the runtime env (D-221). Node never needs it.
unset NPM_TASKFORCESH_TOKEN
case "${1:-}" in
  api) exec node apps/api/dist/main.js ;;
  worker)
    # Every start, including the restart after the nightly reset (SA-72 §5.3): migrate as migrator_user, seed, run.
    DATABASE_URL="$MIGRATOR_DATABASE_URL" DB_OPTIONS="-c lock_timeout=10s -c idle_in_transaction_session_timeout=60s" \
      node packages/core/dist/db/migrate.js
    node packages/core/dist/demo/seed.js
    exec node apps/worker/dist/main.js --role=all ;;
  *) echo "usage: railway-start.sh api|worker" >&2; exit 64 ;;
esac
```

- This is the same command as the Daemon's in `vercel.json`. `exec` makes Node the process that receives `SIGTERM`
  (rw:deployments/troubleshooting/nodejs-sigterm-handling). Both `apps/api/src/main.ts:34` and
  `apps/worker/src/main.ts:112` handle it.
- **Why not Railway's pre-deploy command for migrate:** it runs once per deploy, in a separate container
  (rw:deployments/pre-deploy-command). The restart after the nightly reset would then skip the seed. Migrate and seed
  must run on every start, as today.

## 2. Data stores

| Store | Railway option | Keep | Recommendation |
|---|---|---|---|
| Postgres | Railway Postgres | Neon | **Neon** |
| Redis | Railway Redis | Upstash | **Railway Redis**, with one `DEMO_MODE` exception |
| Files | Railway buckets | Tigris | **Tigris** |

### 2.1 Postgres: Neon

What our setup needs, and what Railway Postgres offers:
- **pg_partman: fails.** `pg-partman.sql:6` runs `CREATE EXTENSION pg_partman`, and `0000_init.sql:310` depends on it.
  Railway's image lists pgvector, PostGIS, pgaudit, pg_cron and pgmq, and says pg_partman is something "the image doesn't
  ship" (rw:databases/postgresql, "Extensions", the pgmq note). A custom image is possible, but changing the template
  "makes the database yours to manage" (same page, "Additional resources").
- **TLS with a CA file: Unverified, and likely to fail.** The image is Railway's "SSL-enabled Postgres image"
  (rw:databases/postgresql). The docs don't say which CA signs it. Our config needs a CA file in `DB_SSL_ROOT_CERT` and
  verifies the host name (`packages/core/src/db/client.ts:23-33`). Production mode refuses to start without it
  (`config.ts`, `PRODUCTION`, `DB_SSL_ROOT_CERT`).
- **Postgres 17: Unverified.** The docs don't name the default major version.
- **Separate `migrator_user` and `server_user`:** fine on either. The template's user is a superuser, and SQL can make
  plain roles.

Neon passes pg_partman and the roles on paper (SA-72 §6 D-0, checks A2-a to A2-d). It runs in AWS Singapore. Railway
reaches it over the internet with TLS verify-full, as Vercel would have. Nothing in the app changes. **The Neon root
certificate is still not in the repo**: `packages/core/certs/` holds only the RDS bundle and a README. Step A2 still
applies.

### 2.2 Redis: Railway Redis

- **What it is:** the official `redis` Docker image, private by default, reached at `redis.railway.internal` over the
  private network (rw:databases/redis, rw:networking/private-networking).
- **Eviction: Unverified.** Railway's docs don't mention it. The official image's default policy is `noeviction`, which
  BullMQ needs (SA-72 §1.5). Check A3-b reads it.
- **Version: Unverified.** The default image tag isn't documented. Railway's HA page accepts only 7 and 8 for conversion,
  but that doesn't tell us the default. Check A3-f reads `redis_version`. Pass is 7.x or 8.x.
- **TLS: not offered on the private network.** Traffic between services goes through "encrypted Wireguard tunnels"
  (rw:networking/private-networking). But `REDIS_URL` is `redis://`, and `config.ts` (`PRODUCTION`, `REDIS_URL`) refuses
  anything but `rediss://` under `NODE_ENV=production`. The image sets `NODE_ENV=production` (`Dockerfile:35`).
- **The exception (engineer, Q2):** under `DEMO_MODE` only, accept `redis://` when the host ends in `.railway.internal`.
  Every other host still needs `rediss://`. It would be the sixth production check that `DEMO_MODE` relaxes (SA-72 says
  five).
- **IPv4/IPv6:** ioredis looks up IPv4 only. Railway environments made after 2025-10-16 have IPv4 on the private network
  (rw:databases/troubleshooting/enotfound-redis-railway-internal). A new project is fine. If B-a shows `ENOTFOUND`, add
  `?family=0` to `REDIS_URL` (same page).
- **Why not Upstash:** it needs no code change. But SA-72 §1.5 left open whether BullMQ Pro groups work on Upstash's Lua
  engine, and how much idle polling costs. Real Redis on the private network removes both questions. `FLUSHDB` is a plain
  Redis command there.

### 2.3 Files: Tigris

SA-72's Tigris checks against Railway buckets (rw:storage-buckets, rw:storage-buckets/uploading-serving):

| SA-72 check | Railway buckets |
|---|---|
| Object tagging | supported ("Object tagging") |
| Presigned PUT, size enforced | presigned URLs supported. Size enforcement is not stated. **Unverified** |
| CORS preflight from the demo origin | supported ("Browser access (CORS)") |
| Public-read bucket for attachments | **fails**: "Public buckets are currently not supported" |
| Lifecycle expiry | supported, up to 10 rules a bucket |
| Delete every version | no versioning at all ("Not yet supported: Object versioning") |

Email images must load for anyone from `FILES_PUBLIC_ORIGIN`, a bare origin (`config.ts`, `PRODUCTION`,
`FILES_PUBLIC_ORIGIN`). A private bucket can't serve that. So keep Tigris for all four buckets. Railway buckets run on
Tigris anyway (rw:storage-buckets, FAQ "What hardware"). Only the CORS origin changes, to the Railway domain.

## 3. Region

| Piece | Singapore? | Source |
|---|---|---|
| api and worker services | Yes: "Southeast Asia Metal", `asia-southeast1-eqsg3a`, chosen in each service's settings | rw:deployments/regions |
| Railway Redis | A database is a service with a volume (rw:deployments/regions, "Volumes"). Pick Singapore in its settings. **Unverified** that the template lets you choose before the first deploy | check A1-c |
| Neon | Singapore (AWS ap-southeast-1), as SA-72 | — |
| Tigris | unchanged from SA-72 | — |
| Railway buckets (not used) | the region list isn't documented, and it can't change later | rw:storage-buckets |

Set the workspace's preferred region to Singapore first. "By default, Railway deploys to your preferred region"
(rw:deployments/regions).

## 4. The build

- **Which Dockerfile.** Railway uses a root `Dockerfile` if one exists. A variable named `RAILWAY_DOCKERFILE_PATH` picks
  another (rw:builds/dockerfiles, "Custom Dockerfile path"). Set `RAILWAY_DOCKERFILE_PATH=Dockerfile.railway` on **both**
  services before the first deploy. Without it, Railway builds the AWS `Dockerfile`. Its secret mount gets no secret, so
  `pnpm fetch` gets a 401: it fails closed, but it's a wasted deploy.
- **The token.** Railway passes service variables, and its own variables, into a Dockerfile build only when the stage
  declares them with `ARG` (rw:builds/dockerfiles, "Using variables at build time"; railway.com/guides/build-time-vs-runtime-secrets).
  `Dockerfile.vercel:17` already has `ARG NPM_TASKFORCESH_TOKEN` in the build stage. The shipped stage starts again from
  `node:24…` and copies only `/app` from `prod-deps` (`Dockerfile.vercel:37-44`), so the token is in no shipped layer.
- **Cache mounts.** Railway documents one format: `--mount=type=cache,id=s/<service id>-<target path>,target=<target path>`.
  Environment variables can't be used in the id (rw:builds/dockerfiles, "Cache mounts"). Ours is `id=pnpm-store`
  (`Dockerfile.vercel:18,26,32`). The docs don't say whether another id fails the build or just isn't cached
  (**Unverified**, check A1-b). Either way, one file can't carry the right id for two services with different ids.
  **Recommendation: drop the three cache mounts from `Dockerfile.railway`.** `pnpm fetch` then writes the store
  (`/root/.local/share/pnpm/store`) into the build stage's layer. The later `--offline` installs read it from there.
  `prod-deps` inherits it (`FROM build`). The shipped stage still copies only `/app`. The cost is a cold pnpm download on
  every build.
- **One image for both services? No.** Nothing in the docs lets one service run another service's build. An image source
  means a registry (rw:infrastructure-as-code/reference, "Sources"), which is SA-74's pipeline, and D-221 drops it. So
  **each service builds the same file on its own**, and both need the token.
- **Rename `Dockerfile.vercel` to `Dockerfile.railway`.** The Vercel name was there to make Vercel pick its Container
  preset (`Dockerfile.vercel:5`). Railway picks the file by variable, so the name only needs to be honest.
- **The sync test changes.** `packages/core/src/demo/vercel-files.test.ts` does two things:
  - It pins `Dockerfile.vercel` to the `Dockerfile`. Rework it to read `Dockerfile.railway`, and to allow exactly two
    differences: the secret mount becomes `ARG NPM_TASKFORCESH_TOKEN`, and the cache-mount fragments are gone. Keep the
    checks that the `ARG` sits before `FROM build AS prod-deps` and that the shipped stage never names the token.
  - It pins `vercel.json`. Delete that part. Replace it with a check that `scripts/railway-start.sh worker` migrates with
    `$MIGRATOR_DATABASE_URL`, runs `demo/seed.js` (never `db/seed.js`), and ends with
    `exec node apps/worker/dist/main.js --role=all`, the same things the `vercel.json` test checked.
  - Rename the file to `railway-files.test.ts`.

## 5. Changes for the engineer

All are S-165. None of them touches a production path that `DEMO_MODE` doesn't gate.

1. **`DEMO_MODE` platform guard**, `packages/core/src/config.ts` (`DEMO_GUARDS`). Replace `VERCEL_REGION` with
   `RAILWAY_REPLICA_REGION`. Railway sets it on every deployment, for example `us-west2`
   (rw:variables/reference, "Railway-provided variables"). Keep the `ECS_CONTAINER_METADATA_URI_V4` guard and the
   Singpass guard as they are, so it still refuses on ECS.
   - **Unverified:** whether a user-set `RAILWAY_REPLICA_REGION` is ignored, as Vercel's docs said for `VERCEL_REGION`.
     It doesn't change the safety case: the ECS guard and the opposite sender rules are what keep the demo off AWS (SA-72 §5.1).
   - Update `packages/core/src/config.test.ts:212,271-275` and `apps/api/src/demo.int.test.ts:22,26`. The
     `vercel.app` origin in those fixtures can become `postwoman-demo.up.railway.app`.
2. **Redis TLS exception** (§2.2, only if the PM agrees on Q2), `config.ts` (`PRODUCTION`, `REDIS_URL`), with tests in
   both states.
3. **Port.** The api reads `PORT` (default 3000, `config.ts`) and listens on it (`apps/api/src/main.ts:30`). Railway
   injects `PORT` and health-checks on it. You may set it yourself (rw:deployments/healthchecks, "Configure the healthcheck
   port"). The owner sets `PORT=3000` on api and points the domain at 3000. No code change.
4. **Health check.** Owner setting on api: HTTP path `/health` (`apps/api/src/app.ts:93`, public, no host check).
   Railway checks it during deploy and afterwards. It restarts an unresponsive replica under the restart policy, and it
   calls from the host `healthcheck.railway.app` (rw:deployments/healthchecks). The worker has no HTTP port, so no health
   check. No code change.
5. **Restart policy.** The reset ends with `process.exit(0)` (`apps/worker/src/main.ts:56`, `apps/worker/src/jobs.ts:85-87`).
   Railway's default is On Failure, which restarts only on a non-zero exit. **Always** restarts on any stop, and is only on
   paid plans (rw:deployments/restart-policy). The owner sets **Always** on worker (and on api, which costs nothing).
   Code change: comments only, "Vercel restarts the Daemon" becomes "Railway restarts the service"
   (`apps/worker/src/main.ts:53`, `apps/worker/src/jobs.ts:83-84`).
6. **Graceful stop.** Railway gives 0 seconds between `SIGTERM` and `SIGKILL` by default. The variable
   `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` sets it (rw:variables/reference, "User-provided configuration variables";
   rw:deployments/deployment-teardown). The owner sets `30` on worker (Vercel's `terminationGracePeriodSeconds` was 30) and
   `10` on api. No code change.
7. **Deploy only from `main`.** Each service's trigger branch is `main` (rw:deployments/github-autodeploys). PR environments
   stay off; they are opt-in under Project Settings → Environments (rw:environments, "PR environments"). Also turn on
   **Wait for CI**: `.github/workflows/ci.yml` runs on push to `main`, which the setting needs, and a red CI then skips the
   deploy (rw:deployments/github-autodeploys). No repo file does this, so the setup page lists it.
8. **Serverless off** on both services. It's opt-in (rw:deployments/serverless). The worker must never sleep.
9. **Files to add, rename or remove:**
   - add `scripts/railway-start.sh` (§1);
   - rename `Dockerfile.vercel` to `Dockerfile.railway`, drop the cache mounts, and fix its header comment (§4);
   - rename and rework `vercel-files.test.ts` (§4);
   - **delete `vercel.json`.** Railway doesn't read it, and keeping it suggests a deploy path that no longer exists;
   - replace `docs/vercel-demo.md` with `docs/railway-demo.md` (the owner's page, §7), and update the `README.md` "Vercel
     demo" section (lines 41-44);
   - mark `notes/fullstack-engineer-demo-setup.md` as replaced by the new page;
   - **keep the Neon root PEM plan.** It's still needed, and still missing (`packages/core/certs/README.md`).
   - Optional: comments that say "Vercel demo" or `vercel.app` (`apps/web/src/shell.tsx:69`, `apps/web/src/routes.tsx:112`,
     `apps/web/src/auth/LoginPage.tsx:26`, `apps/web/src/demo/InboxPage.tsx:17`, `apps/api/src/auth.ts:90`,
     `apps/api/src/unsubscribe-page.ts:36,180`). No behaviour depends on them.
   - `docs/rewrite/ux/demo-screens.md` says `vercel.app` (lines 7, 40). It is ux-designer's file, so tell them. The reason
     still holds on `up.railway.app`.

## 6. The token

- **Where it lives:** a **sealed** service variable `NPM_TASKFORCESH_TOKEN` on api and on worker. Both build, so both
  need it (§4). A sealed value "is provided to builds and deployments but is never visible in the UI nor can it be
  retrieved via the API". `railway run` and `railway variables` don't return it, and it isn't copied to PR environments
  or duplicates (rw:variables, "Sealed variables"). A sealed value still reaches a Dockerfile `ARG`
  (railway.com/guides/build-time-vs-runtime-secrets, "Sealed variables work in both phases").
- **Smallest exposure Railway allows:** two services, each with the sealed value. The docs show no build-only variable,
  and no way to share one build (§4). So it is also in both containers' runtime env, which D-221 accepts.
  `scripts/railway-start.sh` unsets it before Node starts, so the app can't log or leak it. It stays in the container's
  start-up env.
- **Who can read it:**
  - Nobody through the dashboard, API or CLI once it's sealed.
  - Anyone who can change what runs could print it: a project member editing the start command, or anyone who can push to
    `main` and edit the Dockerfile so the `ARG` lands in a build log. That is the same exposure as SA-74 §9: `main` only,
    a private repo, and few people with push rights.
  - On Hobby, only the owner is in the workspace. Pro adds members (rw:pricing/plans, "Pro and Enterprise plans are
    designed for collaboration").
- **When the demo ends:** revoke it at Taskforce, as before.

## 7. Owner steps and first-deploy checks

The setup page (`docs/railway-demo.md`, the engineer's) turns this into full steps. Neon and Tigris steps stay as
`docs/vercel-demo.md` §2 and §4. Two things change there: the Tigris CORS origin and `APP_ORIGIN` become the Railway
domain.

### Phase A: build only

1. Railway account on a paid plan, Hobby or Pro (Q3). Workspace preferred region: Singapore.
2. New **empty** project. Add two **empty** services, `api` and `worker`, and a **Redis** database. Set each one's region
   to Singapore.
3. On both services, add:
   - `RAILWAY_DOCKERFILE_PATH=Dockerfile.railway`;
   - `NPM_TASKFORCESH_TOKEN`, then seal it.
4. Connect both services to this repo, branch `main`. Leave PR environments off.
5. Let the first deploy run. **Only the build is checked now.** Both services fail to start until Phase B, as before.

| Check | Pass when |
|---|---|
| **A1-a Build** | Both builds end without an error. The log says it used `Dockerfile.railway`, not "Using detected Dockerfile!" for the root one. (A missing token would fail with a 401 from `npm.taskforce.sh`.) |
| A1-b Cache mounts | Only if the engineer kept the mounts: the build passes with `id=pnpm-store`. If not, ship the version without mounts |
| A1-c Region | api, worker and Redis each show Singapore (`asia-southeast1-eqsg3a`) |
| A1-d Main only | Push a branch other than `main`, including one with `/` in its name: no deploy starts |
| A1-e Token sealed | The dashboard won't show its value |

Then Neon (A2) and Tigris (A4), as in the current setup page. For Redis, run checks A3-a to A3-e with
`railway connect redis`, which tunnels over SSH, so Redis needs no public access (rw:cli/connect). Add:

| Check | Command | Pass when |
|---|---|---|
| A3-b No eviction | `CONFIG GET maxmemory-policy` | `noeviction` |
| A3-f Version | `INFO server` | `redis_version` is 7.x or 8.x |

### Phase B: deploy (after S-165's code is on `main`)

6. Variables: the table in `docs/vercel-demo.md` §5, with F read as api and D as worker, plus these changes:
   - `PORT=3000` on api, and generate its public domain on port 3000;
   - `REDIS_URL=${{Redis.REDIS_URL}}` on both (a reference variable, rw:variables);
   - `APP_ORIGIN=https://<name>.up.railway.app` on both;
   - `RAILWAY_DEPLOYMENT_DRAINING_SECONDS`: `30` on worker, `10` on api.
7. Settings:
   - start commands as in §1;
   - restart policy **Always** on both;
   - health check `/health` on api;
   - Serverless off;
   - Wait for CI on.
8. Redeploy `main`. Then run SA-72's B checks, re-pointed:

| Check | Pass when |
|---|---|
| B-a Both start | The worker log shows `migrations applied`, `demo seed done`, `worker started`. The home page loads. `demo@example.gov.sg` sees the sample list and campaign |
| B-b Railway signal | Both started, so `RAILWAY_REPLICA_REGION` is there (the guard refuses without it) |
| B-c Sign in | as SA-72 |
| **B-d Your IP** | The newest `auth.login` row's `actor_ip` is your own IP. **Unverified:** Railway documents `X-Real-IP` and doesn't mention `X-Forwarded-For` (rw:networking/public-networking/specs-and-limits). `TRUST_PROXY_HOPS=1` reads `X-Forwarded-For`. If this fails, every tester shares one IP for OTP limits. Tell the PM: it needs a small code story |
| B-e to B-i | as SA-72 (the 1,000-row run, images, after idle, idle Redis use, connections) |
| B-j Clean stop | Redeploy worker: the old one's log ends cleanly, inside 30 seconds |
| **B-k Nightly reset** | The morning after: yesterday's campaigns are gone, the seed is back, and the worker log shows the exit at 03:00 SGT and a fresh start. **Unverified** that Always restarts after a clean `exit(0)` without counting it as a crash |
| B-l Redis restart | Restart only the Redis service. The worker reconnects. `demo-reset` is still in the scheduler list, or comes back after a worker restart |

Results go to the PM, as before. Don't share the link until every row passes.

## 8. Risks and open questions for the PM

| # | Question | Recommendation |
|---|---|---|
| Q1 | D-221 says Railway Postgres. Its image has no pg_partman, and its TLS CA is undocumented. Keep Neon? | **Keep Neon.** The other paths are a custom Postgres image we'd own, or demo-only changes to migrations. Both are more work and more risk |
| Q2 | Railway Redis has no TLS on the private network. Allow `redis://` under `DEMO_MODE` for `*.railway.internal` only, a sixth relaxation? Or keep Upstash with no code change? | **Allow it, that narrowly.** Wireguard encrypts the link, the data is fake, and real Redis settles SA-72's open BullMQ Pro questions. infra-expert should agree before it's built |
| Q3 | Hobby ($5/month, only the owner) or Pro ($20/month, members)? Hobby is described as "for indie hackers and developers… personal projects" (rw:pricing/plans) | **Hobby,** unless someone besides the owner needs the dashboard. Both allow the Always restart policy. Usage is billed on top: RAM is $10/GB-month (rw:pricing/plans), so check the bill after the first week |
| Q4 | `docs/vercel-demo.md` §6 used Vercel Deployment Protection as an access gate. I found no Railway equivalent in its docs. D-214 (2) said no app gate. Is an open URL acceptable? | Follow D-214 (2): no gate, and share the link only with testers. If a gate is wanted, it's a new app story (SA-72's D-7), not a Railway setting |
| Q5 | B-d may fail (no `X-Forwarded-For`). Accept shared per-IP limits for the demo, or add a story to read `X-Real-IP` under `DEMO_MODE`? | Decide only if B-d fails. If it does, add the story: OTP limits per IP matter even on a demo |
| Q6 | If Always doesn't restart after `exit(0)` (B-k), change the reset to exit non-zero, or run the reset by hand? | Exit non-zero (`exit(1)`) and keep On Failure. Railway's logs will call it a crash every night, which is acceptable for a demo |

**Least sure, for the reviewers:**
- the cache-mount behaviour (§4, A1-b);
- whether Always restarts on `exit(0)` (B-k);
- `X-Forwarded-For` (B-d);
- Railway Redis's default version and eviction (A3-b, A3-f);
- whether Railway Redis can be placed in Singapore before its first deploy (A1-c).

All are owner checks. None of them changes the shape of the plan.

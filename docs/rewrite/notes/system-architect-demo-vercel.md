# SA-72: a Postwoman demo on Vercel (D-212)

- Status: **revised after review** (2026-12-19). This version folds in:
  - infra-expert's IE-66 review (`notes/infra-expert-demo-vercel-review.md`, 0be2b077);
  - fullstack-engineer's FE-148 review (`notes/fullstack-engineer-demo-vercel-review.md`, b04d777c, updated f354fc27);
  - the rulings D-214 (owner's answers), D-215 (IE-66) and D-216 (FE-148);
  - S-158 as it is now in the backlog (ce275f4c).

  No code until the owner approves the story list in §6 (D-212).
- Scope: a demo for testers only. Production stays AWS-only (CLAUDE.md rule 3). The demo never sends real email and never
  holds real citizen data. Singpass-verified email is off: S-158, the same switch production launches with (D-211).
- Sources: I read the Vercel, Upstash, Neon, Cloudflare R2 and Tigris docs directly on 2026-12-19, because Context7 was not
  available. infra-expert could not read non-AWS docs, so nobody has checked these vendor facts a second time. Every
  claim marked **(D-0)** is a pass or fail test in the spike, not a settled fact (D-215 (5)).

## 0. Summary

- **Run the code we already have** on two beta Vercel products:
  - **Container Runtime**: a Vercel Function built from our `Dockerfile`. The api and the built web app run here.
  - **Daemons**: an always-on container. The worker runs here, from the same image, with `--role=all`. Its BullMQ
    schedulers run inside it as they do today.

  So there is no Vercel Cron, no Vercel Queues and no rewrite of the workers. The plan is **Vercel Pro** (D-214 (1)).
- **The owner signs up for four things:** Vercel Pro, Neon Postgres, Redis (Upstash Fixed or Redis Cloud) and Tigris
  storage, all through the Vercel Marketplace, in Singapore where the vendor offers it (D-215 (4)). Nothing from AWS, and no
  Singpass.
- **Email is a demo transport in our own code.** The fake SES moves from testkit into `packages/core/src/demo/`. Under
  `DEMO_MODE`:
  - both SES factories return a demo client that saves mail in Redis and makes the fake's SES events;
  - building a real SES client throws.

  A Redis-list stand-in for the SQS client feeds the events to the existing consumers, so statuses, bounces, the auto-halt
  and reports still move. Testers read mail on a demo inbox page.
- **`DEMO_MODE`** relaxes exactly five production checks and adds three guards (§6, D-1). Every other production check
  stays on.
- **Testers sign in as `<name>@example.gov.sg`** (D-216 (5)). The owner manages who gets the address, so there is no
  password and no app access gate (D-214 (2)).
- **Fallback:** if D-0 fails the betas, one always-on host. It becomes Amazon Lightsail once the owner has an AWS account
  (D-215 (3), §1.4).

```mermaid
flowchart LR
  T[Tester's browser] -->|HTTPS| V
  subgraph Vercel project, previews off
    V["app: container Function<br/>api + built web app<br/>(existing image, DEMO_MODE)"]
    D["worker: Daemon<br/>same image: migrate, demo seed,<br/>then worker --role=all"]
  end
  V --> PG[(Neon Postgres 17)]
  D --> PG
  V --> R[(Redis: Upstash Fixed<br/>or Redis Cloud)]
  D --> R
  T -->|presigned PUT, image GET| S[(Tigris buckets<br/>S3 API)]
  V -->|sign only| S
  D --> S
  R -.->|"demo outbox, OTPs,<br/>fake SES and scan events"| D
```

## 1. Where each piece runs

| Local today (`docker-compose.yml`) | Demo on Vercel | Change |
|---|---|---|
| `api` + `web` (the api serves `apps/web/dist`, S-014) | One **container Function** from the existing `Dockerfile`, `PORT=3000` | `vercel.json` (D-0) |
| `worker --role=all` (send, jobs, events and scan consumers, schedulers) | One **Daemon**, same image, start command in §1.2 | D-3 (the SQS stand-in) |
| `migrate` | First step of the Daemon's start command, with the migrator login (§1.2) | None |
| `postgres` + pg_partman | **Neon** Postgres 17 | Setup steps (§7) |
| `redis` | **Upstash Fixed** or **Redis Cloud** (§1.5) | None |
| `s3` SeaweedFS (four buckets) | **Tigris**, four buckets | Setup steps (§7), if Tigris passes D-0 |
| `ses` fake SES (in memory, own port) | Gone. The fake's code moves to `packages/core/src/demo/` and becomes the demo transport | D-2 |
| `sqs` ElasticMQ | Gone. A Redis-list stand-in for the SQS client | D-3 |
| `kms`, `fake-singpass` | Not deployed. With S-158 off, the app starts with no KMS or Singpass settings (S-158 acceptance) | S-158 |
| `apps/docs` | Optional second Vercel project, static, built with S-158's docs switch off | None |

### 1.1 The api: a container Function

Vercel can run Express as a Function, but `apps/api/src/main.ts` does real work before it listens:
- it presigns two probe URLs for the CSP;
- it checks that the web build exists;
- it uses top-level `await`.

The Container Runtime builds "an OCI image from your `Dockerfile`" and routes to port 80, or to `PORT` (Vercel docs
`functions/runtimes/container`). So the image runs as it is, with `PORT=3000`.

- **Scale-down:** "Functions not receiving any traffic for 5 minutes ... will automatically scale down", with `SIGTERM` and
  30 s of grace. `main.ts` already closes cleanly. Sessions, OTPs and rate limits are in Redis.
- **The api presigns at boot**, so the Function needs the Tigris keys (`AWS_REGION`, `AWS_ACCESS_KEY_ID`,
  `AWS_SECRET_ACCESS_KEY`) at start. Without them it never listens (FE-148).
- **Request bodies:** 4.5 MB by default (Vercel docs `functions/limitations`). Uploads go straight to storage, so only the
  transactional API's attachments over 4.5 MB fail, with a 413. That is accepted for a demo.
- **Region:** Singapore (`sin1`), next to the database and Redis. **(D-0)**
- **Cold start, and sockets after idle.** **(D-0)** checks both: idle 10 minutes, then sign in, and confirm the first
  request doesn't hang on a dead pg or Redis socket.
- **`TRUST_PROXY_HOPS=1`** is required in production. **(D-0)** checks that `X-Forwarded-For` gives the tester's IP, so the
  per-IP OTP limits count testers, not Vercel's proxy.

### 1.2 The worker: one Daemon

Vercel's docs name "a BullMQ consumer" as what Daemons are for, and say Vercel "restarts daemon instances that exit or
crash" (docs `background-workers`, `daemons`).
- Limits (docs `daemons/limits`, beta): no inbound traffic, no Preview deployments, and a `command` override.
- On Pro, billing is Active CPU plus Provisioned Memory, and idle instances still pay for memory.

**Start command** (FE-148 P1-5):

```sh
sh -c 'DATABASE_URL="$MIGRATOR_DATABASE_URL" DB_OPTIONS="-c lock_timeout=10s -c idle_in_transaction_session_timeout=60s" \
  node packages/core/dist/db/migrate.js \
  && node packages/core/dist/demo/seed.js \
  && exec node apps/worker/dist/main.js --role=all'
```

- `migrate` runs as `migrator_user`, from its own URL, the same split as compose's `migrate` service.
- The demo seed (D-5) is idempotent. It replaces `seed.ts`, which seeds a real `open.gov.sg` address; the demo never runs
  `seed.ts`.
- `exec` makes Node PID 1, so `SIGTERM` reaches the worker. The image has no init, unlike compose's `init: true`.
- On a deploy, the api Function can start before the Daemon has migrated. New api code then briefly runs on the old schema.
  That is accepted for a demo.

### 1.3 Options rejected for the workers

- **Functions + Vercel Cron.**
  - Cron runs at most once a minute on Pro, but scheduled starts need every 15 s.
  - The send worker would also have to drain BullMQ inside Functions capped at 800 s, which means a rewrite of the send loop.
- **Vercel Queues (beta).** It would replace BullMQ Pro, which is a stack rule (CLAUDE.md rule 4).

### 1.4 Fallback

Vercel comes first (D-214 (1)). If D-0 fails the betas, run the stack on one always-on host. Once the owner has an AWS
account, that host is **Amazon Lightsail** in `ap-southeast-1`: 4 GB for USD 24 a month by infra-expert's reading of the
AWS pricing page, or 2 GB if `docker stats` shows it is enough (IE-66 P1-3, D-215 (3)).

It is **not** "compose as it is":
- compose sets `NODE_ENV: development`, which skips every production check. The fallback still needs D-1, real secret
  values, and the built image instead of the Vite dev server.
- The fake SES index page lists every message, OTP codes included, with no login. It must never be public, and neither
  must ElasticMQ or SeaweedFS. They already bind to `127.0.0.1`; keep that, and put only the app behind TLS (for example
  Caddy).

With the fallback, D-2, D-3 and the storage setup aren't needed. D-1, S-158, D-4 (reading from the fake SES) and D-5 still
are.

### 1.5 Redis and BullMQ Pro

- BullMQ needs `noeviction` ("the **only** setting that guarantees the correct behavior", BullMQ guide), blocking commands
  and Lua.
- **Upstash:**
  - eviction is off by default, and full writes are refused;
  - `BRPOP`, `BLMOVE` and `BZPOPMIN` are supported;
  - Upstash itself recommends a **Fixed** plan for BullMQ, because it polls while idle;
  - Lua is billed per `redis.call`;
  - Fixed 250 MB costs $10 a month, with no per-command charge.

  The idle command count and the connection cap are unknown **(D-0)**.
- BullMQ's docs don't list Upstash as a host. BullMQ **Pro** groups on Upstash's Lua engine **(D-0)**: send a real
  1,000-row run.
- **Redis Cloud** is real Redis at a flat price, used if Upstash fails D-0. Its free-tier size and connection cap are
  unknown **(D-0)**.
- Use the `rediss://` URL; the production check requires TLS.

## 2. Services

| Need | Production | Demo | Change |
|---|---|---|---|
| Hosting | ECS Fargate + ALB + CloudFront | Vercel Pro: container Function + Daemon, previews off | `vercel.json` |
| Database | Aurora PostgreSQL 17 + pg_partman | Neon PG 17, Singapore. Neon lists `pg_partman` 5.5.0 for PG 14-17 | Setup (§7) |
| Redis | ElastiCache | Upstash Fixed or Redis Cloud | None |
| Files | S3 ×4 + CloudFront | Tigris ×4, one public-read bucket for images | Setup (§7) |
| Upload virus scan | GuardDuty → SQS | Existing fake scanner (`SCANNER=fake`), results through the Redis stand-in | D-1 (allow `fake`), D-3 |
| All email | SES | Demo transport (§3) | D-2 |
| SES events | SES → SNS → SQS | `sesEvents()` → Redis stand-in → existing consumer | D-2, D-3 |
| OTP sign-in | SES | Code shown on the login page (§3.3) | D-2, D-4 |
| KMS, Singpass | Key accounts, Singpass Login | None: S-158 off | S-158 |
| Docs site | CloudFront + S3 | Optional static Vercel project | None |
| BullMQ Pro licence | Taskforce token | Same token; the licence covers the demo (D-214 (4)) | Maybe `Dockerfile.vercel` (§7) |

## 3. The email mock

### 3.1 What exists today

- Campaign mail goes through `createCampaignSes(config)` → `sendChunk` → `ses.send(SendEmailCommand)`
  (`packages/core/src/delivery/send.ts:30`, `:196`).
- All other mail goes through `createSesMailer(config, redis, ses = …)` (`packages/core/src/providers/mail.ts`). That is
  OTP, test sends, transactional, completion, expiry and digest.
- infra-expert checked every send path: these two factories are the only places that build an SES client, and no other
  mail library exists (IE-66).
- Locally both point at the fake SES (`packages/testkit/src/fake-ses.ts`). It keeps messages in memory and publishes
  `sesEvents(message)` to ElasticMQ.

### 3.2 Demo transport (D-2)

- **Move** `fake-ses.ts` and `fake-ses-main.ts` (with their tests) from `packages/testkit/src/` to `packages/core/src/demo/`.
  - A testkit re-export from core would make a `tsc -b` cycle, because `packages/core/tsconfig.json:10-13` references
    testkit (D-216 (2)).
  - The fake uses only `node:http` and `node:crypto`.
  - Update its importers: `packages/testkit/src/index.ts`, the int tests in api, worker and core, and the `ses` command
    in `docker-compose.yml`.
- **New `packages/core/src/demo/transport.ts`:** a demo client with `send(SendEmailCommand)`. It reuses the fake's request
  to `StoredMessage` mapping and returns `{ MessageId }`. It then does three things:
  1. Saves the message: `LPUSH demo:mail` + `LTRIM 0 1999`, 7-day TTL. HTML is kept only for the first 50 messages of
     each run; campaign mail carries the `run_id` tag (`delivery/send.ts:192`).
  2. If the tag `kind` is `otp`, saves `demo:otp:<email>` from the subject. OTPs are 8 characters from `OTP_ALPHABET`, and
     the subject ends with the code (`identity/otp.ts:11-12`, `:113-117`). `requestOtp` awaits the send, so the code is
     saved before `POST /api/auth/otp` returns. `otp.ts` doesn't change.
  3. If the message names a configuration set, pushes `sesEvents(message)` bodies to `demo:q:ses-events`.
- **The choice stays in the two factories** (D-216 (2)):
  - **One shared builder** makes the real `SESv2Client`, and it **throws under `DEMO_MODE`** (D-215 (2)). A test fails if
    `new SESv2Client` appears anywhere else, so a third client added later fails CI, not production.
  - `createCampaignSes(config, redis)` returns the demo client under `DEMO_MODE`. **This changes its signature**: it gains
    a Redis argument. Its one production call site is `apps/worker/src/main.ts:58`, which passes the worker's existing
    non-blocking client from `:43`.
  - `createSesMailer`: under `DEMO_MODE` the default for its `ses` argument is the demo client, so the mailer keeps its
    rate limiter and configuration sets. An injected client, as in the int tests, is used as given. It throws only when
    it would have to build a real one.
  - `SendDeps.ses` widens from `SESv2Client` to `Pick<SESv2Client, 'send'>` (`delivery/send.ts:42`). That is a type-only
    change.
- **`SES_ENDPOINT=https://ses.demo.invalid`** is required under `DEMO_MODE` (D-215 (2)). `.invalid` never resolves, so a
  real client that somehow got built still can't reach AWS.
- The rate limiters stay. Set `SES_MAX_SEND_RATE` low (for example 14), so a run takes long enough to watch.

### 3.3 What testers see (D-4)

- **"Demo" in the page title** (`apps/web/index.html`, and the title suffix in `apps/web/src/routes.tsx` and `shell.tsx`).
  **A banner on every page:** "Demo. No email leaves Postwoman. Data is wiped every night at 3 am." It reads `demo` from
  `/api/auth/config` (D-1).
- **Login page:**
  - It suggests `<name>@example.gov.sg` and says why: mail to that domain lands in the demo inbox.
  - After a code is requested, it fetches `GET /api/demo/otp?email=` and shows "Demo: your code is XXXXXXXX".
  - That route is public, rate-limited like the OTP routes, and registered only under `DEMO_MODE`.
- **Demo inbox** at `/demo/inbox`, a lazy route, so the home bundle budget doesn't move:
  - backed by `GET /api/demo/mail` for signed-in users;
  - one shared inbox for all testers (D-214);
  - a list of time, to, subject and campaign, with a filter by recipient;
  - each message opens in the **existing** sandboxed preview (`apps/web/src/campaigns/Preview.tsx`, with `frameCsp` as in
    `PrivateMessageDialog.tsx:160-161`), not a new iframe;
  - the message's `List-Unsubscribe` link appears as a normal link beside the frame, because links inside a `sandbox=""`
    frame can't open a new page (FE-148);
  - a hint lists the simulator addresses for bounces and complaints.
- **What reaches the inbox.** The allowlist is `example.gov.sg` plus the simulators (D-216 (5)):
  - officer mail to `@example.gov.sg` testers arrives: test sends, completion, digest and key expiry;
  - transactional API calls to other addresses are recorded as failed (`transactional/index.ts:233`), and the API key page
    hint says so;
  - a campaign with any row outside the allowlist is refused as a whole (`campaigns/send.ts:91-95`).

### 3.4 Fake events reach the real consumers (D-3)

New `apps/worker/src/demo-sqs.ts`: an object with the SQS client's `send()`, chosen in `apps/worker/src/main.ts` (`:72`,
`:78`) under `DEMO_MODE`.
- `ReceiveMessageCommand`: `BRPOP demo:q:<name>` for up to 20 s, then `RPOP key 9`, for up to 10 messages with
  `MessageId` and `Body`. `<name>` comes from the placeholder queue URL (`https://demo.invalid/ses-events`,
  `…/scan-results`).
- `DeleteMessageBatchCommand`: returns `{}`, because the consumer reads `out.Failed`.
- `SendMessageCommand`: `LPUSH`. The fake scanner publishes this way.
- **Each consumer loop gets its own blocking connection** (`createRedis(url, { blocking: true })`, FE-148 P1-4):
  - a 20 s `BRPOP` blocks a whole connection;
  - the normal client times out after 2 s (`packages/core/src/redis.ts:15`);
  - the BullMQ connection must stay free.

  On `stop()`, disconnect it, since ioredis can't cancel a `BRPOP`.
- Type-only widenings: `SQSClient` → `Pick<SQSClient, 'send'>` in `events.ts:22` and `scan.ts:18`.
- `startEventsConsumer(deps, 1)`: one loop under `DEMO_MODE` (`events.ts:30` already takes the count).
- `ponytail:` delivery is at-most-once. A crash or a failed `handleBatch` loses that batch, so a status stays at "sent".
  The upgrade is `BLMOVE` to an in-flight list. A demo doesn't need it.

## 4. What is off, and how

| Off | How |
|---|---|
| Singpass-verified email (E14) | **S-158 off**, the production launch switch. Off means: no E14 option or routes, `unlock` routes not served, and the app starts with no KMS settings (`config.ts:205-214` for worker-jobs and unlock, worker `main.ts:37`). **`DEMO_MODE` refuses to start with S-158 on**, because the demo has no KMS or Singpass |
| `unlock` routes | S-158 off; `UNLOCK_IN_API` unset |
| Real email | The real SES builder throws under `DEMO_MODE`, and `SES_ENDPOINT` is `.invalid` (§5.1) |
| GuardDuty, SQS | `SCANNER=fake`, placeholder queue URLs, the Redis stand-in |
| Transactional API | **On**, mocked, to allowlisted addresses only (D-214) |
| Transactional attachments over 4.5 MB | Vercel's body limit (413), accepted |
| Preview deployments | **Off** for the project (D-216 (7)). A preview api would run new code on the shared database with no migrate, and its random origin fails the bucket's CORS rule |
| Guide pages about E14 | S-158's build-time docs switch, off, if the docs project is deployed |
| A fake-Singpass demo | Not built. A later story only if the owner asks (D-214) |

## 5. Safety

### 5.1 No real email can leave

Every path through which mail could leave, and what stops it:

| Guard | Covers | Fails |
|---|---|---|
| 1. The shared real-SES builder throws under `DEMO_MODE` (D-215 (2)) | Every mail kind, OTP included | Closed: no real client can exist |
| 2. `SES_ENDPOINT` must be `https://ses.demo.invalid` under `DEMO_MODE` (D-215 (2)) | Any real client that slipped past guard 1 | Closed: the name never resolves, even with real AWS keys in the env |
| 3. `MAIL_FROM` must **not** be `info@mail.postman.gov.sg` under `DEMO_MODE`; production requires exactly that address | Keeps `DEMO_MODE` out of production: no config passes both rules. **The main production guard** (D-215 (2), IE-66 P1-1) | Closed |
| 4. `DEMO_MODE` is refused when ECS is detected (`ECS_CONTAINER_METADATA_URI_V4`, which AWS documents for Fargate 1.4.0+), and needs a positive Vercel signal **(D-0)** that the variable is present in Functions and Daemons | A second production guard | Closed once the Vercel signal is confirmed |
| 5. `RECIPIENT_ALLOWLIST` = `example.gov.sg`, the simulators | Campaign, test, transactional and officer mail, **not OTP** (`identity/otp.ts:111` skips the allowlist) | Closed for what it covers |

OTP mail is covered by guards 1 to 4. That was IE-66's P0: guard 5 alone never protected OTP mail. On the AWS side,
infra.md v0.44 §13 says "`DEMO_MODE` is never set in any task definition" (8f0fcd6d), and `postwoman-infra` e978209 has a test
that fails if any task in dev, staging, prod or prod-singpass sets it.

### 5.2 Real data

- The demo holds no citizen data by rule. The banner, the nightly wipe and the allowlist enforce it, and the sample CSV
  uses only `example.gov.sg` and simulator addresses. No upload rejection is built (D-6 dropped, D-214).
- A CSV with real addresses can't be sent, even into the inbox: the whole send is refused (`campaigns/send.ts:91-95`).
- Testers' sign-ins are `example.gov.sg` addresses, not their real work addresses (D-216 (5)). If one uses a real
  address, D-215 (4) accepts a work address at a non-AWS vendor, and the nightly wipe removes it.

### 5.3 Nightly reset (D-5)

A `demo:reset` job scheduler in the worker at 03:00 SGT, registered only under `DEMO_MODE`. It does three things:
1. **Truncates** every table in `public` except `suppression_policy`, the one table a migration fills
   (`0000_init.sql:304`), with `TRUNCATE … CASCADE`. The migration journal (`ops`) stays.
2. **`FLUSHDB`.** That clears BullMQ, sessions, OTPs, rate limits and the demo outbox in one step. **(D-0)** checks that
   Upstash allows it.
3. **`process.exit(0)`.** Vercel restarts the Daemon. The start command then migrates (nothing to apply), re-seeds and
   starts the worker, and `scheduleJobs()` restores the schedulers (`apps/worker/src/main.ts:86-90`; the code already heals
   from a Redis flush, SA-60 §3). **(D-0)** checks that the Daemon restarts after a clean exit. If it doesn't, the reset
   runs as a one-off command instead (D-216 (3)).

Why not `obliterate`: the reset runs as a job on the jobs queue, so it would delete itself (FE-148 P1-7).

**Which database login, and why not the app's own.**
- The app's own login, `server_user`, **can't do this**:
  - it has no `TRUNCATE` privilege;
  - `DELETE` fails on `audit_log` (`INSERT` and `SELECT` only) and on `suppression_policy` (`SELECT` only), by design
    (architecture §8.3, D-033, S-008).
  - Granting it more would change production's grants, which a demo must not do.
- The reset uses **`migrator_user`**, which owns the tables (D-046). It is not an admin login:
  - it isn't the Neon owner role or a superuser;
  - the Daemon already holds it for the migrate step.
- The worker reads it from `MIGRATOR_DATABASE_URL`, a new config key, read only under `DEMO_MODE`. The production check
  refuses it in a worker when `DEMO_MODE` is off, so production workers never carry the migrator login.
- Give the job `attempts: 3` with backoff. Redaction runs in the same minute (`apps/worker/src/jobs.ts:120`), and a
  `TRUNCATE` waiting on its lock hits `lock_timeout`.
- **Storage:** a 2-day expiry lifecycle rule on the buckets **(D-0: Tigris supports it)**. Otherwise the reset lists and
  deletes the objects.

### 5.4 Who can sign in

- Only `.gov.sg` addresses, as in production (D-214 (3)). Testers use `<name>@example.gov.sg`.
- The code is shown on screen, so anyone who reaches the demo can sign in as any address. **The demo's sign-in is not a
  security control.** The owner accepted managing access himself (D-214 (2)). No Vercel password, no app gate (D-7 not
  built).
- The address is a `vercel.app` name, never under `gov.sg`, with "Demo" in the title and the banner (D-214). That keeps it
  from passing as the real Postman.

## 6. Stories in build order

Each story lists its scope as files. Stories that touch production code paths say so; each such change sits behind
`DEMO_MODE` or S-158, defaults off, with tests in both states.

### D-0: spike (config only, no app code)

**Files:**
- `vercel.json`: the Function with `PORT=3000` and the Daemon with its `command` (§1.2), region `sin1`, previews off;
- `packages/core/certs/<neon-root>.pem`: the root Neon's certificate chains to, found with
  `openssl s_client -starttls postgres -connect <host>:5432 -showcerts`;
- `Dockerfile.vercel` (§7 step 1): a copy of the `Dockerfile` that takes the token as a build-stage `ARG`. Vercel passes
  env vars to image builds "as build arguments" (docs `daemons/config-reference`, `entrypoint`), and its docs never mention
  BuildKit secret mounts. The name also makes Vercel pick the Container preset over any detected framework (docs
  `functions/runtimes/container`).

What the Vercel docs show for `vercel.json` (read 2026-12-20):
- **Function from the Dockerfile:** no `vercel.json` key. The project uses the Container preset (from `Dockerfile.vercel`, or
  `vercel project update --framework container`). `PORT` is a project env var, not a `vercel.json` field.
- **Region:** top-level `"regions": ["sin1"]` covers Functions only. A Daemon's region is the key in its `instances`.
- **Daemon:** top-level `daemons.<name>` with `root` and `entrypoint` (required), `instances` (required, per region),
  `command` (a string array, not run through a shell), `resources.requests.memory` (`"1Gi"` to `"8Gi"`, default `"2Gi"`) and
  `terminationGracePeriodSeconds` (default 30). Vercel rejects any other field.
- **Previews off:** `git.deploymentEnabled` takes branch patterns. A branch matching several rules deploys if any rule is
  `true`, so `{ "**": false, "main": true }` builds `main` only.

Sketch (fullstack-engineer owns the real file):

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "regions": ["sin1"],
  "git": { "deploymentEnabled": { "**": false, "main": true } },
  "daemons": {
    "worker": {
      "root": "./",
      "entrypoint": "Dockerfile.vercel",
      "command": ["sh", "-c", "<the §1.2 start command>"],
      "instances": { "sin1": 1 },
      "resources": { "requests": { "memory": "2Gi" } }
    }
  }
}
```

**Pass or fail tests.** Don't approve the Vercel path until each one passes (D-215 (5), IE-66 P1-4, FE-148):

| Area | Test |
|---|---|
| Betas | Function and Daemon deploy with region Singapore, read back from the deployment. Confirm the Pro quota on the owner's actual plan |
| Daemon lifecycle | It restarts after `process.exit(0)`. `SIGTERM` reaches Node (with `exec`) |
| Positive Vercel signal | `VERCEL_REGION` is present in both the Function and the Daemon. The Daemons docs say Vercel sets it on each instance and ignores a user-defined value; the system env docs list it at runtime. `VERCEL=1` needs system env vars exposed, so it is the weaker choice |
| Build | `Dockerfile.vercel` builds for both the Function and the Daemon, with the token as a build arg. Also: the cache mounts the offline install relies on (`Dockerfile:25-26`, `:32-34`), the image size limit, and that `root: "./"` for the Daemon doesn't clash with the project's output directory (the docs say a daemon's root may not be the output directory). A missing token fails the build with a 401 (closed) |
| `vercel.json` | `sin1` is accepted as a Daemon `instances` key. `{ "**": false, "main": true }` builds `main` only, including branches with `/` in the name |
| Neon | `CREATE EXTENSION pg_partman` and `pg-partman.sql` work. The direct endpoint accepts `options` (`SHOW statement_timeout` after connecting with one). The project is in Singapore. TLS verifies with the committed PEM |
| Redis | A 1,000-row run through BullMQ Pro groups works. `INFO commandstats` diffed over 10 idle minutes. Open connections counted with one Function instance plus the Daemon, then with three. `FLUSHDB` allowed. Eviction off |
| Tigris | `PutObjectTagging` then `GetObjectTagging` work. A presigned PUT one byte longer than signed gets 403. A browser preflight from the demo origin passes. Path-style requests work. An anonymous GET on the public bucket's virtual-hosted URL (`https://<bucket>.<endpoint>`, no path) works. A lifecycle expiry rule is accepted |
| Network | `X-Forwarded-For` gives the tester's IP with `TRUST_PROXY_HOPS=1`. The first request after 10 idle minutes doesn't hang. Note whether Vercel has fixed egress IPs; if not, the databases are protected by password and TLS only, which is acceptable for a demo with no real data |

If Tigris fails, add D-8: a Vercel Blob adapter behind the four interfaces in `packages/core/src/providers/uploads.ts`,
plus browser upload changes. It is the biggest story. If the betas fail, use §1.4.

### S-158: the E14 switch (PM's story; prerequisite for the demo and for launch)

Production code, needed anyway (D-211). It comes before D-4, so demo screens never show E14 (D-216 (6)).

**Files:**
- `packages/core/src/config.ts`: one key. When off, skip the KMS and Singpass checks at `:205-214` (worker-jobs and unlock only, since 30262a6d split the worker service names);
- `apps/api/src/auth.ts`: one field in `/api/auth/config`;
- route guards in `apps/api/src/campaigns.ts`, `recipients.ts`, `run.ts` and `protected-page.ts`, plus not serving the
  `unlock` routes;
- `apps/worker/src/main.ts:37`: no KMS client when off;
- about 15 web files under `apps/web/src/campaigns/` (entry point `CreateCampaignDialog.tsx`), and
  `apps/web/src/recipients/Review.tsx`;
- a build-time docs switch in `apps/docs/next.config.*` that leaves out the four E14 pages under `apps/docs/content/docs/`;
- tests in both states.

### D-1: `DEMO_MODE` in config

Production path: `config.ts` rules.

**Files:**
- `packages/core/src/config.ts`: one schema key, `DEMO_MODE`, default off. Under it, five rule changes:
  1. `MAIL_FROM` must **not** be the real sender (`:179`);
  2. `S3_ENDPOINT` allowed (`:198`);
  3. `S3_PRESIGN_ENDPOINT` allowed (`:199`);
  4. `SCANNER=fake` allowed (`:216`);
  5. `SES_ENDPOINT` must be exactly `https://ses.demo.invalid` (`:200`).

  Three guards:
  1. refuse when `ECS_CONTAINER_METADATA_URI_V4` is set;
  2. require `VERCEL_REGION` (D-0 confirms it is set in both the Function and the Daemon);
  3. refuse when S-158 is on.

  The configuration-set names, queue URLs and seed need no code; they run on env values (D-216 (1)).
- `packages/core/src/config.test.ts`: each relaxed rule tested in both states, plus each guard, using the service names `api`, `worker-send`, `worker-jobs` and `unlock` (`loadConfig` no longer takes `worker`, 30262a6d). The placeholder queue URLs pass the worker-jobs rules that moved into the config table there.
- `apps/api/src/auth.ts`: `demo: config.DEMO_MODE` in `/api/auth/config` (`:80-88`).
- `apps/web/src/contact.ts`: the `demo` field on `SiteLinks` (`:15-17`).

### D-2: demo transport (§3.2)

Production paths: the two SES factories, one signature change, one type.

**Files:**
- **moved** `packages/testkit/src/fake-ses.ts`, `fake-ses-main.ts`, `fake-ses.test.ts` and `fake-ses.int.test.ts` →
  `packages/core/src/demo/`;
- **new** `packages/core/src/demo/transport.ts`, with the outbox and OTP capture;
- `packages/core/src/delivery/send.ts`: the `createCampaignSes(config, redis)` signature, the demo choice, and the
  `SendDeps.ses` type;
- `packages/core/src/providers/mail.ts`: the `createSesMailer` default;
- the shared real-client builder that throws under `DEMO_MODE`;
- `apps/worker/src/main.ts:58`: the extra Redis argument;
- importers of the fake: `packages/testkit/src/index.ts`, `apps/api/src/test-send.int.test.ts`,
  `apps/worker/src/send.int.test.ts`, `apps/worker/src/events.int.test.ts`, `packages/core/src/providers/mail.int.test.ts`
  and `packages/core/src/delivery/send.int.test.ts`;
- `docker-compose.yml`: the `ses` command path.

**Tests:**
- each factory returns the demo client under `DEMO_MODE`;
- the real builder throws there;
- an injected client is used as given;
- only one `new SESv2Client` exists in the code;
- chunk events land on `demo:q:ses-events`;
- an OTP lands on `demo:otp:*`;
- the outbox trims and sets a TTL.

### D-3: Redis-list SQS stand-in (§3.4)

Production paths: worker `main.ts` (choice of client), plus type widenings.

**Files:**
- **new** `apps/worker/src/demo-sqs.ts`;
- `apps/worker/src/main.ts` (`:72`, `:78`, one events loop);
- `apps/worker/src/events.ts:22` and `scan.ts:18`: types only.

**Tests:** the `events.int.test.ts` pattern through the stand-in, and a stop while blocked.

### D-4: demo screens (§3.3)

Production paths: route registration only under `DEMO_MODE`. The web shows the screens only when `demo` is true.

**Files:**
- **new** `apps/api/src/demo.ts`: `GET /api/demo/mail` and `GET /api/demo/otp`;
- `apps/api/src/app.ts`: register them beside `authRoutes` (`:105`) under `DEMO_MODE`;
- **new** `apps/web/src/demo/InboxPage.tsx`, reusing `campaigns/Preview.tsx`;
- `apps/web/src/routes.tsx`: a lazy route and the title suffix;
- `apps/web/src/shell.tsx`: the banner and title;
- `apps/web/index.html`: the title;
- `apps/web/src/auth/LoginPage.tsx`: the `example.gov.sg` hint and the shown code;
- the API key page hint for transactional sends.

**Tests:** route tests in both `DEMO_MODE` states (404 when off), and a page test for the inbox. ux-designer may want to
see the inbox and the banner.

### D-5: nightly reset and demo seed (§5.3)

Production paths: `jobs.ts` (registered only under `DEMO_MODE`) and one config key.

**Files:**
- `apps/worker/src/jobs.ts`: the handler in the dispatch (`:30-80`), the scheduler (`:117-123`), `attempts: 3`;
- `packages/core/src/config.ts`: `MIGRATOR_DATABASE_URL`, read only under `DEMO_MODE` and refused in a worker otherwise;
- **new** `packages/core/src/demo/seed.ts`: one sample officer at `example.gov.sg`, a template, a list and a finished
  sample campaign. Idempotent.

**Test:** an int test that seeds, resets against a migrated database, then checks three things: `suppression_policy`
keeps its rows, a second migrate applies nothing, and the seed runs again cleanly.

## 7. Setup steps for the owner

1. **Vercel Pro project** from the repo:
   - previews off, region `sin1`;
   - `vercel.json` from D-0;
   - the BullMQ Pro token as a project env var named `NPM_TASKFORCESH_TOKEN`; no `vercel.json` entry. Vercel passes it to
     `Dockerfile.vercel` as a build arg. A project env var is also visible at runtime, so IE-66 P2-2's conditions apply: a
     separate token if Taskforce issues one, rotated when the demo ends or if it leaks.
   - `PORT=3000` as a project env var (the Daemon ignores it).
2. **Neon**, PG 17, Singapore:
   - Create `migrator_user` and `server_user` **with SQL as the owner role**, not in the console. Console-made roles may
     inherit Neon's admin role and lose `server_user`'s limits (FE-148, D-0 confirms).
   - Run `packages/core/src/db/pg-partman.sql` as the owner role.
   - Use the **direct** endpoint, not `-pooler`. `DB_OPTIONS` goes as a startup option, and PgBouncer carries
     `statement_timeout` across clients.
   - Set our own URL variables with **no query string** (D-053), not Neon's injected ones.
   - The compute never sleeps, because the reconciler queries every 60 s. Plan Neon's cost for that.
3. **Redis**: Upstash Fixed 250 MB, Singapore, eviction off, or Redis Cloud if D-0 picks it.
4. **Tigris**: four buckets (`uploads`, `attachments`, `exports`, `audit`), one access key.
   - A **CORS rule** on `uploads` and `attachments`: the demo origin, `PUT`, header `content-type`. Run
     `aws s3api put-bucket-cors` against the Tigris endpoint.
   - `attachments` public-read for images.
   - A 2-day expiry lifecycle rule, if supported.
5. **Env vars** (Function = F, Daemon = D):

| Variable | Where | Value |
|---|---|---|
| `NODE_ENV` | F, D | `production` (the image's default; every production check stays on) |
| `DEMO_MODE` | F, D | `true` |
| S-158 switch | F, D | off |
| `PORT` | F | `3000` |
| `DATABASE_URL` | F, D | Neon direct URL as `server_user`, no query string |
| `DATABASE_READ_URL` | F, D | the same URL; required (`client.ts:106`) |
| `MIGRATOR_DATABASE_URL` | D | Neon direct URL as `migrator_user` (start command and D-5) |
| `DB_SSL_ROOT_CERT` | F, D | `/app/packages/core/certs/<neon-root>.pem`. The image has no system CA bundle, and the file replaces Node's roots (`client.ts:23-33`) |
| `DB_OPTIONS` | F, D | the api value (F) and the worker-jobs value (D) from infra.md §3 |
| `DB_POOL_MAX`, `DB_READ_POOL_MAX` | F, D | F: 3 and 2. D: 5 and 2 |
| `REDIS_URL` | F, D | `rediss://…` |
| `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | F, D | Tigris's region and keys. The api presigns at boot |
| `S3_ENDPOINT`, `S3_PRESIGN_ENDPOINT` | F, D | Tigris's endpoint |
| `S3_BUCKET_UPLOADS`, `S3_BUCKET_ATTACHMENTS` | F, D | bucket names |
| `FILES_PUBLIC_ORIGIN` | F, D | the public bucket's virtual-hosted origin, **no path** (`config.ts:213`) |
| `SCANNER` | D | `fake` |
| `SES_ENDPOINT` | F, D | `https://ses.demo.invalid` |
| `SES_EVENTS_QUEUE_URL`, `SCAN_RESULTS_QUEUE_URL` | D | `https://demo.invalid/ses-events`, `https://demo.invalid/scan-results` |
| `SES_CONFIGURATION_SET_TRACKING`, `_NO_TRACKING`, `_TX_TRACKING`, `_TX_NO_TRACKING` | F, D | `pw-demo-tracking` and the rest |
| `SES_MAX_SEND_RATE` | D | `14` |
| `MAIL_FROM` | F, D | `donotreply@postwoman-demo.invalid` (never the real sender) |
| `RECIPIENT_ALLOWLIST` | F, D | `*@example.gov.sg,*@simulator.amazonses.com` |
| `APP_ORIGIN` | F, D | `https://<project>.vercel.app` |
| `CONTACT_URL`, `TERMS_URL`, `PRIVACY_URL`, `GUIDE_URL` | F, D | set on purpose (production requires them) |
| `TRUST_PROXY_HOPS` | F | `1` (D-0 confirms) |
| `OTP_HMAC_KEY`, `UNSUBSCRIBE_TOKEN_KEYS` | F, D | new random values, demo only |

No KMS or Singpass variables: S-158 off starts the app without them (S-158 acceptance), so the demo needs no placeholder
ARNs.

## 8. Decided, and what is still open

Decided (D-214 to D-216):
- Vercel Pro, with D-0 first and §1.4 as the fallback.
- The owner manages access: no password, no D-7.
- `.gov.sg` sign-ins only, as `example.gov.sg`.
- The licence covers the demo.
- One shared inbox.
- No D-6.
- The transactional API on.
- E14 off.
- A `vercel.app` address with "Demo" in the title and a banner.
- A nightly reset at 03:00 SGT.
- Preview deployments off.

Open: only D-0's results. They decide Upstash or Redis Cloud, whether Tigris needs D-8, and whether the betas hold or §1.4
applies.

## 9. SA-74: the BullMQ Pro token doesn't reach the Function build

### 9.1 What happened

The PM read this from the owner's project (`postwoman`, preset Container, `sin1`, commit f7b23c0) with read-only tools:
- **Deploy 1** (`dpl_32MNDPTnprT5ASZLXKD3JZVHKAFY`). The token was a Sensitive project variable. buildah logged
  `missing "NPM_TASKFORCESH_TOKEN" build argument`, and then `pnpm fetch` got a 401 from npm.taskforce.sh.
- **Deploy 2** (`dpl_7uQwncTwg6KB7BByX4Aoum5Rq78j`). The variable was plain, with a fake value. The same warning appeared.
- So **Container Function builds don't pass project env vars as build args**, Sensitive or not.
- Vercel's Daemons docs say they do for Daemons ("passes your deployment's environment variables to the build as build
  arguments", `daemons/config-reference`, `entrypoint`). The Container Runtime pages (`functions/runtimes/container`,
  `functions/container-images`) say nothing about env vars, build args or build secrets.
- The Daemon's build never showed in either deploy's log. **Unverified:** whether Vercel builds Daemons at all after the
  Function build fails.

My §6 D-0 sketch assumed the Function build also got build args. That was wrong for Functions.

### 9.2 Options, ranked

I read these Vercel docs on 2026-12-20: `container-registry`, `container-registry/github-actions`,
`container-registry/public-and-shared-repositories`, `functions/container-images`, `services/config-reference`,
`build-output-api/daemons`, `build-output-api/configuration`, `build-output-api/primitives`,
`project-configuration/vercel-json` (`build.env`), `cli/deploy`, `cli/build`, `deploy-hooks`.

**1 (recommended). Build the image in GitHub Actions and push it to Vercel Container Registry. Vercel builds only a
one-line `Dockerfile.vercel` that starts `FROM` that image.**
- **How it works:**
  - A workflow on `main` builds the **existing `Dockerfile`, unchanged**. The token comes from the repo secret that CI
    already uses (`.github/workflows/ci.yml:33`), through the BuildKit secret mount.
  - The workflow logs in to VCR with `vercel/vcr-action/login@v1`. That action trades GitHub's OIDC token for a
    short-lived Vercel token scoped to the team, and revokes it when the job ends, so no long-lived Vercel token is stored
    (docs `container-registry/github-actions`).
  - It pushes `vcr.vercel.com/<team>/postwoman/postwoman-app:<commit sha>`, for `linux/amd64`, with zstd compression.
  - `Dockerfile.vercel` is one line: `FROM vcr.vercel.com/<team>/postwoman/postwoman-app@sha256:<digest>`. The Function
    uses it through the Container preset, and the Daemon uses it through `daemons.worker.entrypoint`, with its `command` as
    in §1.2.
  - Each release is a commit that updates the digest. That commit triggers Vercel's normal git deploy. Pinning the digest
    means no race with the push, and Vercel's instant rollback still works.
- **The token** sits only in the GitHub secret and a BuildKit secret mount, which never lands in a layer.
  fullstack-engineer confirmed with `docker history` that the image has no token. GitHub masks the secret in logs. It
  never reaches Vercel: delete the `NPM_TASKFORCESH_TOKEN` project variable.
- **Repo changes** (fullstack-engineer owns CI): one new workflow file (`.github/workflows/demo-image.yml`) and the
  one-line `Dockerfile.vercel`.
- **Owner steps:**
  - Create a VCR OIDC policy with **read-write** access, limited to project `postwoman` and to `main` of
    `pregnantboy/postwoman`:

    ```
    vercel oidc-policies create --app vercel-container-registry --name postwoman-demo-image \
      --issuer https://token.actions.githubusercontent.com \
      --claim aud=https://github.com/pregnantboy --claim repository=pregnantboy/postwoman \
      --claim ref=refs/heads/main --access read-write --project postwoman
    ```

    Claims "match exactly", and the CLI docs show `--claim ref=refs/heads/main` as the way to limit a policy to one branch
    (docs `cli/oidc-policies`). This needs a team member's own Vercel login, not a CI token.
  - Add repo variable `VERCEL_TEAM_ID`.
  - Delete the token variable from the Vercel project.
- **Tightenings from infra-expert's review (IE, SA-74):**
  - **The branch limit.** The policy matches `ref=refs/heads/main`, so a workflow run on another branch or a pull request
    can't get a push token. The workflow also runs only `on: push` to `main`, never `pull_request` or `workflow_dispatch`.
    It runs in a GitHub Environment `demo-image` that accepts `main` only.
  - **The digest pin is the real guard.** A stray image in the registry never runs unless a commit on `main` pins its
    digest in `Dockerfile.vercel`, and every such commit is in git history.
  - **The token stays a BuildKit secret in the workflow,** never a build arg. With `docker/build-push-action`, pass it as
    `secrets: npm_token=${{ secrets.NPM_TASKFORCESH_TOKEN }}`, matching the Dockerfile's `id=npm_token`. Provenance
    attestations (`mode=max`) record build args but not secret mounts, so a build-arg slip would publish the token in the
    image's attestation. The workflow review checks this one line.
  - **Build cache is fine** (`cache-from` and `cache-to`, gha or registry), because secret mounts aren't cached. No step
    may copy `~/.npmrc` or a token file into the build context.
  - **The registry repository stays private,** shared at most with the owner's own team, never public. Delete old tags
    now and then, so copies of the licensed package don't pile up. Whether the licence covers the demo is the owner's
    question, already answered yes in D-214 (4).
  - **Who can read the token:** anyone who can change a workflow on `main` can print it. That is no worse than today's CI,
    and with one writer it is accepted.
  - The image holds code, not personal data, so there is no data residency concern.
- **Unverified (the test in §9.3 settles it):** whether Vercel's own image build can pull a **private** VCR image of the
  same project in a `FROM` line. The docs say VCR repositories belong to one project and that Functions "can run the
  images you store in it", but they don't show a build pulling one.
  - Don't make the repository public: the image contains the licensed BullMQ Pro package.
  - If the build can't pull a private image, sharing the repository with the owner's own team is the documented route for
    other projects (`public-and-shared-repositories`). Whether that also covers the builder is unverified.
- **Daemon alternative, documented:** the Build Output API lets a Daemon descriptor point at a prebuilt VCR image
  (`build-output-api/daemons`: "references an image that's already pushed ... Vercel doesn't build images from the Build
  Output API"). The docs show no such descriptor for container **Functions**, so this covers the worker only.
- **Cost:** a second build pipeline, and a digest-bump commit per release. A Deploy Hook could automate the deploy, but
  whether it fires with `git.deploymentEnabled` off for `main` is unverified. Keep the digest commit.

**2. Declare the Function as a Service with `"runtime": "container"`, in case that build path passes build args the way
Daemons do.** A fallback only: the token would sit in the runtime env of the Function and the Daemon, so any env dump,
crash log or remote code execution leaks it, and so does anyone with access to project variables (IE review).
- **Repo changes:** `vercel.json` gets `services.web` (`root: "./"`, `runtime: "container"`,
  `entrypoint: "Dockerfile.vercel"`) and a rewrite of `/(.*)` to it. `Dockerfile.vercel` takes `ARG NPM_TASKFORCESH_TOKEN`
  in the build stage only.
- **Token:**
  - in the build stage's history, but not in the final stage's layers, since the final stage copies only from `prod-deps`;
  - visible at runtime as a project env var, in both the Function and the Daemon;
  - buildah doesn't print build-arg values in its log, but that is **unverified** on Vercel's builder.

  IE-66 P2-2's conditions apply: a separate token, rotated after the demo.
- **Owner steps:** keep the project variable.
- **Unverified:** the docs never say services get build args. Ranked second because it needs the least work if it works,
  but it leaves the token inside Vercel.

**3. `vercel deploy --build-env NPM_TASKFORCESH_TOKEN=…` from CI.**
- The docs say `--build-env` passes env vars "to the build step" (`cli/deploy`). Whether they reach buildah's build args
  for a container is **unverified**, and project env vars don't.
- It also needs a Vercel token in CI and moves deploys off git. Worse than option 1 on both counts.

**4. `build.env` in `vercel.json`.**
- The docs mark it "We recommend against using this property". It takes either a literal value, which would commit the
  token, or a legacy `@secret` reference.
- Nothing says it feeds container build args. **Rejected.**

**5. An install step outside the Dockerfile** (an install or build command that runs with env vars, then `COPY` of
`node_modules`).
- The Container preset docs show no install or build step before the image build. `services` accepts `installCommand` and
  `buildCommand`, but the docs don't say they run for container services. **Unverified.**
- Even if it worked, `node_modules` would come from Vercel's build image (its Node version and libc), not the
  `node:24.22.0-trixie-slim` base, and the token would still sit in Vercel's build env. **Not recommended.**

**Also rejected:**
- committing the token or a tarball (the task rules it out);
- republishing `@taskforcesh/bullmq-pro` to another registry (a licence question, and a copy to maintain);
- swapping to open-source BullMQ (stack rule 4, and the code uses `QueuePro` groups, `apps/worker/src/send.ts`).

I found no Vercel docs on private npm registries or build secrets for container builds.

### 9.3 Test for option 1, with no real token

It answers the one unknown: can Vercel's build pull a private VCR image from the same project in a `FROM` line? No
BullMQ Pro code and no token are involved.

**Where it runs: a CLI preview deploy from a scratch folder, not a branch push.**
- `vercel.json` turns off git deploys for every branch but `main` (`git.deploymentEnabled`, D-216 (7)), so a pushed branch
  deploys nothing.
- The docs describe that setting as branches that "should not trigger a deployment upon commits", so it covers git-triggered
  deploys only. A `vercel deploy` from the CLI uploads a local folder and isn't a git deploy. **Unverified**, but step 4
  shows it at once: either a deployment URL appears or it doesn't.
- A scratch folder holding only `Dockerfile.vercel` keeps the repo's `vercel.json` and its Daemon out of the test, uploads
  nothing from the repo, and never touches `main` or production.
- I don't rely on a dashboard deploy of a branch, because the docs don't say whether it works with git deploys off.

**Owner steps, in order** (needs Docker and the Vercel CLI):
1. Make an empty folder, for example `vcr-probe/`, and in it write a `Dockerfile` with two lines:
   `FROM node:24.22.0-trixie-slim` and
   `CMD ["node","-e","require('http').createServer((q,s)=>s.end('vcr-pull-ok')).listen(process.env.PORT||80)"]`.
2. In that folder, run `vercel link --project postwoman`, then `vercel vcr login docker`, then
   `vercel vcr build docker . vcr-probe:1 --push`. Then run `vercel vcr tag inspect vcr-probe 1` and copy the full
   reference with its `sha256` digest.
3. Make a second empty folder, for example `vcr-probe-deploy/`. Run `vercel link --project postwoman` there too. Write a
   `Dockerfile.vercel` with one line: `FROM vcr.vercel.com/<team-slug>/postwoman/vcr-probe@sha256:<digest>`.
4. In `vcr-probe-deploy/`, run `vercel deploy` with no `--prod`. That makes a preview deployment and prints its URL.
5. Read the result:
   - **Pass:** the build log shows the image pulled, and the preview URL answers `vcr-pull-ok`. Deployment Protection may
     ask the owner to sign in first. Option 1 works for the Function, and the Daemon uses the same `FROM` line.
   - **Fail with an auth error on the pull:** share the repository with the owner's own team
     (`vercel vcr permissions vcr-probe add <team-slug>`), and repeat step 4. If it still fails, option 1 is out for the
     Function; go to step 6.
   - **No deployment at all** (the CLI refuses because of the git setting): fall back to `main`. Commit the one-line
     `Dockerfile.vercel` to `main`, let it deploy, check the URL, then revert at once. The demo isn't live, so this is
     safe. But the Daemon would also start from the probe image and crash-loop on its start command until the revert,
     so revert straight after reading the result.
6. **Option 2's test, only if option 1 fails, also with no real token:**
   - In a scratch folder linked to the project, add a `vercel.json` declaring `services.web` (`root: "./"`,
     `runtime: "container"`, `entrypoint: "Dockerfile.vercel"`) and a `Dockerfile.vercel` with
     `FROM node:24.22.0-trixie-slim`, `ARG NPM_TASKFORCESH_TOKEN` and
     `RUN test -n "$NPM_TASKFORCESH_TOKEN" && echo "build arg present"`.
   - Set the project variable to a fake value, then run `vercel deploy`.
   - **Pass:** no `missing ... build argument` warning, and the echo prints. Never print the value itself.
7. Clean up: `vercel vcr delete vcr-probe` (or delete the repository on the project's **Images** page), remove the probe
   preview deployments, and put the project variable back as it was.

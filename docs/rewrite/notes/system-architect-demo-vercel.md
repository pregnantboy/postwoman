# SA-72: a Postwoman demo on Vercel (D-212)

- Status: **draft for review** (2026-12-19). Reviewers: infra-expert (Vercel and provider fit, cost, operations),
  fullstack-engineer (can it be built). No code until the owner approves (D-212).
- Scope: a demo for testers only. Production stays AWS-only (CLAUDE.md rule 3). The demo never sends real email and
  never holds real citizen data. Singpass-verified email is off (D-211).
- Sources: I read the Vercel, Upstash, Neon, Cloudflare R2 and Tigris docs directly on 2026-12-19, because Context7 was not
  available in this session. I fetched the BullMQ production guide from its repository. Facts from those pages are
  quoted with their page. **(unsure)** marks the claims I am least sure of, so the reviewers can check those first.

## 0. Summary

- **Run the code we already have, not a rewrite for serverless.** Vercel now has two beta products that fit:
  - **Container Runtime**: a Vercel Function built from a `Dockerfile`.
  - **Daemons**: always-on containers. Vercel's docs name BullMQ workers as a use for them.

  The api and the web app run as one container Function, from our existing image. The worker runs as one Daemon,
  from the same image, with `--role=all`. The BullMQ schedulers (reconciler, scheduled starts, partition maintenance and
  the rest) keep running inside the worker as they do today. **No Vercel Cron, no Vercel Queues, no rewrite of the
  workers.**
- **Four things to sign up for:** Vercel (Pro, see §7 Q1), Postgres (Neon, through the Vercel Marketplace), Redis
  (Upstash on a Fixed plan, or Redis Cloud, through the Marketplace), and S3-compatible storage (Tigris, through the
  Marketplace). Nothing from AWS, and no Singpass.
- **Email is a demo transport inside our own code.** It saves every "sent" email in Redis and makes the same fake SES events
  that the local fake SES makes, using the same function. A demo inbox page shows the emails. The existing events consumer
  applies the events, so statuses, bounces, the auto-halt and reports all move.
- **One flag, `DEMO_MODE`, turns on every demo change**, and the config refuses it on AWS. This is the only change to a
  production code path that needs a careful review (§6, D-1).
- **Fallback if the betas don't hold up:** one small always-on container host outside Vercel, running
  `docker-compose.yml` almost as it is (§1.4).

```mermaid
flowchart LR
  T[Tester's browser] -->|HTTPS| V
  subgraph Vercel project
    V["app: container Function<br/>api + built web app<br/>(existing image, DEMO_MODE)"]
    D["worker: Daemon<br/>same image, --role=all<br/>BullMQ workers + schedulers"]
  end
  V --> PG[(Neon Postgres)]
  D --> PG
  V --> R[(Redis: Upstash Fixed<br/>or Redis Cloud)]
  D --> R
  T -->|presigned PUT, image GET| S[(Tigris bucket<br/>S3 API)]
  V -->|sign only| S
  D --> S
  R -.->|"demo outbox, fake SES and<br/>scan events (lists)"| D
```

## 1. Where each piece runs

| Local today (`docker-compose.yml`) | Demo on Vercel | Code change |
|---|---|---|
| `api` + `web` (the api serves `apps/web/dist`, S-014) | One **container Function** from the existing `Dockerfile` | None to the api. A `vercel.json` (fullstack-engineer owns it) |
| `worker --role=all` (send, jobs, events consumer, scan consumer, schedulers) | One **Daemon**, same image, `command` = worker `--role=all` | The SQS shim (D-3) |
| `migrate` (migrate + seed) | Daemon start command: `migrate` with the migrator URL, then the worker | Seed must be allowed under `DEMO_MODE` (D-1) |
| `postgres` + pg_partman | **Neon** Postgres 17 (Marketplace) | None |
| `redis` (BullMQ Pro) | **Upstash Fixed** or **Redis Cloud** (Marketplace) | None |
| `s3` SeaweedFS (four buckets) | **Tigris** (Marketplace, S3 API), four buckets | None if Tigris passes the D-0 checks |
| `ses` (fake SES, in memory, own port) | Gone. **Demo transport** in `packages/core` | D-2 |
| `sqs` ElasticMQ (SES events, scan results) | Gone. **Redis-list shim** for the SQS client | D-3 |
| `kms` (fake KMS), `fake-singpass` | Not deployed. Singpass-verified email is off (D-211) | Needs the S-157 switch (§4) |
| `apps/docs` (Fumadocs static export) | Optional second Vercel project, static | None. `GUIDE_URL` points at it |

### 1.1 The api: a container Function, not an Express Function

Vercel can run an Express app as a Function ("Vercel runs the entire app as one Vercel Function", docs
`frameworks/backend/express`). Our `apps/api/src/main.ts` does work before it listens: it presigns two probe URLs for the
CSP and checks that the web build exists. It also uses top-level `await`. The image already builds the web app into the
place the api serves it from. The Container Runtime builds "an OCI image from your `Dockerfile`" and routes requests to
port 80 or to `PORT` (docs `functions/runtimes/container`). So we set `PORT=3000` and deploy the image as it is. That is less
change than reshaping `main.ts` into a default export.

How it behaves:
- "Functions not receiving any traffic for 5 minutes in production ... will automatically scale down", with `SIGTERM` and 30 s
  of grace. `main.ts` already closes the server, the queue, Redis and the pools on `SIGTERM`. Sessions, OTPs and rate limits
  are in Redis, so losing an instance loses nothing.
- **Cold start:** the first request after 5 idle minutes starts our full image (Node, dependencies, DB and Redis
  connections). **(unsure)** how long that takes on Vercel. D-0 measures it.
- **Request bodies:** "Vercel Functions accept request bodies up to **4.5 MB** by default", or 20 MiB in a public beta that
  needs the 4 GB memory size on Pro (docs `functions/limitations`). CSV and image uploads go straight to storage through
  presigned URLs, so the limit doesn't touch them. The transactional API's multipart attachments (up to 10 MiB,
  `apps/api/src/transactional.ts`) get a 413 above 4.5 MB in the demo. I think that is fine for a demo. Streamed responses
  (the problem-rows CSV in `apps/api/src/recipients.ts`) are not capped.
- **Region:** Functions default to `iad1`. Set the project's region to Singapore (`sin1`), next to the database and Redis.
  Every BullMQ step and every request makes several round trips to Redis and Postgres, so a region far from them would be
  slow.

### 1.2 The workers: one Daemon

The Daemons docs say: "Run a Celery worker, BullMQ consumer, or video processing worker", and "Vercel restarts daemon
instances that exit or crash", with a `SIGTERM` on deploys (docs `background-workers`, `daemons`). That is exactly
`apps/worker/src/main.ts`: long-running BullMQ Pro workers, the SES events loop, the scan loop, and `scheduleJobs()` every
5 minutes (`apps/worker/src/jobs.ts:117-123`: reconciler every 60 s, scheduled starts every 15 s, partition maintenance
hourly, redaction, digest, notify, key expiry). One instance with `--role=all` is enough for a demo.

Limits that matter (docs `daemons/limits`, beta):
- No inbound HTTP or TCP. That is why the fake SES, ElasticMQ and the fake KMS can't run as Daemons.
- No Preview deployments: Daemons run "in production and custom environments" only.
- Instances: 1, 2, 4 or 8 GiB (default 2 GiB), Linux `amd64`, built from a `Dockerfile`, with a configurable `command`.
- **Hobby quota:** "5 Active CPU-hours and 420 GB-hours of Provisioned Memory per month". When a team runs out, "Vercel stops
  the team's daemons until the first of the next month". A 1 GiB instance running all the time uses 720 GB-hours a month, so
  on Hobby it stops after about 17 days. An always-on demo needs **Pro**. On Pro, Daemons are billed for Active CPU and
  Provisioned Memory, and "Idle instances still use Provisioned Memory". Owner question Q1.

**(unsure)** Daemons and Container Runtime are both beta. If either has gaps we can't see from the docs, the fallback in
§1.4 removes the problem.

### 1.3 Options I weighed and rejected for the workers

- **Vercel Functions + Vercel Cron.** On Hobby, cron runs "once per day" at most, and the reconciler needs every minute and
  scheduled starts need every 15 s. On Pro the minimum is one minute, still not 15 s. Worse, the send worker would have to
  drain BullMQ inside a Function capped at 300 s (Hobby) or 800 s (Pro), so we would rewrite the worker loop, the
  limiter and the in-flight rules (arch §6.2). Rejected: a big rewrite for a demo, and the code would differ from
  production.
- **Vercel Queues (beta).** Its push mode calls a Function for each message. That would replace BullMQ Pro, which is a
  stack rule (CLAUDE.md rule 4) and the core of sending (groups per run, the global limiter, `rateLimit`). Rejected.
- **A small always-on host outside Vercel** (§1.4). Not needed if Daemons work. It is the fallback.

### 1.4 Fallback: one small always-on host

If the Daemons or Container Runtime betas fail D-0, run the stack on one always-on container host. Railway, Render and
Fly.io all run a compose-style set of containers. The image, the fakes and ElasticMQ then run as they do locally, and D-2
and D-3 are not needed (the fake SES already has an inbox page, `packages/testkit/src/fake-ses.ts#indexPage`). Vercel
would then host only the docs site. The cost: one more vendor, and the owner asked for Vercel. Owner question Q2. I have
not compared those hosts' prices or limits. infra-expert would do that if we go this way.

### 1.5 Redis: does BullMQ Pro work with what Vercel offers?

Vercel KV is gone. The Marketplace offers Redis integrations, including Upstash and Redis Cloud (docs `redis`).

BullMQ needs:
- **`maxmemory-policy noeviction`**: "the **only** setting that guarantees the correct behavior of the queues" (BullMQ guide,
  going-to-production).
- **Blocking commands** for workers (`createRedis(..., { blocking: true })` in `packages/core/src/redis.ts`).
- **Lua scripts**, which BullMQ uses heavily.

**Upstash:**
- Eviction: "By default eviction is disabled" and writes are rejected when full. That has the same effect as `noeviction`
  (Upstash docs, `features/eviction`).
- Blocking commands: `BRPOP`, `BLMOVE`, `BRPOPLPUSH` and `BZPOPMIN` are in its command list.
- Upstash says BullMQ works, and adds: "BullMQ accesses Redis regularly, even when there is no queue activity ... **we
  recommend switching to a Fixed plan**" (Upstash docs, `integrations/bullmq`).
- Billing: "EVAL ... billed as one command, plus one command for every `redis.call`". Free tier: 500K commands a month. Pay
  as you go: $0.20 per 100K. Fixed: 250 MB for $10 a month or 1 GB for $20, with no per-command charge (Upstash docs,
  `overall/billing`).
- **The cost of polling: my rough estimate, not measured (unsure).**
  - Idle, the worker still runs about six scheduler jobs a minute (scheduled starts every 15 s, the reconciler and notify
    every minute). Each job runs several BullMQ Lua scripts with many `redis.call`s each.
  - On top of that come the blocking waits on two queues, and `scheduleJobs()` every 5 minutes.
  - That is very likely millions of billed commands a month, far over the free 500K. On pay as you go that could cost more
    than the $10 Fixed plan.
  - D-0 measures it: diff `INFO commandstats` on the local stack, idle for 10 minutes.
- Connection limits: **(unsure)** I could not find Upstash's limit on concurrent connections. We open about 4: api
  request client, api queue producer, worker blocking client, worker mailer client. Each container Function instance adds 2.
- BullMQ's own docs list ElastiCache, MemoryDB, Valkey and Dragonfly as hosts, not Upstash. **(unsure)** whether BullMQ
  **Pro** groups (one group per run, `apps/worker/src/send.ts`) run cleanly on Upstash's Lua engine. D-0 sends a real run
  to check.

**Redis Cloud:** real Redis, where we can set the eviction policy. Its plans are a flat monthly price, so polling costs
nothing extra. **(unsure)** I couldn't read its free-tier size or connection cap from the docs today.

**Recommendation:** Upstash **Fixed 250 MB** ($10 a month), unless D-0 shows a BullMQ Pro problem on Upstash. In that case
use Redis Cloud. Either way, check that eviction is off, and use the `rediss://` URL (the production check in
`packages/core/src/config.ts` wants TLS).

## 2. Services the owner signs up for

| Need | Real service (production) | Demo replacement | Code change |
|---|---|---|---|
| Hosting | ECS Fargate + ALB + CloudFront (infra.md) | **Vercel Pro**: container Function + Daemon | `vercel.json`. A Dockerfile variant if the build secret fails (below) |
| Database | Aurora PostgreSQL 17 + pg_partman | **Neon** PG 17 via the Marketplace. Neon lists `pg_partman` 5.5.0 for PG 14-17 (docs `extensions/pg-extensions`), the same version as `docker/postgres/Dockerfile` | None. Setup steps below |
| Redis | ElastiCache | **Upstash Fixed** or **Redis Cloud** (§1.5) | None |
| Files: CSV uploads, images, attachments, exports | S3 (four buckets) + CloudFront for public images | **Tigris** via the Marketplace, S3 API, four buckets, one public-read for images | None if D-0 passes. Else a Vercel Blob adapter (below) |
| Upload virus scan | GuardDuty → SQS | The existing **fake scanner** (`SCANNER=fake`), with results through the Redis shim | D-3 (shim only) |
| Campaign, test, OTP and transactional email | SES | **Demo transport** (§3) | D-2 |
| SES events (delivery, bounce, complaint) | SES → SNS → SQS | Fake events from `sesEvents()`, through the Redis shim, into the existing consumer | D-2, D-3 |
| OTP login email | SES | Code shown in the demo (§3.3) | D-4 |
| KMS (Singpass-verified email) | KMS in key accounts (ADR 0006 §5) | **None**. Feature off | S-157 switch (D-211) |
| Singpass | Singpass Login (FAPI 2.0) | **None**. Feature off | S-157 switch (D-211) |
| Docs site | CloudFront + S3 static | Optional second Vercel project (static export) | None |
| BullMQ Pro licence | Taskforce token | Same token, as a Vercel build variable (below) | Maybe a Dockerfile variant |

### 2.1 Setup notes and risks per service

**Build token (BullMQ Pro).**
- The `Dockerfile` reads `NPM_TASKFORCESH_TOKEN` from a BuildKit **secret mount** (`RUN --mount=type=secret,id=npm_token`).
- Vercel says: "Vercel passes the same variables to the image build as build arguments" (docs `daemons`). I found nothing
  about secret mounts. **(unsure)**
- If secret mounts don't work, D-0 adds a `Dockerfile.vercel` that takes the token as an `ARG`, in the `build` stage only.
  The final stage copies from `prod-deps`, so the token is not in the shipped image's layers. It is still in the build
  stage's metadata in Vercel's private registry. infra-expert should say whether that is acceptable for this token.
- The owner should also check that the BullMQ Pro licence covers a second, demo deployment. **(unsure)**

**Neon.** Six steps, all by the owner in the Neon console, or by a one-off script run from a laptop with `vercel env pull`.
1. Create a PG 17 project in the Singapore region **(unsure that Neon offers that region through the Marketplace
   integration)**.
2. Create roles `migrator_user` and `server_user` (the same two roles as production, D-046).
3. Run `packages/core/src/db/pg-partman.sql` as the owner role. It is idempotent.
4. Put two URLs in the env: `DATABASE_URL` (server_user) and a migrator URL for the Daemon's start command. **Both must be
   without a query string**, because `dbUrl` in `config.ts` refuses `?` (D-053). Neon's injected `DATABASE_URL` probably
   ends in `?sslmode=require` **(unsure)**, so we set our own variables instead of using the injected ones.
5. TLS: `DB_SSL_ROOT_CERT` must point to a CA file, or the pool connects without TLS and Neon refuses it. Neon's
   certificates chain to public roots **(unsure)**, so a system CA bundle in the image should work, for example
   `/etc/ssl/certs/ca-certificates.crt`. **(unsure)** the `node:*-trixie-slim` base may not ship that file. If not, D-0
   adds the one root PEM next to the RDS bundle in `packages/core/certs/`.
6. Use Neon's **direct** endpoint, not the `-pooler` one. Our pools send `DB_OPTIONS` (`-c statement_timeout=...`) as a
   startup option, and Neon's pooler is PgBouncer in transaction mode: "`statement_timeout` ... carry over" between clients
   (docs `connect/connection-pooling`). **(unsure)** that the direct endpoint accepts the `options` startup parameter. D-0
   checks it.

Keep `DB_POOL_MAX` small (3 for the Function, 5 for the Daemon), since every Function instance opens its own pool.

**Tigris.**
- Our storage code needs these S3 features (`packages/core/src/providers/uploads.ts`, `packages/core/src/uploads/index.ts`):
  - presigned PUT with a signed `Content-Length` (the size cap)
  - `GetObject` with `Range`, `HeadObject` and `DeleteObject`
  - `ListObjectVersions`
  - `PutObjectTagging` and `GetObjectTagging`: the fake scanner and the backstop store the scan result as a tag (`fakeScan`,
    `reconcileFiles`)
  - path-style addressing, which turns on whenever `S3_ENDPOINT` is set
  - browser CORS for the presigned PUT
  - a public-read bucket for images (`FILES_PUBLIC_ORIGIN`)
- Tigris's S3 compatibility page marks `PutObjectTagging`, `GetObjectTagging` and `ListObjectVersions` as supported
  **(unsure: I read a table whose columns I could not fully match to its headings)**. Path-style, the signed
  `Content-Length` and public buckets are not yet checked.
- **Cloudflare R2 is out:** its S3 API page marks `PutObjectTagging` and `GetObjectTagging` as unsupported, so every image
  upload would end `scan_failed`.
- **Vercel Blob** is not an S3 API. Its browser uploads use `@vercel/blob/client` tokens (docs `vercel-blob/client-upload`).
  Using it means a new adapter behind the four interfaces in `providers/uploads.ts`, plus a tag stand-in. That is a story of
  its own (D-8), only if Tigris fails.
- Env: `S3_ENDPOINT` and `S3_PRESIGN_ENDPOINT` = Tigris's endpoint, the `S3_BUCKET_*` names, `FILES_PUBLIC_ORIGIN` = the
  public bucket's URL, and AWS-style keys from Tigris.

## 3. The email mock

### 3.1 What the code does today, and what we reuse

- Campaign mail: `createCampaignSes(config)` builds an `SESv2Client` and `sendChunk` calls `ses.send(SendEmailCommand)`
  (`packages/core/src/delivery/send.ts`).
- Other mail (OTP, test sends, transactional, digests): `createSesMailer(config, redis)` (`packages/core/src/providers/mail.ts`).
- Locally both point `SES_ENDPOINT` at the fake SES. The fake keeps messages in memory and pushes SES-shaped events to
  ElasticMQ. `sesEvents(message)` builds those events from the message, using simulator-style recipients
  (`bounce@simulator.amazonses.com` and the rest, `packages/testkit/src/fake-ses.ts`).
- The worker reads events with `startEventsConsumer`, and `handleBatch` parses them, applies them, updates transactional
  rows, runs the auto-halt and writes metrics (`apps/worker/src/events.ts`).

The fake SES can't run on Vercel: it is an HTTP server that keeps its state in memory. So the demo keeps the **logic** and
moves the **state** into Redis.

### 3.2 Demo transport (D-2)

When `DEMO_MODE` is on, both factories return a **demo SES client** instead of an `SESv2Client`. It has the same
`send(SendEmailCommand)` shape. The transport works like this:
1. It takes the `SendEmailCommand` input and builds the fake's `StoredMessage` from it, the same mapping as `sendEmail` in
   `fake-ses.ts`. It returns `{ MessageId }`.
2. It saves the message in Redis: `LPUSH demo:mail` + `LTRIM 0 1999`.
   - Each item holds the time, from, to, cc, subject, tags (`delivery_id`, campaign) and the HTML.
   - **It keeps the HTML only for the first 50 messages of each run**; the rest keep the headers and status only. A
     10,000-row campaign at about 50 KB of HTML each would otherwise fill a 250 MB Redis.
   - Every key gets a TTL (7 days), because Redis is `noeviction`.
3. If the message has a configuration set (as real SES needs), it pushes the bodies from `sesEvents(message)` to the Redis
   list `demo:q:ses-events`. **The shared function moves from `packages/testkit` to `packages/core`** (testkit re-exports it),
   because the production image installs no dev dependencies.

The rate limiters stay as they are (the BullMQ limiter, `rl:ses:other`), so the demo sends at a realistic pace. Set
`SES_MAX_SEND_RATE` low (for example 14) so a run takes long enough to watch.

### 3.3 What testers see

- **A banner on every page:** "Demo. No email leaves Postwoman. Data is wiped every night." The web app reads a new
  `demo: true` field from the public `/api/auth/config` it already calls (`apps/api/src/auth.ts:77-89`).
- **Demo inbox page** (`/demo/inbox`, signed-in officers only, registered only under `DEMO_MODE`):
  - The list shows the time, to, subject and campaign.
  - A filter by recipient address.
  - Opening a message shows the rendered HTML in an `<iframe sandbox srcdoc>` with no `allow-same-origin` and no
    scripts. The email HTML then can't act as the app, even though it is shown on the app's origin.
  - Unsubscribe links work. They point at `APP_ORIGIN`, which is the demo.
- **Sign-in code:** the OTP is also saved by the demo transport. A demo-only route, `GET /api/demo/otp?email=`, returns the
  latest code for that address. It is rate-limited like the OTP routes. Under `DEMO_MODE` the login page shows "Demo: your
  code is 123456" after the officer asks for a code. No change to `identity/otp.ts` or the OTP route.
- **Bounces and complaints:** the same simulator addresses as locally. A CSV with `bounce@simulator.amazonses.com` rows
  bounces, moves the status page, feeds the blacklist, and trips the auto-halt at the usual thresholds. A hint on the inbox
  page lists the addresses, like the fake SES's own index page.

### 3.4 Fake events reach the real consumer (D-3)

The worker builds `new SQSClient(...)` for the SES events queue and the scan results queue (`apps/worker/src/main.ts`).
Under `DEMO_MODE` it passes a **small object with the same `send()`** that understands three commands:
- `ReceiveMessageCommand`: `BRPOP` from `demo:q:<name>` with the same 20 s wait, up to 10 messages.
- `DeleteMessageBatchCommand`: does nothing.
- `SendMessageCommand`: `LPUSH`.

`<name>` comes from the queue URL. Set `SES_EVENTS_QUEUE_URL` and `SCAN_RESULTS_QUEUE_URL` to placeholder URLs such as
`https://demo.invalid/ses-events`.

`startEventsConsumer`, `handleBatch`, `startScanConsumer` and `fakeScan` don't change. Upstash supports `BRPOP`, so idle
waiting costs one command per 20 s per loop. Set the events consumer to one loop under `DEMO_MODE` instead of 4.

`ponytail:` the pop is at-most-once: an event is lost if the worker dies between `BRPOP` and the commit. The reconciler
already handles rows with no event (SA-30 P-10). The move to "reliable" would be `BLMOVE` to a processing list, but a demo
doesn't need it.

## 4. What is off in the demo, and how

| Off | How |
|---|---|
| Singpass-verified email (E14) | **The S-157 switch** (D-211), off. It is the same switch production uses at launch, so the demo adds nothing here. **It is not built yet** (I found nothing in `config.ts`, the api or the web on 2026-12-19). It is a prerequisite for both production and the demo. Until it exists, the demo shows E14 screens that fail at KMS |
| `unlock` routes (`/p/*`) | `UNLOCK_IN_API` unset (it defaults to false) |
| Real email of any kind | `DEMO_MODE` swaps both SES factories for the demo transport, so no SES client exists (§5) |
| Real SES events, GuardDuty | `SCANNER=fake`. Placeholder queue URLs with the Redis shim |
| Transactional API sending | **Stays on**. It goes through the demo transport like everything else, so testers can try API keys safely. Owner may turn it off (Q7) |
| Attachments above 4.5 MB on the transactional API | Vercel's body limit (413). Not worth working around |
| Weekly report digest, key-expiry mail | Stay on, into the demo inbox |
| Real Singpass demo with the fakes | Not in this design. The fake Singpass keeps its login state in memory, which breaks when a Function scales or restarts. Possible later (Q8) |

## 5. Safety

### 5.1 No real email can leave

Five layers:
1. **No SES code path.** Under `DEMO_MODE` both factories return the demo client. No `SESv2Client` is built, so nothing can
   reach AWS even if someone set AWS keys.
2. **No AWS account.** The owner has none, so there are no SES credentials to leak into the env.
3. **`MAIL_FROM` is not the real sender.** The config refuses `info@mail.postman.gov.sg` (D-099) under `DEMO_MODE`. The demo
   uses something like `demo@postwoman.invalid`. Nothing in the demo can mail as Postman.
4. **`RECIPIENT_ALLOWLIST`** set to reserved domains (`*@example.com`, `*@example.gov.sg`, `*@simulator.amazonses.com`). The
   send path refuses anything else (`packages/core/src/delivery/send.ts`, the P-12 backstop), and the review step counts rows
   outside the list (D-101). The app already shows a "Test environment" notice when the allowlist is set (D-102 (4)).
5. **`DEMO_MODE` can't reach production.** The config refuses it when it sees ECS (the Fargate metadata variable
   `ECS_CONTAINER_METADATA_URI_V4`). infra.md should also list `DEMO_MODE` as never set in a task definition.
   **(unsure)** that this variable is always present on our Fargate tasks. infra-expert to confirm, or name a better signal.

### 5.2 No real citizen data

- Testers could still upload a CSV with real addresses. Layer 4 stops sends to them, but the rows land in Postgres until the
  nightly wipe. Two options for the owner (Q6):
  - Rely on the allowlist, the banner and the nightly wipe (no new code).
  - Also reject uploads with addresses outside the reserved domains under `DEMO_MODE` (a small check in the import, D-6).
- Provide a **sample CSV** with reserved-domain and simulator addresses, linked from the upload step in the demo, so
  testers have no reason to use real ones.

### 5.3 Demo data reset (D-5)

A BullMQ scheduler `demo:reset` in the worker, nightly at 03:00 SGT, registered only under `DEMO_MODE`. **No Vercel Cron.**
Each night it:
1. Pauses both queues and obliterates their jobs.
2. Truncates every app table except the migrations journal and the reference rows. It runs as `migrator_user`: `server_user`
   can't `TRUNCATE` (`audit_log` is SELECT and INSERT only, S-008).
3. Deletes all objects in the four buckets and all `demo:*` Redis keys.
4. Re-seeds: one sample officer, a template, a list, and a finished sample campaign with its report.
5. Resumes the queues.

A simpler alternative is Neon's branch reset from a clean parent branch. It is cleaner for the database, but it needs a Neon
API key in the env and still leaves the storage and Redis. I prefer the job.

### 5.4 Who can sign in

Today any `.gov.sg` address can sign in by OTP (`isGovSg`, `packages/core/src/identity/otp.ts:67`, D-052). Because the demo
shows the code on screen, **anyone who can reach the demo can sign in as any `.gov.sg` address**. The demo's identity check
is not a security control, so access to the whole site is what needs gating.

Options for the owner (Q3, Q4):
- **(a) Vercel Password Protection, scope "All Deployments".** One shared password for the whole site, no code. "Available on
  Pro for $20 per month per protected project" and "Not available on Hobby". "All Deployments" is on all plans (docs
  `deployment-protection`).
- **(b) Vercel Authentication, "All Deployments".** Only "Vercel users with suitable access rights", so each tester needs
  a seat on the team. Probably not practical.
- **(c) An app-level gate under `DEMO_MODE`.** A shared access code checked by the api before any route. It sets a cookie.
  A small story (D-7), with no Vercel add-on.
- **(d) Open to the public.** Not recommended. A public site with the government crest and "Postman" branding on a
  `vercel.app` address is a ready-made phishing look-alike. **This is a product trade-off for the PM**: the demo's
  domain, branding and banner text.

On top of any of these, the owner may want to limit sign-in to listed testers (`DEMO_OFFICERS`), or let non-`.gov.sg`
testers in (Q4).

## 6. Code changes as stories (smallest set first)

| Id | Story | Touches production code? | Scope |
|---|---|---|---|
| **D-0** | **Spike, no app code.** Deploy the current image as a container Function and a Daemon. Connect Neon, Redis and Tigris. Check each **(unsure)** item in this note: build token, Neon TLS, direct endpoint plus `options`, `sin1` for Functions and Daemons, cold start, BullMQ Pro groups on the chosen Redis, idle `INFO commandstats`, and the Tigris tagging, signed `Content-Length`, path-style, CORS and public read. Writes `vercel.json` and maybe `Dockerfile.vercel`. Go or no-go on §1.4 | No | Config files only. The biggest risk is the betas. Its result decides D-8 and §1.4 |
| **D-1** | `DEMO_MODE` in `config.ts`. Off by default. Refused when ECS is detected. When on, with `NODE_ENV=production` still applying every other production check, the production checks allow: `S3_ENDPOINT` and `S3_PRESIGN_ENDPOINT`, `SCANNER=fake`, the local configuration set names, and placeholder queue URLs. They require `MAIL_FROM` **not** to be the real sender and `RECIPIENT_ALLOWLIST` to be set. `seed.ts` may run under `DEMO_MODE`. `/api/auth/config` returns `demo` | **Yes**: `config.ts`, `seed.ts`, `auth.ts`. Justified below | One schema key, a few check changes, `config.test.ts` cases in both directions |
| **D-2** | Demo transport in `packages/core` (`demo/` module): the demo SES client, the Redis outbox, `sesEvents` moved from testkit into core. `createCampaignSes` and `createSesMailer` return it under `DEMO_MODE` | **Yes**: one branch in each factory. Default unchanged | A new module plus two branches. Test: a run's events reach `demo:q:ses-events` |
| **D-3** | The Redis-list SQS shim. `apps/worker/src/main.ts` picks it under `DEMO_MODE` for both consumers, with one events loop | Worker `main.ts` only: one choice of client | Small module. The existing `events.int.test.ts` pattern, run through the shim |
| **D-4** | Web and api demo screens: the banner, `/demo/inbox` (sandboxed iframe), `GET /api/demo/otp` with the code on the login page, the simulator hint and the sample CSV link | Demo routes registered only under `DEMO_MODE`. The web shows them only when `demo` is true | Two api routes, one page, a login-page addition, a banner. ux-designer may want to see the inbox |
| **D-5** | `demo:reset` scheduler and the demo seed (§5.3) | Worker `jobs.ts`: registered only under `DEMO_MODE` | One job, one seed script |
| D-6 | *(If Q6 = yes)* Reject non-reserved addresses at CSV import under `DEMO_MODE` | Import path: one check | Small |
| D-7 | *(If Q3 = c)* App-level access gate | api: one middleware, only under `DEMO_MODE` | Small |
| D-8 | *(Only if Tigris fails D-0)* Vercel Blob adapter for the four storage interfaces, plus a tag stand-in in Redis | Storage factories: one branch | Medium: four interfaces, a client-upload route, browser upload changes |
| — | **Prerequisite (production too):** S-157, the switch for E14 (D-211) | Yes, but production needs it anyway | Backlog story S-157 |

**Why D-1 to D-5 touch production paths, and how to keep that safe.**
- Each change is a branch on one flag, and the default leaves production behaviour as it is.
- I chose a flag over running the demo with `NODE_ENV=development`. Development mode skips **every** production check, which
  would let a public demo run on the local-only secrets (`OTP_HMAC_KEY`, `UNSUBSCRIBE_TOKEN_KEYS`, `CITIZEN_SESSION_KEY`
  defaults in `config.ts`).
- With `DEMO_MODE`, the demo keeps those checks and relaxes only the named keys.
- The reviewer for D-1 should check that each relaxed check stays strict when `DEMO_MODE` is off, with tests for both.
- The other way to avoid touching factories is to run the fake SES as its own Function service and point `SES_ENDPOINT`
  at it. It fails on three counts: its state is in memory, a Function scales to zero, and Daemons can't call a protected
  deployment URL without bypass tokens. So I didn't choose it.

## 7. Open questions for the owner

1. **Vercel plan.** Pro, so the worker can run all month. On Hobby the Daemon stops after about 17 days at 1 GiB, or you
   stop it between demo sessions.
2. **Betas or a plain host.** Vercel Daemons and Container Runtime are both beta. Accept that, with D-0 deciding? Or go
   straight to one always-on container host outside Vercel (§1.4), which needs almost no code but adds a vendor?
3. **Access gate.** Vercel Password Protection ($20 a month on Pro, no code), an app-level access code (D-7), or open (not
   recommended)?
4. **Who signs in.** Only `.gov.sg` addresses, as in production? Any address, for testers outside government? Only a listed
   set of testers?
5. **One shared inbox.** All testers see all demo mail. Fine for fake data, or should each officer see only mail from their
   own campaigns?
6. **Real data.** Rely on the recipient allowlist, the banner and the nightly wipe? Or also reject CSVs with
   non-reserved addresses (D-6)?
7. **Transactional API in the demo.** Keep it on (it is mocked like everything else), or hide API keys?
8. **Singpass-verified email in the demo, later.** Not in this design. Do you want a later story that runs it with the fake
   Singpass and fake KMS?
9. **Address and branding** (with the PM). A `vercel.app` name or a custom domain (never under `gov.sg`)? How strongly should
   it say "demo" so it can't pass as the real Postman?
10. **Reset time.** Nightly at 03:00 SGT, or on demand only?
11. **Licence.** Does the BullMQ Pro licence cover a demo deployment?

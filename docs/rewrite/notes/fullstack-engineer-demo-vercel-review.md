# FE-148: buildability review of the Vercel demo design (SA-72, D-212)

- Reviewer: fullstack-engineer, 2026-12-19. Review only: no app code is written until the owner approves the design (D-212).
- Input: `docs/rewrite/notes/system-architect-demo-vercel.md` (commit 1bf46539, renumbering 14a5cad0), D-211 and D-212 in
  `docs/rewrite/decisions.md`.
- Update (same day): reviewed again against D-214 (the owner's answers to §7), D-215 (2) (the demo email guard) and
  backlog story S-158 (the E14 switch). D-6 and D-7 are out (D-214), so they are gone from this review. §3 has the S-158 review.
- Method: I read the code each story touches. I also checked the built image (`postwoman-app:latest`) with `docker run` and
  `docker history`. I did not check Vercel, Neon, Upstash or Tigris behaviour. Those claims stay as D-0 checks or go to infra-expert.
- Severity: **P0** means the design as written does not start or does not work. **P1** means it works, but the note is wrong
  or a step is missing that will bite during the build. **P2** is a smaller fix or a simpler option.

## 0. Verdict

The plan is buildable. Running the existing image as one container Function and one Daemon is the right call: the api already
serves the web build, and the worker already runs as one process with `--role=all`. The production code changes are small.

Three things stop the demo from starting as written. Each needs only env values or a file, not code (§1, P0-1 to P0-3).

The changes I would make to the stories:
- **D-1 is smaller than the note says.** Five production checks need to change (four, plus `SES_ENDPOINT` from D-215). The configuration-set names, the queue URLs
  and the seed need no code.
- **D-2 should not make testkit re-export from core.** That creates a project-reference cycle.
- **D-3 needs its own blocking Redis connection.**
- **D-5 should not use `obliterate` from inside a jobs-queue job.** A smaller reset is to truncate, flush Redis, then exit
  and let Vercel restart the Daemon.
- **S-158 needs two more lines** before the demo or launch can run with E14 off (§3, P1-1).

## 1. P0: the demo would not start

**P0-1. The image has no system CA bundle, so §2.1 step 5 fails.**
- I checked the built image: `/etc/ssl/certs` does not exist, and the `ca-certificates` package is not installed.
- `DB_SSL_ROOT_CERT` is read with `readFileSync`, and the pool uses that file as its only CA
  (`packages/core/src/db/client.ts:23-33`). Node's own root list is not used. Pointing it at
  `/etc/ssl/certs/ca-certificates.crt` makes every service throw `Invalid config: DB_SSL_ROOT_CERT` at start.
- Fix, with no code: commit the root PEM that Neon's certificates chain to (D-0 confirms which root) as
  `packages/core/certs/<name>.pem`. The Dockerfile already makes that folder readable (`Dockerfile:37`).
  `DB_SSL_ROOT_CERT` then points at `/app/packages/core/certs/<name>.pem`.

**P0-2. The worker's config refuses the default KMS keys, and D-1 doesn't relax them.**
- `config.ts:200-201` refuses `KMS_MSG_KEY_ARN` and `KMS_MAC_KEYS` on account `000000000000` for the worker. The demo
  leaves them unset, so the worker stops at `loadConfig` with `Invalid config: KMS_MSG_KEY_ARN, KMS_MAC_KEYS`.
- Fix, with no code: set placeholder ARNs on another account, for example
  `arn:aws:kms:ap-southeast-1:111111111111:alias/demo-off`. With no `KMS_ENDPOINT` and no AWS keys for KMS, any E14 import
  fails at KMS, which matches the note's §4 "until the flag exists".
- S-158 should skip these two checks while E14 is off (P1-1). Then the placeholders aren't needed, for the demo or for a
  production launch before the key accounts exist.

**P0-3. `DATABASE_READ_URL` is required, and the note doesn't list it.**
- `createDb` throws without it (`packages/core/src/db/client.ts:106`). The api and the worker both call `createDb`
  (`apps/api/src/main.ts:11`, `apps/worker/src/main.ts:25`).
- Fix: set it to the same Neon URL as `DATABASE_URL`, with no query string.
- Each process opens two pools: a writer (`DB_POOL_MAX`) and a reader (`DB_READ_POOL_MAX`, default 5). §2.1 sizes only the
  writer. Set `DB_READ_POOL_MAX` small too (2 for the Function), because each Function instance opens both pools.

## 2. Each story against the code

### D-0 (spike, config only)

Buildable as described. Add these checks to its list:
- **Build token** (`Dockerfile:15-18`):
  - The token comes in through a BuildKit secret mount as an env var. The `.npmrc` line is single-quoted, so the layer
    holds only the `${...}` placeholder, and the file is deleted in the same `RUN`.
  - `docker history --no-trunc postwoman-app:latest` shows no token. The final stage copies only from `prod-deps`
    (`Dockerfile:40-46`).
  - If Vercel ignores secret mounts, the mount is optional, so the env var is empty and `pnpm fetch` fails with 401 on the
    `@taskforcesh` package. The build **fails closed**; it doesn't leak.
- **Cache mounts.** The two `pnpm install --offline` steps need the store that `pnpm fetch` wrote into the cache mount
  (`Dockerfile:25-26`, `:32-34`). If Vercel's builder drops cache mounts between steps, the offline install fails.
  D-0 checks this together with the secret mount.
- **`Dockerfile.vercel` with an `ARG`.** The token's value would be recorded in the build stage's history. It would not be
  in the final image. I agree that infra-expert should decide whether that is acceptable.
- **Image.** The local image is 931 MB and `arm64`, because it was built on a Mac. Vercel builds on its own `amd64` machines,
  so that is fine. To test locally, build with `--platform linux/amd64`. D-0 checks Vercel's image size limit.
- **One process per role holds.** The default `CMD` is the api (`Dockerfile:46`). The worker is `node apps/worker/dist/main.js
  --role=all`. The Daemon's start command needs care (P1-5).
- **`TRUST_PROXY_HOPS` must be ≥ 1** in production (`config.ts:190`). D-0 checks what Vercel puts in `X-Forwarded-For`, so
  that `req.ip` is the tester and not Vercel's proxy. The per-IP OTP limits depend on it (`config.ts:157-158`).
- **The api presigns at boot** (`apps/api/src/main.ts:18-19`), so the Function needs `AWS_REGION`, `AWS_ACCESS_KEY_ID` and
  `AWS_SECRET_ACCESS_KEY` (Tigris keys) at start. Without them the SDK throws and the Function never listens.
- **Sockets after idle** (unsure): if Vercel pauses a Function instance between requests, idle pg and Redis sockets may
  be dead when it wakes. The pool has `keepAlive: true` (`client.ts:42`), and ioredis reconnects. D-0 should idle for
  10 minutes, then sign in, and check the first request doesn't hang.

### D-1 (`DEMO_MODE` in config)

Buildable, and **smaller than the note says**. Against `PRODUCTION` in `packages/core/src/config.ts:169-214`:

| Check | Line | Needs a `DEMO_MODE` change? |
|---|---|---|
| `MAIL_FROM` must be `info@mail.postman.gov.sg` | 175 | **Yes**: under `DEMO_MODE`, require it to be anything else |
| `S3_ENDPOINT` must be unset | 194 | **Yes**: allow it |
| `S3_PRESIGN_ENDPOINT` must be unset | 195 | **Yes**: allow it. Tigris has one public endpoint, so setting only `S3_ENDPOINT` may be enough (the presigner falls back to it, `providers/uploads.ts:54`), but the check on line 194 still needs the change |
| `SCANNER` must not be `fake` | 211 | **Yes**: allow `fake` |
| `SES_CONFIGURATION_SET_*` | 178-181 | **No.** They refuse only the `pw-local-*` defaults. Set `pw-demo-tracking` and the rest |
| Queue URLs | 72, 104 | **No.** No production check reads them. `https://demo.invalid/ses-events` passes the schema and the worker's checks (`apps/worker/src/main.ts:21-23`) |
| `RECIPIENT_ALLOWLIST` must be set | 177 | No; already required. Note: `*` passes this check (P1-3) |
| `SES_ENDPOINT` must be unset | 196 | **Yes**, added by D-215 (2): under `DEMO_MODE`, require exactly `https://ses.demo.invalid` |
| `KMS_*` | 200-201 | No if placeholder ARNs are set (P0-2) |
| `FILES_PUBLIC_ORIGIN` | 213 | No, but the value must be an origin with **no path** (P1-6) |

- **The seed needs no change, so drop it from D-1.**
  - `seed.ts` adds one user, `officer@open.gov.sg` (`packages/core/src/db/seed.ts:5-11`). OTP sign-in creates users anyway.
  - It refuses `NODE_ENV=production` (`seed.ts:15`). Keep that.
  - It also seeds an address on a real government domain, which a demo shouldn't do. D-5's demo seed replaces it.
- **The ECS check: add a positive signal too.** The note refuses `DEMO_MODE` when `ECS_CONTAINER_METADATA_URI_V4` is set.
  That is a denylist: it fails open if the variable is ever missing. Also requiring a Vercel-only variable (for example
  `VERCEL`) makes it fail closed. **(unsure)** whether Vercel sets `VERCEL` in container Functions and Daemons. D-0 checks.
  Tests would set the variable on purpose.
- `/api/auth/config` gets `demo: config.DEMO_MODE` (`apps/api/src/auth.ts:80-88`), and the web's `SiteLinks` type gets
  the field (`apps/web/src/contact.ts:15-17`).
- **Scope:** `config.ts` (one schema key, five rule changes, one guard), `config.test.ts` (each relaxed check both ways,
  plus the ECS and Vercel guard), `auth.ts` (one field), `contact.ts` (one field). Four files, no new module.

### D-2 (demo transport)

Buildable. Two things in the note are wrong:

**P1-2. "testkit re-exports `sesEvents` from core" creates a build cycle.**
- `packages/core/tsconfig.json:10-13` references `../testkit`, because core's int tests import testkit and core compiles its
  tests (`"include": ["src"]`).
- If testkit then imports core, `tsc -b` (`package.json:10`) has a circular project reference.
- Fix: **move the whole fake SES into core**, not only `sesEvents`. That means `fake-ses.ts` and `fake-ses-main.ts`, into a
  `packages/core/src/demo/` module.
  - It uses only `node:http` and `node:crypto` (`packages/testkit/src/fake-ses.ts:1-2`).
  - The demo transport can then reuse the fake's `SendEmailRequest` to `StoredMessage` mapping as well as `sesEvents`.
  - Steps: update the compose `ses` command path (`docker-compose.yml`, the `ses` service) and the test imports in api,
    worker and core.

**Where the demo client is chosen: settled by D-216 (2), in the two factories.**
- I proposed choosing the client at the three call sites. D-216 (2) keeps the choice in the two SES factories instead, so
  each factory has one choice point. I follow D-216. How it maps onto the code:
  - **One shared builder for the real client.** Both factories build their `SESv2Client` through it, and it throws under
    `DEMO_MODE` (D-215 (2)). Any path that tries to build a real client fails closed, including one added later.
  - **`createCampaignSes`** (`packages/core/src/delivery/send.ts:30`): under `DEMO_MODE` it returns the demo client.
    - The demo client writes its outbox to Redis, so the factory needs a Redis argument. Today it takes only `config`.
    - That changes its signature and its one production call site, `apps/worker/src/main.ts:61`. The worker already has
      a non-blocking client for the mailer (`main.ts:46`), so the two can share it.
  - **`createSesMailer`** (`packages/core/src/providers/mail.ts`, `createSesMailer(config, redis, ses = ...)`): under
    `DEMO_MODE` the default for `ses` becomes the demo client. The mailer keeps its rate limiter and configuration sets.
    - My detail stands (D-216): it throws only when no client is injected **and** it would have to build a real one. An
      injected client, as in the int tests, is used as given.
  - **No call site changes** except the extra Redis argument at `apps/worker/src/main.ts:61`. `apps/api/src/main.ts:29` and
    `apps/worker/src/main.ts:46` stay as they are.
  - **`SES_ENDPOINT=https://ses.demo.invalid`** is required under `DEMO_MODE` (D-215 (2)). It never resolves, so it is the
    last guard.
- One type-only change: `SendDeps.ses` from `SESv2Client` to `Pick<SESv2Client, 'send'>` (`delivery/send.ts:42`), because
  the demo client is not an `SESv2Client`. The only call is `deps.ses.send(...)` (`delivery/send.ts:196`).
- The otp.ts path in D-215 is now fixed.

Other D-2 notes:
- **OTP codes.** They are 8 characters from `OTP_ALPHABET`, not 6 digits (`packages/core/src/identity/otp.ts:11-12`).
  - The code is in the subject, `One-Time Password (OTP) for Postman - ${otp}`, and the mail has the tag `kind: 'otp'`
    (`otp.ts:113-117`). So the transport can save `demo:otp:<email>` from the subject without touching `otp.ts`.
  - `requestOtp` awaits `mailer.send`, so the code is in Redis before `POST /api/auth/otp` returns. The login page can fetch
    it right after.
- **"HTML for the first 50 messages of each run".** It works: campaign mail carries the `run_id` tag
  (`delivery/send.ts:192`).
- **Scope:** move two files from testkit into `core/src/demo/` and update their importers, add one transport file (client
  plus outbox), add the `DEMO_MODE` choice and the real-client throw in both factories, and pass Redis to
  `createCampaignSes` at `apps/worker/src/main.ts:61`. Tests:
  - under `DEMO_MODE` each factory returns the demo client, and building a real client throws
  - an injected client is used as given
  - a campaign chunk's events land on `demo:q:ses-events`
  - an OTP lands on `demo:otp:*`
  - the outbox trims and sets a TTL

### D-3 (Redis-list SQS shim)

Buildable. One fix and two notes:

**P1-4. The shim needs its own blocking Redis connection for each loop.**
- A 20 s `BRPOP` blocks the whole ioredis connection.
- The normal client has a 2 s `commandTimeout` (`packages/core/src/redis.ts:15`), so a `BRPOP` on it times out every time.
- The shared BullMQ `connection` (`apps/worker/src/main.ts:24`) must not be blocked either.
- Fix: one `createRedis(url, { blocking: true })` for each consumer loop. On `stop()`, disconnect it: ioredis can't cancel a
  `BRPOP`, and the loops pass `abortSignal` and wait for it (`apps/worker/src/events.ts:45`, `apps/worker/src/scan.ts:48`).
  Without the disconnect, a `SIGTERM` waits up to 20 s of the 30 s grace period.

Notes:
- **Types.** The deps are typed `SQSClient` (`events.ts:22`, `scan.ts:18`). Widen both to `Pick<SQSClient, 'send'>`.
  This is a type-only change.
- **Return values.** `DeleteMessageBatch` must return `{}`, because the consumer reads `out.Failed` (`events.ts:124`).
  `Receive` must fill `MessageId` and `Body`. One `BRPOP`, then `RPOP key 9`, gives up to 10 messages.
- **At-most-once delivery (P2).** Events are lost not only when the worker dies. Any failed `handleBatch` loses them too:
  the code relies on SQS bringing the message back (`events.ts:53-57`), and a no-op delete never does.
  - For a demo that only means a status stays at "sent".
  - If the PM wants it fixed, it is small: `BLMOVE` to `demo:q:<name>:inflight`, delete with `LREM`, and push back on start.
- **One events loop.** `startEventsConsumer` already takes `loops` as its second argument (`events.ts:30`). Pass 1 under
  `DEMO_MODE`. No change to `events.ts`.
- **Scope:** one shim file, about four lines changed in worker `main.ts:75` and `:81`, and two type widenings. Test: the
  `events.int.test.ts` pattern run through the shim, plus a stop-while-blocked test.

### D-4 (demo screens)

Buildable. Places it touches:
- **Banner:** the shell (`apps/web/src/shell.tsx`), reading `demo` from `useSiteLinks()` (`apps/web/src/contact.ts:23`).
- **Login code:** `apps/web/src/auth/LoginPage.tsx`, after the `code` step starts (`LoginPage.tsx:70`). It is an 8-character
  code (see D-2).
- **Inbox route:** one lazy route in `apps/web/src/routes.tsx` (next to `:108-111`), so the home bundle budget doesn't move.
- **Message view: reuse what exists.** `apps/web/src/campaigns/Preview.tsx` already renders email HTML in `sandbox=""`, and
  `PrivateMessageDialog.tsx:160-161` adds `frameCsp(...)` from `@postwoman/templating/unlock`. The inbox should use the same
  component, not a new iframe.
- **API routes:** `GET /api/demo/mail` (signed in) and `GET /api/demo/otp` (public, rate-limited). Register them in
  `apps/api/src/app.ts` beside `authRoutes` (`app.ts:105`), only under `DEMO_MODE`.

**P2. "Unsubscribe links work" is not true inside `sandbox=""`.**
- A sandbox with no `allow-popups` blocks `target=_blank`. A same-frame click would load the unsubscribe page inside the
  small preview frame.
- Simpler: show the message's `List-Unsubscribe` link (already in the stored `headers`) as a normal link next to the frame.

**Scope:** two api routes in one new file, one page, one login-page addition, one banner, and one `SiteLinks` field.
Tests: a route test for each `DEMO_MODE` state (404 when off), and a page test for the inbox list.

### D-5 (nightly reset)

**P1-7. The reset as written has three problems.**
1. **`obliterate` from inside a jobs-queue job.** The reset job is itself an active job on the jobs queue. BullMQ refuses
   to obliterate a queue with active jobs unless `force: true`, and with force it deletes the job that is running it.
   The note also says "pause both queues", but the job runs inside one of them.
2. **`TRUNCATE` needs migrator credentials in the worker.** `server_user` can't truncate (note §5.3). The worker has no
   migrator URL today, and the config has no key for one. D-5 needs a new key (for example `DEMO_MIGRATOR_DATABASE_URL`) and a
   second writer pool built from it.
3. **Sessions are not under `demo:*`.** Deleting only `demo:*` keys leaves sessions pointing at deleted users.

**Smaller reset that avoids all three:** a `demo:reset` scheduler whose handler does this:
1. Truncate every table in `public` except `suppression_policy`, the only reference data a migration inserts
   (`packages/core/src/db/migrations/0000_init.sql:304`). The `ops` journal stays. Use `TRUNCATE ... CASCADE`, as the migrator.
2. `FLUSHDB`. This clears BullMQ, sessions, OTPs, rate limits and the demo outbox in one step.
3. `process.exit(0)`.

Vercel restarts the Daemon ("restarts daemon instances that exit or crash", note §1.2). The start command then runs migrate
(idempotent), the demo seed and the worker, and `scheduleJobs()` puts the schedulers back (`apps/worker/src/main.ts:89-93`).
The code already heals from a Redis flush (SA-60 §3).

Checks and settings for this reset:
- **(unsure)** that Upstash allows `FLUSHDB`. D-0 checks.
- **Storage:** a 2-day expiry lifecycle rule on the buckets, if Tigris supports one **(unsure)**. That needs no code;
  otherwise the reset lists and deletes the objects.
- **Time: 03:00 SGT, as D-214 decides.** The redaction job runs at the same minute (`apps/worker/src/jobs.ts:120`). That is
  fine, but `TRUNCATE` may wait on redaction's lock and hit `lock_timeout` (10 s in the migrate `DB_OPTIONS`). Give the
  reset job `attempts: 3` with a backoff, so a lock wait retries instead of skipping a night.

**Scope:** one handler in `apps/worker/src/jobs.ts` (dispatch at `:30-80`, scheduler at `:117-123`, both only under
`DEMO_MODE`), one config key, one demo seed script, and the Daemon command (P1-5). Test: an int test that seeds data, runs
the reset against a migrated test DB, and checks that a second migrate applies nothing and `suppression_policy` keeps its rows.

### D-6 and D-7: not built (D-214)

D-214 rules out both: no CSV address rejection, and no app access gate (the owner manages access). One fact for the record:
the code already refuses a **whole send** if any row is outside the allowlist (`packages/core/src/campaigns/send.ts:91-95`,
D-101 (2)). So stored real addresses are never "sent" to, not even into the demo inbox. That supports D-214's choice.

### D-8 (Vercel Blob adapter)

Buildable but the biggest story, as the note says. It replaces the four interfaces in `packages/core/src/providers/uploads.ts`
and the browser upload code. It needs a stand-in for object tags (`uploads.ts:166-177`). Only if Tigris fails D-0.

## 3. Other findings

**P1-1. S-158 (the E14 switch): the design treats it right, with two gaps and one wrong number.**

What the design gets right:
- It uses the same switch as production, off, and adds nothing demo-only for E14 (note §4). That matches D-211 and S-158.
- It doesn't deploy the fake KMS or the fake Singpass, and `UNLOCK_IN_API` stays off. With the switch off, nothing in the
  demo needs them.
- The note calls the switch a prerequisite for the demo. It should be. Until S-158 lands, the demo shows E14 screens that
  fail at KMS.

What to fix:
1. **The note still says S-157** (§1, §2, §4, §6, after 14a5cad0). S-157 is the `unlock` canary (done). The switch is
   **S-158** (D-214). The architect should update the five places.
2. **S-158 should also cover the KMS config checks.** The worker refuses the default KMS ARNs (`config.ts:200-201`), and the
   unlock service checks Singpass and KMS settings (`config.ts:203-209`).
   - With the switch off, those checks should be skipped. The worker also shouldn't build the KMS client
     (`apps/worker/src/main.ts:40`).
   - Without this, the demo needs placeholder ARNs (P0-2), and so does a **production launch before the key accounts
     exist**, which is the case D-211 was written for.
   - I suggest the PM adds one line to S-158's acceptance: "Off: the worker starts with no KMS settings."
3. **"The guide page is hidden" can't be a server-side setting.** The guide is a static export (`apps/docs/next.config.*`,
   `output: 'export'`). Four pages mention E14: `singpass-verified-email.mdx`, `index.mdx`, `create-a-campaign.mdx` and
   `manage-campaigns.mdx` under `apps/docs/content/docs/`.
   - Hiding them needs a **build-time** setting for the docs site, or a docs build without those pages.
   - For the demo this matters only if the optional docs project is deployed (note §1, last row).
   - The PM should say which. A build-time env for the docs site is the smaller change.

Two small additions I'd make:
- **`DEMO_MODE` should refuse E14 on.** The demo has no KMS and no Singpass, so `DEMO_MODE=true` with the switch on can't
  work. One check in `config.ts`, beside D-1's guard.
- **Both switches go out through `/api/auth/config`** (`apps/api/src/auth.ts:80-88`). S-158 and D-1 each add one field
  there. Build S-158 first, so D-4's screens never show E14.

S-158 scope, as I read the code:
- one config key
- route guards in `apps/api/src/campaigns.ts`, `recipients.ts`, `run.ts` and `protected-page.ts`
- the web hides the option in about 15 files under `apps/web/src/campaigns/` and `apps/web/src/recipients/Review.tsx`;
  most are a single condition, and the entry point is `CreateCampaignDialog.tsx`
- skip the KMS checks and the KMS client when off (gap 2)
- the docs build-time setting (gap 3)
- tests in both states

It is wide but shallow. It is needed for production too.

**P1-3. The allowlist hides officer mail in the demo.** Settled by D-216 (5): option (a).
- With `RECIPIENT_ALLOWLIST` set to reserved domains (note §5.1, layer 4), every mail **to an officer** is skipped:
  - test sends (`test-send.ts:209`)
  - completion emails (`notifications/completion.ts:80`)
  - key-expiry mail (`notifications/expiry.ts:54`)
  - the weekly digest (`delivery/digest.ts:35`)
- So the note's §4 row "digest, key-expiry mail stay on, into the demo inbox" is wrong for testers signing in with real
  `.gov.sg` addresses. Only OTP mail ignores the allowlist.
- Options for the PM:
  - **(a)** Testers sign in as `@example.gov.sg`. `isGovSg` accepts it (`packages/core/src/identity/email.ts:6-9`), and it
    can be on the allowlist.
  - **(b)** Set the allowlist to `*`. Layer 1 (no SES client) already stops all real mail, but then layer 4 does nothing.
- **I recommend (a), with the login page under `DEMO_MODE` suggesting an `@example.gov.sg` address.** Note also that
  allowlist entries match one domain exactly, with no subdomains (`packages/core/src/allowlist.ts:1-3`).
- **D-216 (5) settles it:** testers sign in as `<name>@example.gov.sg`, and the demo allowlist is `example.gov.sg` plus the
  bounce and complaint simulator addresses. Officer mail reaches the demo inbox, and no real officer address is stored. The
  login page says so.
- **Transactional API (on, mocked, D-214):** it also checks the allowlist (`packages/core/src/transactional/index.ts:233`).
  A call to an address off the list is recorded as failed, not shown in the inbox. The API key page or the guide should
  tell testers to send to `@example.gov.sg` or the simulator addresses.

**P1-5. The Daemon start command.**
- In compose, migrate runs as `migrator_user` with its own `DATABASE_URL` and `DB_OPTIONS` (`docker-compose.yml`, the
  `migrate` service). In the Daemon, one env holds both roles, so the command has to override them for the migrate step.
- Without `exec`, `sh` stays as PID 1 and doesn't pass `SIGTERM` on. Compose hides this with `init: true`, but the image has
  no init.
- The command:
  ```sh
  sh -c 'DATABASE_URL="$MIGRATOR_DATABASE_URL" DB_OPTIONS="-c lock_timeout=10s" node packages/core/dist/db/migrate.js \
    && exec node apps/worker/dist/main.js --role=all'
  ```
- Also: on a deploy, the api Function can start before the Daemon has migrated. Then new api code runs on the old schema for
  a short time. For a demo that is acceptable, but say so.

**P1-6. `FILES_PUBLIC_ORIGIN` must have no path.**
- `config.ts:213` requires `new URL(v).origin === v`. A path-style public URL (`https://<endpoint>/<bucket>`) fails.
- Use Tigris's virtual-hosted public URL (`https://<bucket>.<endpoint>`), if Tigris serves public buckets that way
  **(unsure)**. D-0 checks.
- Uploads can stay path-style (`forcePathStyle` is on whenever `S3_ENDPOINT` is set, `providers/uploads.ts:44`). Only the
  public image URL needs the virtual-hosted form.

**P1-8. Preview deployments should be off.**
- Daemons don't run on Preview (note §1.2), but the api Function does, against the same Neon and Redis.
- A Preview api would run newer code with no migrate. Its random origin also differs from `APP_ORIGIN` and from the bucket's
  CORS origin, so uploads fail there.
- Turn Previews off for this project, or give them their own database. This is a `vercel.json` or project setting, part of D-0.

**P1-9. The bucket's CORS rule is a missing setup step.**
- The browser PUTs to the presigned URL. Locally SeaweedFS gets `-s3.allowedOrigins` (`docker-compose.yml`, the `s3`
  service).
- Tigris needs a CORS rule on the uploads and attachments buckets: the demo origin, `PUT`, header `content-type`. Add it to
  §2.1 "Tigris" as an owner step (`aws s3api put-bucket-cors` against the Tigris endpoint), and check it in D-0.

**P2. Cookies on `vercel.app` need no change.**
- The session cookie is `__Host-pw_sess` with `secure`, `httpOnly` and `sameSite: 'lax'`, and no `Domain`
  (`apps/api/src/auth.ts:28-29`). That works over HTTPS on any host.
- `vercel.app` is on the Public Suffix List, so other Vercel sites can't set or read it.

**P2. Neon roles** (unsure, for infra-expert): roles made in the Neon console may get extra privileges from Neon's admin role.
That would undo `server_user`'s limits (`0000_init.sql:369-379`, for example no `UPDATE`/`DELETE` on `audit_log`). Creating
`server_user` with SQL as the owner role may avoid it.

**P2. Neon compute never sleeps**: the reconciler queries Postgres every 60 s (`jobs.ts:117`), so scale-to-zero never kicks
in. That is a cost question for infra-expert.

## 4. Env vars the note misses

Beyond the note's list, the demo needs:
- `DATABASE_READ_URL` (P0-3) and `DB_READ_POOL_MAX`
- `MIGRATOR_DATABASE_URL` (Daemon only, P1-5); D-5's key if the reset truncates from the worker
- `DB_SSL_ROOT_CERT` pointing at a committed PEM (P0-1)
- `DB_OPTIONS` (required in production, `config.ts:172`)
- `KMS_MSG_KEY_ARN` and `KMS_MAC_KEYS` placeholders (worker, P0-2)
- `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` for Tigris (api and worker; the api presigns at boot)
- `TRUST_PROXY_HOPS=1` (`config.ts:190`)
- `OTP_HMAC_KEY` and `UNSUBSCRIBE_TOKEN_KEYS`, new random values (`config.ts:191-192`)
- `APP_ORIGIN`, `CONTACT_URL`, `TERMS_URL`, `PRIVACY_URL`, `GUIDE_URL`, all set on purpose (`config.ts:183-188`)
- `SES_CONFIGURATION_SET_TRACKING`, `_NO_TRACKING`, `_TX_TRACKING`, `_TX_NO_TRACKING`, as `pw-demo-*` values
- `SES_ENDPOINT=https://ses.demo.invalid` (D-215 (2))
- `PORT=3000` (Function), `NODE_ENV=production`, `DEMO_MODE=true`, and the S-158 switch off

## 5. Scope summary (files and steps, not time)

| Story | Production files touched | New files | Risk |
|---|---|---|---|
| D-0 | none | `vercel.json`, a CA PEM, maybe `Dockerfile.vercel` | Highest: two betas, the build secret, Tigris features |
| D-1 | `config.ts`, `auth.ts`, web `contact.ts` (+ `config.test.ts`) | none | Low: five rule changes and a guard, tested both ways |
| D-2 | `delivery/send.ts` (factory, one type), `providers/mail.ts` (factory), worker `main.ts:61` (one argument); compose `ses` command | `core/src/demo/` (moved fake SES plus the transport) | Low to medium: the file move touches test imports |
| D-3 | worker `main.ts`, `events.ts` and `scan.ts` (types only) | one shim file | Low |
| D-4 | `app.ts` (register routes), `shell.tsx`, `LoginPage.tsx`, `routes.tsx` | one api route file, one page | Low; ux-designer may want to see the inbox |
| D-5 | `jobs.ts`, `config.ts` (one key) | demo seed script | Medium: destructive by design; the int test matters most |
| D-8 | `providers/uploads.ts`, web upload code | adapter, upload route | High; only if Tigris fails |
| S-158 (prerequisite) | `config.ts`, `auth.ts`, 4 api route files, about 15 web files, worker `main.ts:40`, docs build | none | Medium: wide but shallow; needed for production too |

## 6. Where I disagree with the note

1. **D-1 scope** (§6): the configuration-set names, the placeholder queue URLs and `seed.ts` need no change. Relax only
   `MAIL_FROM`, `S3_ENDPOINT`, `S3_PRESIGN_ENDPOINT` and `SCANNER`, plus `SES_ENDPOINT` as D-215 (2) adds.
2. **§2.1 step 5**: the system CA bundle doesn't exist in our image (P0-1).
3. **§3.2 step 3**: testkit can't re-export from core; move the fake SES into core instead (P1-2).
4. **§3.2**: settled by D-216 (2). The choice stays in the factories, as the note had it. The real-client builder throws
   under `DEMO_MODE`, and `createCampaignSes` takes Redis.
5. **§4 and §5.1 layer 4**: settled by D-216 (5). Testers sign in as `@example.gov.sg`. The allowlist is `example.gov.sg`
   plus the simulators, so officer mail reaches the inbox (P1-3).
6. **§5.3**: the reset should truncate, flush, then exit, not obliterate from inside a job (P1-7). 03:00 SGT stays.
7. **§5.1 layer 5**: require a Vercel signal as well as refusing the ECS signal.
8. **§1, §2, §4, §6**: the E14 switch is S-158, not S-157 (P1-1).

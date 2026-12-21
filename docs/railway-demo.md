# Railway demo

A copy of Postwoman on Railway that testers can try. It sends no real email, holds no real data and uses no AWS
account. Production stays on AWS.

- Plan: `docs/rewrite/notes/system-architect-demo-railway.md` (SA-75). Reviews: `docs/rewrite/notes/infra-expert-demo-railway-review.md`
  and `docs/rewrite/notes/fullstack-engineer-demo-railway-review.md`.
- Decisions: D-212, D-214 to D-222 in `docs/rewrite/decisions.md`. D-222 has the final rulings.
- The owner sets up every account and runs every deploy. Agents write the code and this page. They never deploy and
  never hold the credentials.

Work through the steps in order. Each check has an ID. If a check fails, stop and send the PM its ID and what you saw.
Don't share the link until every check passes.

## How it runs

| Part | Where it runs |
|---|---|
| api and the built web app | Railway service `api`, built from `Dockerfile.railway`, region Singapore |
| worker (`--role=all`) | Railway service `worker`, built from the same file. Every start migrates, loads the demo data, then starts the worker |
| Postgres 17 | Neon, Singapore |
| Redis | Railway Redis, in the same project, Singapore |
| Files | Tigris, four buckets |
| Email | No email is sent. Under `DEMO_MODE` mail is saved in Redis and shown at `/demo/inbox` |

The files in this repo:
- `Dockerfile.railway`: the `Dockerfile`, but the BullMQ Pro token comes in as a build argument. A test keeps the rest
  the same.
- `scripts/railway-start.sh`: each service's start command. It removes the token from the environment before Node
  starts.

Everything else is a dashboard setting, listed below. Railway's `railway.json` is deprecated, so the repo has none.

What `DEMO_MODE` changes:
- A demo banner on every page, and no gov.sg masthead.
- Sign-in works for any `<name>@example.gov.sg`. The login page shows the code, because no email is sent.
- `/demo/inbox` lists every email the demo "sent", with made-up delivery, bounce and complaint events.
- Email can only go to `*@example.gov.sg` and the SES simulator addresses.
- At 03:00 SGT the worker empties the database and Redis, then stops. Railway starts it again, and it loads the demo
  data: `demo@example.gov.sg`, a list of 3 people and a draft campaign.
- Uploads get a fake virus scan.

`DEMO_MODE` refuses to start on AWS, without Railway's `RAILWAY_REPLICA_REGION`, or with Singpass-verified email on.

## You need

- A Railway account on the **Hobby** plan. Only you open the dashboard.
- A BullMQ Pro token just for the demo. Ask Taskforce for one, so you can revoke it when the demo ends.
- A checkout with Node 24, pnpm, `psql`, `redis-cli`, `curl` and the AWS CLI. The AWS CLI is only an S3 client for Tigris here, so
  give it the Tigris key, never AWS credentials.
- The Railway CLI, for the Redis checks: install it, then run `railway login`, and `railway link` in the checkout to pick
  the project.

## Phase A: accounts and the first build

### 1. Railway project

1. In the workspace settings, set the preferred region to **Singapore**.
2. Create a new **empty** project.
3. Add two **empty** services. Name them `api` and `worker`. Don't connect the repo yet.
4. Add a **Redis** database to the project.
5. In each of the three (api, worker, Redis), open Settings and set the region to **Singapore**.
6. On **both** `api` and `worker`, add these variables:
   - `RAILWAY_DOCKERFILE_PATH` = `Dockerfile.railway`
   - `NPM_TASKFORCESH_TOKEN` = the BullMQ Pro token. Then **seal** it (the variable's menu, "Seal").
7. On both services, open Settings and check:
   - **Serverless** is off.
   - Under Source, connect this repo. Branch: `main` only.
   - **Wait for CI** is on.
   - PR environments stay off (Project Settings, Environments).
8. Let the first deploy run. **Only the build is checked now.** Both services fail to start until Phase B. That is
   expected.

| Check | How | Pass when |
|---|---|---|
| **A1-a Build** | each service's build log | **the build passes** for both services |
| A1-b Token not printed | in each service's build log, search for the first 8 characters of the token | no match in either log |
| A1-c Region | each service's Settings | api, worker and Redis all show Singapore |
| A1-d Main only | push a branch other than `main`, and one with `/` in its name, like `test/railway` | after 2 minutes, neither service's Deployments list shows a new deploy |
| A1-e Token sealed | the Variables tab on each service | the dashboard won't show the token's value |

If A1-a fails with a 401 from `npm.taskforce.sh`, the build didn't get the token. Check `RAILWAY_DOCKERFILE_PATH` and the
token on that service. If the log shows "Using detected Dockerfile!", Railway used the AWS `Dockerfile`: fix
`RAILWAY_DOCKERFILE_PATH`.

### 2. Neon (Postgres 17, Singapore)

1. Create a Neon project: Postgres 17, region **Singapore** (AWS ap-southeast-1).
2. Open the SQL editor **as the owner role** and make the two app roles **with SQL**, not in the console. Roles made in
   the console may get Neon's admin role, which would undo the app's limits. Use long random passwords.
   ```sql
   CREATE ROLE migrator_user LOGIN PASSWORD '<random 1>';
   CREATE ROLE server_user LOGIN PASSWORD '<random 2>';
   ```
3. Still as the owner role, run all of `packages/core/src/db/pg-partman.sql`. It is safe to run twice.
4. Copy the **direct** host name, not the one with `-pooler`. It looks like `ep-xxxx.ap-southeast-1.aws.neon.tech`. The
   app sends session settings when it connects, and the pooler would carry them between clients.
5. Send that host name to the team. **No password.** The engineer commits Neon's root certificate as
   `packages/core/certs/neon-root.pem`. **Phase B can't start until it is on `main`.**

| Check | How | Pass when |
|---|---|---|
| A2-a pg_partman | `SELECT extversion FROM pg_extension WHERE extname = 'pg_partman';` | `5.x` |
| A2-b Roles are plain | `SELECT rolname, rolsuper, rolcreaterole, pg_has_role(rolname, 'neon_superuser', 'member') AS admin FROM pg_roles WHERE rolname IN ('migrator_user', 'server_user');` | every column after the name is `false` |
| A2-c Region | the Neon console | Singapore |
| A2-d TLS (after the certificate is on `main`) | from a checkout: `psql "host=<host> dbname=<db> user=server_user sslmode=verify-full sslrootcert=packages/core/certs/neon-root.pem options='-c statement_timeout=30s'" -c 'SHOW statement_timeout'` | it connects and prints `30s` |

### 3. Railway Redis

Run these from the checkout with `railway connect redis`. It opens `redis-cli` through an SSH tunnel when Redis has no
public address, so Redis needs none.

| Check | Command | Pass when |
|---|---|---|
| A3-a Connects | `PING` | `PONG` |
| A3-b No eviction | `CONFIG GET maxmemory-policy` | `noeviction` |
| A3-c Blocking commands | `BRPOP demo:none 1` | `(nil)` after about 1 second, not an error |
| A3-d Lua | `EVAL "return redis.call('PING')" 0` | `PONG` |
| A3-e FLUSHDB allowed (the nightly reset uses it) | on this new, empty database: `FLUSHDB` | `OK` |
| A3-f Version | `INFO server` | `redis_version` starts with `7.` or `8.` |

### 4. Tigris (four buckets)

1. Create four buckets: uploads, attachments, exports, audit. Any names; they go in the variables in Phase B.
2. Make an access key for these buckets only.
3. Make **attachments** public-read. Images in emails load from it.
4. Note the attachments URL as `https://<bucket>.<tigris host>`, with nothing after the host. This is
   `FILES_PUBLIC_ORIGIN`. The app refuses a URL with a path.
5. On the `api` service, open Settings, Networking, and **generate a domain** on port `3000`. Note it:
   `https://<name>.up.railway.app`. This is `APP_ORIGIN`.
6. Allow browser uploads on **uploads** and **attachments**:
   ```sh
   aws s3api put-bucket-cors --endpoint-url <tigris endpoint> --bucket <bucket> --cors-configuration \
     '{"CORSRules":[{"AllowedOrigins":["https://<name>.up.railway.app"],"AllowedMethods":["PUT"],"AllowedHeaders":["content-type"],"MaxAgeSeconds":3000}]}'
   ```
7. Optional: expire files after 2 days on every bucket:
   ```sh
   aws s3api put-bucket-lifecycle-configuration --endpoint-url <tigris endpoint> --bucket <bucket> --lifecycle-configuration \
     '{"Rules":[{"ID":"demo-2-days","Status":"Enabled","Filter":{"Prefix":""},"Expiration":{"Days":2}}]}'
   ```
8. Check the buckets with the app's own storage code. Put the values in `demo-storage.env` and **don't commit it**:
   ```sh
   AWS_REGION=auto
   AWS_ACCESS_KEY_ID=<tigris key id>
   AWS_SECRET_ACCESS_KEY=<tigris secret>
   S3_ENDPOINT=<tigris endpoint>
   S3_BUCKET_UPLOADS=<uploads bucket>
   S3_BUCKET_ATTACHMENTS=<attachments bucket>
   FILES_PUBLIC_ORIGIN=https://<attachments bucket>.<tigris host>
   APP_ORIGIN=https://<name>.up.railway.app
   ```
   ```sh
   pnpm install && pnpm build && node --env-file=demo-storage.env scripts/demo-check-storage.mjs
   rm demo-storage.env
   ```

| Check | Pass when |
|---|---|
| A4-a Storage script | it prints `All storage checks passed.` |
| A4-b Lifecycle rule (if you added it) | the command returns without an error |

## Phase B: deploy

**Blocker:** `packages/core/certs/neon-root.pem` must be on `main` (step 2.5). Without it, both services refuse to
connect to Neon.

### 5. Variables

Set these on each service. Don't set any `KMS_…` or `SINGPASS_…` variable.

| Variable | Service | Value |
|---|---|---|
| `DEMO_MODE` | api, worker | `true` |
| `SINGPASS_VERIFIED_EMAIL` | api, worker | leave unset |
| `PORT` | api | `3000` |
| `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` | worker | `30` (the time between the stop signal and a forced kill) |
| `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` | api | `10` |
| `DATABASE_URL`, `DATABASE_READ_URL` | api, worker | `postgres://server_user:<password>@<direct host>/<db>`, no `?` part, the same URL twice |
| `MIGRATOR_DATABASE_URL` | worker | the same, as `migrator_user` |
| `DB_SSL_ROOT_CERT` | api, worker | `/app/packages/core/certs/neon-root.pem` |
| `DB_OPTIONS` | api | `-c statement_timeout=30s -c lock_timeout=10s -c idle_in_transaction_session_timeout=60s -c transaction_timeout=60s` |
| `DB_OPTIONS` | worker | `-c statement_timeout=5min -c lock_timeout=10s -c idle_in_transaction_session_timeout=60s -c transaction_timeout=10min` |
| `DB_POOL_MAX`, `DB_READ_POOL_MAX` | api | `3`, `2` |
| `DB_POOL_MAX`, `DB_READ_POOL_MAX` | worker | `5`, `2` |
| `REDIS_URL` | api, worker | `${{Redis.REDIS_URL}}` (a reference to the Redis service's private URL) |
| `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | api, worker | Tigris region and key |
| `S3_ENDPOINT`, `S3_PRESIGN_ENDPOINT` | api, worker | the Tigris endpoint |
| `S3_BUCKET_UPLOADS`, `S3_BUCKET_ATTACHMENTS` | api, worker | the bucket names |
| `FILES_PUBLIC_ORIGIN` | api, worker | from step 4.4 |
| `SCANNER` | worker | `fake` |
| `SES_ENDPOINT` | api, worker | `https://ses.demo.invalid` |
| `SES_EVENTS_QUEUE_URL`, `SCAN_RESULTS_QUEUE_URL` | worker | `https://demo.invalid/ses-events`, `https://demo.invalid/scan-results` |
| `SES_CONFIGURATION_SET_TRACKING`, `_NO_TRACKING`, `_TX_TRACKING`, `_TX_NO_TRACKING` | api, worker | `pw-demo-tracking`, `pw-demo-no-tracking`, `pw-demo-tx-tracking`, `pw-demo-tx-no-tracking` |
| `SES_MAX_SEND_RATE` | worker | `14` |
| `MAIL_FROM` | api, worker | `donotreply@postwoman-demo.invalid` |
| `RECIPIENT_ALLOWLIST` | api, worker | `*@example.gov.sg,*@simulator.amazonses.com` |
| `APP_ORIGIN` | api, worker | `https://<name>.up.railway.app` from step 4.5 |
| `CONTACT_URL`, `TERMS_URL`, `PRIVACY_URL`, `GUIDE_URL` | api, worker | the pages the demo links to, all `https://` (`CONTACT_URL` may be `mailto:`) |
| `TRUST_PROXY_HOPS` | api | `1` |
| `OTP_HMAC_KEY` | api | a new random value, 16 characters or more |
| `UNSUBSCRIBE_TOKEN_KEYS` | api, worker | `1:` followed by the output of `openssl rand -base64 32` |

`REDIS_URL` is `redis://`, without TLS. The app allows that only under `DEMO_MODE` and only for a host ending in
`.railway.internal`. If the worker log shows `ENOTFOUND` for that host, add `?family=0` to the end of `REDIS_URL`.

### 6. Settings

| Setting | api | worker |
|---|---|---|
| Start command (Settings, Deploy) | `sh scripts/railway-start.sh api` | `sh scripts/railway-start.sh worker` |
| Restart policy | leave the default | **Always** (the nightly reset stops the worker with exit code 0) |
| Health check path | `/health` | none (no web port) |

### 7. Deploy and check

Redeploy `main` on both services. Then run each check. Railway's log times may be in UTC: 03:00 SGT is 19:00 UTC.

| Check | How | Pass when |
|---|---|---|
| B-a Both start | the worker's log, then the demo in a browser | the worker logs `migrations applied`, `demo seed done`, then `worker started`. The home page loads. Signed in as `demo@example.gov.sg`, you see the sample list and campaign. This also proves `RAILWAY_REPLICA_REGION` is set: without it, the app refuses to start |
| B-c Sign in | open the demo, ask for a code for `tester@example.gov.sg` | the login page shows the code, and it signs you in |
| **B-d Your IP, and no forged IP** | 1. Run `curl -s -H 'X-Forwarded-For: 203.0.113.9' -H 'X-Real-IP: 203.0.113.8' https://<name>.up.railway.app/api/auth/config`. 2. In the api's log, find that request (`"url":"/api/auth/config"`). Read its `x-forwarded-for` and `x-real-ip` headers | `x-real-ip` is your own public IP, not `203.0.113.8`, **and** `x-forwarded-for` ends with your own IP. If `x-forwarded-for` is missing or ends with `203.0.113.9`, it fails: send both header values to the PM |
| B-e A real run | make a CSV of 1,000 rows: `node -e "console.log('email');for(let i=0;i<1000;i++)console.log('tester+'+i+'@example.gov.sg')" > demo-1000.csv`, plus two rows `bounce@simulator.amazonses.com` and `complaint@simulator.amazonses.com`. Create a campaign, upload, send | the status page reaches Sent with 1,000 delivered, 1 bounced and 1 complaint. The demo inbox shows the emails |
| B-f Images | in the message editor, add an image | it becomes usable within a minute (the fake scanner) and shows in the inbox's email |
| B-g After idle | leave the demo alone for 10 minutes, then sign in again | the first page loads in a few seconds, with no error |
| B-h Redis memory | `railway connect redis`, then `INFO memory` | write down `used_memory_human` and send it to the PM |
| B-i Connections | `INFO clients` while one person uses the demo | write down `connected_clients` and send it to the PM |
| B-j Clean stop | wait until B-a's `worker started` shows. Then redeploy the worker | the old worker's log shows `SIGTERM: worker shutting down`, then `worker shut down`, less than 30 seconds apart |
| B-k Nightly reset | the morning after, at least once | the worker log shows `demo reset: tables and Redis emptied; exiting for a fresh start` after 03:00 SGT, then `migrations applied`, `demo seed done`, `worker started`. Signed in as `demo@example.gov.sg`, you see only the sample list and campaign |
| B-l Redis restart | restart only the Redis service. Then `railway connect redis` and `ZRANGE bull:jobs:repeat 0 -1` | the worker log shows it reconnected, and `demo-reset` is in the list, now or within 5 minutes (the worker adds its schedules again every 5 minutes) |

If B-k fails because the worker didn't start again after the reset, tell the PM. Don't change the restart policy.

## Phase C: before you share the link

The demo has no sign-in gate (D-214 (2)). Anyone with the link can use it. So limit the cost and who can change it.

1. **Spend caps.**
   - Railway: on the workspace's Usage page, click **Set Usage Limits**. Set a **Hard limit** for Compute Usage, and an
     email alert below it. At the hard limit Railway shuts the services down.
   - Neon: in the project settings, set the compute size limit (the smallest size is enough) and the storage limit.
   - Tigris: turn on billing alerts.
2. **Railway's GitHub app on this repo only.** On GitHub: Settings, Applications, Railway, Configure. Choose "Only select
   repositories" and pick this repo.
3. **Protect `main`.** On GitHub, in this repo's settings, add a branch rule for `main`: no direct pushes, and CI must
   pass.

| Check | Pass when |
|---|---|
| C-a Railway limit | `railway usage limit status` shows the hard limit you set |
| C-b Neon limits | compute and storage limits are set |
| C-c Tigris alert | a billing alert is set |
| C-d GitHub app | Railway's app lists only this repo |
| C-e `main` protected | the repo's Settings, Branches page lists the rule for `main`, with direct pushes blocked and CI required |

## Results

| Check | Result | Notes |
|---|---|---|
| A1-a … C-e | | |

Send the results to the PM.

## When the demo ends

1. Revoke the demo BullMQ Pro token at Taskforce.
2. Delete the Railway project (both services and Redis), the Neon project, and the Tigris buckets and key.

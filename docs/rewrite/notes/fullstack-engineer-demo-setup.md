# Vercel demo: setup steps and pass/fail checks (S-159, design D-0)

> **Replaced** by `docs/railway-demo.md` (S-165, D-221, D-222): the demo moved from Vercel to Railway. Kept as a
> record; its steps and check IDs no longer apply.

- For: the owner. You set up every account and run every deploy and check (D-218 (2)). Agents write the code and these
  notes. They never deploy, never run the Vercel CLI against your project, and never hold your credentials.
- Design: `docs/rewrite/notes/system-architect-demo-vercel.md` (SA-72), §1, §6 D-0 and §7.
- Files this story adds:
  - `vercel.json`: region `sin1`, only `main` deploys, one worker Daemon.
  - `Dockerfile.vercel`: the `Dockerfile` with the BullMQ Pro token as a build argument, because Vercel has no BuildKit
    secrets. A test keeps it equal to the `Dockerfile` otherwise.
  - `scripts/demo-check-storage.mjs`: checks the storage service through the app's own storage code.
  - `packages/core/certs/README.md`: where the Neon root certificate goes. **The certificate itself is still missing**
    (step A2).
- No real Postman data, no AWS account and no real email are involved at any step.

There are two phases:
- **Phase A** now: accounts, and the checks that need no new app code.
- **Phase B** after S-160 to S-164 are built: deploy the app and check it end to end. The app refuses to start on Vercel
  before then, because `DEMO_MODE` (S-160) doesn't exist yet.

Write each result in the table at the end, and send it to the PM. **Don't approve the Vercel path until every row
passes** (D-215 (5)). If a beta fails, the fallback is design §1.4.

## Phase A: accounts and first checks

### A1. Vercel project

1. On Vercel **Pro**, import this repository as a new project.
2. Framework: **Container**. The file name `Dockerfile.vercel` should make Vercel choose it. If it doesn't, set it in the
   project settings.
3. Add one environment variable for builds: `NPM_TASKFORCESH_TOKEN`, the BullMQ Pro token. Use a token only for the demo
   if Taskforce gives you one, and rotate it when the demo ends.
4. Deploy `main` once. **Only the build is checked now.** The Function and the Daemon will fail to start until Phase B.
   That is expected.

| Check | Pass when |
|---|---|
| A1-a Build | The build log ends without an error for both the Function and the `worker` Daemon. A missing token fails with a 401 from `npm.taskforce.sh` (it fails closed) |
| A1-b Image size | The build isn't refused for size (Vercel's image limit) |
| A1-c Region | The deployment shows `sin1` for the Function and for the Daemon |
| A1-d Previews off | Push any branch other than `main`: no deployment starts. Try a branch with `/` in its name too, like `test/preview` |
| A1-e Daemon root | Vercel accepts `root: "./"` for the Daemon (its docs say a Daemon's root may not be the output directory) |

### A2. Neon (Postgres 17, Singapore)

1. Create a Neon project: Postgres 17, region **Singapore** (AWS ap-southeast-1).
2. Open the SQL editor **as the owner role** and make the two app roles **with SQL**, not in the console. Roles made in the
   console may get Neon's admin role, which would undo `server_user`'s limits. Use long random passwords.
   ```sql
   CREATE ROLE migrator_user LOGIN PASSWORD '<random 1>';
   CREATE ROLE server_user LOGIN PASSWORD '<random 2>';
   ```
3. Still as the owner role, run all of `packages/core/src/db/pg-partman.sql` (copy and paste it into the SQL editor). It is
   safe to run twice.
4. Send the fullstack engineer the database **host name** only, not a password. It looks like
   `ep-xxxx.ap-southeast-1.aws.neon.tech`. They find the root certificate and commit it as
   `packages/core/certs/neon-root.pem` (see that folder's README).
5. Use the **direct** host, not the one with `-pooler`. The app sends session settings at connect time, and the pooler
   would carry them between clients.

| Check | How | Pass when |
|---|---|---|
| A2-a pg_partman | `SELECT extversion FROM pg_extension WHERE extname = 'pg_partman';` | `5.x` |
| A2-b Roles are plain | `SELECT rolname, rolsuper, rolcreaterole, pg_has_role(rolname, 'neon_superuser', 'member') AS admin FROM pg_roles WHERE rolname IN ('migrator_user', 'server_user');` | every column after the name is `false` |
| A2-c Region | The Neon console | Singapore |
| A2-d TLS and settings (after the certificate is committed) | From a checkout: `psql "host=<host> dbname=<db> user=server_user sslmode=verify-full sslrootcert=packages/core/certs/neon-root.pem options='-c statement_timeout=30s'" -c 'SHOW statement_timeout'` | it connects and prints `30s` |

### A3. Redis (Upstash Fixed 250 MB, Singapore)

1. Create an Upstash Redis database: **Fixed** plan, 250 MB, region Singapore. Leave eviction **off**.
2. Copy its `rediss://` URL. Use `redis-cli -u '<rediss url>'` for the checks (you may need `--tls`).

| Check | Command | Pass when |
|---|---|---|
| A3-a Connects with TLS | `PING` | `PONG` |
| A3-b No eviction | the Upstash console, or `INFO memory` | eviction off, or `maxmemory_policy:noeviction` |
| A3-c Blocking commands | `BRPOP s159:none 1` | `(nil)` after about 1 second, not an error |
| A3-d Lua | `EVAL "return redis.call('PING')" 0` | `PONG` |
| A3-e FLUSHDB allowed (the nightly reset uses it) | on this new, empty database: `FLUSHDB` | `OK` |

If A3-c, A3-d or A3-e fails, use Redis Cloud instead and run the same checks.

### A4. Tigris (four buckets)

1. Create four buckets: uploads, attachments, exports, audit. Any names; you'll put them in the env in Phase B.
2. Make an access key for these buckets only.
3. Make **attachments** public-read. Images in emails are loaded from it.
4. Note the public URL of attachments in its **virtual-hosted** form, `https://<bucket>.<tigris host>`, with no path after
   the host. That is `FILES_PUBLIC_ORIGIN`. The app refuses a URL with a path.
5. Add a CORS rule to **uploads** and **attachments**, so browsers can upload. Use any S3 client; with the AWS CLI, give it
   the Tigris key and endpoint, never AWS credentials:
   ```sh
   aws s3api put-bucket-cors --endpoint-url <tigris endpoint> --bucket <bucket> --cors-configuration \
     '{"CORSRules":[{"AllowedOrigins":["https://<project>.vercel.app"],"AllowedMethods":["PUT"],"AllowedHeaders":["content-type"],"MaxAgeSeconds":3000}]}'
   ```
6. Optional: a 2-day expiry rule on every bucket, so old demo files go away by themselves:
   ```sh
   aws s3api put-bucket-lifecycle-configuration --endpoint-url <tigris endpoint> --bucket <bucket> --lifecycle-configuration \
     '{"Rules":[{"ID":"demo-2-days","Status":"Enabled","Filter":{"Prefix":""},"Expiration":{"Days":2}}]}'
   ```
7. Run the storage check from a checkout. Put the values in a file that is **not** committed, for example
   `demo-storage.env`:
   ```sh
   AWS_REGION=auto
   AWS_ACCESS_KEY_ID=<tigris key id>
   AWS_SECRET_ACCESS_KEY=<tigris secret>
   S3_ENDPOINT=<tigris endpoint, https://…>
   S3_BUCKET_UPLOADS=<uploads bucket>
   S3_BUCKET_ATTACHMENTS=<attachments bucket>
   FILES_PUBLIC_ORIGIN=https://<attachments bucket>.<tigris host>
   APP_ORIGIN=https://<project>.vercel.app
   ```
   Then `pnpm install && pnpm build && node --env-file=demo-storage.env scripts/demo-check-storage.mjs`, and delete the file.

| Check | Pass when |
|---|---|
| A4-a The storage script | it prints `All storage checks passed.` It covers presigned uploads with the signed size, uploads one byte off refused, the CORS preflight, scan tags written and read, finding an untagged file, the first-bytes read, the public image URL and deleting every version |
| A4-b Lifecycle rule (if you added it) | the command returns without an error |

If A4-a fails on tags or the public URL, tell the PM: that needs design story D-8, a Vercel Blob adapter.

## Phase B: deploy and check end to end (after S-160 to S-164)

### B1. Environment variables

Set these in the Vercel project, as design §7 step 5 lists them. F is the Function, D the Daemon.

| Variable | Where | Value |
|---|---|---|
| `DEMO_MODE` | F, D | `true` |
| `SINGPASS_VERIFIED_EMAIL` | F, D | leave unset (off) |
| `PORT` | F | `3000` |
| `DATABASE_URL`, `DATABASE_READ_URL` | F, D | `postgres://server_user:<password>@<direct host>/<db>`, no `?` part, the same URL twice |
| `MIGRATOR_DATABASE_URL` | D | the same, as `migrator_user` |
| `DB_SSL_ROOT_CERT` | F, D | `/app/packages/core/certs/neon-root.pem` |
| `DB_OPTIONS` | F | `-c statement_timeout=30s -c lock_timeout=10s -c idle_in_transaction_session_timeout=60s -c transaction_timeout=60s` |
| `DB_OPTIONS` | D | `-c statement_timeout=5min -c lock_timeout=10s -c idle_in_transaction_session_timeout=60s -c transaction_timeout=10min` |
| `DB_POOL_MAX`, `DB_READ_POOL_MAX` | F | `3` and `2` |
| `DB_POOL_MAX`, `DB_READ_POOL_MAX` | D | `5` and `2` |
| `REDIS_URL` | F, D | the `rediss://` URL |
| `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | F, D | Tigris's region and key (as in A4) |
| `S3_ENDPOINT`, `S3_PRESIGN_ENDPOINT` | F, D | the Tigris endpoint |
| `S3_BUCKET_UPLOADS`, `S3_BUCKET_ATTACHMENTS` | F, D | the bucket names |
| `FILES_PUBLIC_ORIGIN` | F, D | as in A4 step 4 |
| `SCANNER` | D | `fake` |
| `SES_ENDPOINT` | F, D | `https://ses.demo.invalid` |
| `SES_EVENTS_QUEUE_URL`, `SCAN_RESULTS_QUEUE_URL` | D | `https://demo.invalid/ses-events`, `https://demo.invalid/scan-results` |
| `SES_CONFIGURATION_SET_TRACKING`, `…_NO_TRACKING`, `…_TX_TRACKING`, `…_TX_NO_TRACKING` | F, D | `pw-demo-tracking`, `pw-demo-no-tracking`, `pw-demo-tx-tracking`, `pw-demo-tx-no-tracking` |
| `SES_MAX_SEND_RATE` | D | `14` |
| `MAIL_FROM` | F, D | `donotreply@postwoman-demo.invalid` |
| `RECIPIENT_ALLOWLIST` | F, D | `*@example.gov.sg,*@simulator.amazonses.com` |
| `APP_ORIGIN` | F, D | `https://<project>.vercel.app` |
| `CONTACT_URL`, `TERMS_URL`, `PRIVACY_URL`, `GUIDE_URL` | F, D | the pages you want the demo to link to (all `https://`; `CONTACT_URL` may be `mailto:`) |
| `TRUST_PROXY_HOPS` | F | `1` |
| `OTP_HMAC_KEY` | F | a new random value, at least 16 characters |
| `UNSUBSCRIBE_TOKEN_KEYS` | F, D | `1:` then 32 random bytes in base64 (`openssl rand -base64 32`) |

Don't set any `KMS_…` or `SINGPASS_…` variable. With the switch off, the app needs none.

### B2. Deploy and check

Deploy `main`. Then run each check.

| Check | How | Pass when |
|---|---|---|
| B-a Both start | Function and Daemon logs | the Daemon logs `migrations applied`, `demo seed done` and then `worker started`; the home page loads. Sign in as `demo@example.gov.sg` to see the sample list and campaign |
| B-b Vercel signal | the same | both started. `DEMO_MODE` refuses to start without Vercel's `VERCEL_REGION` (S-160), so starting proves it is there |
| B-c Sign in | open the demo, ask for a code for `tester@example.gov.sg` | the login page shows the code; it signs you in |
| B-d Your IP is seen | after B-c, in Neon: `SELECT actor_ip FROM audit_log WHERE action = 'auth.login' ORDER BY id DESC LIMIT 1;` | it is your own public IP, not a Vercel address |
| B-e A real run | make a CSV of 1,000 rows: `node -e "console.log('email');for(let i=0;i<1000;i++)console.log('tester+'+i+'@example.gov.sg')" > demo-1000.csv`, plus two rows `bounce@simulator.amazonses.com` and `complaint@simulator.amazonses.com`. Create a campaign, upload, send | the status page reaches Sent with 1,000 delivered, 1 bounced and 1 complaint; the demo inbox shows the emails |
| B-f Images | in the message editor, add an image | it becomes usable within a minute (the fake scanner) and shows in the inbox's email |
| B-g After idle | leave the demo alone for 10 minutes, then sign in again | the first page loads in a few seconds, with no error |
| B-h Idle Redis use | `INFO commandstats` before and after 10 idle minutes | write down the total calls; send it to infra-expert |
| B-i Connections | `INFO clients` while one person uses the demo | write down `connected_clients` |
| B-j Clean stop | redeploy | the old Daemon's log ends without an error within 30 seconds |
| B-k Nightly reset | the morning after, at least once | yesterday's campaigns are gone, the demo seed's sample campaign is there, and the Daemon log shows it exited and started again after 03:00 SGT |

## Results

| Check | Result | Notes |
|---|---|---|
| A1-a … B-k | | |

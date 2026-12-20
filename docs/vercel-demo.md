# Vercel demo

A copy of Postwoman on Vercel that testers can try. It sends no real email, holds no real data and uses no AWS account.
Production stays on AWS. Design: `docs/rewrite/notes/system-architect-demo-vercel.md`. Decisions: D-212, D-214, D-215,
D-218 in `docs/rewrite/decisions.md`.

The owner sets up every account and runs every deploy. Agents write the code and these notes. They never deploy and
never hold the credentials.

## How it runs

| Part | Where it runs on Vercel |
|---|---|
| api and the built web app | One container Function built from `Dockerfile.vercel`, region `sin1` |
| worker (`--role=all`) | One Daemon from the same image. It migrates, loads the demo data, then starts the worker |
| Postgres 17 | Neon, Singapore |
| Redis | Upstash Fixed 250 MB, Singapore |
| Files | Tigris, four buckets |
| Email | No email is sent. Under `DEMO_MODE` mail is saved in Redis and shown at `/demo/inbox` |

`vercel.json` sets the region, deploys only `main`, and defines the worker Daemon.

What `DEMO_MODE` changes:
- A demo banner on every page, and no gov.sg masthead.
- Sign-in works for any `<name>@example.gov.sg`. The login page shows the code, because no email is sent.
- `/demo/inbox` lists every email the demo "sent", with made-up delivery, bounce and complaint events.
- Email can only go to `*@example.gov.sg` and the SES simulator addresses.
- At 03:00 SGT the worker empties the database and Redis and loads the demo data again: `demo@example.gov.sg`, a list of
  3 people and a draft campaign.
- Uploads get a fake virus scan.

`DEMO_MODE` refuses to start on AWS, without Vercel's `VERCEL_REGION`, or with Singpass-verified email on.

## You need

- Vercel on the **Pro** plan, with access to this repo.
- A BullMQ Pro token. Ask Taskforce for one just for the demo, so you can revoke it when the demo ends.
- A checkout with Node 24, pnpm, `psql`, `redis-cli` and the AWS CLI. The AWS CLI is only an S3 client for Tigris here,
  so give it the Tigris key, never AWS credentials.

## Phase A: accounts

Sign up through the Vercel Marketplace where it offers the service, and pick Singapore every time.

### 1. Vercel project

1. Import this repo as a new project on Vercel Pro.
2. Application preset: **Container**. Vercel may suggest **Services** because it finds several apps in the repo. Don't
   use it: Services needs a `services` block in `vercel.json`, which this repo doesn't have. The worker runs as a Daemon,
   which works beside the Container preset. If Container isn't offered, run
   `vercel project update --framework container --yes` after the import.
3. Add a build environment variable, `NPM_TASKFORCESH_TOKEN`, with the BullMQ Pro token.
4. Deploy `main` once. Only the build has to pass now. The app won't start until Phase B.

### 2. Neon

1. Create a project: Postgres 17, region Singapore.
2. In the SQL editor, as the owner role, create the app roles **with SQL**. Roles made in the console can get Neon's
   admin role, which would undo the app's limits.
   ```sql
   CREATE ROLE migrator_user LOGIN PASSWORD '<random 1>';
   CREATE ROLE server_user LOGIN PASSWORD '<random 2>';
   ```
3. Still as the owner role, run all of `packages/core/src/db/pg-partman.sql`.
4. Copy the **direct** host name, not the `-pooler` one, for example `ep-xxxx.ap-southeast-1.aws.neon.tech`.
5. Send the host name (no password) to the team. The engineer commits Neon's root certificate as
   `packages/core/certs/neon-root.pem`. Phase B can't start until it's on `main`.

### 3. Upstash Redis

1. Create a database: **Fixed** plan, 250 MB, Singapore, eviction **off**.
2. Copy the `rediss://` URL.

If `BRPOP`, `EVAL` or `FLUSHDB` fails on it, use Redis Cloud instead.

### 4. Tigris

1. Create four buckets: uploads, attachments, exports, audit.
2. Create an access key for those buckets only.
3. Make **attachments** public-read. Email images load from it.
4. Note the attachments URL as `https://<bucket>.<tigris host>`, with nothing after the host. This is
   `FILES_PUBLIC_ORIGIN`.
5. Allow browser uploads on **uploads** and **attachments**:
   ```sh
   aws s3api put-bucket-cors --endpoint-url <tigris endpoint> --bucket <bucket> --cors-configuration \
     '{"CORSRules":[{"AllowedOrigins":["https://<project>.vercel.app"],"AllowedMethods":["PUT"],"AllowedHeaders":["content-type"],"MaxAgeSeconds":3000}]}'
   ```
6. Optional: expire files after 2 days on every bucket:
   ```sh
   aws s3api put-bucket-lifecycle-configuration --endpoint-url <tigris endpoint> --bucket <bucket> --lifecycle-configuration \
     '{"Rules":[{"ID":"demo-2-days","Status":"Enabled","Filter":{"Prefix":""},"Expiration":{"Days":2}}]}'
   ```
7. Check the buckets with the app's own storage code. Put the values in `demo-storage.env` and don't commit it:
   ```sh
   AWS_REGION=auto
   AWS_ACCESS_KEY_ID=<tigris key id>
   AWS_SECRET_ACCESS_KEY=<tigris secret>
   S3_ENDPOINT=<tigris endpoint>
   S3_BUCKET_UPLOADS=<uploads bucket>
   S3_BUCKET_ATTACHMENTS=<attachments bucket>
   FILES_PUBLIC_ORIGIN=https://<attachments bucket>.<tigris host>
   APP_ORIGIN=https://<project>.vercel.app
   ```
   ```sh
   pnpm install && pnpm build && node --env-file=demo-storage.env scripts/demo-check-storage.mjs
   rm demo-storage.env
   ```
   It should print `All storage checks passed.`

## Phase B: deploy

### 5. Environment variables

F is the app Function, D is the worker Daemon. Don't set any `KMS_…` or `SINGPASS_…` variable.

| Variable | Where | Value |
|---|---|---|
| `DEMO_MODE` | F, D | `true` |
| `SINGPASS_VERIFIED_EMAIL` | F, D | leave unset |
| `PORT` | F | `3000` |
| `DATABASE_URL`, `DATABASE_READ_URL` | F, D | `postgres://server_user:<password>@<direct host>/<db>`, no `?` part, the same URL twice |
| `MIGRATOR_DATABASE_URL` | D | the same, as `migrator_user` |
| `DB_SSL_ROOT_CERT` | F, D | `/app/packages/core/certs/neon-root.pem` |
| `DB_OPTIONS` | F | `-c statement_timeout=30s -c lock_timeout=10s -c idle_in_transaction_session_timeout=60s -c transaction_timeout=60s` |
| `DB_OPTIONS` | D | `-c statement_timeout=5min -c lock_timeout=10s -c idle_in_transaction_session_timeout=60s -c transaction_timeout=10min` |
| `DB_POOL_MAX`, `DB_READ_POOL_MAX` | F | `3`, `2` |
| `DB_POOL_MAX`, `DB_READ_POOL_MAX` | D | `5`, `2` |
| `REDIS_URL` | F, D | the `rediss://` URL |
| `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | F, D | Tigris region and key |
| `S3_ENDPOINT`, `S3_PRESIGN_ENDPOINT` | F, D | the Tigris endpoint |
| `S3_BUCKET_UPLOADS`, `S3_BUCKET_ATTACHMENTS` | F, D | the bucket names |
| `FILES_PUBLIC_ORIGIN` | F, D | from Tigris step 4 |
| `SCANNER` | D | `fake` |
| `SES_ENDPOINT` | F, D | `https://ses.demo.invalid` |
| `SES_EVENTS_QUEUE_URL`, `SCAN_RESULTS_QUEUE_URL` | D | `https://demo.invalid/ses-events`, `https://demo.invalid/scan-results` |
| `SES_CONFIGURATION_SET_TRACKING`, `_NO_TRACKING`, `_TX_TRACKING`, `_TX_NO_TRACKING` | F, D | `pw-demo-tracking`, `pw-demo-no-tracking`, `pw-demo-tx-tracking`, `pw-demo-tx-no-tracking` |
| `SES_MAX_SEND_RATE` | D | `14` |
| `MAIL_FROM` | F, D | `donotreply@postwoman-demo.invalid` |
| `RECIPIENT_ALLOWLIST` | F, D | `*@example.gov.sg,*@simulator.amazonses.com` |
| `APP_ORIGIN` | F, D | `https://<project>.vercel.app` |
| `CONTACT_URL`, `TERMS_URL`, `PRIVACY_URL`, `GUIDE_URL` | F, D | the pages the demo links to, all `https://` (`CONTACT_URL` may be `mailto:`) |
| `TRUST_PROXY_HOPS` | F | `1` |
| `OTP_HMAC_KEY` | F | a new random value, 16 characters or more |
| `UNSUBSCRIBE_TOKEN_KEYS` | F, D | `1:` followed by the output of `openssl rand -base64 32` |

### 6. Limit who can open it

Anyone who can open the demo can sign in as any `@example.gov.sg` address. In **Settings → Deployment Protection**, turn
on one of these for the production deployment:
- **Vercel Authentication**: free. Only Vercel users with access to the project can open it.
- **Password Protection**: $20 a month for the project on Pro. Testers share one password.

Then open the demo in a private window. You should see Vercel's sign-in or password screen.

With protection on, scripts and curl calls to the transactional API need Vercel's "Protection Bypass for Automation"
header.

### 7. Deploy and check

Redeploy `main`. The worker log should show `migrations applied`, `demo seed done`, then `worker started`. Sign in as
`demo@example.gov.sg` to see the sample list and draft.

Run every pass/fail check, A1-a to B-k, in `docs/rewrite/notes/fullstack-engineer-demo-setup.md` before you share the link.
If one fails, stop and report the check ID and the error. The fallback plan may need code changes.

## When the demo ends

1. Revoke the demo BullMQ Pro token at Taskforce.
2. Delete the Vercel project, the Neon project, the Upstash database, and the Tigris buckets and key.
3. If you used Password Protection, turn it off to stop the monthly charge.

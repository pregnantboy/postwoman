# Vercel demo

A copy of Postwoman on Vercel that testers can try. It sends no real email, holds no real data and uses no AWS account.
Production stays on AWS.

- Design: `docs/rewrite/notes/system-architect-demo-vercel.md` (SA-72), and §9.2 option 1 for the image build.
- Decisions: D-212, D-214 to D-220, D-223 to D-226 and D-231 in `docs/rewrite/decisions.md`. D-226 has the final
  rulings, except that the workflow now pins the image itself (D-231).
- The owner sets up every account and runs every deploy. Agents write the code and this page. They never deploy and
  never hold the credentials.

Work through the steps in order. Each check has an ID. If a check fails, stop and send the PM its ID and what you saw.
Don't share the link until every check passes.

**Fallback (D-226 (6)):** if check V1-a (the workflow pushes the image), B-e (BullMQ Pro on Upstash) or B-k (the
Daemon restarts after the reset) fails, the demo moves to Railway on the Pro plan. Tell the PM; don't work around it.

## How it runs

| Part | Where it runs |
|---|---|
| The image | Built by GitHub Actions (`.github/workflows/demo-image.yml`) from the normal `Dockerfile`, pushed to Vercel's container registry as `vcr.vercel.com/core-products-ogp/postwoman/postwoman-app:<commit>` |
| api and the built web app | One container Function, built from `Dockerfile.vercel`, region `sin1` |
| worker (`--role=all`) | One Daemon from the same `Dockerfile.vercel`. Every start migrates, loads the demo data, then starts the worker |
| Postgres 17 | Neon, Singapore |
| Redis | Upstash Fixed 250 MB, Singapore |
| Files | Tigris, four buckets |
| Email | No email is sent. Under `DEMO_MODE` mail is saved in Redis and shown at `/demo/inbox` |

Why the image is built outside Vercel: Vercel passes no variables into container builds (D-225). So a Vercel build can't
get the BullMQ Pro token. GitHub Actions builds the image with the token, and Vercel only pulls the finished image. **The
token is never stored in Vercel.**

The files in this repo:
- `.github/workflows/demo-image.yml`: runs on every push to `main`. It builds the image, pushes it, and prints its
  digest (its unique ID, `sha256:…`) in the run's summary. When CI passes for the same commit, its `pin` job commits
  the new digest to `main`.
- `Dockerfile.vercel`: one line, `FROM …/postwoman-app@sha256:<digest>`. Vercel deploys whichever image this line names.
  Until the first image exists, it names a placeholder digest of all zeros, and every Vercel build fails. That is
  expected.
- `scripts/pin-demo-image.sh`: changes the digest in `Dockerfile.vercel` and makes one commit.
- `vercel.json`: the Container preset, region `sin1`, deploys only `main`, and the worker Daemon.

So a push to `main` is a release: the image is built, CI passes, the `pin` job commits the digest, and Vercel deploys it.
If CI fails, nothing is pinned and the demo stays as it was. Your own push also redeploys the image that is already
pinned, before the new one is ready.

A push that changes only `docs/`, Markdown files or `Dockerfile.vercel` builds no image. So a pin commit doesn't start
a **Demo image** run, and neither does a docs-only push.

What `DEMO_MODE` changes:
- A demo banner on every page, and no gov.sg masthead.
- Sign-in works for any `<name>@example.gov.sg`. The login page shows the code, because no email is sent.
- `/demo/inbox` lists every email the demo "sent", with made-up delivery, bounce and complaint events.
- Email can only go to `*@example.gov.sg` and the SES simulator addresses.
- At 03:00 SGT the worker empties the database and Redis, then exits. Vercel starts the Daemon again, and it loads the
  demo data: `demo@example.gov.sg`, a list of 3 people and a draft campaign.
- Uploads get a fake virus scan.

`DEMO_MODE` refuses to start on AWS, without Vercel's `VERCEL_REGION`, or with Singpass-verified email on.

## You need

- A member's login to the Vercel team **Core Products** (slug `core-products-ogp`), on the Pro plan.
- Admin rights on this GitHub repo.
- A BullMQ Pro token just for the demo. Ask Taskforce for one, so you can revoke it when the demo ends.
- A checkout with Node 24, pnpm, the Vercel CLI (`vercel login` done), `psql`, `redis-cli`, `curl` and the AWS CLI. The
  AWS CLI is only an S3 client for Tigris here, so give it the Tigris key, never AWS credentials.

## Phase A: the image and the first build

### 1. Vercel project

1. In team Core Products, import this repo as a new project named **`postwoman`**.
2. Framework preset: **Container**. `vercel.json` also sets it (`"framework": "container"`). Without it, Vercel serves
   `Dockerfile.vercel` as a static file (D-224).
3. **Don't add `NPM_TASKFORCESH_TOKEN`** or any other build variable. If the project already has one, delete it.
4. The import starts a deploy. It fails, because `Dockerfile.vercel` still has the placeholder digest. That is expected.

### 2. Let GitHub push to the registry

1. Find the team ID: Vercel, team Settings, General, **Team ID** (`team_…`).
2. From your checkout, create the registry policy. It lets only this repo's `main` branch push, and only to project
   `postwoman`:
   ```sh
   vercel oidc-policies create --scope core-products-ogp --app vercel-container-registry --name postwoman-demo-image \
     --issuer https://token.actions.githubusercontent.com \
     --claim aud=https://github.com/pregnantboy --claim repository=pregnantboy/postwoman \
     --claim ref=refs/heads/main --access read-write --project postwoman
   ```
3. Check it: `vercel oidc-policies list --scope core-products-ogp`, then
   `vercel oidc-policies inspect <policy id> --scope core-products-ogp`. You should see the three claims, project
   `postwoman` and read-write access.
4. Link your checkout to the project, for the `vercel vcr` commands below: `vercel link --scope core-products-ogp --project postwoman`.

### 3. GitHub settings

1. Repo Settings, Environments: create `demo-image`, or open it if a run already made it (a run makes it with no rules).
   - Deployment branches and tags: **Selected branches**, add `main` only.
   - Environment secret: `NPM_TASKFORCESH_TOKEN` = the demo BullMQ Pro token.
2. Repo Settings, Secrets and variables, Actions, **Variables** tab: add `VERCEL_TEAM_ID` = the team ID from step 2.1.

### 4. First image

The workflow runs only on a push to `main` that changes a file outside `docs/`, Markdown files and `Dockerfile.vercel`.
Push such a commit to `main`, or open the newest **Demo image** run in the
Actions tab and click **Re-run all jobs**.

| Check | How | Pass when |
|---|---|---|
| **V1-a The workflow pushes the image** | the Actions tab, the **Demo image** run | it is green. Its summary shows `vcr.vercel.com/core-products-ogp/postwoman/postwoman-app@sha256:<64 characters>` |
| V1-b The registry has it | Vercel, project `postwoman`, **Images** tab | repository `postwoman-app` has a tag equal to the commit's full SHA |
| V1-c Token not printed | in the run's log (the gear menu, **View raw logs**), search for the first 8 characters of the token | no match |
| V1-d Private | `vercel vcr inspect postwoman-app` | it is private, not public, and shared with no other team. It holds the licensed BullMQ Pro package |
| V1-e Main only | push a branch other than `main`, including one with `/` in its name | no **Demo image** run starts for it |

If V1-a fails at **Log in**: check `VERCEL_TEAM_ID` and the policy's claims (step 2.3). If it fails at **Build** with a
401 from `npm.taskforce.sh`: check the environment secret.

### 5. Pin the image and deploy

The `pin` job does this when CI passes. Vercel deploys its commit only if the commit's author is in the Vercel team, so
the job reuses the author of the commit you pushed. To pin by hand:

1. Copy the digest from the run's summary (`sha256:…`).
2. From an up-to-date checkout of `main`:
   ```sh
   scripts/pin-demo-image.sh sha256:<digest>
   git push origin main
   ```
   The script changes only `Dockerfile.vercel` and commits it.
3. Vercel deploys that commit.

| Check | How | Pass when |
|---|---|---|
| **V2-a The Vercel build pulls it** | the deployment's build logs, for the Function and for the `worker` Daemon | both pull `…/postwoman-app@sha256:<your digest>` and end without an error |
| V2-b Region | the deployment | `sin1` for the Function and the Daemon |
| V2-c Previews off | push a branch other than `main`, including one with `/` in its name | no Vercel deployment starts |

The Function and the Daemon fail to start until Phase B. That is expected.

### 6. Neon (Postgres 17, Singapore)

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
   `packages/core/certs/neon-root.pem`. **Phase B can't start until it is on `main`.** After it lands, run step 4 and 5
   again (new image, new pin), because the certificate is inside the image.

| Check | How | Pass when |
|---|---|---|
| A2-a pg_partman | `SELECT extversion FROM pg_extension WHERE extname = 'pg_partman';` | `5.x` |
| A2-b Roles are plain | `SELECT rolname, rolsuper, rolcreaterole, pg_has_role(rolname, 'neon_superuser', 'member') AS admin FROM pg_roles WHERE rolname IN ('migrator_user', 'server_user');` | every column after the name is `false` |
| A2-c Region | the Neon console | Singapore |
| A2-d TLS (after the certificate is on `main`) | from a checkout: `psql "host=<host> dbname=<db> user=server_user sslmode=verify-full sslrootcert=packages/core/certs/neon-root.pem options='-c statement_timeout=30s'" -c 'SHOW statement_timeout'` | it connects and prints `30s` |

### 7. Upstash Redis

1. Create a database: **Fixed** plan, 250 MB, region Singapore, eviction **off**.
2. Copy its `rediss://` URL. Use `redis-cli -u '<rediss url>'` for the checks (you may need `--tls`).

| Check | Command | Pass when |
|---|---|---|
| A3-a Connects with TLS | `PING` | `PONG` |
| A3-b No eviction | the Upstash console, or `INFO memory` | eviction off, or `maxmemory_policy:noeviction` |
| A3-c Blocking commands | `BRPOP demo:none 1` | `(nil)` after about 1 second, not an error |
| A3-d Lua | `EVAL "return redis.call('PING')" 0` | `PONG` |
| A3-e FLUSHDB allowed (the nightly reset uses it) | on this new, empty database: `FLUSHDB` | `OK` |

If A3-c, A3-d or A3-e fails, use Redis Cloud instead and run the same checks.

### 8. Tigris (four buckets)

1. Create four buckets: uploads, attachments, exports, audit. Any names; they go in the variables in Phase B.
2. Make an access key for these buckets only.
3. Make **attachments** public-read. Images in emails load from it.
4. Note the attachments URL as `https://<bucket>.<tigris host>`, with nothing after the host. This is
   `FILES_PUBLIC_ORIGIN`. The app refuses a URL with a path.
5. Allow browser uploads on **uploads** and **attachments**. `<project>.vercel.app` is the project's production domain,
   on its Domains page:
   ```sh
   aws s3api put-bucket-cors --endpoint-url <tigris endpoint> --bucket <bucket> --cors-configuration \
     '{"CORSRules":[{"AllowedOrigins":["https://<project>.vercel.app"],"AllowedMethods":["PUT"],"AllowedHeaders":["content-type"],"MaxAgeSeconds":3000}]}'
   ```
6. Optional: expire files after 2 days on every bucket:
   ```sh
   aws s3api put-bucket-lifecycle-configuration --endpoint-url <tigris endpoint> --bucket <bucket> --lifecycle-configuration \
     '{"Rules":[{"ID":"demo-2-days","Status":"Enabled","Filter":{"Prefix":""},"Expiration":{"Days":2}}]}'
   ```
7. Check the buckets with the app's own storage code. Put the values in `demo-storage.env` and **don't commit it**:
   ```sh
   AWS_REGION=auto
   S3_ACCESS_KEY_ID=<tigris key id>
   S3_SECRET_ACCESS_KEY=<tigris secret>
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

| Check | Pass when |
|---|---|
| A4-a Storage script | it prints `All storage checks passed.` |
| A4-b Lifecycle rule (if you added it) | the command returns without an error |

## Phase B: deploy

**Blocker:** `packages/core/certs/neon-root.pem` must be on `main` and in the pinned image (step 6.5). Without it, the
app refuses to connect to Neon.

### 9. Environment variables

Set these in the Vercel project, for Production. Vercel has no per-Daemon variables: every variable reaches both the
Function (F) and the worker Daemon (D). The Where column only says which one reads it. The Daemon's own `DB_OPTIONS`,
`DB_POOL_MAX` and `DB_READ_POOL_MAX` are set in its command in `vercel.json`, so set those three once, with the api's
values below. Don't set any `KMS_…` or
`SINGPASS_…` variable, and don't set `NPM_TASKFORCESH_TOKEN`.

| Variable | Where | Value |
|---|---|---|
| `DEMO_MODE` | F, D | `true` |
| `SINGPASS_VERIFIED_EMAIL` | F, D | leave unset |
| `PORT` | F | `3000` |
| `DATABASE_URL`, `DATABASE_READ_URL` | F, D | `postgres://server_user:<password>@<direct host>/<db>`, no `?` part, the same URL twice |
| `MIGRATOR_DATABASE_URL` | D | the same, as `migrator_user`. The api can see it too (shared variables) but never reads it. Accepted for the demo (D-228): the data is fake and wiped nightly, and production keeps each service's variables apart |
| `DB_SSL_ROOT_CERT` | F, D | `/app/packages/core/certs/neon-root.pem` |
| `DB_OPTIONS` | F (D: set in `vercel.json`) | `-c statement_timeout=30s -c lock_timeout=10s -c idle_in_transaction_session_timeout=60s -c transaction_timeout=60s` |
| `DB_POOL_MAX`, `DB_READ_POOL_MAX` | F (D: set in `vercel.json`) | `3`, `2` |
| `REDIS_URL` | F, D | the `rediss://` URL |
| `AWS_REGION` | F, D | `auto` (Tigris) |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | F, D | the Tigris key id and secret. Not `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`: Vercel's container Function didn't hand those to the app (the api failed at boot with "Could not load credentials"), so the app reads its own names. Keep the two `AWS_…` key variables for the first deploy with this change: at boot the api and the worker log `demo: S3 credentials` with `s3Credentials`, `awsAccessKeyIdInEnv` (true or false, never a value) and `awsRegion`. Send that line to the PM, then delete the two `AWS_…` key variables |
| `S3_ENDPOINT`, `S3_PRESIGN_ENDPOINT` | F, D | the Tigris endpoint |
| `S3_BUCKET_UPLOADS`, `S3_BUCKET_ATTACHMENTS` | F, D | the bucket names |
| `FILES_PUBLIC_ORIGIN` | F, D | from step 8.4 |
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

### 10. Deploy and check

Redeploy the newest production deployment (Deployments, the menu on it, **Redeploy**), so it picks up the variables.
Then run each check. Vercel's log times may be in UTC: 03:00 SGT is 19:00 UTC.

| Check | How | Pass when |
|---|---|---|
| B-a Both start | the Daemon's log, then the demo in a browser | the Daemon logs `migrations applied`, `demo seed done`, then `worker started`. The home page loads. Signed in as `demo@example.gov.sg`, you see the sample list and campaign. This also proves `VERCEL_REGION` is set: without it, the app refuses to start |
| B-c Sign in | open the demo, ask for a code for `tester@example.gov.sg` | the login page shows the code, and it signs you in |
| **B-d Your IP, and no forged IP** | 1. Run `curl -s -H 'X-Forwarded-For: 203.0.113.9' -H 'X-Real-IP: 203.0.113.8' https://<project>.vercel.app/api/auth/config`. 2. In the Function's log, find that request (`"url":"/api/auth/config"`). Read its `x-forwarded-for` and `x-real-ip` headers | `x-forwarded-for` ends with your own public IP, not `203.0.113.9`. If it is missing or ends with `203.0.113.9`, it fails: send both header values to the PM |
| **B-e A real run (BullMQ Pro on Upstash)** | make a CSV of 1,000 rows: `node -e "console.log('email');for(let i=0;i<1000;i++)console.log('tester+'+i+'@example.gov.sg')" > demo-1000.csv`, plus two rows `bounce@simulator.amazonses.com` and `complaint@simulator.amazonses.com`. Create a campaign, upload, send | the status page reaches Sent with 1,000 delivered, 1 bounced and 1 complaint. The demo inbox shows the emails. The send runs on BullMQ Pro groups, so this proves they work on Upstash |
| B-f Images | in the message editor, add an image | it becomes usable within a minute (the fake scanner) and shows in the inbox's email |
| B-g After idle | leave the demo alone for 10 minutes, then sign in again | the first page loads in a few seconds, with no error |
| B-h Idle Redis use | Upstash's console, or `INFO commandstats`, before and after 10 idle minutes | write down the total calls and send them to the PM |
| B-i Connections | `INFO clients` while one person uses the demo | write down `connected_clients` and send it to the PM |
| B-j Clean stop | wait until B-a's `worker started` shows. Then redeploy | the old Daemon's log shows `SIGTERM: worker shutting down`, then `worker shut down`, less than 30 seconds apart |
| **B-k Nightly reset (the Daemon restarts)** | the morning after, at least once | the Daemon log shows `demo reset: tables and Redis emptied; exiting for a fresh start` after 03:00 SGT, then `migrations applied`, `demo seed done`, `worker started`. Signed in as `demo@example.gov.sg`, you see only the sample list and campaign |
| B-l Redis restart (only if Upstash offers a restart) | then `redis-cli -u '<rediss url>' ZRANGE bull:jobs:repeat 0 -1` | the Daemon reconnects, and `demo-reset` is in the list, now or within 5 minutes (the worker adds its schedules again every 5 minutes) |

If B-e or B-k fails, stop: that is the Railway fallback (D-226 (6)). Tell the PM.

## Before testers get the link

The production address is open to anyone with the link. There is no sign-in gate (D-214 (2)).

1. **Neon, Upstash, Tigris:** in each, set a usage or spend limit, or stay on the free tier.
2. **Vercel:** check the team Core Products' spend limit (team Settings, Billing).
3. **GitHub:** keep Vercel's GitHub app limited to this repo (GitHub Settings, Applications, Vercel, Configure, "Only
   select repositories").

`main` has no branch protection: the `pin` job, or you, push the digest pin straight to `main` (D-227, D-231).

| Check | Pass when |
|---|---|
| C-a Store limits | Neon, Upstash and Tigris each have a limit set, or are on the free tier |
| C-b Vercel limit | you've read the team's spend limit and are happy with it |
| C-c GitHub app | Vercel's app lists only this repo |

## Results

| Check | Result | Notes |
|---|---|---|
| V1-a … C-c | | |

Send the results to the PM.

## Releasing a new version

1. Push to `main` as usual. The **Demo image** workflow builds a new image and pins it once CI passes.
2. Run `git pull` before your next commit, because the pin is a new commit on `main`.
3. If the `pin` job failed because CI failed, fix CI and push. If CI failed by chance, re-run CI, then re-run the job.
4. To go back to an older image, run `scripts/pin-demo-image.sh sha256:<older digest>` and push. The next push that
   builds an image replaces it. Re-running an old **Demo image** run also puts that old version back.
5. Now and then, delete old images in the `postwoman-app` repository (`vercel vcr tag ls postwoman-app` lists them), so
   copies of the licensed package don't pile up. Keep the pinned one.

## When the demo ends

1. Revoke the demo BullMQ Pro token at Taskforce. Delete the `demo-image` environment in GitHub.
2. Delete the registry policy (`vercel oidc-policies delete <policy id> --scope core-products-ogp`) and the image
   repository (`vercel vcr delete postwoman-app`).
3. Delete the Vercel project, the Neon project, the Upstash database, and the Tigris buckets and key.

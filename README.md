# Postwoman

A ground-up rewrite of [Postman](https://legacy.postman.gov.sg), planned and built by a
[Claude Code agent team](https://code.claude.com/docs/en/agent-teams).

## The team

| Agent | Role |
|---|---|
| `product-manager` (lead) | Owns the backlog, decides what gets built, coordinates the team |
| `system-architect` | Target architecture, ADRs, migration plan |
| `infra-expert` | AWS infrastructure design and IaC (AWS only) |
| `ux-designer` | Officer journeys, wireframes, accessibility |
| `fullstack-engineer` | TypeScript/Node code, tests, CI |

Definitions live in `.claude/agents/`. Shared rules are in `CLAUDE.md`.

## Guardrails

The legacy repo `opengovsg/postmangovsg` is **reference only**. It is cloned into `./legacy/`
(gitignored, file permissions read-only, push URL disabled), and `.claude/settings.json` denies
edits there. All work is committed to this repo only.

## Running it

Run it locally in an interactive Claude Code session (agent teams do not work with `-p` or in headless mode).

```sh
git clone https://github.com/pregnantboy/postwoman && cd postwoman
./scripts/fetch-legacy.sh          # read-only clone of the legacy app
claude --agent product-manager     # the PM becomes the team lead
```

`.claude/settings.json` already sets `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`. Then paste the
prompt from [`docs/rewrite/KICKOFF.md`](docs/rewrite/KICKOFF.md).

Tips: in the agent panel below the prompt, use the Up/Down arrows and Enter to open a teammate and message it directly,
Ctrl+T to see the task list. Set `"teammateMode": "auto"` in `~/.claude/settings.json` for tmux
split panes.

## Vercel demo

A copy for testers runs on Vercel with mocked email and no AWS. GitHub Actions builds its image. Setup steps and
pass/fail checks: [`docs/vercel-demo.md`](docs/vercel-demo.md).

## Local development

Needs Node 24, pnpm 11 (`npm i -g pnpm@11.21.0`), Docker with Compose v2, and a BullMQ Pro npm
token in `NPM_TASKFORCESH_TOKEN`.

pnpm 11 won't expand environment variables in the committed `.npmrc`, so add the auth line to your
**user** `~/.npmrc` once. Keep the single quotes: the file holds the placeholder, not the token.

```sh
echo '//npm.taskforce.sh/:_authToken=${NPM_TASKFORCESH_TOKEN}' >> ~/.npmrc
```

Install and run the checks CI runs (`.github/workflows/ci.yml` calls exactly these scripts):

```sh
pnpm install
pnpm lint && pnpm typecheck && pnpm db:check && pnpm test && pnpm build
pnpm test:int          # migrations against Postgres 17 + pg_partman in Testcontainers; needs Docker
pnpm image:build       # builds the app image, as the CI image job does
pnpm secrets:scan      # gitleaks over the git history
```

Run the whole stack. The first build takes a few minutes; the token reaches the image build as a
BuildKit secret and is not stored in any layer. The stack uses its own block of host ports (see
[Ports](#ports)), so it can run beside other projects.

```sh
pnpm run setup         # docker compose up -d --build --wait (not `pnpm setup`, a built-in pnpm command)
pnpm smoke:email       # sends a test email through the fake SES and checks it arrived
pnpm smoke:s3          # presigned PUT/GET, multipart and CORS against the S3 stand-in
```

| What | Where |
|---|---|
| Web (Vite dev server) | http://localhost:47100 |
| API | http://localhost:47101/health |
| Built web app, served by the API as in AWS (CSP and cache headers apply) | http://localhost:47101, after `pnpm run setup` |
| Mail sink (fake SES) | http://localhost:47104 (JSON at `/messages`) |
| S3 (SeaweedFS) | http://localhost:47107, path-style, key `local` / secret `localsecret`; buckets `uploads`, `attachments`, `exports`, `audit` |
| ElasticMQ (SQS) | http://localhost:47108, UI http://localhost:47109 |
| Postgres | `localhost:47102`, db `postwoman`; users `migrator_user` and `server_user`, password = user name |
| Redis | `localhost:47103` |

### Ports

Every host port has an env var and a default in the block 47100 to 47119, kept for this project. Ports
inside the containers are the usual ones (`postgres:5432`, `redis:6379`, `api:3000` and so on).

| Env var | Default | What |
|---|---|---|
| `WEB_HOST_PORT` | 47100 | Vite dev server (the `web` container, or your own `pnpm --filter @postwoman/web dev`) |
| `API_HOST_PORT` | 47101 | api, and the built web app it serves |
| `POSTGRES_HOST_PORT` | 47102 | Postgres |
| `REDIS_HOST_PORT` | 47103 | Redis |
| `SES_HOST_PORT` | 47104 | fake SES and mail sink |
| `SINGPASS_HOST_PORT` | 47105 | fake Singpass |
| `KMS_HOST_PORT` | 47106 | fake KMS |
| `S3_HOST_PORT` | 47107 | SeaweedFS S3 |
| `SQS_HOST_PORT` | 47108 | ElasticMQ |
| `SQS_UI_HOST_PORT` | 47109 | ElasticMQ UI |
| `E2E_PORT` | 47110 | vite preview for the mocked Playwright suite |
| `STORYBOOK_PORT` | 47111 | Storybook |
| `DOCS_PORT` | 47112 | the guide's dev server, `pnpm docs:dev` (read from the shell, not `.env`) |

To change one, put it in a `.env` file at the repo root (gitignored), e.g. `POSTGRES_HOST_PORT=47115`.
Docker Compose, vite, both Playwright configs and `pnpm smoke:*` read it; a variable set in your
shell wins. For the other scripts, run them with `node --env-file-if-exists=.env`. Vite, Storybook and the guide's dev server
stop with an error if their port is taken, rather than moving to a port nothing else knows about.

The `web` container serves the code baked in at `pnpm run setup`. To test your working tree with
hot reload, `docker compose stop web`, then `pnpm --filter @postwoman/web dev` takes the same port
(S3 CORS allows only the web and api ports). `editor-uploads.spec.ts` always runs against the api's
built app, because the editor only recognises attachment links on its own origin, which is `APP_ORIGIN`.

The Compose project is named `postwoman`, so containers, the network and volumes are
`postwoman-*`. To run a second copy of the stack from another checkout, set `COMPOSE_PROJECT_NAME`
and a different set of ports in that checkout's `.env`.

`migrate` applies the migrations as `migrator_user` and seeds one officer, `officer@open.gov.sg`.

Sign in (S-010, S-011):
1. Open http://localhost:47100 (use `localhost`, not `127.0.0.1`: the session cookie is `Secure`,
   which browsers allow on `http://localhost` only). You land on **Sign in**.
2. Enter any `.gov.sg` address, e.g. `officer@open.gov.sg`, and choose **Get code**. A first login
   creates the user.
3. Open the mail sink, http://localhost:47104, and copy the 8-character code from the newest
   message ("One-Time Password (OTP) for Postwoman - …").
4. Enter it and choose **Sign in**. **Sign out** is in the top bar (D-076).
   Sessions end after 30 minutes without activity (warning 2 minutes before) or 12 hours.

Upload recipients and see the review (S-040, S-041):
1. On **Campaigns**, choose **Create campaign**, name it, and go to step **2 Recipients**.
2. Choose **Download a sample file with your columns (CSV)**, or save this as `flu.csv`:
   ```csv
   recipient,name
   ann@example.com,Ann
   bob@example.com,Bob
   ann@example.com,Ann again
   not-an-email,Cat
   ```
3. Choose **Choose file** (or drag the file onto the box). The browser uploads it straight to S3
   (SeaweedFS on :47107) with a presigned PUT, then the worker's `jobs:import` checks it.
4. After a moment the step shows **Who will get this email**: 2 will receive, 1 invalid, 1 repeated
   address removed. **View 1 invalid address** lists it with the reason, and the downloads are CSV.
   Tick **Keep repeated addresses** to send one email per row. **Find a recipient** takes an exact
   address or a row number (header = row 1).
5. Put `{{clinic}}` in the message, then go to **4 Review and send**: it lists "Message uses
   {{clinic}}, which isn't in your recipients" until the file has a `clinic` column.

Send a campaign and see bounces and complaints (S-051, S-060):
1. Make a campaign ready: a sender name, a subject and message, a recipients file, and a test
   (**Send a test**). Use addresses from the SES mailbox simulator to get events back; a `+label`
   keeps each address unique:
   ```csv
   recipient,name
   ok+1@example.com,Ann
   bounce+1@simulator.amazonses.com,Bob
   complaint+1@simulator.amazonses.com,Cat
   ```
   `bounce@` gives a hard bounce, `complaint@` a delivery then a complaint, `suppressionlist@` a
   suppression-list bounce; `transientbounce@`, `complaintnotype@` and `reject@` exist only in the
   fake. Anything else is delivered.
2. **Send to 3 recipients** opens the summary; **Send to 3 recipients** in it starts the send. The
   page becomes **Starting**, then **Sending**, then **Sent to 2 of 3** with "1 bounced" and one
   **Reported as spam** a few seconds later, as the fake SES's events come back through ElasticMQ
   (`provider-events`) to the worker's ingest.
3. Each address reaches the mail sink once: `curl localhost:47104/stats` shows `accepted` and
   `duplicateDeliveryIds` (always `[]`). The bounced and complaining addresses are now blacklisted,
   so the next campaign leaves them out:
   ```sh
   docker compose exec postgres psql -U postgres -d postwoman \
     -c "SELECT recipient_normalised, reason FROM email_blacklist ORDER BY created_at DESC LIMIT 5"
   ```
4. Make SES refuse sends to see the throttle handling: `curl -X PUT localhost:47104/hooks/throttle -d
   '{"maxPerSecond": 0}'` (every send gets `TooManyRequestsException`), `-d '{"dailyQuotaExceeded": true}'`
   (the daily-quota error, which pauses sending), and `-d '{}'` to turn it off. `curl -X DELETE
   localhost:47104/messages` empties the sink and its counts.

   After `dailyQuotaExceeded` the worker has paused the `send` queue (SES account blocked: daily quota,
   suspension, MAIL FROM or IAM). Turn the hook off, then resume it as ops would once SES is cleared:
   `pnpm exec tsc -b && node --env-file-if-exists=.env scripts/resume-send.mjs`. The run carries on from where it stopped.

Outside production a recipient allowlist applies (`RECIPIENT_ALLOWLIST`, addresses and `*@domain`,
or `*`); locally it's unset, so the sink takes everything.

Send load test (S-052b, FE-51): 100,000 recipients through the stack at the configured 350/s, with SES
throttled to 200/s for 15 s and the worker killed mid-run. It takes about 9 minutes and leaves its
campaign and 100,000 messages in the sink; nobody else should use the stack meanwhile.

```sh
pnpm exec tsc -b
node --env-file-if-exists=.env scripts/load-test.mjs 100000 --restart=kill   # or --restart=graceful | none
curl -X DELETE localhost:47104/messages             # afterwards, to empty the sink
```

It prints a JSON summary and exits 1 on any duplicate `delivery_id` or any row failed by throttling. A
kill leaves the few rows that job had claimed but not sent `unconfirmed` (never sent twice), about 3.5
minutes after the last send. Results: `docs/rewrite/notes/fullstack-engineer-s052b-load.md`.

Import memory and time on a big file: `pnpm exec tsc -b && node --env-file-if-exists=.env scripts/import-bench.mjs 1000000 1`
(rows, concurrency) against the running stack.

`pnpm --filter @postwoman/web e2e:stack` runs that flow in Chromium against the running stack. It is not in CI yet: CI
has no compose stack. `pnpm --filter @postwoman/web e2e` (editor, no api needed) is.

After pulling changes to `docker/postgres/local-users.sql` or `packages/core/src/db/pg-partman.sql`
(the script the human runs in AWS), recreate the database with `docker compose down -v`: both only
run on an empty volume. Sprint 2 (S-008) changed both and squashed the migrations into one `0000`,
so a volume from before that needs this once.

The worker runs both queues (`--role=all`). To run them as the two prod services instead:
`docker compose --profile split-workers up -d --scale worker=0`.

Reset everything, including the database: `docker compose down -v`.

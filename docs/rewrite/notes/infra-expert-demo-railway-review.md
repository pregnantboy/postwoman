# IE-70: review of SA-75, the Railway demo plan (D-221)

**Verdict: go with changes.** Nothing here weakens production. One P0 for the S-165 code, and four P1s before testers
get the link.

- Reviewed: `docs/rewrite/notes/system-architect-demo-railway.md` at 177671cc. Reviewer: infra-expert, 2026-12-21.
- Severity: **P0** blocks the first deploy. **P1** fix before testers get the link. **P2** nice to have.
- This is advice to the PM. The PM decides scope; nothing here is an instruction to the engineer.

## What I could and could not check

- **I could not read Railway's docs.** My rules let me fetch only `docs.aws.amazon.com` and `aws.amazon.com`. A
  teammate's request doesn't change that, and I didn't work around it. So every Railway claim below is **Unverified**
  by me, and each one has a pass or fail check. The architect read these pages alone. They still need a second reader,
  or the owner's checks:
  - `builds/dockerfiles` (build `ARG`s, cache mount ids);
  - `variables` (sealed variables) and `railway.com/guides/build-time-vs-runtime-secrets`;
  - `deployments/restart-policy` and `deployments/deployment-teardown` (Always, retry caps, draining, overlap);
  - `networking/public-networking/specs-and-limits` (`X-Real-IP`, `X-Forwarded-For`);
  - `networking/private-networking` (Wireguard, project scope);
  - whatever page covers usage limits or spend caps.
- What I did check: the repo code (`config.ts`, both Dockerfiles, `.dockerignore`, the worker, the reset, the seed, the
  api's IP and log handling) and `../postwoman-infra/tests/task-envs.test.ts`.

## Findings

### P0-1. The Redis TLS exception: agree, with three conditions

`system-architect-demo-railway.md` §2.2, §5 item 2, Q2.

**My one recommendation: Railway Redis with the narrow exception, not Upstash.** Why:
- **It can't reach production.** The exception runs only under `DEMO_MODE`. `DEMO_MODE` can't start on ECS:
  `DEMO_GUARDS` refuses it when `ECS_CONTAINER_METADATA_URI_V4` is set (`packages/core/src/config.ts:246`), and Fargate
  1.4.0+ sets that in every task (IE-66 P1-1, AWS docs). The infra repo also fails CI if any task sets `DEMO_MODE`
  (`../postwoman-infra/tests/task-envs.test.ts:16-20`). On top of that, a `*.railway.internal` name doesn't resolve
  in AWS.
- **The data is fake.** Redis holds BullMQ jobs, sessions, rate-limit counters, the demo outbox and `demo:otp:<email>`
  codes (`packages/core/src/demo/transport.ts:9-11`, `packages/core/src/demo/reset.ts:15`). The login page shows those
  codes to anyone anyway (`apps/api/src/demo.ts:53-66`). So reading Redis gives an attacker nothing the open URL
  doesn't already give.
- **It removes a real unknown.** SA-72 §1.5 left open whether BullMQ Pro groups work on Upstash. Real Redis settles it.
  Upstash's "no code change" is worth less than a send path that may not work.
- **Unverified:** that the private network is scoped to one project and environment, and is encrypted (Wireguard), as
  the architect says (`rw:networking/private-networking`). Even if it isn't, the data is fake. So this doesn't change the
  recommendation.

**The three conditions (S-165):**
1. **Compare the parsed host name, not the raw string.** Use `new URL(c.REDIS_URL).hostname.endsWith('.railway.internal')`.
   A string test like `includes('.railway.internal')` or `endsWith` on the whole URL would pass
   `redis://evil.example/?x=.railway.internal`. The current rule (`config.ts:188`) is a plain `startsWith`, so this is
   the first host check there and needs care.
2. **Tests in both states.** `redis://redis.railway.internal:6379` passes with `DEMO_MODE=true` and fails with
   `DEMO_MODE=false`. `redis://redis.railway.internal.evil.example` and a Railway public proxy host fail in both.
3. **Keep it in the `PRODUCTION` table's `REDIS_URL` row**, next to the other five `DEMO_MODE` rules, so a reader sees
   all six in one place. Update the "five" count in SA-72 §5.1.

### P1-1. Client IP: `TRUST_PROXY_HOPS=1` may let a client choose its own IP

`system-architect-demo-railway.md` §7 check B-d, Q5. `apps/api/src/app.ts:57`.

- **What `req.ip` feeds:** the per-IP OTP limit (`rl:demo:otp:ip:<ip>` in `apps/api/src/demo.ts:57`, and the code
  checks), the unsubscribe limit (`apps/api/src/unsubscribe.ts:66`), the api-key limit (`apps/api/src/api-keys.ts:98`) and
  every audit `ip` field (`send.ts`, `campaigns.ts`, `lists.ts`, `recipients.ts`).
- **The risk the plan misses.** With `trust proxy` set to 1, Express takes the right-most `X-Forwarded-For` entry. If
  Railway's edge doesn't add its own `X-Forwarded-For`, that entry comes from the client. Then any client can send
  `X-Forwarded-For: <anything>`:
  - it gets a fresh OTP limit bucket on every request;
  - it can write a false IP into the audit rows.
  If the client sends none, every tester shares the proxy's IP. Then one person can lock everyone out of sign-in for
  15 minutes.
- **B-d as written only tests the honest case.** A plain browser request that shows your own IP passes in both of the
  bad cases above, if Railway happens to add the header.
- **Fix: add a spoof test to B-d.**
  1. `curl -H 'X-Forwarded-For: 203.0.113.7' -H 'X-Real-IP: 203.0.113.8' …` then sign in.
  2. Pass when the new `auth.login` row's `actor_ip` is your real IP, not `203.0.113.7` or `203.0.113.8`.
- **The architect's Q5 fix** (read `X-Real-IP` only under `DEMO_MODE`) **is safe only if Railway's edge overwrites a
  `X-Real-IP` the client sent.** The spoof test above shows whether it does. It can't leak into production, because
  `DEMO_MODE` can't start on ECS (P0-1). That matters: an ALB passes a client's `X-Real-IP` through untouched. Add a test
  that, with `DEMO_MODE=false`, `X-Real-IP` is ignored.
- **Unverified:** what Railway's edge does with each header. The architect's source is `rw:networking/public-networking/specs-and-limits`.

### P1-2. Put a spend cap on every paid account before the link goes out

Plan §8 Q3, Q4. Not in the plan.

- **Why:** the URL is open (D-214 (2)) and anyone can sign in. `/api/demo/otp` is public and hands out the code
  (`apps/api/src/demo.ts:53`). So anyone who finds the link can run 10,000-row sends again and again, upload files to
  Tigris, and keep Neon's compute awake. Railway bills RAM, CPU and egress by use (architect: RAM $10/GB-month,
  `rw:pricing/plans`).
- **A second effect:** Redis is `noeviction` (BullMQ needs it). If abuse fills it, writes fail and the demo is down until
  the 03:00 reset. That is an outage, not a bill, but it comes from the same cause.
- **Fix (owner steps in the setup page):**
  - a hard usage limit on the Railway workspace (**Unverified** that Railway offers a hard cap, not only an alert; the
    check is to find the setting and screenshot it);
  - Neon's compute and storage limits on the project;
  - Tigris billing alerts;
  - a bill check after the first week, as Q3 already says.

### P1-3. Who can read the token: narrow the GitHub side too

Plan §6. Question 2.

- **Image layers: none.** The `ARG` is in the build stage only (`Dockerfile.vercel:17`). The shipped stage starts again
  from `node:24.22.0-trixie-slim` and copies only `/app` (`Dockerfile.vercel:37-44`). `/root/.npmrc` is written and
  deleted in the same `RUN` (`Dockerfile.vercel:18-21`), and it holds the `${…}` placeholder, not the value. The store
  that lands in the build layer without the cache mounts holds packages, not the token. So no shipped layer and no image
  metadata holds it. The build stage's cache in Railway's builder does record the `ARG` value, as IE-66 P2-2 said for
  Vercel. That's accepted (D-221).
- **Build logs: not by our Dockerfile.** BuildKit prints the `RUN` line as written, with single quotes, so the
  placeholder shows, not the value. pnpm doesn't print the token on a 401. **Unverified:** whether Railway's own build
  log lists build argument values. Add check A1-f: search the A1-a build log for the first 8 characters of the token.
  Pass when there's no hit.
- **Who can read it:** anyone who can change what runs. That's a project member editing the start command, or anyone
  who can push to `main`. A push to `main` could also add `ARG DATABASE_URL` or any other service variable and print
  it. So the same people can read every demo secret, not just the token.
- **Smaller exposure, cheap (owner steps):**
  - install Railway's GitHub app on this one repo only, not "all repositories";
  - branch protection on `main` (no direct push, CI required);
  - Hobby plan, so the owner is the only workspace member (agrees with Q3).
- **Unverified:** whether `railway ssh` (or a dashboard shell) opens a shell with the sealed variable in its env. If it
  does, the `unset` in `railway-start.sh` doesn't help there. Check: open a shell, run `printenv NPM_TASKFORCESH_TOKEN`.
  Either result is acceptable under D-221. It only tells the owner who can read it.
- **The `unset` works for the app.** `exec` replaces the shell, and Node's initial env (and `/proc/<pid>/environ`) is the
  env the shell passed, without the token. The migrate and seed children don't get it either.
- **A smaller option I don't recommend:** one Railway service that runs both api and worker means one build and one copy
  of the token. But the nightly `exit(0)` would then restart the api too, and one container would hold two roles. Two
  copies of a demo-only token cost less than that.

### P1-4. Check the Railway variables can't drift onto ECS

Question 3. `config.ts:244-251`.

**Can a production ECS task pass the demo guard? No.** It would need all of these at once:
- `DEMO_MODE=true`, which the infra repo test refuses (`task-envs.test.ts:16-20`);
- `RAILWAY_REPLICA_REGION` set by hand;
- `ECS_CONTAINER_METADATA_URI_V4` missing, which Fargate always sets;
- Singpass off;
- under `NODE_ENV=production`, a `MAIL_FROM` that is not the Postman sender (`config.ts:191`) and
  `SES_ENDPOINT=https://ses.demo.invalid` (`config.ts:214`). The second sends nothing anywhere.

The new guard is as weak as the old one: it only checks that the variable exists. That's fine, because it was never
the guard that keeps the demo off AWS.

**Fix (cheap, mine to write in `../postwoman-infra` if the PM agrees):** extend `task-envs.test.ts` to refuse any task
env key that starts with `RAILWAY_` or `VERCEL_`. A copied demo env then fails CI before it reaches a task definition.
It's P1 only because it costs one line.

### P2-1. Pin the platform guard to Singapore

Question 3, question 9 (data residency, D-215 (4)).

The guard could check that `RAILWAY_REPLICA_REGION` is the Singapore value, not just that it exists. Then a service that
drifted to another region refuses to start. That turns D-215 (4)'s "pick Singapore" into a check that fails closed.
**Unverified:** the exact value Railway sets for Singapore. The plan names `asia-southeast1-eqsg3a` as the region id and
`us-west2` as a sample value, so the format isn't settled. B-b could log the value first, and the pin comes after.

### P2-2. Restart policy and the reset: no loop found; three edges

Question 4. `apps/worker/src/jobs.ts:82-87,137`, `apps/worker/src/main.ts:56,98-119`, `packages/core/src/demo/reset.ts`.

- **No nightly loop.** The reset `FLUSHDB`s its own job, then exits. The restarted worker re-adds the cron
  `0 3 * * *` SGT, and its next run is tomorrow. If the worker is down at 03:00, the scheduler runs the job when it comes
  back. That's correct.
- **Crash loop on a bad start.** `railway-start.sh` uses `set -eu`. If migrate or seed fails (Neon down, a bad
  migration), the script exits non-zero and Always restarts it, maybe forever. Each try wakes Neon. The cost is small,
  but it's noisy. **Unverified:** whether Always has a retry cap or a back-off. If Railway can notify on crashes, turn
  that on.
- **The Q6 fallback may stop working after some nights.** If B-k fails and the reset moves to `exit(1)` with On Failure,
  check whether On Failure's max-retries counter resets after a healthy run. If it doesn't, the worker stops restarting
  after N nights. **Unverified.** If Q6 is taken, add a check: the setup page records the max-retries value and how the
  counter resets.
- **Two workers at once.** During a redeploy, the old worker drains for up to 30 seconds while the new one starts. If
  Railway also overlaps deployments, two run together (**Unverified**, `rw:deployments/deployment-teardown`). That's
  safe: BullMQ locks each job, production runs several workers, and only the new worker runs migrate and seed. The seed's
  "seeded already" test isn't atomic (`packages/core/src/demo/seed.ts:15`), but only one process seeds per start. A
  redeploy exactly during the 03:00 reset could seed into a database that's still being truncated. The next night fixes
  it.
- **A partial reset is silent.** If `TRUNCATE` works and `FLUSHDB` fails, the job retries up to 3 times
  (`jobs.ts:137`). If all three fail, Postgres is empty, Redis still holds old sessions and jobs, nothing exits, and no
  seed runs until the next restart. Only a `job failed` log line shows it. For a demo, accept it, or make the reset's
  failure handler exit non-zero so Always restarts and re-seeds.
- **30 s draining is right.** The `SIGTERM` handler closes the workers and connections (`main.ts:112-119`). A job that
  runs longer is killed, marked stalled and retried by the next worker. Demo mail goes to Redis, so a repeat is harmless.

### P2-3. Neon and Tigris: agree

Question 6.

- **Neon.** pg_partman is required (`packages/core/src/db/pg-partman.sql:6`, `0000_init.sql:310`). Making our own
  Postgres image would be more to own than the demo is worth. Neon is AWS ap-southeast-1, which fits D-215 (4). The Neon
  root PEM is still missing from `packages/core/certs/`, as the architect says. That's still step A2.
- **Tigris.** `FILES_PUBLIC_ORIGIN` must be a public https origin (`config.ts:240`). A private bucket can't serve email
  images. Agree. **Unverified:** Tigris's data region (it places objects near the writer). The files are fake, and
  D-215 (4) accepts it.
- **Cost note:** Railway to Neon goes over the internet, so Railway bills it as egress. At demo volume it's cents. The
  worker's reconciler keeps Neon's compute awake around the clock. SA-72's B-g check covers that.

### P2-4. Dropping the cache mounts: agree

Question 7. `Dockerfile.vercel:18,26,32`.

- One file can't carry two services' ids, so drop them. The token never touched the store, so nothing new lands in a
  layer.
- **The cost may be smaller than the plan says.** If Railway keeps Docker's layer cache between builds, the `pnpm fetch`
  layer is reused until `pnpm-lock.yaml` (or the token) changes. Then it's a cold download only on lockfile changes, not
  on every build. **Unverified.** A1-a's second build shows it: a `CACHED` line on the fetch step.

### P2-5. No access gate: one risk beyond D-214 (2)

Question 8.

D-214 (2) accepted an open URL. On top of that:
- **Cost:** covered by P1-2.
- **Shared sign-in:** anyone can sign in as any address, because the code is public. D-214 accepted this.
- **Phishing look-alike:** D-220 (2) and the banner cover it.
- **New:** a `*.up.railway.app` page is easier to find than a link shared by hand. Crawlers and scanners hit public
  platform domains. The api could send `X-Robots-Tag: noindex` under `DEMO_MODE` (one header). That's an app story, if
  the PM wants it. It doesn't need a Railway setting.

### P2-6. Logs and data residency

Question 9.

- **OTP codes are not logged.** The request logger drops query strings (`apps/api/src/app.ts:58-70`), so
  `/api/demo/otp?email=` logs no address. The OTP code is never logged (`packages/core/src/identity/otp.ts:100`). The
  demo transport logs nothing about mail.
- **What the logs do hold:** request headers (cookies, authorization and referer redacted), which include client IPs and
  user agents. Railway stores them. **Unverified:** where Railway keeps logs and for how long. Testers sign in as
  `<name>@example.gov.sg` (D-216 (5)), so real addresses appear only if a tester types their own. They then sit in Neon
  and Redis (Singapore) until 03:00. D-215 (4) accepts that.
- **Region:** the api, worker and Redis must each show Singapore (check A1-c). P2-1 would make that fail closed.

## Answers to the nine questions

| # | Short answer | Finding |
|---|---|---|
| 1 Redis TLS | Railway Redis with the exception. Parse the host name. It can't reach ECS | P0-1 |
| 2 Token | Not in shipped layers. Build log: Unverified, check A1-f. Narrow the GitHub app and `main` | P1-3 |
| 3 Platform guard | No ECS task can pass. Add a `RAILWAY_`/`VERCEL_` test to the infra repo | P1-4, P2-1 |
| 4 Restart and reset | No loop. Edges: crash loop on bad start, Q6 retry cap, partial reset | P2-2 |
| 5 Client IP | Add a spoof test to B-d. The `X-Real-IP` fix is safe only if Railway overwrites it | P1-1 |
| 6 Neon, Tigris | Agree | P2-3 |
| 7 Cache mounts | Agree | P2-4 |
| 8 No gate | Spend cap (P1-2). Optional `noindex` | P1-2, P2-5 |
| 9 Missed | Spend caps, crash notices, log location, region pin | P1-2, P2-1, P2-6 |

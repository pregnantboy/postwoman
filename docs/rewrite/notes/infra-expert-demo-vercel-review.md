# IE-66: review of SA-72, the Vercel demo design (D-212)

- Reviewed: `docs/rewrite/notes/system-architect-demo-vercel.md` at 1bf46539. Reviewer: infra-expert, 2026-12-19.
- Severity: **P0** must change before the owner approves. **P1** should change, or D-0 must settle it. **P2** worth doing.

## What I could and could not check

- **I could not read the Vercel, Neon, Upstash, Redis Cloud, Tigris, Railway, Render or Fly.io docs.** My rules let me
  fetch only `docs.aws.amazon.com` and `aws.amazon.com`, and Context7 is not available to me. So I have **not verified**
  any of the architect's claims about those vendors, including every **(unsure)** item. I am not guessing at them below.
  For each one I say what D-0 has to test and how. Someone who can read those docs, or D-0 itself, has to settle them.
- What I did check:
  - the repo's code;
  - the local app image (`postwoman-app:latest`);
  - AWS docs: the ECS task metadata page and Lightsail pricing.

## Findings

### P0-1. §5.1: OTP mail is covered by one code branch, not five layers

`system-architect-demo-vercel.md` §5.1, layers 2 and 4.

- **Layer 4 doesn't apply to OTP mail.** `requestOtp` sends with `mailer.send` and never checks the allowlist
  (`packages/core/src/identity/otp.ts:111`). The allowlist is checked only in a few places: the campaign send path,
  test sends (`campaigns/test-send.ts`), transactional (`apps/api/src/app.ts:107`), completion notices
  (`notifications/completion.ts:80`) and expiry notices (`notifications/expiry.ts`). Under the demo, anyone who
  reaches the site can type any real `.gov.sg` address and trigger a "One-Time Password (OTP) for Postman" mail to it.
- **Layer 2 isn't a control.** "The owner has no AWS account" is true today. It stops being true when S-006 starts.
  Then AWS keys can end up in a Vercel env by mistake, for example from a `vercel env` copy.
- **Layer 3 doesn't block a send.** A sender address that SES hasn't verified fails at SES. But only with real
  credentials, and it doesn't stop the attempt.
- **So for OTP, the only real layer is the `DEMO_MODE` branch in `createSesMailer`.** One missed branch, or a third SES
  client added later, would send real mail to real officers.

**Change: add two layers that fail closed and don't depend on that branch.**
1. **Under `DEMO_MODE`, the config requires `SES_ENDPOINT=https://ses.demo.invalid`.** (D-1 relaxes the
   `SES_ENDPOINT` check anyway.) `.invalid` never resolves, so any `SESv2Client` that slips through can't reach AWS,
   even with real keys. This is one rule in `config.ts` plus a test.
2. **Under `DEMO_MODE`, building a real `SESv2Client` throws.** Both factories (`delivery/send.ts:30`,
   `providers/mail.ts:157`) throw instead of quietly returning a real client. Add a test that greps for `new SESv2Client`
   and expects exactly those two hits, so a third one fails CI.
3. Optional: apply `RECIPIENT_ALLOWLIST` to OTP under `DEMO_MODE`, with the testers' addresses (ties to Q4,
   `DEMO_OFFICERS`).

With 1 and 2 in place, §5.1 can honestly say three independent layers for every kind of mail.

**Check of every send path (done):** only two places build an SES client, `createCampaignSes` and `createSesMailer`.
No other mail library (nodemailer, SMTP) is in `apps/` or `packages/`. So the D-2 design covers every path today.

### P1-1. §5.1 layer 5: the ECS signal is real, but the check fails open; a stronger one already exists

`system-architect-demo-vercel.md` §5.1 layer 5 and §6 D-1.

- **The signal is confirmed.** AWS says: "Beginning with Fargate platform version `1.4.0`, an environment variable named
  `ECS_CONTAINER_METADATA_URI_V4` is injected into each container in a task"
  (`docs.aws.amazon.com/AmazonECS/latest/developerguide/task-metadata-endpoint-v4-fargate.html`). infra.md runs every task
  on Fargate, so the variable is present.
- **But it fails open.** It refuses `DEMO_MODE` only when it detects ECS. If detection ever misses (another platform,
  or a renamed variable), `DEMO_MODE` runs.
- **A fail-closed check already exists.** The production check requires `MAIL_FROM` to be exactly
  `info@mail.postman.gov.sg` (`packages/core/src/config.ts`, `POSTMAN_SENDER`). D-1 requires `MAIL_FROM` **not** to be
  that address under `DEMO_MODE`. A real task has the real sender, so it can never pass both.
- **Change:** keep both checks, and say in D-1 that the `MAIL_FROM` rule is the main guard. Then layer 5 no longer
  depends on how we detect ECS.
- **Infra side:** once the owner approves, I'll add "`DEMO_MODE` is never set" to the infra.md task environment list,
  plus a mock test in `postwoman-infra` that fails if any task definition sets it. Not done in this commit.

### P1-2. §2.1 Neon step 5: the app image has no CA bundle

`system-architect-demo-vercel.md` §2.1 "Neon" step 5.

- **Checked:** in `postwoman-app:latest`, `/etc/ssl/certs` doesn't exist, and `dpkg -l ca-certificates` says the
  package is not installed (`node:24.22.0-trixie-slim`, and `Dockerfile` installs nothing with apt). So
  `/etc/ssl/certs/ca-certificates.crt` won't work.
- **Also:** `packages/core/src/db/client.ts:27` passes the file as `ca`. That **replaces** Node's built-in roots, so
  the file must contain the root that Neon's certificate chains to.
- **Change:** in D-0, add that root as a PEM in `packages/core/certs/`, next to the RDS bundle, and point
  `DB_SSL_ROOT_CERT` at it. Don't install `ca-certificates` only for the demo, because that changes the production
  image.
- **Not verified:** which CA Neon uses. D-0 can find out with
  `openssl s_client -starttls postgres -connect <host>:5432 -showcerts`.

### P1-3. §1.4 fallback: a concrete host, its cost, and why "almost as it is" is not right

`system-architect-demo-vercel.md` §1.4 and §7 Q2.

**Host: Amazon Lightsail, one Linux instance in `ap-southeast-1`, 4 GB memory, 2 vCPUs, 80 GB SSD, 4 TB transfer:
USD 24 a month** (`aws.amazon.com/lightsail/pricing`, read 2026-12-19). The page gives no Singapore-specific bundle
price, so confirm it in the console. The 2 GB bundle (USD 12) may be enough. The compose stack runs Postgres, Redis, two
SeaweedFS containers, ElasticMQ, the fake SES, the api and three worker services. Nobody has measured its memory, so run
`docker stats` on the local stack before choosing.

Why I'd give this option equal weight in Q2, not just keep it as a fallback:
- **It is AWS.** That fits CLAUDE.md rule 3, and the data stays in Singapore. All four Vercel-path vendors are outside
  that rule. D-212 allows them for a demo, but each is one more place that holds testers' `.gov.sg` addresses (P2-1).
- **One vendor and a flat price.** The Vercel path is Vercel Pro, plus Password Protection, plus Upstash, plus Neon,
  plus Tigris. The only figures in the note are $20 a month for Password Protection and $10 for Upstash Fixed, and I
  can't verify either. Compute, Neon and Tigris have no price yet.
- **No beta products, and no D-2, D-3 or D-8.** The fake SES, ElasticMQ and SeaweedFS run as they do locally. Nothing
  to measure for Lua billing, blocking commands or object tagging.
- **The cost of this option:** the owner needs an AWS account. That is the same blocker D-212 gives for production. A
  separate sandbox account would keep the demo away from production.

**The fallback still needs work. It is not "`docker-compose.yml` almost as it is":**
- The compose file sets `NODE_ENV: development` (`docker-compose.yml:16`). That skips every production check and runs on
  the local-only secret defaults. The architect's own §6 point applies here too. **The fallback still needs D-1**
  (`DEMO_MODE` with production checks on), real secret values, and the built image instead of the `web` dev server.
- **Expose nothing but the gated app.** The fake SES index page lists every message, including OTP codes, with no login.
  It must not be public, and neither should the ElasticMQ UI or SeaweedFS. They already bind to `127.0.0.1` in the
  compose file; keep it that way. TLS through a Caddy container with Let's Encrypt costs nothing extra.
- Testers then read mail through the fake SES page behind the same access gate (§5.4), or through D-4's inbox page.

**Railway, Render and Fly.io: not checked.** My rules don't let me read their pricing or limits.

### P1-4. The (unsure) vendor claims: what D-0 must test

`system-architect-demo-vercel.md` §1.1, §1.2, §1.5, §2.1 and §6 D-0. None of these is verified by me (see the top of this
note). Add each one to D-0 as a pass or fail test, and don't approve the Vercel path until it passes:

| Claim | D-0 test |
|---|---|
| Container Runtime and Daemons are usable betas in `sin1`, and the Daemon quota math (§1.2) | Deploy both with the region set to Singapore. Read the region back from the deployment, not from the settings page. Confirm the plan's quota and stop rule on the owner's actual plan |
| A Daemon reaches Neon and Redis | Both are public TLS endpoints, so no private network is involved. From the Daemon, run `migrate` and one BullMQ round trip. If Vercel gives no fixed egress IPs, the databases can't be IP-allowlisted. Then protection is the password and TLS only, which is acceptable for a demo with no real data. Write that down |
| Neon: `pg_partman` 5.5.0 on PG 17, the Singapore region through the Marketplace, `options` on the direct endpoint | `CREATE EXTENSION pg_partman` and run `pg-partman.sql`. Connect with `options=-c statement_timeout=5000`, then `SHOW statement_timeout`. Confirm the project's region in the Neon console |
| Upstash: BullMQ **Pro** groups, blocking commands, Lua billing, connection cap | Send a real 1,000-row run through groups. Diff `INFO commandstats` while idle for 10 minutes. Count open connections with one Function instance and the Daemon, then with three Function instances. Find the plan's connection and request-size caps in Upstash's docs |
| Redis Cloud: free-tier size and connection cap, eviction policy settable | The same tests, if Upstash fails |
| Tigris: object tagging, signed `Content-Length`, path-style, CORS, public read | `PutObjectTagging`, then `GetObjectTagging`. Send a presigned PUT with a body one byte longer than signed, which must return 403. Send a browser preflight from the demo origin. Make a path-style request with `S3_ENDPOINT` set. Make an anonymous GET on the public bucket |
| Build secret mount (§2.1) | Build the existing `Dockerfile` on Vercel unchanged. If the secret mount fails, see P2-2 |

### P2-1. Testers' officer addresses are personal data at foreign vendors

`system-architect-demo-vercel.md` §0, §5.2 and §5.4. There's no citizen data, but every sign-in stores a real officer
address. OTP mail and audit rows hold it in Neon and Redis, at vendors whose region I couldn't confirm. That's small.
The PM should still say whether it's acceptable, or limit sign-in to listed testers (Q4, `DEMO_OFFICERS`). The nightly
wipe (§5.3) helps.

### P2-2. §2.1 build token as an `ARG`: acceptable for a demo, with conditions

`system-architect-demo-vercel.md` §2.1 "Build token". The architect asked whether this is acceptable. It is, if:
- the token is used only for this demo, a separate token if Taskforce issues one (not verified);
- it is rotated when the demo ends, or at once if it leaks;
- the `ARG` stays in the `build` stage only, as the note says.

Prefer the secret mount if D-0 shows it works. Leaking the token exposes the BullMQ Pro licence, not user data, so P2.

## No disagreement on

- Running the existing image instead of a serverless rewrite (§1.1, §1.3).
- Rejecting Vercel Cron and Vercel Queues (§1.3): the 15 s scheduler and the BullMQ Pro stack rule decide it.
- The sandboxed `srcdoc` iframe for the inbox (§3.3).
- Keeping production checks on behind `DEMO_MODE` instead of using `NODE_ENV=development` (§6).
- Rejecting Cloudflare R2 because object tagging isn't supported (§2.1). That rests on the architect's reading; I
  didn't check it.

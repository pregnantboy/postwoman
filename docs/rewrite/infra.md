# Postwoman infrastructure (AWS)

Owner: infra-expert. Status: **v0.48 (draft): the docs build follows the switch too (S-158, §1.5 item 11).** v0.47 was **`SINGPASS_VERIFIED_EMAIL` follows the stack switch (S-158, §1.6, §13).** v0.46 was **worker-send gets no KMS key ARNs (D-219, §1.6, §13); last "until S-070" allowlist wording fixed.** v0.45 was **prod `RECIPIENT_ALLOWLIST` as staging until S-111 sets `*` (D-218 (5)).** v0.44 was **§13: worker roles checked apart (app 30262a6d), `DEMO_MODE` never in a task, the task-env contract file (FE-150).** v0.43 was **`postwoman-infra` per D-217 (IE-69): `singpassVerifiedEmail` switch, off for launch (§1.6); key policies deny use to all but the app roles; SCP and `MonitoringChange` protect the alarms; `MacCallsOtherPrincipal`; api `PORT=8080` and worker-send KMS ARNs (§13); WAF hashes the citizen cookies; gha-preview view-only; RDS-managed master password; §3 CIDRs, §4.3 and §5 as built.** v0.42 was **the IaC repo is `pregnantboy/postwoman-infra` in the CI trust subjects (§1.6 a, §4.2).** v0.41 was **D-215: the key-account SCP also denies `kms:EnableKey` (§1.6 a).** v0.40 was **in step with `postwoman-infra` (IE-65, D-213): CI roles for preview, deploy and `keys` trust the IaC repo (§1.6 a, §4.2); `keys` bootstrap is one targeted apply by hand for the CI role only, then CI creates the keys, then the SCP; `keys-deploy-<tier>` is admin in the key account, as built.** v0.39 was **D-210 `main` branch rule in §4.2.** v0.38 was **D-209: one approver for key changes; `keys-<tier>` keeps a required reviewer with "Prevent self-review" off; `BreakGlass`, `CloseAccount` and `pw-keys-alerts` on-call are the owner's (§1.6, §4.1, Q-I21).** v0.37 was **IE-61 docs half done (§1.5 item 11): export 6.6 MB, CSP clean, 404 and `/api/keys/#rotate` resolve; the directory-index function now leaves paths with an extension alone; every non-`_next/static` file uploads as `max-age=0, must-revalidate` (RSC `.txt` payloads, images); §13 key life corrected to 6 months.** v0.36 was ** wave 3 as built at 214eb870 (IE-61 landing half, IE-62): §1.2 (17) all budgets pass, home JS 148.4 of 150 (1.6 kB left), postie SVGs measured; §13 wave 3 checklist rewritten as built (protected-email WAF rule and alarms dropped, no `upload_scan_wait_ms`, no counter job, per-distribution CloudFront alarms); `GUIDE_URL` and the guide go live before the first prod api deploy (PM ruling, D-206); `docs-deploy` trust in §4.2.** v0.35 was **Singpass-verified email, §1.6 (IE-63, D-177, D-178, D-179), cross-review with ADR 0006 closed at 11d46e4, no open disagreements: two key accounts, KMS `msg` and HMAC `nric-mac` keys, two-person key changes through CI, decrypt and key-change alarms in the key account, `unlock` service behind ALB path rules, Singpass egress, raw NRIC upload rules, cost and failure cases; §1.5 item 7 superseded** v0.34 was ** wave 3 infra as ruled in D-164 (§1.5, §13): no GuardDuty plan on `uploads`, uploads kept, BCC option (B), unlock page a separate entry, landing a lazy chunk, docs on S3 + CloudFront.** v0.33 was **P0 wave 3 infra note (IE-58, §1.5, §13), drafted before SA-66..SA-68: CloudFront for uploaded images and the docs site only, GuardDuty scan on both upload prefixes, unlock WAF rule, system emails inside the D-155 (4a) reserve; wave 3 budget baseline (IE-60, §1.2 (16)).** v0.32 was **P0 wave 2 as built at 7f84e08: final budgets all green (IE-57, §1.2 (15)); §13 wave 2 Pulumi checklist as built.** v0.31 was **P0 wave 2 infra note (IE-53, §1.4, §13), drafted before SA-59..SA-61; wave 1 as built in §13 (IE-52); wave 2 budget baseline (IE-55, §1.2 (13)); WAF 8 KB body rules found (§1.4 item 1).** v0.30 was **P0 wave 1 infra as ruled in D-147: unsubscribe page is plain HTML from the api, one URL `/unsubscribe?t=` (§1.2 (11), §1.3, §13).** v0.29 was **IE-49 budget baseline; IE-47 draft.** v0.28 was **IE-46 infra.md in step with S-132 + S-033 as built at 634c01a; nothing new for Pulumi (§13).** v0.27 was **IE-45 final S-132 budgets at 634c01a (after FE-86), all pass (§1.2 (10)).** v0.26 was the same at eda32a7. v0.25 was **IE-44 citizen email pass; SA-49 agreed with IE-41 (§1.2 (9)).** v0.24 was **IE-42 S-033 cross-review: `data:` out of the preview CSP, `images_dropped` metric proposed (§7.1).** v0.23 was **S-132 + S-033: preview `img-src` narrowed (IE-41) and the S-132 budget baseline (IE-43), §1.2 (9).** v0.22 was **Build v4 as built, IE-39 closed at final HEAD de4d079 (IE-39, IE-40): final D-075 budgets on every route (§1.2 (7)); WAF rate rules sized for shared government egress IPs (§1, Q-I18).** v0.20 was §1.2 (7) D-121 editor on first use measured (FE-75 part B); D-127 `img-src` adds the five allowed image hosts. v0.19 was §1.2 measured on the Envelope foundation (IE-36, IE-37, FE-73 at 09765c9). v0.18 was §1.2 checked against the Envelope DESIGN.md (IE-33): one font family, the page texture. v0.17 was §1.2 front-end delivery constraints for the redesign (IE-31, ruled in D-111). v0.15 was **Sprint 6 as built (IE-30, code at 16a16a5): sender identity `mail.postman.gov.sg` shared with legacy (D-099, §6), SES event path and contract (§6.1, §6.2), send and ingest metrics (§7.1), send-path config (§9.1), 500k staging runbook (§9.2), Sprint 6 Pulumi checklist (§13).** v0.14 was the spec before code (IE-25). Checked against:
- `decisions.md` D-001..D-052;
- `backlog.md` v1.0;
- `architecture.md` v3 and ADR 0001 (BullMQ Pro);
- D-045: Postwoman starts with an empty database on its own hostname. No legacy data, links, API keys
  or hostnames carry over, so the legacy-migration infrastructure from earlier versions (VPC peering
  to legacy, cross-account copies, SES sending authorization, legacy archive, DNS takeover) is removed.

SA-4 and IE-4 are complete. No disagreements remain.

This is a **tool-neutral spec**: resources, settings, IAM and network rules. The human implements
it in Pulumi (D-018), and `infra/` belongs to the human.

Fixed inputs (`CLAUDE.md`, `decisions.md`):
- **Email only, via Amazon SES** (D-015).
- **BullMQ Pro** on a Redis-compatible store (D-016).
- pnpm workspaces (D-017).
- docker-compose for local development (D-018).
- Region `ap-southeast-1` only.
- Environments `dev`, `staging`, `prod`.
- Mailing lists with per-list unsubscribe (D-013).

**Section numbers changed in v0.3.** Older references in other docs map as follows:

| Old § | New § | Topic |
|---|---|---|
| §6 | §7 | Observability and alarms |
| §7 | §8 | Backup and DR |
| §8 | §9 | Scaling and quota |
| §9 | §10 | Cost |
| §10 | §11 | Residency and hostnames (item 9 = hostnames) |
| §11 | §13 | Pulumi notes |
| §12 | §14 | Open questions |

SES setup is the new §6.

Legacy facts come from `docs/rewrite/notes/infra-expert-legacy-survey.md` (IE-1), which cites
`legacy/...` for each claim. Key legacy files are cited again here. Reference-project notes cite
`reference/usesend/...`, which is study only (D-021); no code is copied.

## Contents

1. [Component to AWS service map](#1-component-to-aws-service-map)
   - [1.3 P0 wave 1: unsubscribe, run control, reports](#13-p0-wave-1-unsubscribe-run-control-reports-ie-47-d-146-d-147)
   - [1.4 P0 wave 2: lists, schedule, progress, API keys, transactional](#14-p0-wave-2-lists-schedule-progress-api-keys-transactional-ie-53-d-153)
   - [1.5 P0 wave 3: uploads, protected email, system emails, landing, docs](#15-p0-wave-3-uploads-protected-email-system-emails-landing-docs-ie-58-d-159)
   - [1.6 Singpass-verified email: keys, audit, Singpass connectivity](#16-singpass-verified-email-keys-audit-singpass-connectivity-ie-63-d-177-d-178-d-179)
2. [Accounts and environments](#2-accounts-and-environments)
3. [Network layout](#3-network-layout)
4. [IAM and least privilege](#4-iam-and-least-privilege)
5. [Secrets and keys](#5-secrets-and-keys)
6. [SES setup](#6-ses-setup)
7. [Observability](#7-observability)
8. [Backup and disaster recovery](#8-backup-and-disaster-recovery)
9. [Scaling for large campaigns](#9-scaling-for-large-campaigns)
10. [Monthly cost estimate](#10-monthly-cost-estimate)
11. [Data residency, audit and government hosting assumptions](#11-data-residency-audit-and-government-hosting-assumptions)
12. [Local development](#12-local-development)
13. [Notes for the Pulumi implementation](#13-notes-for-the-pulumi-implementation)
14. [Open questions](#14-open-questions)
15. [Review log](#15-review-log)

---

## 1. Component to AWS service map

Component names follow `architecture.md` §4 (v3): deployables `api` and `worker` (ADR 0002), plus
the static `web` SPA.

| Component | Legacy (IE-1) | AWS service and settings | Why |
|---|---|---|---|
| `web` (officer + citizen SPA) | Amplify Hosting (`legacy/amplify.yml`) | **Served by the `api` container** (D-027) (Express static, built into the image), behind the ALB + regional WAF. Security headers (HSTS, CSP, X-Frame-Options, nosniff) set by Express (helmet), replacing `legacy/customHttp.yml`. CSP: `font-src 'self'` (fonts are self-hosted, D-073 / FE-25), `img-src 'self' data:` plus the five message image hosts (D-127, from `IMAGE_HOSTS` in `packages/contracts/src/index.ts`), `connect-src 'self' <uploads origin>` (§1.1). **As built (S-014):** `apps/api/src/spa.ts` mounts `apps/web/dist` after helmet and every router: hashed `/assets/*` get `public, max-age=31536000, immutable`, `index.html` and other files `no-cache`; `/api`, `/v1`, `/assets`, `/email` and `/health` never fall through to `index.html`; production refuses to start without the build (`apps/api/src/main.ts`). Email images (the crest) are served from `/email/*` on `APP_ORIGIN` with `Cross-Origin-Resource-Policy: cross-origin`, because mail clients load them. The email preview is its own document, `GET /api/campaigns/:id/preview.html` in a sandboxed iframe, with its own CSP (`apps/api/src/campaigns.ts:73-74`): scripts, fetches and forms are all off; `img-src <APP_ORIGIN>` plus the five `IMAGE_HOSTS` over https, no `data:` (IE-41, built in FE-89, D-136). The renderer also removes any other image (ADR 0005), so the CSP is the second line. There is no CloudFront or ALB response-header policy to keep in sync (D-027). **Follow-up:** tighten `style-src` from helmet's default (`'self' https: 'unsafe-inline'`). The editor stores inline `style` attributes (alignment, colour), so the candidate is `style-src-elem 'self'` plus `style-src-attr 'unsafe-inline'`; check it against TipTap and the preview iframe before switching | Citizen URLs (unsubscribe tokens, protected-email unlock) are personal-data-adjacent and live in inboxes for years. With CloudFront, TLS terminates at global edges and standard logs record the query string. With the ALB, everything stays in `ap-southeast-1`, and there is no OAC, no `us-east-1` certificate and no edge caveat. The edge buys little: officers and most citizens are in Singapore |
| `api` (Express 5, D-037: officer routes, public API `/v1`, citizen routes; transactional email sent synchronously) | Elastic Beanstalk Docker + a second "callback" EB environment (`legacy/.github/workflows/deploy-eb.yml:71-216`) | ECS on Fargate, behind a public ALB with a regional AWS WAF | No public provider callbacks exist any more, so one service is enough |
| `worker` (BullMQ Pro `send` and `jobs` workers, SQS consumer for SES events) | ECS Fargate sender/logger (`legacy/README.md:247-260`), bee-queue in the API (`legacy/backend/src/core/loaders/upload-queue.loader.ts`), SST crons (`legacy/sst/stacks/MyStack.ts`) | ECS on Fargate. **One image, two ECS services** (agreed, architecture v3) selected by command: `worker-send` (the `send` queue) and `worker-jobs` (the `jobs` queue + SQS ingest) | Separate scaling: `send` scales on backlog, while `jobs` has memory-heavy imports and exports. A 1M-row import cannot starve sending. IAM is also tighter (§4.3). ADR 0002 is unchanged: still one deployable |
| Queue + TTL store (BullMQ Pro; sessions, OTPs, rate limits) | Postgres `job_queue` (`legacy/docs/sending.md`), five Redis stores (`legacy/backend/src/core/config.ts:421-447,711-735`) | **ElastiCache for Redis OSS 7.1, node-based**, cluster mode **disabled**. Prod: 1 primary + 1 replica in two AZs, Multi-AZ with automatic failover. TLS in transit, at-rest encryption with the `data` CMK, RBAC user. Parameter group: **`maxmemory-policy noeviction`** | BullMQ requires `noeviction`, because an evicted key is a lost job or lock. Node-based lets us set it. I could not confirm ElastiCache Serverless supports `noeviction`, so Serverless is not used. Cluster mode is off, so no `{hash-tag}` queue prefix is needed (add one if cluster mode is ever enabled). **Engine (shared wording with architecture.md):** "ElastiCache for Redis OSS 7.1 until BullMQ Pro's Valkey support is confirmed (Q-017), then Valkey." I could not verify the vendor's Valkey statement (vendor docs are outside what I can fetch). Valkey is about 20% cheaper per node, and the switch is an engine change with no app change |
| PostgreSQL (source of truth for per-recipient state) | RDS PostgreSQL + read replica (`legacy/backend/src/core/loaders/sequelize.loader.ts:20-27`) | **Aurora PostgreSQL 17 (existing; D-050, D-051)**, engine **17.10 or later** (ships pg_partman 5.4.3; local and tests use `postgres:17.11`, so target 17.11), with the `pg_partman` extension installed by the human once per environment (§9). Prod: writer + 1 Aurora Replica in the other AZ, both `db.r7g.large`; the app uses the **cluster (writer) endpoint** and the **reader endpoint**. Two DB users: **`migrator_user`** (owns the schema, runs migrations) and **`server_user`** (`api` and both workers). **Password auth** with the credentials in the DB URLs, held in Secrets Manager; **TLS required** (`rds.force_ssl = 1`; the app verifies the full chain and hostname with the bundled ap-southeast-1 RDS CA from `DB_SSL_ROOT_CERT`, D-053). No IAM DB auth for now (D-051). **No RDS Proxy** (agreed, §3) | §9 covers sizing and the partitioning/vacuum plan. Aurora's shared storage gives readers sub-second lag and failover in under a minute |
| SES event path | SNS → HTTPS callback with the secret in the URL (`legacy/README.md:171-197`) | SES configuration sets → SNS topic `ses-events` → SQS `provider-events` (+ DLQ, maxReceiveCount 10). Raw message delivery on. The queue policy allows `sqs:SendMessage` only from that topic ARN. SSE-KMS (`data` key; the SNS service principal is granted `kms:GenerateDataKey`/`Decrypt`). Visibility timeout 60 s, retention 4 days. Full settings in §6.2 | No public endpoint (D-006). Authenticity comes from the queue policy, so the app does not need to check SNS signatures |
| Email sending | SES SMTP via nodemailer (`legacy/shared/src/clients/mail-client.class/index.ts:40-48`) | SES API v2 `SendEmail` in `ap-southeast-1` with the task role, through the **`email` VPC interface endpoint** (the SES *API* endpoint, port 443; AWS documents it alongside the SMTP endpoint at `docs.aws.amazon.com/ses/latest/dg/send-email-set-up-vpc-endpoints.html`) | No SMTP passwords. §6 covers identities, configuration sets and quotas |
| S3 | Upload + common-attachments buckets (`legacy/backend/src/core/config.ts:242-246,745-756`) | `uploads` (CSV; deleted after import, 7-day backstop, §1.1), `attachments` (kept while links in sent emails must resolve), `exports` (lifecycle delete after 7 days), `audit` (Object Lock, §11). All: SSE-KMS (`files`, S3 Bucket Key on), Block Public Access, TLS-only bucket policy; versioning on all **except `uploads`** (§1.1). **Bucket CORS** on `uploads` and `attachments` only (browsers PUT to presigned URLs): allowed origin = the app hostname (no `*`), methods `PUT`, headers `content-type`, max age 3000 s; neither exposes headers (single PUTs; §1.1, §1.5 item 3). `attachments` holds `images/` (served by CloudFront, §1.5 item 1) and `files/` (S-036 downloads). App S3 clients that presign set `requestChecksumCalculation: 'WHEN_REQUIRED'`; the SDK default signs a checksum of the empty body into presigned PUT URLs and S3 rejects the upload (found with the local stand-in, D-041) | |
| Attachment malware scan (D-006) | None | GuardDuty Malware Protection for S3 on `attachments` only (both `images/` and `files/`, §1.5 item 4). EventBridge scan-result event → SQS `scan-results` → `worker-jobs` updates `scan_status`. Bucket policy **denies `GetObject` unless the tag `GuardDutyMalwareScanStatus=NO_THREATS_FOUND`**, except for the GuardDuty malware-protection role. That role (trusted by `malware-protection-plan.guardduty.amazonaws.com`) needs S3 read/tag permissions and `kms:Decrypt`/`GenerateDataKey` on `files` via S3 (`docs.aws.amazon.com/guardduty/latest/ug/malware-protection-s3-iam-policy-prerequisite.html`). The bucket policy also **denies tagging `GuardDutyMalwareScanStatus` by any other principal**, so nobody can forge a clean tag. Copies, including the legacy migration copy, must not carry source tags | CSVs are not scanned: they are parsed as text and never served. SES virus-scans every outbound message, which covers transactional attachments |
| "Separate download host" (architecture §8.2) | Inline from the API (`legacy/backend/src/core/routes/common-attachment.routes.ts`) | The API keeps a download route (path and filename handling *proposed* in §1.5 item 2, not under `/v1`), checks `scan_status`, then returns a 302 to a **5-minute presigned S3 GET** with `response-content-disposition=attachment` and `response-content-type=application/octet-stream` | The S3 regional endpoint already is a different origin from the app, so there is no extra hostname, certificate or CloudFront, and it stays in-region |
| Secrets | One shared Secrets Manager JSON dumped to `.env` (`legacy/backend/docker-entrypoint.sh:4`) | Secrets Manager, one secret per purpose, injected by ECS (§5) | |
| Scheduled jobs | SST Lambdas + Cronitor (`legacy/sst/stacks/MyStack.ts`) | BullMQ job schedulers in the `jobs` queue (architecture §4.1). Each job emits a success metric; the alarm treats missing data as breaching | No extra runtime. Jobs no longer call the public API with an API key (`legacy/sst/packages/core/src/util/email.ts:18-20`) |
| Images | One ECR repo shared by all environments (`legacy/.github/workflows/deploy-worker.yml:137`) | ECR per environment account, immutable tags, scan on push | |
| DNS, certificates, edge | Cloudflare (`legacy/docs/downtime-procedure/index.md:20`) | Route 53 (delegated subdomain), ACM in `ap-southeast-1`. AWS WAF regional on the ALB: AWS managed common (with `SizeRestrictions_BODY` and, on two paths, `CrossSiteScripting_BODY` overridden to Count, §1.4 item 1), known-bad-inputs and IP-reputation rule groups, plus rate-based rules on login/OTP and protected-email unlock (unsubscribe has none: the app limits it, §1.3 item 3). OTP rule: per source IP, 300-s window, limit 300, scope-down `POST` with path prefix `/api/auth/` (OTP send `/api/auth/otp`, verify `/api/auth/login`; logout shares the prefix at low volume), action Block with a custom 429 and a JSON body (no CAPTCHA or Challenge, which break SPA `fetch`). 300 is the most the app allows one IP in 5 min (100 sends + 200 verifies per 15 min, D-054), so the app's own 429 always comes first. Two looser rules back it up, sized for officers who share a government egress IP (IE-40, **assumption Q-I18**): (a) **per officer session**: custom keys IP + cookie `__Host-pw_sess` (`apps/api/src/auth.ts:28`), scope-down path prefix `/api/` and not `/api/auth/`, 300-s window, limit **3,000** (10 requests/s for five minutes; a busy v4 officer makes about 300-400: autosave at most 1/s while typing, `apps/web/src/campaigns/useDraftSave.ts:11`, status polling every 5 s, preview and find per click), so it only catches a runaway tab or script; requests without the cookie aren't counted by this rule (WAF counts a request only when every key is present), which is why (b) exists; (b) **per source IP, site-wide**: 300-s window, limit **50,000** (about 167 requests/s from one IP; allows about 100 busy officers behind one agency proxy at about 400 each plus citizens behind mobile carrier NAT on the unsubscribe and unlock routes). (b) is only a flood backstop; app limits and (a) do the fine work. Same 429 JSON body. All rules run in Count mode in staging and for the first two weeks in prod, with WAF logs (`aws-waf-logs-*` CloudWatch log group, `ap-southeast-1`) queried for the top source IPs and sessions per 5 min before switching to Block; if the busiest real IP exceeds half of (b)'s limit, raise (b) rather than lower anything else. Shield Standard | §11 item 9 covers the legacy hostnames |
| Uptime | Pingdom | CloudWatch Synthetics | §7 |

### 1.1 Browser CSV upload path (S-040, IE-20)

Flow (architecture §6.1 step 1): the officer picks a file; the web app checks the size, asks the `api` for a
presigned PUT (`POST /api/campaigns/:id/upload`), PUTs the file straight to the `uploads` bucket, then tells the `api`
the upload finished (`POST /api/campaigns/:id/imports`), which creates the `imports` row as `processing` and
enqueues `jobs:import`. The row is created at completion, not at presign, so an abandoned upload leaves no stuck import. The bytes never pass through the `api` or the ALB. Legacy does the same with a presigned
S3 URL (`legacy/backend/src/core/services/upload.service.ts`).

**Size cap: presigned PUT with a signed `Content-Length`.** The cap is 200 MiB (`209715200` bytes, one constant in
`packages/contracts`, architecture §6.1).
1. The web app checks `file.size` first (J3 copy), then sends `{ filename, size }` to the presign route.
2. The `api` rejects `size` over `209715200` with the J3 size error and `size` 0 with the J3 "no rows" error (an empty
   file has no rows; D-082), then signs
   `PutObjectCommand({ Bucket, Key, ContentLength: size, ContentType: 'text/csv' })`, expiry **300 s** (legacy 180 s).
   The presigner puts `content-length` in `X-Amz-SignedHeaders`, so S3 rejects a body of any other length with
   403 `SignatureDoesNotMatch`. Checked on local SeaweedFS 4.48 on 2026-10-20: `X-Amz-SignedHeaders=content-length;host`;
   a 10-byte body got 200, 20 and 5 bytes got 403. AWS documents the same SigV4 rule (every signed header must match).
3. `jobs:import` also checks `ContentLength <= cap` from its `GetObject` response and fails the import if not, or if
   the object is missing (defence in depth). The `api` does not `HeadObject` at completion: that needs `s3:GetObject`
   on `uploads`, which would let the `api` role read every CSV. The browser already knows its PUT succeeded.

`Content-Type` is **not** signed (the same check accepted `application/vnd.ms-excel` with 200), so nothing may
trust it. The web app sends `Content-Type: text/csv` itself rather than `file.type`, because Windows with Excel
reports `.csv` files as `application/vnd.ms-excel`.

Presigned **POST** with a `content-length-range` policy was weighed and rejected: it enforces a range, not the
exact declared size; it needs `multipart/form-data` and a second code path; and it departs from the S-040 AC and
`pnpm smoke:s3`, which already prove presigned PUT. Multipart upload was rejected too: a single PUT takes up to
5 GB, and resumable uploads aren't a requirement. The presigning S3 client keeps
`requestChecksumCalculation: 'WHEN_REQUIRED'` (S-040; otherwise the URL carries an empty-body CRC32 and the
upload fails).

**Host the URL is signed for.** SigV4 binds the `host`, so the URL must be signed for the host the **browser** reaches.
Signing is offline (no network call), so the `api` can sign for a host it can't reach itself.

| | Real S3 calls (`worker-jobs` `GetObject`, `DeleteObject`) | Presigned URLs (browser) |
|---|---|---|
| AWS | SDK default: virtual-hosted regional endpoint (`S3_ENDPOINT` unset) | The same client: `https://<S3_BUCKET_UPLOADS>.s3.ap-southeast-1.amazonaws.com/<key>`. Bucket names contain no dots, so the `*.s3` wildcard certificate matches |
| Local compose | `S3_ENDPOINT=http://s3:8333`, path-style (api and worker) | A second client built from **`S3_PRESIGN_ENDPOINT=http://localhost:8333`** (path-style): `http://localhost:8333/uploads/<key>`. Port 8333 is already published on `127.0.0.1` |

`S3_PRESIGN_ENDPOINT` is local-only: when it's unset, the presigner is the normal client (AWS, and an `api` run
on the host where `S3_ENDPOINT=http://localhost:8333` already works for both). Production refuses to
start with it set. Proxying S3 through Vite (`/s3` on :5173) was rejected: it makes uploads same-origin locally,
so CORS and CSP would go untested until AWS.

**CSP `connect-src`.** helmet sets no `connect-src`, so `fetch`/XHR fall back to `default-src 'self'` and the PUT
would be blocked. Add `connectSrc: ["'self'", uploadsOrigin]` in `apps/api/src/app.ts`. Derive `uploadsOrigin`
at startup from the presigning client (presign a throwaway key, take `new URL(url).origin`), so the CSP can never
drift from the signed host:
- AWS: `https://<S3_BUCKET_UPLOADS>.s3.ap-southeast-1.amazonaws.com`;
- local: `http://localhost:8333`.
Vite's dev server on :5173 sends no CSP, so locally the directive only applies when the `api` serves the built
SPA (S-014, `http://localhost:3000`). The header test (S-014) asserts the `connect-src` value on `/`.

**CORS on `uploads`.**

| | AWS (bucket CORS, per environment) | Local (SeaweedFS, server-wide) |
|---|---|---|
| AllowedOrigins | Exactly the app origin of that environment, e.g. `https://<app hostname>` (Q-009); no `*` | `-s3.allowedOrigins=http://localhost:5173,http://localhost:3000` (Vite, and the `api` serving the built SPA after S-014). Today it lists only `:5173` |
| AllowedMethods | `PUT` | (server-wide) |
| AllowedHeaders | `content-type` (`Content-Length` is set by the browser and never preflighted) | (server-wide) |
| ExposeHeaders | none: a single PUT needs no `ETag` in the browser; `imports.etag` is taken by the worker from its `GetObject` response | — |
| MaxAgeSeconds | 3000 | — |

**Object key.** `campaigns/<campaign_id>/<uuid>.csv` (lists later: `lists/<list_id>/<uuid>.csv`), random uuid from the
presign route. The `api` builds it from ids only, never from the officer's filename (kept in `imports.filename`).
Completion accepts only a key under that campaign's prefix, and `imports.s3_key` is unique, so one upload can't start
two imports (the first would delete the file under the second). CloudTrail S3
data events on `uploads` keep object keys for 400 days (§7), so a key must hold no personal data. 

**Deletion (D-022 30-day rule).** The CSV is needed only until the import ends: the review, problem-row
downloads and sending all read `import_rows`, whose retention is architecture §5.2.
- `jobs:import` deletes the object **after** the `ready`/`failed` status commits. A redelivered job that finds the
  import no longer `processing` completes without reading S3, so deleting first can't strand a retry.
- `uploads` is **not versioned**. On a versioned bucket `DeleteObject` only adds a delete marker and the CSV stays
  as a noncurrent version, which would defeat the rule. Keys are unique per import, so versioning protects nothing.
- Lifecycle backstop for abandoned or stuck uploads: expire objects **7 days** after creation, and
  `AbortIncompleteMultipartUpload` after 1 day. Lifecycle runs asynchronously at day granularity, so a 30-day
  rule could delete after day 30; 7 days stays well inside it.

**Encryption and IAM.** Bucket default encryption SSE-KMS with the `files` key and S3 Bucket Key enabled, so the
browser sends no `x-amz-server-side-encryption*` headers (they would also have to be signed and allowed by CORS).
- A presigned request runs with the signer's permissions: the `api` task role needs `s3:PutObject` on
  `uploads/campaigns/*` **and `kms:GenerateDataKey` on `files`**, or every upload fails with 403. `worker-jobs` needs
  `kms:Decrypt` on `files`, and `s3:ListBucket` on the bucket (condition `s3:prefix` like `campaigns/*`): without it S3
  answers `GetObject` on a missing key with 403 `AccessDenied`, not 404 `NoSuchKey`
  (`docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html`), and the worker would retry instead of failing the
  import as `missing_file`. SeaweedFS's admin identity always gets `NoSuchKey`, so only staging shows this. Both are conditioned on `kms:ViaService = s3.ap-southeast-1.amazonaws.com` and
  `kms:EncryptionContext:aws:s3:arn = arn:aws:s3:::<uploads bucket>` (with a Bucket Key the encryption context is
  the **bucket** ARN, not the object ARN; `docs.aws.amazon.com/AmazonS3/latest/userguide/bucket-key.html`).
- The `uploads` bucket policy must **not** carry `aws:SourceVpce` or `aws:SourceIp` conditions on `PutObject`: the PUT
  comes from officers' browsers on the internet. It also must not deny PUTs without an SSE header; default
  encryption covers them. The TLS-only (`aws:SecureTransport`) deny stays.
- The presigned URL also dies when the task-role session that signed it expires. The SDK refreshes ECS
  credentials well before expiry, so a 300 s URL is safe; S3 checks expiry when the PUT starts, so a slow
  200 MiB upload that started in time completes.

**Config keys** (D-082: every S3 setting comes from the config schema in `packages/core/src/config.ts`; no code
or compose relies on the SDK's `AWS_ENDPOINT_URL_S3`):

| Key | Services | AWS | Local compose |
|---|---|---|---|
| `S3_BUCKET_UPLOADS` | api, worker | the env's bucket name | `uploads` (default) |
| `S3_ENDPOINT` | api, worker | unset (production refuses it) | `http://s3:8333` |
| `S3_PRESIGN_ENDPOINT` | api | unset (production refuses it) | `http://localhost:8333` |

Path-style is on whenever `S3_ENDPOINT` is set (local only), so there is no
path-style key; `S3_FORCE_PATH_STYLE` goes. The presigner uses `S3_PRESIGN_ENDPOINT ?? S3_ENDPOINT`; the `worker-jobs`
reader uses `S3_ENDPOINT`. Both use `requestChecksumCalculation: 'WHEN_REQUIRED'`, `AWS_REGION` and, locally, the
dummy credentials `local` / `localsecret` (`docker/seaweedfs/s3.json`); in AWS the task role. The other buckets get
`S3_BUCKET_*` keys when code first uses them.

**Tests (FE-28 / IE-22):** int test that a presigned PUT with a body one byte longer or shorter than the signed
size gets 403 and the exact size gets 200; Playwright upload from `http://localhost:5173` to local SeaweedFS
(CORS preflight passes; the origin must match exactly, so run it in the stack suite on `http://localhost:5173`, not a `127.0.0.1` origin); header test asserts `connect-src` on `/`; `pnpm smoke:s3` keeps passing.

### 1.2 Front-end delivery constraints for the redesign (IE-31, D-108, D-111)

Ruled in D-111 (after SA-38). What any redesign direction (UX-40..UX-43) and the foundation (FE-62) must fit. Nothing here adds AWS resources:
the `api` still serves the SPA from its image behind the ALB (§1 `web` row, D-027), so the levers are the CSP,
cache headers and bytes.

**Baseline before the redesign (measured on `apps/web/dist` before FE-73; the as-built numbers are in (7) below).**

| Item | Today | Source |
|---|---|---|
| CSP for fonts and images | `font-src 'self'`; `img-src 'self' data:` (helmet default); `style-src 'self' https: 'unsafe-inline'` (helmet default) | `apps/api/src/app.ts:66-70` |
| Caching | hashed `/assets/*`: `public, max-age=31536000, immutable`; everything else, including `/email/*`: `no-cache` | `apps/api/src/spa.ts:9-10` |
| Fonts | `@fontsource-variable/inter` (wght) and `@fontsource-variable/fraunces/opsz.css` from npm, imported in `globals.css`, so Vite hashes them into `/assets/` | `apps/web/src/styles/globals.css:5-7` |
| Fonts loaded on `/` | 112.9 kB = `inter-latin` 47.1 kB + `fraunces-latin` 65.7 kB (raw woff2, KiB) | bundle test `apps/web/e2e/editor.spec.ts:276-285` |
| Font subsets that load on demand | Fontsource splits each family by `unicode-range`; a subset downloads only when a glyph on the page needs it. `inter-latin-ext` 83.1 kB, `fraunces-latin-ext` 57.9 kB, `*-vietnamese` 10.0 / 19.2 kB, Inter cyrillic and greek 11-25 kB each | `apps/web/dist/assets/*.woff2` |
| Budgets (D-075) | home JS < 150 kB gzip (about 5 kB headroom now, because `CampaignLayout` is preloaded on `/`; D-111 (7) lets FE-62 lazy-load it); home CSS < 15 kB gzip; home fonts < 150 kB raw | `editor.spec.ts:282-285`; `apps/web/src/routes.tsx:5` |
| Icons | `lucide-react` (tree-shaken, each icon is JS in the bundle); inline SVG in TSX for the OGP logo (about 4 kB, D-077) and a few marks | `apps/web/package.json`, `apps/web/src/OgpLogo.tsx` |
| Legacy, for contrast | Google Fonts (`fonts.googleapis.com` CSS, `fonts.gstatic.com` files) for Noto Sans JP, Roboto Mono, Lato, with the CSP opened to both hosts | `legacy/frontend/src/styles/base/_typography.scss:2-4`, `legacy/customHttp.yml` |

**1. Font hosting: self-hosted from our origin (D-111 (1); keeps FE-25).**

| | Self-hosted (`@fontsource*` from npm, as today) | Font CDN (Google Fonts) |
|---|---|---|
| CSP | no change: `font-src 'self'` | `style-src` + `https://fonts.googleapis.com`, `font-src` + `https://fonts.gstatic.com` (what legacy needed) |
| Officer privacy | no third-party request | every page load sends the officer's IP and the page's referrer origin to Google |
| Government networks | same origin as the app, so if the app loads the fonts load | the officer's browser must reach two Google hosts. **Assumption, needs confirming with the human:** whether government-managed devices and networks (GSIB, internet-surfing separation, proxies) allow or slow these hosts. If blocked, text falls back to the system font after the `font-display: swap` timeout, so the design silently changes |
| Caching | our immutable `/assets/*`, one origin, already warm after the first visit | browsers partition caches per site, so there is no shared-cache benefit any more |
| Supply chain | font files pinned in `pnpm-lock.yaml` and reviewed like code | the CDN can change the files under us |
| Residency | served from `ap-southeast-1` | outside our account |

Rules: fonts come from npm (`@fontsource-variable/*`, or `@fontsource/*` for static cuts) imported in
`apps/web/src/styles/globals.css`, never as files in `apps/web/public/` (those are not hashed, so they get `no-cache`,
not `immutable`). Keep the OFL licence files in `public/assets/` as today. No `@import url(https://...)` anywhere;
`font-src` stays `'self'`. Keep `font-display: swap` (Fontsource's default) and a metric-close system fallback in
the `--font-*` stack. If a direction wants a font Fontsource does not package, the engineer self-hosts the woff2
under `src/` so Vite hashes it; ask before adding a new font source.

**2. Font budget (150 kB, D-075, D-111 (2)): what fits.**

The budget is measured on `/login` and on `/campaigns/:id` with the send dialog open, using a fixture with
Latin-only data (D-111 (2)). Extra subsets that load only because recipient data holds extended-Latin or other
letters are outside it. Headroom on the home page today is 150 − 112.9 = **37 kB**. That is enough for no extra variable family. Practical shapes:

| Shape | Latin bytes on `/` (approx.) | Fits? |
|---|---|---|
| Today: Inter variable + Fraunces variable (opsz) | 113 kB | yes |
| One variable text family + one variable display family, both ≤ about 70 kB latin | up to 140 kB | yes, tight |
| Inter variable only (system or Inter for display) | 47 kB | yes, frees about 100 kB |
| Swap Fraunces opsz (65.7 kB) for Fraunces wght-only (`@fontsource-variable/fraunces`, 35.8 kB; loses the display optical size) or a display family with 2 static weights (about 20-30 kB each) | 83-110 kB | yes |
| Three families, or adding a mono family on top of today | > 150 kB | no |
| Any italic file (a separate file: Fraunces opsz italic is 79.6 kB, wght italic 44.6 kB) | + 45-80 kB | only if a family is dropped |

**Envelope (D-114, IE-33): Bricolage Grotesque, one family** (`@fontsource-variable/bricolage-grotesque` 5.3.0,
measured from the package's woff2, KiB):

| Import | Axes | latin | + latin-ext + vietnamese (on demand) | Fits? |
|---|---|---|---|---|
| package root or `wght.css` | wght 200-800; optical size fixed at the text cut (opsz 14) | 40.4 | 67.0 | yes |
| `opsz.css` (recommended) | opsz 12-96 + wght 200-800 | 75.1 | 117.8 | yes |
| `standard.css` | opsz + wght + wdth | 128.5 | | no headroom; don't |

- `opsz.css` **replaces** the wght file, it is not added to it: both declare `Bricolage Grotesque Variable` with the
  same `unicode-range`. Import exactly one of them in `globals.css`.
- Recommend `opsz.css`. The approved screens load `opsz,wght@12..96` (`ux/redesign/round-3/envelope/campaign.html:9`), and
  with the wght file the display sizes render in the text cut, about 10% wider ("Send to 4,812 recipients" at
  wght 400: 11,066 units in the wght file, 9,922 at opsz 96). That widens the count and title on 320 px screens. Both
  fit the budget even with every subset loaded; the choice is the designer's.
- Both files have tabular figures (`tnum`), so counts that update while the status page polls don't change width.
- The OFL licence goes in `public/assets/` like the Inter and Fraunces ones.

- **Variable vs static.** A variable latin file costs about two to three static weights. Use variable when a family
  needs three or more weights (or an optical-size axis); use static files when it needs one or two.
- **At most two families** (text + display). Monospace, if a direction wants it for counts or IDs, uses the system
  stack (`ui-monospace, SFMono-Regular, Menlo, monospace`), which costs nothing.
- **No italics** unless the direction needs them as a feature; the browser's synthetic oblique is acceptable for the
  rare `<em>` in officer-written content.
- **Subsets (D-111 (2)).** With one family (Envelope) this rule has nothing to apply to: the family is the body
  family, so it keeps its latin-ext and vietnamese subsets, and an extended-Latin campaign name renders in it. The
  rest of this bullet applies only if a separate display family returns (D-114 allows Inter + Fraunces back). The display family ships only its basic Latin subset. Fontsource has no
  per-subset CSS (`@fontsource-variable/fraunces` ships only `opsz.css`, `index.css` etc., all subsets), so
  `globals.css` replaces the package CSS import with one `@font-face` whose `src` is the package's latin woff2
  (e.g. `@fontsource-variable/fraunces/files/fraunces-latin-opsz-normal.woff2`, which Vite hashes into `/assets/`) and
  whose `unicode-range` is copied from the package's latin block. The body family keeps its extended subsets so recipient names render. A
  campaign name (the h1, officer-entered) with extended-Latin letters then renders those letters in the fallback face;
  accepted (SA-38), and UX-42 should know.

**3. Images, icons and illustrations.**

The tighter limit here is the JS budget (about 5 kB headroom, D-111 (7); 3.8 kB after Build v4, see (8)), not the font budget: anything imported into TSX as a component becomes
bundle bytes.

| Asset | Format | Where it lives and how it is served | Budget it counts against |
|---|---|---|---|
| UI icons | `lucide-react`, named imports only; no icon fonts, no whole-set imports | bundle | home JS (each icon roughly 0.3-1 kB gzip). Keep new icons per screen to a handful |
| Logos and marks (crest, OGP) | inline SVG in TSX with `currentColor` when it must take theme colour (as `OgpLogo.tsx`); otherwise an SVG file | bundle, or `/assets/*` | home JS if inline |
| Illustrations (empty states, sign-in) | optimised SVG (run through SVGO; no embedded raster, no fonts inside the SVG), imported as a URL (`import url from './x.svg'`) and placed with `<img>` | hashed `/assets/*`, immutable | none of the three budgets, but keep each under about 30 kB and lazy-load anything below the fold (`loading="lazy"`) |
| Photos or raster art (if a direction insists) | AVIF or WebP, with explicit `width`/`height`, sized for 2x at the rendered size | hashed `/assets/*` | none, but keep under about 100 kB each; not on `/` |
| Small assets under 4 kB | Vite inlines them as `data:` URLs (default `assetsInlineLimit`) | inside the JS or CSS | home JS or CSS; `img-src data:` already allows them |
| Generated direction images (D-109) | PNG | `docs/rewrite/ux/redesign/` only | never shipped in the app or emails without a ruling |

- Everything visual in the app UI is same-origin. No remote image hosts for the UI, no hot-linking to gov.sg or CDN
  copies of the crest. The one exception is officer-inserted images in the message (D-127, see (7)): `img-src` adds
  exactly the five allowed image hosts, nothing wider.
- Never put new files in `apps/web/public/` for the app UI: they are unhashed and get `no-cache`. `public/` is for the
  licence texts and `/email/*` only.
- Decorative images get `alt=""`; any image carrying meaning gets real alt text (WCAG 2.2 AA, D-108). No text inside
  images.

**4. Motion and runtime performance.**

- CSS only: `transition`, `@keyframes`, `@starting-style` and Radix's `data-state` attributes for dialog enter/exit.
  No animation library (the full `framer-motion` bundle alone is larger than the JS headroom).
- Animate `transform` and `opacity` only. Colour transitions on controls (a button's background or border on hover) are
  fine; the rule is about big repaints. Avoid animating `height`, `box-shadow` or `filter`, and avoid large
  `backdrop-filter` (blur) surfaces. Static shadows, however soft, cost one paint and are fine. **Assumption, needs confirming:** many officers use managed, low-powered Windows
  laptops, sometimes through virtual desktops, where blur and large repaints stutter.
- Durations as tokens (UX-42), short (about 150-250 ms for UI state). `prefers-reduced-motion: reduce` turns
  transitions to none or to an opacity fade at the token level, so components need no per-component checks.
- Nothing animates the send count or progress numbers in a way that delays the true value appearing (the send
  dialog's count must be readable at once, D-108 signature moment); the status page's polling (D-102) must not trigger
  layout shift: reserve space for counts.
- Enter and exit animations must not delay or steal the focus moves the tests pin (Go back on open, the alert or
  note on failure, `#run-h` after Send; SA-37 C2, C7, C9, A3, C14). A transform-only enter keeps them working.
- **Page texture (Envelope, IE-33).** Two `position: fixed` full-screen pseudo-elements on `body` with SVG
  `feTurbulence` as `data:` URIs (`ux/redesign/round-3/envelope/app.css:17-25`). CSP: no change, `img-src 'self' data:` is
  helmet's default (`apps/api/src/app.ts:70` overrides only `font-src` and `connect-src`); the `w3.org` inside the
  SVG is a namespace, not a request. Each tile is rasterised once; fixed layers composite on scroll and are not
  repainted. Never animate them, never use `background-attachment: fixed` instead, and hide them under
  `forced-colors: active` (`app.css:99`). Same assumption as above: pixel-level noise (the speck layer) is the worst
  case for virtual-desktop video encoding. If officers on virtual desktops report lag, the fix is one `display: none`
  rule on both layers; don't build a switch before then.
- Keep the pages working without web fonts: test the campaign page and send dialog with fonts blocked (the system
  fallback must not clip the send dialog title or buttons).

**5. Citizen email assets differ (`packages/templating/src/theme/index.ts`).**

The redesign may restyle the email theme only through the PM; whatever it does, the email must not depend on the web
app's fonts, tokens or assets:

- **No web fonts.** No `@font-face` or `@import` in the email: Gmail strips them, Outlook desktop ignores them and uses
  the `mso` Arial block (`theme/index.ts:131`). The theme names `Inter` and `Fraunces` first in its stacks, which only
  render where the reader happens to have them installed; the fallbacks (system UI sans, Georgia) are what most
  citizens see, so the design must be judged with them.
- **No CSS variables, no Tailwind classes.** Colours are literal hex, mostly inline `style` and `bgcolor`, layout in
  tables (as today). The `<style>` block is a progressive enhancement only.
- **Images:** only from `APP_ORIGIN/email/*` (the `api` serves them with `Cross-Origin-Resource-Policy: cross-origin`,
  `spa.ts:22-24`), PNG (not SVG, not WebP: Outlook and some webmail don't render them), explicit `width`/`height`
  attributes, `alt=""` when decorative. Many clients block images until the reader allows them, so no text or meaning
  lives only in an image. The masthead line stays text (D-085).
- **Caching (D-111 (3), built in FE-62):** `/email/*` is served `public, max-age=86400` (today `no-cache`,
  `spa.ts:10`), with a unit test in `spa.test.ts` so it neither regresses to `no-cache` nor becomes `immutable` (the
  name is not a content hash). These URLs sit in inboxes for years, so files in `public/email/` are only ever added
  under new names (`sg-crest-red-32-v2.png`), never changed or removed; `sg-crest-red-32.png` stays served for good.
- Any redesign asset meant for the email (a new logo, a header image) is a new file under `apps/web/public/email/`
  with a new name, under about 20 kB, and goes through the same rules.

**6. What to check when the build lands (IE-33, IE-34; SA-37 section H, D-111 (5)).**
- Bundle test green on all three D-075 budgets, with fonts measured on `/login` and on `/campaigns/:id` with the
  send dialog open (Latin-only fixture). Envelope: `dist/assets/` holds the three Bricolage woff2 of one axis set
  (all `-opsz-` or all `-wght-`), and no Inter or Fraunces woff2.
- Texture: Chrome performance trace at 4x CPU throttle, scroll `/campaigns/:id`: no Paint events from the
  `body::before`/`::after` layers.
- The round-3 mockup `<head>`s load Google Fonts (`campaign.html:8-9`, `confirm.html:8-9`, `status.html:8-9`). Only
  `app.css` is reference code; the heads are not ported. The HAR check below catches it.
- `Content-Security-Policy` on `/`: `font-src 'self'` and `style-src` unchanged; `img-src 'self' data:` plus exactly the five
  message image hosts (D-127, which amends D-111 (1) for `img-src` only).
- The HAR for `/login` and a campaign page has no request to a host other than our origin and the S3 upload origin,
  and in particular no external stylesheet: `style-src` still allows `https:`, so a remote `<link>` or `@import` would
  load even though its fonts are blocked (SA-38).
- Fonts-blocked stack e2e (abort `*.woff2`): the send dialog title, count and buttons don't clip at 1280 and 320.
- Reduced-motion e2e: the send dialog opens and closes with `reducedMotion: 'reduce'`.
- No new files in `apps/web/public/` outside `email/`; `git diff --diff-filter=MD <range> -- apps/web/public/email/`
  is empty; `/email/*` cache header per D-111 (3) with its unit test.

**7. As built: Envelope foundation (IE-36, IE-37; FE-73 = aaadb3b, b46d5eb, 09765c9; measured 2026-11-01).**

Built in a clean worktree at 09765c9 (`pnpm build`), served with `vite preview`, measured in Chromium with a mocked API
and a Latin-only fixture (D-111 (2)). JS and CSS are gzip of the bytes the browser loaded; fonts are raw woff2.

| Page | JS gzip | CSS gzip | Fonts | Requests | Result |
|---|---|---|---|---|---|
| `/` (bundle test, `apps/web/e2e/editor.spec.ts`) | 145.3 kB of 150 | 9.2 of 15 | n/a | own origin | pass |
| `/login` | 144.5 kB | 9.2 | 75.1 kB of 150 (`bricolage-grotesque-latin-opsz` only) | own origin | pass |
| `/campaigns/:id`, test and send dialogs open | 169.0 kB (no budget; editor not yet on this page) | 9.2 | 75.1 kB | own origin | pass |

- Fonts: `dist/assets` holds exactly the three `bricolage-grotesque-*-opsz-normal` woff2 (latin 76.9, latin-ext 30.7,
  vietnamese 13.0 kB); no Inter or Fraunces; OFL in `public/assets/`. Pinned by the bundle test (H2).
- CSP unchanged and pinned (`apps/api/src/app.test.ts`, H3); the texture is two `data:` SVG layers, hidden in forced
  colours; reduced motion at the token level (`apps/web/src/styles/globals.css`). `/email/*` is
  `public, max-age=86400` with a test (`apps/api/src/spa.ts`, H6). `CampaignLayout` stays preloaded (the headroom held,
  so D-111 (7) wasn't needed).
- **Storybook (D-116, IE-37):** devDependencies only (no Storybook package in `pnpm -r list --prod`, so the `--prod`
  reinstall at `Dockerfile:31` drops it); `**/storybook-static` in `.dockerignore`, `.gitignore` and the eslint
  ignores; telemetry off (`apps/web/.storybook/main.ts`); the image build fails if "storybook" reaches the web dist
  (`Dockerfile:25`), as does the bundle test. The `.storybook/` and `*.stories.tsx` sources ride in the image like the
  rest of `apps/web/src`, but the api serves only `apps/web/dist`. CI impact: install time only (the lockfile grows by
  about 1,600 lines; the Docker build stage fetches them too, the final image doesn't). No CI job builds or runs
  Storybook, so the per-story axe checks gate only when someone runs it locally; the stack e2e axe checks remain the gate.
- H4 on a campaign page: the email preview iframe loads the crest from `APP_ORIGIN/email/`, which is our own origin in
  AWS (the api serves both). The preview's own CSP allows only `APP_ORIGIN` and the five image hosts (IE-41, FE-89); the H4
  fixture has no remote images.
- **Editor on first use (D-121 (1), FE-75 part B at e143ac7).** D-075's premise now reads "the editor loads only when
  the officer starts editing". Measured in a clean worktree:
  - pass: `dist/index.html` modulepreloads only the runtime, `input`, `CampaignLayout` and the CSS; `RichTextEditor`
    is its own chunk (147.4 kB gzip). With `requestIdleCallback` stubbed and no hover, `/campaigns/:id` fetches no
    editor chunk before the first focus; unstubbed, the idle preload fetches it; sent campaigns never preload it.
    Home JS 146.9 kB gzip, CSS 10.3 kB, fonts 75.1 kB.
  - fail, sent to fullstack-engineer: typing fast through the load lost 1-3 characters in 3 of 6 runs
    (`apps/web/src/campaigns/MessageView.tsx:70-75`: the hand-off to the editor runs in a `useEffect` after the focused
    idle body unmounts). Fixed in afad8c9 (`useLayoutEffect` hand-off, synchronous `view.focus()`): 8 of 8 runs at 6x
    CPU throttle, the editor chunk delayed 600 ms, 10 ms per key, kept every key; `apps/web/e2e-stack/compose.spec.ts`
    pins it on a production build. **Printable keys only** (SA-45): Backspace, Enter, paste and the toolbar wake during
    the load are reopened by D-128 (1) and re-checked on that range. **D-128 (1), (2) at 488e3c2: pass**, 3 of 3 runs
    each under the same conditions (idle and hover preloads stubbed, so "no fetch before input" is meaningful): printable
    keys, Backspace ("Help!"), Enter (two paragraphs), paste, Bold pressed during the load then applied, and readiness
    leaves focus on Subject when the officer has moved there. No editor fetch before input; no editor modulepreload.
    Home JS 146.2 kB gzip. At 336ae4f (before) Backspace, Enter and paste were lost. **D-129 at 86a6b8b: pass** (with ab9c7e4):
    an IME composition (CDP) during the load, then typed text, kept once and in order ("你好 ok"), plus all the cases
    above, 3 of 3 each; home JS 146.2 kB. The idle body is now `contentEditable` only to catch composition: paste stays
    plain text (`MessageView.tsx:103-106`). Correction (SA-43): React's `onBeforeInput` at 86a6b8b was not the native
    event, so drops, Delete, cut and undo could still edit the idle DOM. Fixed in fcc689d: a native `beforeinput`
    listener refuses every edit but an IME composing, and `onDrop` is cancelled, so no dropped HTML reaches the app DOM
    before the editor loads. All seven cases re-run at fcc689d, 3 of 3 each; home JS 146.3 kB.
- **Officer images in the message (D-127, amends D-111 (1) for `img-src` only).** Under the real CSP, images from the
  allowed hosts were blocked on the compose sheet (`img-src 'self' data:`), in both the read-only body and the editor;
  the preview iframe (own CSP, `img-src https:`) and sent emails were fine. No test caught it: the web e2e runs on
  `vite preview`, which sends no CSP. Ruled: the app `img-src` becomes `'self' data:` plus exactly
  `https://file.go.gov.sg https://file.for.sg https://file.for.edu.sg https://postman.gov.sg https://api.postman.gov.sg`,
  from one constant shared with the editor's allowed hosts (`IMAGE_HOSTS`, `packages/contracts/src/index.ts:24`; D-132 (2) keeps it a
  code constant), pinned in `apps/api/src/app.test.ts`, with a stack e2e under the real CSP. `font-src` and
  `style-src` are unchanged. The officer's browser contacts those hosts only when a message holds an image from them,
  so the H4 same-origin check runs on a body without images, and a second fixture with one allowed image expects that
  host and no other. **For the human's Pulumi:** nothing; the CSP is set by the api (helmet), not by the ALB. Verified at afad8c9: an
  allowed image loads on the sheet under the real header with no violation.

**8. Final budgets, Build v4 (IE-39 closed at final HEAD de4d079, 2026-11-01; first measured at d440d58, SA-45 asked
for the final-HEAD re-run).** Clean worktree, `pnpm build`, `vite preview`,
Chromium with a mocked API and a Latin-only fixture; each page held 1.5 s after network idle, so the D-121 idle
preload of the editor is included where it fires. Each dialog was confirmed open by its title ("Preview and test",
"Upload a different file", "Recipients", "Send this campaign now?"), and the sent campaign by its status heading `#run-h`.

| Page | JS gzip (raw) | of which editor | CSS gzip | Fonts | Requests | D-075 |
|---|---|---|---|---|---|---|
| `/` (bundle test) | 146.3 kB | none | 10.2 kB | n/a | own origin | pass: JS < 150, CSS < 15 |
| `/login` | 144.8 kB (455 kB) | none | 10.2 kB | 75.1 kB | own origin | pass: fonts < 150 |
| `/campaigns` (list) | 144.8 kB | none | 10.2 kB | 75.1 kB | own origin | no own budget |
| `/campaigns/:id` (draft), and with `#preview`, `#upload`, `#review` or the send dialog open | 324.0 kB (1,036 kB) | 142.5 kB, idle preload | 11.1 kB | 75.1 kB | own origin | pass: fonts < 150 (D-111 (2)) |
| `/campaigns/:id` (sent: status page) | 181.5 kB (577 kB) | none (no preload when read-only) | 11.1 kB | 75.1 kB | own origin | no own budget |

- One font file loads on every page: `bricolage-grotesque-latin-opsz` (75.1 kB); the dialogs' display sizes use the
  same variable file, so opening them adds nothing. The dialogs are in the `CampaignPage` chunk, so opening one adds
  no JS either.
- `CampaignLayout` is no longer its own chunk; its code is in the entry chunk (132.4 kB gzip), and `index.html`
  modulepreloads only the runtime and `input`. Home JS headroom is 3.7 kB: the next sizeable dependency on `/` needs
  a lazy route first (D-111 (7) still applies).
- `/campaigns/:id` without the editor is 181.5 kB; the idle preload adds the editor about a second after the page is
  usable (D-121), so first paint doesn't wait for it, but a low-powered laptop still parses about 1 MB of JS per
  campaign-page visit. This is the D-121 trade-off, not a budget breach; if officers on virtual desktops report lag,
  dropping the idle preload (keeping hover and first use) is a one-line change.
- Also at de4d079: the dist holds exactly the three Bricolage opsz woff2 and no "storybook"; `public/` holds only
  `assets/` (the OFL) and `email/`; the CSP and `/email/*` header tests pass (`apps/api/src/app.test.ts`,
  `spa.test.ts`, 18 tests); the seven lazy-editor hand-off cases of §1.2 (7) pass (2 runs each, includes fcc689d's
  native `beforeinput` guard). **IE-39: all D-075 budgets green; closed.**

**9. S-132 + S-033 (D-132): preview `img-src` (IE-41) and the budget baseline (IE-43), at d21d225.**

*IE-41, preview CSP: narrow.* The preview renders the body **with a spreadsheet row**, and the sanitiser keeps an
`<img src>` that is exactly one keyword (`packages/templating/src/xss-options.ts:12,51`). So under `img-src https:` a
CSV cell, not only the officer, picks which host sees the officer's IP. Legacy's shared code sanitises after
substitution (`legacy/shared/src/templating/template-client.ts:179`) and has a host check
(`legacy/shared/src/templating/xss-options.ts:157-166`), but no server client enables it
(`legacy/backend/src/email/services/email-template.service.ts:22`, `legacy/worker/src/core/loaders/message-worker/email.class.ts:14`;
corrected after SA-47). SA-47 closes the gap in the renderer (ADR 0005, row R: an `<img>` with a foreign `src` is removed
whole after fields are filled), and this CSP is the preview's second line. The directive becomes (FE-89):

```
default-src 'none'; img-src <APP_ORIGIN> https://file.go.gov.sg https://file.for.sg https://file.for.edu.sg https://postman.gov.sg https://api.postman.gov.sg; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'
```

- Hosts come from `IMAGE_HOSTS` mapped to `https://${h}`, the same expression as the app CSP (`apps/api/src/app.ts:69`),
  so the two can't drift. Exact hosts, no wildcards: matches legacy's exact `hostname` lookup.
- `<APP_ORIGIN>` stays, for the crest at `/email/*` (`packages/templating/src/theme/index.ts:167`); it is `http://`
  locally, and the prod hostname is still open (Q-I4), so it is not assumed to be one of the five.
- `data:` is dropped: SA-47's predicate fails `data:` image URIs (note §3), so they block test-send and send and the
  renderer removes them (D-134; save still accepts them), and the theme has none. `data:` leaks
  nothing, but Gmail does not show `data:` images, so a preview that did would misstate the inbox.
- `http:` images stay blocked, as now (an `https://` source never matches `http:`).
- Bodies saved before S-033 are not rescanned (D-132 (3)): once ADR 0005's row R lands, a foreign image is removed
  from the preview (SA-49, e6e80d5), so nothing is fetched; test-send and send refuse it, and the
  officer's explanation is the `image_host_not_allowed` blocker on Review. The CSP stays as defence in depth if R regresses.
- SA-49 (system-architect) agreed with all points.
- FE-89 pins the whole directive in `apps/api/src/test-send.int.test.ts:328`:
  `img-src https://pw.example.gov.sg https://file.go.gov.sg https://file.for.sg https://file.for.edu.sg https://postman.gov.sg https://api.postman.gov.sg;`.
- **For the human's Pulumi:** nothing; the api sets the header.

*IE-44, citizen email (UX-53 at 7a16483, `ux/redesign/envelope/email.html`).* Pass. Size: A is 7.3 kB, B 7.7 kB; the
theme around the body is about 6.0 kB (A) or 6.4 kB (B), so a body has about 95 kB of UTF-8 HTML before Gmail's 102 kB clip.
Text outside basic Latin (Chinese, Tamil) is 3 bytes a character, and each stored table cell costs about 75 bytes of
inline style before its text, so a long pasted table or a long non-Latin letter is what clips. `MESSAGE_BODY_MAX` (1M
characters) is far above the clip. Images: only the crest, same name under `/email/` (D-111 (3) holds); no web
fonts, no `@import`; `<style>` 1.1 kB. Risks for the human's client check: Outlook desktop may keep the stored inline
blue borders over the `!important` rule; one-click unsubscribe headers stay with S-070 (§6, D-098 (5)).

*IE-43, budget baseline.* The gate is the bundle test (`apps/web/e2e/editor.spec.ts:285`), which builds with
`VITE_EDITOR_HARNESS=1` (`apps/web/playwright.config.ts:18`). That build splits `CampaignLayout` into its own
modulepreloaded chunk; a plain `pnpm --filter @postwoman/web build` folds it into the entry chunk and reports about
1.5 kB less. Measure with the flag, or run the bundle test. gzip as the test computes it (Node `gzipSync`, KiB):

| Surface | Lands in | Today | D-075 budget | Headroom |
|---|---|---|---|---|
| Sign-in (`auth/LoginPage.tsx`, static import at `routes.tsx:2`) | entry `index-*.js` (home) | home JS 146.3 kB (entry 69.8, `CampaignLayout` 59.6, `input` 16.5, runtime 0.4) | 150 | **3.7 kB** for all of S-132 on `/` |
| Sign-in styles | `index-*.css` (home) | 10.2 kB | 15 | 4.8 kB |
| Sign-in fonts | `/login` loads `bricolage-grotesque-latin-opsz` only | 75.1 kB | 150 | 74.9 kB, but a glyph outside basic Latin pulls `latin-ext` (30.0) or `vietnamese` (12.7) |
| Editor toolbar, image and link dialogs (`editor/RichTextEditor.tsx`) | lazy `RichTextEditor-*.js` | 142.5 kB | 150 (D-133 (8), from FE-85) | 7.5 kB |
| `editor/editor.css` | lazy CSS chunk with `CampaignPage` (`MessageView.tsx:27`); named `editor-*.css` in the harness build, `CampaignPage-*.css` in prod | 0.9 kB | none (home CSS only) | uncapped |
| Recipients review (`recipients/Review.tsx`, `ReviewPanel`, `UploadDialog`, `RunStatus`) | lazy `CampaignPage-*.js` | 26.6 kB | none | uncapped |
| Citizen email theme | server-rendered (`packages/templating`) | n/a | Gmail clip 102 kB (IE-44) | IE-44 |

- `CampaignLayout` is preloaded on `/` and counted in home JS. It imports `recipients/upload.js` and
  `useRecipients.js` only; if it ever imports from `Review.tsx`, Review's code moves into the budgeted set.
- Anything the sign-in page imports that `/campaigns` doesn't already use lands on `/`: no icon library or component
  dependency (D-132 (8)); a new illustration goes in CSS or as an inline SVG of a few hundred bytes.
- Editor chunk cap: 150 kB gzip in the bundle test (D-133 (8), added in FE-85). The campaign-page chunks still have no
  D-075 number.

**10. Final budgets, S-132 (IE-45, at eda32a7, after FE-84, FE-85, FE-91..FE-93).** Clean copy of the commit (`git archive`,
so FE-86's uncommitted edits are excluded), `VITE_EDITOR_HARNESS=1 vite build`, gzip as the bundle test computes it
(Node `gzipSync`, KiB). Build only; no stack e2e.

| Budget | Measured | Limit | Headroom | Was (d21d225) |
|---|---|---|---|---|
| Home JS (`index.html` modulepreloads: entry 69.9, `CampaignLayout` 59.7, shared `src` 17.2, runtime 0.4) | 147.2 kB | 150 (D-075) | **2.8 kB** | 146.3 |
| Home CSS (`index-*.css`) | 10.1 kB | 15 (D-075) | 4.9 kB | 10.2 |
| Fonts (`/login`): `bricolage-grotesque-latin-opsz` only | 75.1 kB | 150 (D-075, D-111 (2)) | 74.9 kB | 75.1 |
| Editor chunk (`RichTextEditor-*.js`, lazy, not preloaded) | 142.5 kB | 150 (D-133 (8)) | 7.5 kB | 142.5 |

- All four pass. Lazy, unbudgeted: `CampaignPage` 26.8 kB (holds `Review.tsx`), the shared `flagged-image` chunk
  1.7 kB JS and 1.0 kB CSS (`editor.css` and the S-033 flag styles, loaded with the campaign page).
- `Review.tsx` is outside `CampaignLayout`'s graph: its strings are only in `CampaignPage-*.js`; `CampaignLayout`
  imports `recipients/upload.ts` and `useRecipients.ts`, which import `api.js` and contract types only.
- Sign-in route: `LoginPage.tsx` imports only `@/lib/utils` (`cn`) and `shell.js` (`PaperCard`, already on `/`); no
  package change in `apps/web/package.json`. Its source and `shell.tsx` use no character outside the latin subset's
  `unicode-range`, so `/login` still loads one font file (the three woff2 files are byte-identical to d21d225).
- **Re-measured at 634c01a (after FE-86), same method:** home JS 147.2 kB (2.8 left), CSS 10.1 kB (4.9 left), fonts 75.1 kB
  (74.9 left), editor chunk 142.5 kB (7.5 left). FE-86 moved no figure by more than 0.1 kB; `Review.tsx` still only in
  `CampaignPage`; no import or package change on the sign-in route since eda32a7. Matches fullstack-engineer's bundle test.
- Home JS has 2.8 kB left. D-142: anything adding more than about 1 kB gzip to `/` first needs a lazy route, or names
  what it removes.

**11. Wave 1 budget baseline (IE-49, at b6718d2, 2026-11-03).** Same method as (10): `VITE_EDITOR_HARNESS=1` build,
Node `gzipSync`, KiB. A plain `pnpm --filter @postwoman/web build` gives the same figures except that `CampaignLayout`
folds into the entry (entry 128.1 kB, home 145.7).

| Budget | Measured | Limit | Headroom |
|---|---|---|---|
| Home JS (entry 69.9, `CampaignLayout` 59.7, shared `src` 17.2, runtime 0.4) | 147.2 kB | 150 (D-075) | **2.8 kB** |
| Home CSS (`index-*.css`) | 10.1 kB | 15 | 4.9 kB |
| Fonts (`bricolage-grotesque-latin-opsz` only) | 75.1 kB | 150 | 74.9 kB |
| Editor chunk (`RichTextEditor-*.js`) | 142.5 kB | 150 (D-133 (8)) | 7.5 kB |

*Where the status page lands.* `RunStatus.tsx` is imported only by `CampaignPage.tsx:11` (lazy, `routes.tsx`) and
`SendDialog.tsx:14` (also inside `CampaignPage`), so it is in the lazy `CampaignPage-*.js` chunk (26.9 kB, unbudgeted).
Stop, Resume, Halted and Download add nothing to `/` as long as:
- their code stays in `RunStatus.tsx` or new files that only it imports. `RunStatus` imports `useDraft` from
  `CampaignLayout` (already on `/`); the reverse import would pull the status page onto `/`;
- the report download is a plain link to the api (`<a href download>`), with no CSV or file-saver library on the client;
- `StatusBadge.tsx` (on `/` via `CampaignsPage`) only gains labels for the new states: about 0.1 kB.
- Polling for Stopping and Halted reuses `RunStatus`'s existing fetch, not a new hook in `CampaignLayout`.

*Citizen unsubscribe page: plain HTML from the api, not an SPA route (D-147 (1), replacing D-146's lazy route).*
- `routes.tsx` and the web bundle don't change; nothing is added to any D-075 budget.
- A citizen downloads the page and one small stylesheet (about 10 kB), not the entry, `CampaignLayout` and the font
  (about 147 kB JS + 75 kB). This holds only if the page uses the system font stack; adding the Bricolage woff2 would
  add 75 kB (§1.3 item 2).
- There is no page chunk to keep out of `index.html`, so the bundle test needs no new assert.

**12. Final budgets, P0 wave 1 (IE-51, at 02a209a, after FE-98 and FE-104).** Same method as (10):
`VITE_EDITOR_HARNESS=1` build, Node `gzipSync`, KiB. Build only.

| Budget | Measured | Limit | Headroom | Was (b6718d2, (11)) |
|---|---|---|---|---|
| Home JS (entry 69.9, `CampaignLayout` 59.7, shared `src` 17.2, runtime 0.4) | 147.2 kB | 150 (D-075) | **2.8 kB** | 147.2 |
| Home CSS (`index-*.css`) | 10.2 kB | 15 | 4.8 kB | 10.1 |
| Fonts (`bricolage-grotesque-latin-opsz` only; same file hash) | 75.1 kB | 150 | 74.9 kB | 75.1 |
| Editor chunk (`RichTextEditor-*.js`) | 142.5 kB | 150 (D-133 (8)) | 7.5 kB | 142.5 |

- All four pass. Stop, Resume, Halted and the report landed in the lazy `CampaignPage` chunk: 29.7 kB, up from 26.9,
  unbudgeted. `CampaignLayout`'s chunk hash is unchanged from b6718d2; the entry's hash changed but its size didn't (69.9 kB).
- **Citizen unsubscribe page** (api-served HTML, D-147 (1); `apps/api/src/unsubscribe-page.ts`,
  `apps/api/public/unsubscribe/`). No JS and no web font. Bytes as sent, since there is no compression (next point):

  | What | Size |
  |---|---|
  | HTML, by state | landing 3.0 kB, unsubscribed with the reason form 4.5 kB, reason error 4.9 kB, invalid link 2.6 kB |
  | `page.css` (once; immutable, versioned by hash) | 12.1 kB |
  | `fibre.svg` + `grain.svg` (a day's cache) | 0.6 kB |
  | Crest `/email/sg-crest-red-32.png` | 1.0 kB |
  | **First visit** | **about 17 kB** |
  | Each next state | about 3-5 kB |

  That compares with about 222 kB for the SPA route it replaced. The page CSP is as §1.3 item 2
  (`apps/api/src/unsubscribe.ts:38`).
- **Finding: nothing in the serving path compresses responses.** The api has no compression middleware,
  `express.static` serves files as they are (`apps/api/src/spa.ts`), the ALB doesn't compress, and there is no
  CloudFront (D-027). So an officer's browser downloads the raw bytes: about 459 kB of home JS, not the 147.2 kB gzip
  that D-075 budgets. The budgets are still the right yardstick, but the wire size is about 3 times higher. This dates
  from S-014, not wave 1. **Ruled (`main`, after IE-51): option (a), compress static assets only**, in FE-99
  (fullstack-engineer) before the combined stack run:
  - precompress `.br` and `.gz` at build;
  - serve them for `/assets/*` with `Content-Encoding` and `Vary: Accept-Encoding`, the raw file as fallback;
  - leave JSON, `index.html`, the report stream and the unsubscribe token pages uncompressed. Static files hold no
    secrets, so there is no BREACH exposure.

  Nothing changes in Pulumi.

  **Built in 404f5aa (FE-99); checked for IE-52.**
  - The build writes `.br` and `.gz` beside each hashed JS, CSS and SVG asset; woff2 is left alone (already
    compressed).
  - `apps/api/src/spa.ts` picks the variant by `Accept-Encoding`; `spa.test.ts` passes (5 tests).
  - Home JS on the wire, the three scripts in a plain build's `index.html`: **457.9 kB raw → 125.9 kB br, 145.5 kB
    gzip**. That is within D-075's 150 kB and matches fullstack-engineer's figures.

**13. Wave 2 budget baseline (IE-55, at c31711b, 2026-11-19).** `pnpm --filter @postwoman/web build`, plus a
`VITE_EDITOR_HARNESS=1` build into a scratch directory (so the shared `apps/web/dist` saw one plain build only); Node
`gzipSync`, KiB, of the files `index.html` loads.

| Budget | Harness build (the bundle test's figure) | Plain build | Limit | Headroom |
|---|---|---|---|---|
| Home JS | 147.2 kB (entry 69.9, `CampaignLayout` 59.7, shared `src` 17.2, runtime 0.4) | 145.8 kB (entry 128.1, `src` 17.2, runtime 0.4) | 150 (D-075) | **2.8 kB** |
| Home CSS (`index-*.css`) | 10.2 kB | 10.2 kB | 15 | 4.8 kB |
| Fonts (`bricolage-grotesque-latin-opsz-normal-Cre6nC2_.woff2` only) | 75.1 kB | same | 150 | 74.9 kB |
| Editor chunk (`RichTextEditor-*.js`) | 142.5 kB | 142.5 kB | 150 (D-133 (8)) | 7.5 kB |

- Unchanged from wave 1's final figures in (12). Lazy and unbudgeted: `CampaignPage` 29.7 kB (harness; 31.1 kB plain, where
  the `flagged-image` chunk folds in), and the templating chunk `src-*.js` 9.0 kB (`@postwoman/templating`, loaded by a
  dynamic `import()` in `CampaignLayout.tsx:458` and `templateCheck.ts:33`).

*Where wave 2 lands.* Home JS has 2.8 kB; each item below says what it may cost on `/`.

| Story and surface | Lands in | Cost on `/` | Keeps it there if |
|---|---|---|---|
| S-042 lists pages (index, create, detail, members, add or replace) | a new lazy route, its own chunk (`lazy: () => import('./lists/…')` in `routes.tsx`, like `CampaignPage`) | the route entry only, about 0.1 kB | nothing under `apps/web/src/lists/` is imported statically by `routes.tsx`, `shell.tsx`, `CampaignsPage.tsx` or `CampaignLayout.tsx` |
| S-080 API keys page (list, create, copy-once dialog, edit contacts, delete) | a new lazy route (`apps/web/src/settings/`) | about 0.1 kB | as above; the copy button uses `navigator.clipboard`, no library |
| Nav entries for Lists and API keys | `shell.tsx` (on `/`) | about 0.1-0.3 kB | text `NavLink`s like the existing one (`shell.tsx:142-150`). A new `lucide-react` icon on `/` costs about 0.3-1 kB each: report it in the commit |
| S-043 recipients step: list or CSV | `recipients/Review.tsx`, `ReviewPanel.tsx` (lazy `CampaignPage`) | 0 | the list picker and its fetch live in the `Review`/`ReviewPanel` graph. **Not** in `CampaignLayout.tsx`, `recipients/upload.ts` or `recipients/useRecipients.ts`, which are on `/` (§1.2 (9)). If `useRecipients` must learn about lists, add only the type and one field |
| S-054 schedule picker on the send confirm | `SendDialog.tsx` (lazy `CampaignPage`) | 0 | native `<input type="date">` and `<input type="time">` (or `datetime-local`), formatted with `Intl.DateTimeFormat(…, { timeZone: 'Asia/Singapore' })` as `api.ts:94` already does. No date or time-zone library (date-fns-tz, dayjs, a picker) |
| S-054 scheduled state on the campaign list | `StatusBadge.tsx`, `CampaignsPage.tsx` (on `/`) | about 0.1-0.3 kB | a label and the SGT time string; reuse the `api.ts` formatter |
| S-054 reschedule and cancel | status page or campaign page (lazy) | 0 | dialogs in `RunStatus.tsx` or `CampaignPage`'s graph |
| S-061 progress counts | `RunStatus.tsx` (lazy `CampaignPage`) | 0 | extend `RunStatus`'s existing poll (`RunStatus.tsx:140-185`, paused while hidden); no new hook in `CampaignLayout`; reserve space for each count so a poll doesn't shift the layout (§1.2 (4)) |
| S-032 templating parity | `packages/templating` (lazy `src-*.js`, 9.0 kB, plus the api and worker) | 0 | it stays behind the dynamic `import()`; a static import from anything on `/` would add about 9 kB and break the budget |
| S-082 transactional API | api only | 0 | no web code |

- So wave 2 should add about 0.5-1 kB to `/` in total. D-142 still applies: more than about 1 kB gzip on `/` needs a
  lazy route or names what it removes.
- Lists and API keys get no CSS budget of their own; their styles are Tailwind classes in the shared `index-*.css`
  (4.8 kB left). A page-only stylesheet would be a lazy CSS chunk like `CampaignPage-*.css`.
- The bundle test (`apps/web/e2e/editor.spec.ts`) should also assert that `index.html` modulepreloads no `lists` or
  `settings` chunk, as it does for the editor.

**14. Wave 2 interim: chunk-split overhead on `/` (IE-57 input, at 4342976, 2026-11-20).** fullstack-engineer-2 found
(FE-116) that adding the lazy `/lists` routes made rolldown split modules shared by the entry and the new chunks into
small chunks that `/` still loads: `triangle-alert` 0.3, `copy` 0.2, `skeleton` 0.3 and `recipients/upload` 1.8 kB gzip.
Home JS (harness build) is 148.0 kB of 150, not because list code reaches `/`, but from per-file overhead and lost
cross-file compression.

| Build at 4342976 (Node `gzipSync`, KiB, files `index.html` loads) | Harness | Plain |
|---|---|---|
| As is: entry 74.7 + `dialog` 53.1 + `src` 17.2 + runtime 0.4 + the four small chunks 2.6 | **148.0** | 147.9 |
| With one rolldown group `{ name: 'app', tags: ['$initial'] }` | **144.7** (one entry file 144.2 + runtime 0.4) | 144.6 |

- `$initial` is rolldown's built-in tag for "statically imported by a user-defined entry or part of its dependency
  chain" (rolldown 1.2.14 `CodeSplittingGroup.tags`; not marked experimental). Everything `/` needs goes into one file.
  The lazy routes stay lazy, and their shared code stays in their own chunks (`common`, `check`, `trash`, `UploadZone`).
  The entry's only static import is the runtime; the editor chunk is unchanged at 142.5 kB.
- The setting, for `apps/web/vite.config.ts` (fullstack-engineer's file):
  `build: { rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'app', tags: ['$initial'] }] } } } }`.
  **Built in 3812cb5** (fullstack-engineer-2): bundle test passes with no assert changes; home JS 144.7 kB (5.3 kB
  left), CSS 10.6, fonts 75.1, editor chunk 142.5. Final figures for IE-57 follow after FE-111, FE-117 and FE-122.
- Trade-off: any change to code on `/` invalidates one 458 kB raw file instead of a part of it. That's acceptable: deploys
  already change the entry, and `/assets/*` is immutable and precompressed.

**15. Final budgets, P0 wave 2 (IE-57, at 7f84e08, 2026-11-20, after FE-110, FE-111, FE-116, FE-117, FE-122).** Clean
builds into a scratch directory (harness `VITE_EDITOR_HARNESS=1` and plain), Node `gzipSync`, KiB, files `index.html`
loads. Build only; the SA-64 stack run covers behaviour.

| Budget | Measured | Limit | Headroom | Wave 2 start (13) |
|---|---|---|---|---|
| Home JS (entry 144.2 + runtime 0.4; plain build 144.6) | **144.7 kB** | 150 (D-075) | 5.3 kB | 147.2 |
| Home CSS (`index-*.css`) | 10.7 kB | 15 | 4.3 kB | 10.2 |
| Fonts (`bricolage-grotesque-latin-opsz-normal-Cre6nC2_.woff2`, same file) | 75.1 kB | 150 | 74.9 kB | 75.1 |
| Editor chunk (`RichTextEditor-*.js`, lazy) | 142.5 kB | 150 (D-133 (8)) | 7.5 kB | 142.5 |

- **All four pass.** Home JS went down in wave 2 because of the `$initial` chunk group ((14), 3812cb5), not up.
- On the wire (the api's precompressed `/assets/*`, IE-51): home JS 126.8 kB brotli, 147.8 kB gzip-9; CSS 9.5 kB brotli.
- `index.html` loads only the entry, the runtime and the CSS. Everything wave 2 added is lazy and unbudgeted: `ListsPage`
  2.0, `ListPage` 8.6, `ApiKeysPage` 5.1, `UploadZone` 1.8, `common` 1.2, `check` and `trash` 0.2 each;
  `CampaignPage` 31.7 (harness) with the schedule sheet, progress counts and list picker; templating `src-*.js` 9.0.
- `dist/assets` holds exactly the three Bricolage opsz woff2 and nothing named "storybook"; `apps/web/public/` holds
  only `assets/` and `email/`, unchanged since wave 2 started (`git diff 25b53a5 HEAD -- apps/web/public` is empty).
- **IE-57: all D-075 budgets green; closed.**

**16. Wave 3 budget baseline (IE-60, at 11ed919, 2026-11-23).** Plain and `VITE_EDITOR_HARNESS=1` builds into a scratch
directory, Node `gzipSync`, KiB, files `index.html` loads.

| Budget | Measured (harness = plain) | Limit | Headroom |
|---|---|---|---|
| Home JS (entry 144.2 + runtime 0.4) | **144.6 kB** | 150 (D-075) | **5.4 kB** |
| Home CSS (`index-*.css`) | 10.7 kB | 15 | 4.3 kB |
| Fonts (`bricolage-grotesque-latin-opsz-normal-Cre6nC2_.woff2`, same file) | 75.1 kB | 150 | 74.9 kB |
| Editor chunk (`RichTextEditor-*.js`, lazy) | **142.5 kB** | 150 (D-133 (8)) | **7.5 kB** |

- The same as (15) (144.7 there is rounding). Lazy and unbudgeted: `CampaignPage` 31.7 kB (holds `RunStatus`,
  `FromSection`, `RenameDialog`, the send sheet), templating `src-*.js` 9.1, `ListPage` 8.6, `ApiKeysPage` 5.1.

*Does `/` count as home JS?* Yes, measured as before: home JS is what `index.html` loads, and every visitor loads it,
signed in or not. A signed-in officer at `/` goes to `/campaigns`, so the landing page costs the entry only its lazy route
line, about 0.1 kB. **The second number to watch is a signed-out visitor's first load:** the 144.6 kB entry (which holds
`CampaignsPage` and `CampaignLayout`, `routes.tsx:9-10`) plus the landing chunk. The same is true of a citizen on the
unlock page. Neither is a D-075 budget today; both are reported from wave 3 on.

*Where wave 3 lands.*

| Story and surface | Lands in | Cost on `/` | Keeps it there if |
|---|---|---|---|
| S-064 sending animation (status page) | `RunStatus.tsx` in lazy `CampaignPage` | 0 JS; CSS about 0.2-0.5 kB if its keyframes go in `index-*.css` | CSS or inline SVG, no animation library (D-159 (f)); keyframes inside `prefers-reduced-motion: no-preference`; animate `transform` and `opacity` only (§1.2 (4)) |
| S-065 "Updates automatically · Updated …" and Refresh | `RunStatus.tsx` | 0 | reuse the existing 5 s poll (`RunStatus.tsx`, paused while hidden); the time with the existing `Intl` formatter in `api.ts`, no date library; reserve the line's space so updates don't shift layout |
| S-056 retry | `RunStatus.tsx`, send sheet (lazy) | 0 | dialogs in `CampaignPage`'s graph |
| S-138, S-036 upload controls | **editor chunk** (7.5 kB left) | 0 | reuse `putFile` (XHR PUT with progress, `recipients/upload.ts:58-66`), which is already in the entry, so it costs the editor nothing. It hard-codes `Content-Type: text/csv`, so it needs a type parameter: a small change to a module on `/`, announced as a shared-file edit; Tiptap `Image` is already in the chunk. Toolbar buttons, file input and the drop handler should come to about 1-2 kB. The upload state machine (presign, PUT, wait for the scan) goes in a module the editor `import()`s on the first pick or drop. Each new `lucide-react` icon is 0.3-1 kB. **The FE-139 message and the FE-140 commit state the editor chunk size**; above 148 kB, say what moves out |
| S-037, S-044, S-072 officer side (protection toggle, Message B, `recipient,password` upload) | `CampaignPage` graph or its own lazy route | 0 | nothing under `apps/web/src/protected/` imported by `routes.tsx`, `shell.tsx`, `CampaignsPage.tsx` or `CampaignLayout.tsx` |
| PBKDF2 Web Worker | its own asset: `new Worker(new URL('./pbkdf2.worker.ts', import.meta.url), { type: 'module' })` | 0 | WebCrypto only, no crypto library. The app CSP sets no `worker-src`, so it falls back to `script-src 'self'`: a same-origin worker file loads, a `blob:` or `data:` worker is blocked. Don't build one from a string. 43 ms per derivation on a fast core (§1.5 item 7), so use a pool, not one worker |
| Unlock page (citizen) | lazy route | 0 (but the citizen loads the 144.6 kB entry first) | Option for SA-66 and FE-133: a second Vite entry (`unlock.html` in `build.rolldownOptions.input`) served by the api on the unlock path, holding only the unlock form, WebCrypto and the sandboxed message frame. D-147 made the other citizen page (unsubscribe) plain HTML for the same reason |
| S-100 landing page | lazy route at `/` for signed-out visitors | about 0.1 kB | the index route moves out of `RequireSession` and checks the session the way `NotFound` does (`routes.tsx:27-30`), showing nothing until it answers; nothing under `apps/web/src/landing/` imported statically. **Landing budget, proposed:** chunk ≤ 15 kB JS; CSS in its own lazy chunk; images ≤ 100 kB in total at 1280 (responsive `srcset`, AVIF or WebP); no new font file. If the signed-out first load proves too slow in IE-61, the fallback is a `landing.html` entry the api serves at `/` when there's no `__Host-pw_sess` cookie (`Vary: Cookie`, `no-cache`) |
| S-101 nav, guide and contact links | `shell.tsx`, `Footer.tsx` (on `/`) | about 0.1-0.3 kB | text links; the guide URL from config like `CONTACT_URL` |
| S-022 rename, delete, duplicate on the list | `CampaignsPage.tsx` (**on `/`**) | about 1-3 kB if static | the row menu loads the three dialogs with `import()` when opened. Reusing `RenameDialog` (now in lazy `CampaignPage`) statically would pull it into the entry |
| S-035 BCC me, S-038 fallback hint | `FromSection.tsx` (lazy), templating (lazy) | 0 | keep the templating `import()` dynamic |
| S-103 docs site | `apps/docs/`, another origin (§1.5 item 11) | 0 | no import from `apps/web` into the docs build or back |
| S-058, S-081 | worker only | 0 | — |

*Which number the gate uses (reconciled 2026-11-23, at de537a5).* The vite build log printed `index-*.js … gzip: 149.24 kB`
for the same file that measures **144.3 kB** in the gate. Nothing grew: the two numbers come from different methods.
- **The gate** (`apps/web/e2e/editor.spec.ts:367-399`, D-075) gzips each script the browser loads on `/` with Node's
  `gzipSync` (level 6) and divides by **1024** against `150 * 1024`. Every figure in §1.2 uses this method.
- **The vite log** comes from rolldown's native reporter. It divides by **1000** (its raw 469.43 kB is the file's 469,435
  bytes) and uses its own, weaker gzip: about 149,240 bytes, where Node level 6 gives 147,797 and level 9 gives 147,542.
  The two effects together make it read about 3.4% above the gate. Vite's 149.07 at 11ed919 was the same file I measured
  as 144.2. **Don't plan against the vite log.** Its 150 sits at about 145 in the gate.
- At de537a5: home JS **144.7 kB** (entry 144.3 + runtime 0.4), **5.3 kB left**; editor chunk 142.5 (vite log 147.54). 3ff87ed's
  +0.09 kB is real and included.
- To measure quickly without Playwright: `vite build --outDir <tmp>`, then sum
  `zlib.gzipSync(file).length / 1024` over the `.js` files that `<tmp>/index.html` references.

*Unlock entry as built (1fc6c6e, D-164).* A separate build (`vite build -c vite.unlock.config.ts`, run by the web build
script, so the Dockerfile picks it up). Its own config also avoids the `$initial` group question. Gate method: `unlock.html`
loads **9.1 kB** JS plus a 1.2 kB Worker, well under the proposed 80 kB cap. The officer entry is unchanged at 144.8 kB, with
`index-*.js` byte-identical. **Precompressed since 2501a6a.** The shared `apps/web/precompress.ts` is used by both builds. On the wire: `unlock-*.js`
is 8.7 kB brotli (27.0 kB raw) and the Worker 0.6 kB brotli. Gate method: 9.9 kB after D-165's sanitising and sizing code.
`unlock.spec.ts` asserts the unlock JS stays under 80 kB, that it loads no officer chunk (M13), and that every asset has
`.br` and `.gz` siblings. The officer entry was 144.9 kB at that tree (other commits since 1fc6c6e).

*Two budgets once `/` is the landing page (FE-142, FE-144).* The gate loads `/` with no session, so after S-100 it would
measure the landing. fullstack-engineer-4 splits it:
- **Signed-in home JS < 150 kB:** mocked session, measured at `/campaigns`. It counts the entry, including the eager
  `Root` that checks the session at `/` (keep that Root under about 0.5 kB: one session fetch and a `Navigate`).
- **Signed-out first load:** the entry plus the landing chunk, with the **landing chunk ≤ 15 kB** and no landing chunk
  modulepreloaded by `index.html`. Its CSS goes in its own chunk (`@source not` for `src/landing` in `globals.css`, plus a
  `landing.css` the module imports), so the shared `index-*.css` (4.3 kB left) doesn't grow. FE-144 reports both CSS
  figures.

*Cost of a separate entry for the landing (or unlock) page* (option (6) to `main`; SA-66 §6.3 already picks one for
unlock).
- **Bytes:** about 60 kB gzip if the page renders with React (react plus react-dom client), and roughly 5-15 kB if it is
  plain TS and CSS. The signed-out first load today is about 145 kB plus the landing chunk.
- **Work:**
  - a second `rolldownOptions.input`;
  - `spa.ts` serving that HTML: on the unlock path for unlock, or at `/` when there's no `__Host-pw_sess` cookie for
    the landing (`Vary: Cookie`, `no-cache`);
  - a bundle-test line per entry.
- **Risk to check first:** the `$initial` chunk group (`vite.config.ts:30`, (14)) puts every module a user-defined entry
  imports statically into the one `app` chunk. With a second entry, the shared modules (React, Envelope components)
  could land in `app`, and the small page would then load the officer bundle. The group needs scoping per entry (a
  second group, or a `test` on the officer graph). Whoever adds the first second entry measures both entries before and
  after.

- Wave 3 should add about 1 kB to `/` in total (landing route, nav links, list menu). D-142 still applies: more than about
  1 kB gzip on `/` needs a lazy route or names what it removes.
- The bundle test (`apps/web/e2e/editor.spec.ts`) should also assert that `index.html` modulepreloads no `landing`,
  `protected` or worker chunk.

**17. Final budgets, wave 3 (IE-61 landing half, IE-62; at 214eb870, 2026-11-29).** Plain and `VITE_EDITOR_HARNESS=1`
builds into a scratch directory, plus `vite build -c vite.unlock.config.ts`. Node `gzipSync`, KiB, the files each HTML
loads. Build only; the stack runs in the story commits cover behaviour.

| Budget | Measured | Limit | Headroom | Wave 3 start (16) |
|---|---|---|---|---|
| Home JS, signed in (entry 148.0 + runtime 0.4; harness 148.5) | **148.4 kB** | 150 (D-075) | **1.6 kB** | 144.6 |
| Home CSS (`index-*.css`) | 11.0 kB | 15 | 4.0 kB | 10.7 |
| Fonts (`bricolage-grotesque-latin-opsz-normal-Cre6nC2_.woff2`, same file) | 75.1 kB | 150 | 74.9 kB | 75.1 |
| Editor chunk (`RichTextEditor-*.js`, lazy) | 144.5 kB | 150 (D-133 (8)) | 5.5 kB | 142.5 |
| Landing chunk (`Landing-*.js`, lazy, signed out) | 1.2 kB | 15 (FE-144) | 13.8 kB | new |
| Landing CSS (`Landing-*.css`, own file) | 1.3 kB | not in `index-*.css` | — | new |
| Unlock entry (`unlock.html`: JS 0.5, CSS 0.4) | 0.5 kB | 80 (`unlock.spec.ts:78`) | 79.5 kB | 9.1 + 1.2 Worker |

- **All pass, but home JS grew 3.8 kB against the "about 1 kB" planned in (16) and D-142.** The story commits report
  it step by step (gate method): 145.1 after 78516326 (S-037 flags), 147.2 after fc101def (S-022 row menu; its dialogs
  are already lazy), 148.1 after c1073580 (S-100's eager `Root` and the split gate), 148.4 after d02fe441 (S-138,
  S-036). The last step comes from `CampaignLayout.tsx:24` and `blockers.ts:1` importing `editor/file-status.ts`
  (6.7 kB of source, about 2.6 kB minified in the entry) so the send blockers can name unscanned files. 4501562c
  (S-144 Singpass officer flow) also touched the entry graph.
- **Where room could come from** (minified bytes in the entry, from a source-map build, not gzip): `OgpLogo.tsx` 10.8,
  `CampaignLayout.tsx` 10.7, `CampaignsPage.tsx` 9.0, `shell.tsx` 7.5, `LoginPage.tsx` 5.9, `blockers.ts` 4.4.
  `CampaignLayout` serves `/campaigns/:id`, not the list, so a route-level `lazy` for it is the largest candidate.
  Measure before choosing; this is an option for `main`, not a change anyone has asked for.
- **Signed-out first load:** entry 148.4 plus the landing chunk 1.2 = 149.6 kB JS, CSS 11.0 + 1.3. No landing chunk
  is modulepreloaded and none is on the signed-in home (`editor.spec.ts:412-424` asserts both).
- **Unlock entry is now 0.5 kB.** Password protection is gone (S-149, `0018_drop_protected.sql`), so the PBKDF2 Worker
  and the unlock form went with it. `unlock` (S-146) decrypts on the server, and the page script only sizes the
  message frame (`apps/web/unlock.html`).
- **The postie SVGs.** The guide in (5) says "under about 30 kB" for raw files; two animated files are above it raw,
  but small on the wire. The api serves the `.br` and `.gz` the build writes beside each SVG (`apps/api/src/spa.ts:23-39`,
  `precompress.ts:15`).

  | File | Raw | gzip | brotli | SVGO safe preset (raw/gzip) | SVGO default (raw/gzip) |
  |---|---|---|---|---|---|
  | `arrive.svg` (landing, motion) | 40.3 | 5.9 | 4.8 | 40.1 / 5.9 | 31.5 / **7.9** |
  | `arrive-still.svg` | 20.5 | 4.0 | 3.5 | 20.5 / 4.0 | 15.3 / 4.0 |
  | `ride-loop.svg` (status page, motion) | 33.4 | 5.0 | 4.3 | 33.3 / 5.0 | 23.2 / **5.8** |
  | `ride-loop-still.svg` | 20.4 | 4.0 | 3.5 | 20.4 / 4.0 | 14.5 / 3.8 |

  The files are already optimised: a preset that keeps ids, paths and transforms saves nothing. SVGO's default preset
  shrinks the raw files but makes the animated ones **larger** after compression (its path rewrites compress worse),
  and nobody has checked its output still animates. **Don't re-run SVGO defaults on these.** The landing images come to
  about 6 kB gzip at 1280, far under the 100 kB proposed in (16). From here the 30 kB guide reads as gzip for animated
  SVGs.
- **IE-61's docs half: done (2026-12-19), see §1.5 item 11 "Checked".** The docs build is its own app and adds
  nothing to the signed-in home JS.

### 1.3 P0 wave 1: unsubscribe, run control, reports (IE-47, D-146, D-147)

As ruled in D-147 on SA-53 (`notes/system-architect-wave1-suppression.md`) and SA-54
(`notes/system-architect-wave1-engine.md`). Nothing here adds an AWS service. Legacy for comparison: unsubscribe
`legacy/backend/src/core/routes/unsubscriber.routes.ts` (email in the URL, HMAC `h`/`v`), export
`legacy/backend/src/core/services/stats.service.ts:297` (JSON streamed from the api in 10,000-row offset pages from
the replica), crons `legacy/sst/stacks/MyStack.ts:45-90`.

**1. Host and paths (D-147 (1)).** Everything stays on `APP_ORIGIN`, behind the same ALB and WAF: no citizen hostname,
no CloudFront (D-027). **One URL, `/unsubscribe?t=<token>`**, for the footer link, the `List-Unsubscribe` header and
the one-click POST. All of it is api routes registered before `serveSpa`.

| Request | Answer |
|---|---|
| `GET /unsubscribe?t=` | The page, as plain HTML with no JS. Changes nothing, so link scanners can't unsubscribe anyone (architecture §4.2) |
| `POST /unsubscribe?t=` with `action=unsubscribe\|reason\|resubscribe` | The page's own forms (`via='link'`). The answer is the next state as a full page |
| `POST /unsubscribe?t=` with any other body, including `List-Unsubscribe=One-Click` | RFC 8058 one-click (`via='one_click'`): `200 text/plain`, never a redirect. A repeat is `200` |
| `GET /unsubscribe/test` | A fixed page, no token, no headers on test mail (D-147 (1)) |

- Request bodies: `application/x-www-form-urlencoded` is already parsed (`apps/api/src/app.ts:75`). RFC 8058 also
  allows `multipart/form-data`, so one-click acts on the token and never requires the body.
- No cookie, no CSRF token, no `Origin` check: the token is the capability (D-147 (1)). This is safe because the path is
  outside `/api/`, where `route()` enforces the CSRF header (`apps/api/src/route.ts:98`).
- Outside `/api/` also means the WAF session rule (`/api/`) and the OTP rule (`/api/auth/`) never see these requests;
  only the site-wide backstop (b) does (§1).
- **Token in the query string, not the path.** WAF data protection substitutes the query string in logs and samples
  (§13, IE-40) but not the URI path, and the app logger drops the query (`apps/api/src/app.ts:56`).

**2. Headers for the citizen page.** The page is its own document, like the email preview, so it gets its own CSP
instead of the SPA's:

```
default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'
```

- No script source at all.
- The stylesheet is a same-origin file, so there is no `'unsafe-inline'`.
- `img-src 'self'` only if the masthead crest is an image.
- No `font-src`, so the page uses the system font stack. This keeps it about 10 kB (§1.2 (11)). If UX wants Bricolage,
  add `font-src 'self'` and 75 kB.
- `frame-ancestors 'none'` stops anyone framing the button.
- Also set on every `/unsubscribe*` response: `Cache-Control: no-store`, `X-Robots-Tag: noindex`, and
  `Referrer-Policy: no-referrer` (helmet's default; keep it). The token then never leaves in a `Referer` when the
  citizen follows the masthead or contact link.
- The api HTML-escapes the sender name (D-147 (1)).

**3. Real client IP and the per-IP 429.**
- `req.ip` is already the client. The ALB appends the client address to `X-Forwarded-For`, and the api trusts one hop
  (`TRUST_PROXY_HOPS=1`, required in production; `packages/core/src/config.ts:110`, `apps/api/src/app.ts:45`).
- ALB attributes stay at their defaults: `routing.http.xff_header_processing.mode=append`,
  `routing.http.xff_client_port.enabled=false`.
- The ALB is IPv4 only, so no /64 keying yet (§3).

Limits are in Redis `rl:*` keys through `hit()` (`packages/core/src/identity/limits.ts:21`; SA-53 §6):

| Key | Limit | Counts |
|---|---|---|
| `rl:unsub:ip:<ip>` | 300 per 15 min | The page's POSTs (`action=…`). Over it, the 429 page with `Retry-After` |
| `rl:unsub:bad:ip:<ip>` | 30 per 15 min | Undecryptable tokens only, on GET, page POSTs and one-click |

- **Valid one-click POSTs are never per-IP limited.** Gmail, Yahoo and Outlook POST from their own servers, so one
  provider IP carries many citizens' unsubscribes.
- **Valid GETs aren't limited either.** Link scanners and safe-link proxies GET every link in bulk. A GET is one token
  decrypt plus two indexed reads (the sender name by `campaign_id`, and `suppressions_active_key` for the
  "already" state; SA-55).
- **No WAF rate rule for unsubscribe.** The §1 edge row planned one; it is dropped. A WAF block can't show the 429 page
  and would hit provider IPs first. The app limiter plus the site-wide backstop (b) cover it.
- **WAF managed common rules:** `NoUserAgent_HEADER` and the body-size rules could block a provider's POST. Before prod
  switches to `Block`, query WAF logs for any managed-rule match on `POST /unsubscribe`. If there is one, exclude that
  rule for the path with a scope-down.

**4. Tokens in logs.**
- WAF logs: query substituted (item 1).
- App logs: query and `Referer` dropped.
- `readToken` failures never log the plaintext, which holds the address (D-147 (9)).
- **ALB access logs stay off**, because they record the full URL, query included. If they are ever turned on, the
  bucket holds working tokens (each can unsubscribe or resubscribe one address for one officer) and gets the §11
  personal-data treatment.

**5. Token and key (SA-53 §3, D-147 (2)).**
- **Token:** stateless AES-256-GCM with a key-id byte and no expiry. There is no token table, so links outlive the
  30-day deletion of `deliveries` (architecture §5.2).
- **Size:** about 150 base64url characters for a typical address, about 490 for a 254-character one. The whole
  `List-Unsubscribe: <https://<host>/unsubscribe?t=…>` value stays under SES's 995-character limit
  (`API_MessageHeader`; at most 15 headers per message, `API_Message`).
- **Key:** `UNSUBSCRIBE_TOKEN_KEYS`, one secret holding comma-separated `<id>:<base64 32 bytes>` pairs (§5). The
  highest id mints; every listed id verifies.
  - Rotation is manual: add an id and never remove one, because removing an id kills every link minted with it.
  - It is injected into **api** (reads tokens), **worker-send** (mints them) and **worker-jobs**, because production
    config requires it of the `worker` service and both roles run as that service (D-147 (9)).

**6. Report CSV: streamed by the api, no S3 object (SA-54 §6, D-147 (7)).**
- **Route:** `GET /api/campaigns/:id/report.csv`, officer session + `ownCampaign`, a plain link. It reuses S-041's
  streamed CSV (`apps/api/src/recipients.ts:135-160`): `csvCell` adds the `'` prefix for `= + - @` tab and CR
  (`packages/core/src/recipients/review.ts:194`), stops on `close` and waits on `drain`.
- **Headers and audit:** `Cache-Control: no-store`; `Content-Disposition: attachment`; audit `campaign.report_exported`
  before the first byte.
- **After deletion:** `410 report_deleted` once the 30-day deletion has run.
- **Reads:** on the **reader**, in keyset pages on the unique key `(first_run_id, import_row_no, queued_at)`. `queued_at`
  is fixed per campaign, so each page reads one partition. Each page is its own short transaction, retried on SQLSTATE
  40001 (architecture §5.2, §5.4).
- **Load:** at most 2 streams per api task (in-process count, `429` beyond), so the reader pool (`DB_READ_POOL_MAX` 5)
  is never held. 1M rows is about 80-100 MB, roughly a minute.
- **No S3 copy:** no second copy of recipient data that could outlive the 30-day deletion, no KMS key, no lifecycle,
  and no "preparing" state.
- **Deploys:** the ALB idle timeout (60 s) isn't hit while bytes flow. A rolling api deploy would cut a stream, so set the
  api target group's **deregistration delay to 120 s** and api `stopTimeout` to 120 s, with the api closing its server
  on SIGTERM.
- **Not needed in wave 1:** the `exports` bucket, its IAM grants (api `GetObject`, worker-jobs `PutObject`), its
  CloudTrail data events and its cost line. They stay in the plan for later list or audit exports; IE-52 checks.

**7. Scheduled jobs: BullMQ job schedulers on worker-jobs** (§1 "Scheduled jobs"; architecture §7.2; SA-54 §7). Times
are in `Asia/Singapore` (`tz` on the scheduler). Each job emits a heartbeat on every run, even when nothing is due, and
its alarm treats missing data as breaching.

| Job | Pattern (SGT) | What | Heartbeat alarm |
|---|---|---|---|
| `redaction` | `0 3 * * *` (03:00 daily) | Deletes `deliveries` and `import_rows` (10k per transaction, writer) for `sent`, `stopped` or `halted` campaigns whose latest run's `finished_at` is over 30 days ago, then sets `campaigns.redacted_at`. For a stopped or halted run, `finished_at` is set by the stop job (D-147 (6)). Never touches `suppressions`, `email_blacklist`, `audit_log` or `protected_messages`. **Time budget:** it starts no new campaign after 05:00 SGT and carries the rest to the next night (D-147 (9)) | missing > 26 h |
| `report-digest` (F-95) | `0 9 * * 1` (Monday 09:00), as legacy's `cron(0 1 ? * 2 *)` UTC (`legacy/sst/stacks/MyStack.ts:47`) | One email per officer for campaigns redacted within 14 days and not yet notified (`campaigns.report_expiry_notified_at`) | missing > 8 days |

- **What the digest needs:** it is officer mail from worker-jobs, so worker-jobs gains
  `SES_CONFIGURATION_SET_NO_TRACKING`, `ses:SendEmail` on that set's ARN (§4.3 already allows the identity for
  digests) and the `rl:ses:other` bucket (§9).
- **Allowlist:** the digest goes through `RECIPIENT_ALLOWLIST` like every outbound email except the sign-in code
  (D-147 (8)). In dev and staging it reaches only allowlisted officers.
- **F-56 unsubscribe digest:** not in wave 1. Legacy ran it at Monday 09:30 SGT (`legacy/sst/stacks/MyStack.ts:70`).

**8. SES.** No new configuration set, event type or SES feature.
- The two RFC 8058 headers go in `SendEmail`'s `Content.Simple.Headers` on campaign mail only
  (`packages/core/src/providers/mail.ts:73`); test, OTP and digest mail carry none. SESv2 `ListManagementOptions`
  (SES contact lists) is not used: suppression is ours (ADR 0003).
- The blacklist (S-063) and the halt count (S-057) use `BOUNCE` and `COMPLAINT`, already published to `ses-events` (§6).
- **Halt (D-147 (5)):** H > 10 and H > 5% of accepted, per run. Bounces with sub-type `OnAccountSuppressionList` blacklist
  but don't count toward H: SES leaves them out of `Reputation.BounceRate`
  (`docs.aws.amazon.com/ses/latest/dg/sending-email-suppression-list.html`). Global-list (`Suppressed`) bounces do
  count: with the account list on, SES still attempts those addresses, and their bounces count toward the account's
  rate (same page). 5% matches SES's review level; the §7 alarm stays at 4%.
- **Unverified, check in staging (IE-50, §9.2):** RFC 8058 requires the DKIM signature to cover both
  `List-Unsubscribe` and `List-Unsubscribe-Post`. The Easy DKIM page doesn't list the headers SES signs. Read the
  `DKIM-Signature: h=` tag on one real staging send before prod opens the allowlist.

**9. Metrics (EMF, no IaC needed; alarms are §13).**
- api: `unsubscribe_rate_limited` (`apps/api/src/unsubscribe.ts:70`), and `unsubscribe{via=link|one_click,
  result=unsubscribed|already|error}` (built late in b7110a0, FE-117, after IE-52 found it missing; `apps/api/src/unsubscribe.ts:137-174`).
- worker-send: `stop_latency_ms`, with no dimensions (`runId` and `chunkNo` are properties). A chunk job emits it when
  it sees its run stopped or halted mid-chunk: its last `SendEmail` start minus `campaign_runs.stopped_at`. A job that
  finds the run already stopped at its start makes no call and emits nothing (D-147 (6); a053127).
- worker-jobs: `runs_halted`, with no dimensions (property `runId`), from the ingest halt check and the reconciler
  backstop. There is also `job_heartbeat{job=redaction|report_digest}`, emitted on each successful run, including a
  run with nothing due.
- Jobs: `stop-run` on the `jobs` queue (`jobId` `stop-<runId>`, 40 attempts, 5 s fixed backoff; the reconciler
  re-adds it after 1 min). The report CSV allows at most 2 streams per api task, then `429 rate_limited` with
  `Retry-After: 60`.
- No address, token or campaign name in any log line or dimension.

### 1.4 P0 wave 2: lists, schedule, progress, API keys, transactional (IE-53, D-153)

**Draft before SA-59, SA-60 and SA-61.** Points marked *proposed (SA-xx)* are the infra position for that note to
accept or overrule; the rest follows from rulings already made. Wave 2 adds **no AWS service**: the changes are WAF
rule scoping, two IAM prefixes, alarms and a few config keys. The per-story Pulumi list is in §13.

**1. `/v1` path, WAF and the 8 KB body rules (S-082; also affects the officer app today).**
- There is no CloudFront (D-027). `/v1/*` is answered by the api behind the same ALB, listener and target group as
  everything else; `spa.ts` already never falls through to `index.html` for `/v1`. No path rule or new listener.
- **Finding, not new to wave 2:** the AWS managed common rule set's `SizeRestrictions_BODY` blocks any request body
  over 8 KB, and on an ALB WAF inspects only the first 8 KB of a body
  (`docs.aws.amazon.com/waf/latest/developerguide/aws-managed-rule-groups-baseline.html`). Message autosave
  (`PUT /api/campaigns/:campaignId/message`, `apps/api/src/campaigns.ts:131`) sends the HTML body, which is often over
  8 KB, and a transactional send (up to 1 MiB of HTML plus 10 MB of attachments) always is. With the rule set in
  `Block`, both fail with the WAF's 403. Nothing in this doc has handled it; the Count period (§1) would show it.
  - Fix: override `SizeRestrictions_BODY` to **Count** for the whole web ACL. The app enforces real sizes
    (`BODY_LIMIT` 10 MB, `apps/api/src/app.ts:19`; per-route limits on `/v1`).
  - `CrossSiteScripting_BODY` will match legitimate email HTML. Override it to Count, scoped down to
    `PUT /api/campaigns/*/message` and `POST /v1/transactional/email/send`; the app sanitises every body
    (architecture §8.2, ADR 0005). Keep it in Block elsewhere.
  - Before prod switches to Block, query WAF logs for managed-rule matches on those two paths. (List pastes go to S3
    from the browser, so no list route carries a large body.)
- **Rate limits on `/v1`.** `/v1` carries no session cookie, so the per-session WAF rule (a) never counts it; only the
  site-wide per-IP backstop (b) does (§1). Per-key and per-officer limits are app-side, in Redis `rl:*` keys via
  `hit()` (`packages/core/src/identity/limits.ts:21`), as legacy did: 10 requests per second per user, 1-second window
  (`users.rate_limit` default 10,
  `legacy/backend/src/database/migrations/20230215073856-create-rate-limit-column-in-users-table.js`;
  `TRANSACTIONAL_EMAIL_WINDOW = 1`, `legacy/backend/src/email/middlewares/email-transactional.middleware.ts:51,376-392`).
  No WAF rule keyed on the key: WAF can't show the API's JSON 429 with `Retry-After`, and one agency system behind
  one IP is normal. Bad keys are limited per IP in the app (`rl:apikey:bad:ip`, 30 per 15 min, SA-61 §3.1), so a
  flood of wrong keys stops costing DB reads.
- **Key in logs.** The key travels as `Authorization: Bearer <key>`, as legacy
  (`legacy/backend/src/core/services/auth.service.ts:159-170`). WAF data protection already substitutes `authorization`
  in logs and samples (§13, Build v4) and the app logger redacts it. No change.

**2. Scheduler and clock (S-054).** SA-60 draft (`notes/system-architect-wave2-schedule.md`, b9a6e0a); IE-54 points in brackets.
- `campaigns.scheduled_at` is `timestamptz`; the API takes ISO 8601 with an offset and refuses one without. "Due" and "in
  the future" are decided on the **database clock** (`now()` on the writer), never a task's clock. Singapore has no
  daylight saving, so the page reads its date and time inputs as SGT and sends `+08:00`, whatever the browser's zone.
  Legacy checked only in the browser, in the browser's zone, and needed a fix migration for stored times
  (`legacy/backend/src/database/migrations/20230512043333-fix-insert-jobs-scheduled-timezone.js`).
- **Start by a database poll, no delayed job:** a `scheduled-sends` job scheduler on worker-jobs every 15 s starts due
  campaigns (`scheduled_at <= now()`, partial index), each in its own transaction with the D-152 lock order. Postgres is
  the only record, so losing Redis or restarting a worker loses no schedule. Legacy also polled the database clock
  (`legacy/backend/src/database/migrations/20221116075840-update-get-next-job.js:23`). [IE-54] One campaign's failure
  (including a 10 s `lock_timeout`) must not stop the others in the tick; it is retried on the next tick.
- **Schedulers re-upserted every 5 min** by the jobs worker, so a Redis flush without a restart heals. [IE-54] A test
  that re-upserting doesn't fire `redaction` or `report-digest` early.
- **Metrics and alarms** [IE-54]:
  - `scheduled_start_lag_ms` (start minus `scheduled_at`, emitted on each start): alarm on max > 120,000 (notify). It is
    normally under 20 s. It is emitted only when something starts, so it can't detect a poller that has stopped.
  - `job_heartbeat{job=scheduled_sends}` after each successful tick: alarm when missing for 2 min (page).
  - `scheduled_overdue`: campaigns still `scheduled` more than 2 minutes past their time, counted at the end of each
    tick (0 when none). Alarm > 0 for 3 consecutive 1-min periods (page). This catches a campaign whose start fails on
    every tick while the tick itself succeeds.
- Nightly jobs: a send scheduled into 03:00-05:00 SGT runs alongside redaction on the writer; fine at these sizes.
- **Restore** (§8): after a point-in-time restore, campaigns that had already started come back as `scheduled` with past
  times, and the poller would send them again within 15 s.

**3. Progress counts (S-061).** *Proposed (SA-60).*
- Counts come from the campaign's 16 stats shard rows (`campaign_stats_shards`, `packages/core/src/delivery/stats.ts:5-25`), never a
  `count(*)` over `deliveries` per poll: at 1M rows that is a partition scan every 5 s per open tab.
- Poll through `RunStatus`'s existing fetch, every 5 s, paused while hidden. The WAF per-session rule already assumes
  it (§1). The read stays on the **writer**, as built: the response also carries run state (Stopping, Stopped, Resume
  allowed), which architecture §5.4 keeps on the writer, and 17 rows per poll gain nothing from the reader (SA-62).
- No new metric; api latency and DB CPU alarms (§7) cover a slow counts query.

**4. Lists (S-042, S-043).** SA-59 draft (`notes/system-architect-wave2-lists.md`, 39abc94; 9a3893f took the
`FOR NO KEY UPDATE` lock and the 7-day purge of unapplied uploads); IE-54 points in brackets.
- **Upload:** reuse the `uploads` bucket, `providers/uploads.ts` presign and the §1.1 rules (200 MiB signed
  `Content-Length`, 1M rows, 7-day lifecycle backstop on the whole bucket). Key `lists/<listId>/<uuid>.csv`. IAM widens by
  one prefix each: api `s3:PutObject` on `uploads/lists/*`; worker-jobs `s3:ListBucket` condition `s3:prefix` also
  `lists/*` (its `GetObject`/`DeleteObject` on `uploads/*` already covers it).
- **Paste** is turned into a one-column CSV by the browser and uploaded the same way (SA-59 §6), so no large body reaches
  the api or the WAF.
- [IE-54] Delete the CSV once the check commits, as campaign imports do (`packages/core/src/recipients/import.ts:282`),
  not at apply: the diff needs only `import_rows`. A list upload that is checked but never applied must not keep its
  `import_rows` (addresses) for ever: a nightly step (in `redaction`) marks list imports `ready` for more than 7 days as
  superseded and deletes their rows.
- **Apply and snapshot** are each one transaction at up to 1M rows (SA-59 §6, §7), in worker-jobs (`statement_timeout`
  5 min, `transaction_timeout` 10 min, §3). On Aurora a 30-60 s write transaction is acceptable: readers share storage, so
  replica lag stays low; the cost is that vacuum can't clean dead tuples newer than the transaction for that time,
  including on `deliveries` during a send. [IE-54] Two conditions:
  - the upsert skips unchanged members (`DO UPDATE … WHERE mailing_list_members.params IS DISTINCT FROM EXCLUDED.params`),
    so re-uploading the same 1M-member file doesn't rewrite 1M rows (1M dead tuples and their WAL);
  - apply locks the list `FOR NO KEY UPDATE`, not `FOR UPDATE`. Send and scheduled start take `FOR KEY SHARE`, which
    `FOR UPDATE` blocks: a send started during a 60 s apply would hit the api's 10 s `lock_timeout` and fail. The
    snapshot needs no lock to be consistent, because one `INSERT … SELECT` sees one MVCC snapshot. Delete keeps
    `FOR UPDATE` and answers lock timeout (`55P03`) as 409 "list is being updated", not 500.
- **Counts:** `mailing_lists.member_count` is kept by apply; the unsubscribed count is an index range over list-scope
  `suppressions` semi-joined to members, on the reader. Neither counts members per view.
- No `exports` bucket: S-042 has no member export in wave 2.
- **Metrics** [IE-54]: `list_apply_ms` and `list_snapshot_ms` (worker-jobs; properties `rows`, `mode`; no dimension, no
  list name). Alarm on either > 300,000 ms (notify): half of `transaction_timeout`, the point to build SA-59's chunked
  fallback. Failures already raise `job_failed`.
- **As built (FE-114, 753ac14):** keys from `newListUploadKey` (`packages/core/src/lists/index.ts:241`,
  `lists/<listId>/<uuid>.csv`); `list_snapshot_ms` (property `rows`) and `list_apply_ms` (properties `mode`, `members`)
  from `apps/worker/src/jobs.ts:34,40`, no dimensions. At 1M on local Docker: replace apply 11.8 s, snapshot 2.8 s,
  diff 1.2 s, Review count 1.3 s. That is far under the 300 s alarm and the 60 s chunking line, and under the api's 30 s
  statement timeout for Review. Aurora `db.r7g.large` should be similar or faster; staging confirms.

**5. API keys (S-080).** SA-61 draft (`notes/system-architect-wave2-api.md`, 8bf4848) agrees: SHA-256, no pepper.
- Format `pw_<clientId>_<secret>` (architecture §8.1): 16 hex, then 64 hex (32 random bytes). Look up by `client_id`
  (unique index), then compare **SHA-256 of the secret** with `secret_hash` using `timingSafeEqual`.
- **No pepper, so no new secret or KMS key.** A 256-bit random secret can't be brute-forced from its hash, so a slow
  hash (bcrypt, argon2) or a secret pepper adds nothing but cost, and a pepper would be one more irreplaceable secret
  whose loss revokes every key. Legacy used bcrypt with one fixed salt from config, effectively a pepper
  (`legacy/backend/src/core/services/api-key.service.ts:21-28`, `apiKey.salt`). If SA-61 wants a pepper anyway:
  Secrets Manager `postwoman/<env>/api/api-key-pepper`, api only, protected like `UNSUBSCRIBE_TOKEN_KEYS` (§5).
- **Revocation is immediate:** no in-process cache of key lookups, and the lookup reads the writer (as `access.ts`
  does), so a deleted key fails on its next request. `last_used_at` is written at most once a minute per key
  (`WHERE last_used_at < now() - interval '1 minute'`), not on every request.
- **Expiry reminders** (legacy: 28, 14, 3 and 1 days before, daily at 08:00 SGT, `legacy/sst/stacks/MyStack.ts:20-42`)
  are S-081 (P1), not in wave 2 (D-153). When built: a job scheduler on worker-jobs through `rl:ses:other` and
  `RECIPIENT_ALLOWLIST`, with a heartbeat alarm; nothing new in AWS.
- **Metrics:** `api_key_auth{result=ok|malformed|unknown|bad_secret|deleted|expired|disabled}` (api, SA-61 §3.1). Alarm on `bad_secret` + `unknown`
  > 100 in 5 min (notify): someone is guessing or a leaked key is being replayed after delete. Key id as a property,
  never the key, and never a dimension.

**6. Transactional sends (S-082).** Contract in SA-61 (8bf4848); infra constraints here, IE-54 points in brackets.
- [IE-54] **Attachments:** SA-61 Q-A1 (a) keeps legacy's 403 for any attachment from the default sender, so wave 2
  buffers no files and the in-flight byte cap below is only needed under Q-A1 (b). Infra prefers (a). Under (a) the
  multipart parser still has to see a file part to answer 403, so set its file-size limit to a few bytes and discard
  the stream, rather than reading up to 10 MB first.
- `/v1` JSON and urlencoded parsers allow 10 MB (legacy parity: an oversized `body` gets the validation message). This
  needs the WAF body overrides in item 1.
- **Event mapping (answered by SA-61 §4.9):** message tags `kind=transactional`, `transactional_id=<id>`; same
  queue and ingest. `SENT` needs SES Send events: see §6 for the two transactional configuration sets (Q-A2).
- **Request size and memory.** Body ≤ 1 MiB and attachments ≤ 10 MB in total, as legacy
  (`legacy/backend/src/core/config.ts:511-517,737-743`); legacy parsed multipart with a per-field limit
  (`legacy/backend/src/email/routes/email-transactional.routes.ts:133-146`). Set these limits on the `/v1` route's own
  parser, not by raising the global `BODY_LIMIT`. Attachments are held in memory only for the call. An api task is
  1 vCPU / 2 GB (§9): a 10 MB request is about 25-40 MB in flight (buffer plus base64 for SES), so cap in-flight
  attachment bytes per task (about 300 MB) and answer 429 with `Retry-After` above it.
- **SES.** SESv2 `SendEmail` with `Content.Simple` accepts `Attachments` and up to 15 headers
  (`docs.aws.amazon.com/ses/latest/APIReference-V2/API_Message.html`), so `providers/mail.ts` keeps one call shape.
  Message limit 40 MB after base64 and 50 recipients (To + CC + BCC) per message
  (`docs.aws.amazon.com/ses/latest/dg/quotas.html`), which is where cc/bcc ≤ 49 comes from. Sent synchronously by the
  api (D-037) through the `email` VPC endpoint; the api's `ses:SendEmail` grant already covers both configuration sets
  with `ses:FromAddress` (§4.3). `disable_tracking` picks `pw-<env>-no-tracking` (§6).
- **`from` can set the display name only.** Legacy accepted any verified custom From address
  (`legacy/backend/src/email/middlewares/email.middleware.ts:208-280`). Postwoman has one identity and one address
  (D-052, D-099), and IAM denies any other `ses:FromAddress` (§4.3), so a different address fails at SES, not in
  validation. SA-61 §4.1: `from` is `Name <address>` or a bare address, where the address is `info@` or legacy's
  `donotreply@mail.postman.gov.sg`, always sent as `MAIL_FROM`; anything else is 400 before SES. A display name alone
  is 400 `api_validation`, as legacy (`legacy/backend/src/core/utils/from-address.ts`).
- **SES rate is counted in recipients, not calls** (same quotas page). One request with 49 cc/bcc uses 50 of the
  account rate. SA-61 (f53ec15) takes 1 + cc + bcc tokens, all or nothing. Legacy's default of 10 requests/s per user could therefore ask for 500 recipients/s from one key,
  more than the whole 90/s `rl:ses:other` reserve that OTP, test sends and digests share (§9). *Proposed (SA-61,
  detailed in IE-56):* `rl:ses:other` is drawn per recipient, and transactional mail has its own sub-limit inside it
  (for example 60/s), so a busy integrator can't stop officers signing in.
- **Bodies and attachments at rest.** Attachments aren't stored (architecture §8.2). Bodies (in
  `transactional_emails.params`) are nulled and `body_deleted_at` set after 30 days by the **existing `redaction` job**:
  one more step, same 03:00-05:00 SGT budget and heartbeat, 10k rows per transaction. At §9's 1M transactional mails
  a month that is about 33k rows a night, and at most 30 days of bodies in Aurora (about 5-20 GB at 5-20 kB each).
  How long the metadata rows (status, recipient) are kept is SA-61 Q-A3, for the PM.
- **Idempotency key:** a partial unique index on `(user_id, idempotency_key)` in Postgres, no expiry (SA-61 §4.5).
  Not Redis: losing Redis would let a retried request send twice. Rows are never deleted, so the table grows about
  1M rows a month (§9); without bodies, a few GB a year with its indexes. No partitioning needed for years.
- **Metrics:** `tx_email{result=accepted|rejected_blacklist|invalid|rate_limited|ses_error}` (api) and
  `ses_busy{limiter=ses_other}`. Alarms: `ses_error` > 1% of accepted over 15 min (page); `rate_limited` sustained over
  3 periods (notify). No address, key, subject or body in any log line or dimension.

**7. Transactional abuse and deliverability (IE-56; ruled in D-155 (4a), 2460baa).** Sizes for SA-61 §4.7 and the alarms and runbook for
fullstack-engineer-3 (D-154) and ops.

*SES quota split.* SES counts recipients (§1.4 item 6). At the prod quota of 500/s (§9):

| Share | Rate (recipients/s) | Mechanism | Who |
|---|---|---|---|
| Safety margin | 50 | not spent (`usable = 0.9 × quota`, D-028) | nobody |
| Campaigns | 350 | BullMQ global limiter on `send`, 7 chunk jobs/s (D-103) | worker-send |
| `rl:ses:other` | 90 (`SES_OTHER_RATE_PER_S`) | Redis token bucket, burst = one second's worth (`packages/core/src/providers/mail.ts:85-100`) | api, worker-jobs |
| of which reserved for OTP, test sends, digests | 30 (`SES_OTHER_RATE_PER_S − SES_TX_RATE_PER_S`) | what transactional can't reach | api, worker-jobs |
| of which transactional can use | at most 60 (`SES_TX_RATE_PER_S`) | 1 + cc + bcc tokens from both buckets, all or nothing | api `/v1` |

- **As built (FE-120, d79c1c4, f1cea86): two buckets, taken atomically.** A transactional send takes `n` = 1 + cc + bcc
  tokens from `rl:ses:other` (90/s) **and** `rl:ses:tx` (`SES_TX_RATE_PER_S`, default 60, schema minimum 50) in one Lua
  call, all or nothing (`packages/core/src/providers/mail.ts:90-142`). OTP, test sends and digests take from
  `rl:ses:other` only. This has the same effect as the ruled one bucket with a floor (SA-61 3de6013): transactional gets
  at most 60/s, and the rest always keep `SES_OTHER_RATE_PER_S − SES_TX_RATE_PER_S` = 30/s. The reserve is that
  difference, not a separate key: **keep the two in step when the quota changes.** Running out emits
  `ses_busy{limiter=ses_tx}`.
- **Why 30/s is enough for the reserve.** OTP is capped at 3,000 sends per 10 minutes globally (`OTP_GLOBAL_SENDS_PER_10_MIN`,
  `packages/core/src/config.ts:95`, about 5/s on average), test sends are a few per officer click, and the weekly digest
  sends one email at a time (`packages/core/src/delivery/digest.ts:34-41`), so it can't burst. A Monday 09:00 sign-in
  rush plus the digest stays well under 30/s.
- **Why 60/s is enough for transactional.** §9 plans 1M transactional emails a month (about 0.4/s average) with a 50/s
  peak.
- `SES_TX_RATE_PER_S ≥ 50` is enforced by the schema, so a 50-recipient send always fits that bucket. In a low-quota
  account (`SES_OTHER_RATE_PER_S` < 50) the script caps `n` at the rate, so large cc sends pass the limiter and SES
  throttles them (503): an environment limit, never a start-up failure.
- **Per officer.** Legacy's 10 requests/s per officer stays (D-155), but one officer could still fill the whole 60/s with
  10 sends of 6 recipients each. Add a recipient cap per officer, `rl:tx:rcpt:user:<id>`, a token bucket of 30 recipients/s
  with a burst of 50 (so one 50-recipient send always fits). Over it: 429 `rate_limit` with `Retry-After: 1`, like the
  request limit; no row. Two busy integrators can then both be served. Ops raises it per officer with the request limit.
- **When the quota changes,** every number follows the formula: campaigns `floor(0.8 × 0.9 × quota / 50)` jobs/s,
  `SES_OTHER_RATE_PER_S = 0.9 × quota − campaigns`, `SES_TX_RATE_PER_S = SES_OTHER_RATE_PER_S − 30` (not below 50).

*Halt and blacklist for API sends.*
- **Blacklist:** applied as ruled (D-146 (c), SA-61 §4.2): a blacklisted main recipient is 400 and never sent; blacklisted
  cc and bcc are dropped. Hard bounces and complaints from transactional mail already enter `email_blacklist` (D-101 (3)).
- **No auto-halt for transactional.** The 5% halt is per campaign run (D-147 (5)), and an API key has no run to halt. The
  risk is an integrator using the API as a bulk channel to an old address list: no unsubscribe header, no halt, and the
  bounces count against the shared account (which legacy also shares, D-099). Guard rails for wave 2:
  - **Alarms on the transactional configuration sets** (Q-A2 (a) gives them their own reputation metrics): bounce rate
    > 4% or complaint rate > 0.08% over 1 h (page, same levels as §7's account alarms). They fire before the account
    alarm does, and they say the cause is the API, not a campaign.
  - **Who:** ingest emits `tx_hard_bounce` and `tx_complaint` (worker-jobs, EMF, no dimensions, `userId` and `apiKeyId` as
    properties), so a CloudWatch Logs Insights query finds the officer and key in minutes (runbook below).
  - Automatic suspension of an officer's API sends (for example over 20 hard bounces and 5% of accepted in 24 h) is
    **not proposed for wave 2**: no legacy precedent, and it needs a product decision. Raise it if the alarm ever fires
    for real.

*Leaked or abused key: response.*
- **Detect.**
  - `api_key_auth{result=bad_secret}` + `{result=unknown}` > 100 in 5 min: someone is guessing keys or replaying a deleted
    one (notify).
  - `api_key.first_use_new_ip` audit rows: a key used from an IP outside the agency's usual egress.
  - The transactional bounce and complaint alarms above.
  - A sudden rise in `tx_email{result=accepted}` for one key (Logs Insights on the `apiKeyId` property).
  - Optional, outside AWS: a GitHub secret-scanning custom pattern for `pw_[0-9a-f]{16}_[0-9a-f]{64}`, so a key pushed
    to an OGP repository is flagged.
- **Contain**, each effective on the next request (writer lookup, no cache):
  1. the officer deletes the key on the API keys page;
  2. if the officer can't be reached, ops runs audited SQL: `UPDATE api_keys SET deleted_at = now() WHERE id = $1`;
  3. if the officer's account itself is in doubt, `users.disabled_at`, which ends their sessions and every key (D-058);
  4. if one source IP keeps sending, ops adds it to the WAF IP set `ops-blocklist`. This needs a Block rule at priority 0,
     created **now and empty** in Pulumi, so blocking an IP is an IP-set update, not a deploy.
- **Assess.** `transactional_emails WHERE api_key_id = $1 AND created_at > <leak time>`: recipients, statuses, and
  subject and body (kept 30 days). The audit rows give the IPs. The SES events give delivery, bounces and complaints.
  Whether to tell recipients is the agency's and the PM's call.
- **Recover.** The officer creates a new key and updates the integration; the old key stays deleted (soft delete keeps
  the audit trail).

*Bad-key limiter: keyed by IP and client id* (agreed, SA-61 3de6013; a malformed key costs no read and gets no limiter). SA-61's draft counted every 401 against `rl:apikey:bad:ip:<ip>` (30 per
15 min) and then refuses that IP before the lookup. Behind a shared government egress IP (Q-I18), one agency system
retrying with a wrong or expired key would then lock out every other integration behind that IP, valid keys included.
Proposal: key it `rl:apikey:bad:<ip>:<clientId>`. The client id is in the key string, so the gate still runs before the
database read. A wrong secret then locks out only that key from that IP. Random client ids each cost one indexed point
lookup, bounded by the WAF's site-wide per-IP rule (§1).

*Metrics and alarms added by IE-56* (worker-jobs unless stated; in §13): `tx_hard_bounce`, `tx_complaint`;
`ses_busy{limiter=ses_tx}` from `/v1` (alarm like the existing `ses_busy`: > 10 in 5 min means the transactional 60/s
ceiling is being hit); `rate_limited{limiter=transactional_recipients}` (api).

### 1.5 P0 wave 3: uploads, protected email, system emails, landing, docs (IE-58, D-159)

**Ruled in D-164** (738d259), with SA-66..SA-68 as amended. Points still marked *proposed (SA-xx)* were accepted by that
note unless the text says otherwise. Wave 3 adds **one new kind of resource: CloudFront**, for two public, token-free origins (uploaded
images and the docs site). Everything else is a bucket prefix, an SQS queue, IAM, WAF scoping, alarms and config keys.
The per-story Pulumi list is in §13.

**Why CloudFront now, when D-027 kept it off the app.** D-027's reasons were citizen URLs (unsubscribe tokens, unlock
links) whose query strings edge logs would record, TLS ending outside Singapore for personal-data-adjacent pages, and an
edge that buys little for Singapore users. Uploaded images and docs pages carry no token and no personal data in the
URL, and they are public by design once a campaign is sent. What CloudFront buys there is load isolation (below). The
app, the unlock page and attachment downloads stay on the ALB. Caveats, all for the human: an ACM certificate in
`us-east-1` per distribution; CloudFront metrics and any CloudFront WAF live in `us-east-1` (metadata only); and copies
of officer-uploaded images are cached at edges outside Singapore. **Q-I19 answered: the human accepted CloudFront for both (D-163).**

**1. Uploaded images in emails (S-138): public delivery.** An image URL in a sent email must work for years, so it can't
be presigned (7 days at most) and it can't depend on a session.
- **Why not through the api**, like the crest under `/email/*`. Apple Mail Privacy Protection fetches remote images when
  the message is delivered, so fetches follow the send rate: 350 recipients/s × a 300 kB image is about 105 MB/s
  (840 Mbit/s) through two api tasks for the length of a 1M send, competing with officers. Gmail and Apple fetch through
  proxy pools, which the site-wide per-IP WAF rule (50,000 per 5 min, §1) could block mid-campaign. Egress costs the same
  either way ($0.12/GB from the ALB or CloudFront's Singapore group, and CloudFront's first 1 TB a month is free).
- **Distribution `files`**, hostname `files.<app hostname>` (Q-009). Origin: the existing `attachments` bucket through
  **origin access control** (OAC); the bucket policy lets CloudFront read `images/*` only, so any other path is 403. `GET`/`HEAD` only, HTTPS
  redirect, TLS 1.2_2021 minimum, HTTP/2 and 3, price class 200, no standard logs. Managed cache policy
  `CachingOptimized` (no cookies, query strings or headers in the key, so `?x=` can't bypass the cache).
- **Bucket policy:** allow `cloudfront.amazonaws.com` `s3:GetObject` on `images/*` with `aws:SourceArn` = the
  distribution. The existing deny on `GetObject` unless `GuardDutyMalwareScanStatus=NO_THREATS_FOUND` (§1) applies to
  CloudFront too, so an unscanned or infected image is 403 at the edge. `files` key policy: `kms:Decrypt` for
  `cloudfront.amazonaws.com` with the same `aws:SourceArn` and `kms:EncryptionContext:aws:s3:arn` = the bucket.
- **Error caching:** custom error TTL **0 s** for 403 and 404 on this distribution. Otherwise a fetch before the scan
  finishes (a test send, the officer's own preview) caches a 403 for the default 10 s per edge.
- **Response headers policy:** `Cache-Control: public, max-age=31536000, immutable` (overrides origin; every upload is a
  new key, never overwritten); `X-Content-Type-Options: nosniff`; `Content-Security-Policy: default-src 'none'; sandbox`;
  `Cross-Origin-Resource-Policy: cross-origin`; HSTS one year. With `nosniff` and the CSP, a file that isn't an image
  can't run anything even if its type is wrong. Keep both headers. The public gate is the GuardDuty tag alone, so CloudFront can serve
  a clean-tagged object a moment before worker-jobs' signature check marks it `wrong_type` and deletes it (SA-67,
  fdf3a1b). A copy cached in that window is served as the declared image type under `nosniff` and the sandbox CSP, so a
  browser can't render it as anything else. No invalidation is needed: until the row is `ready`, nobody but the
  uploader's own session knows the uuid.
- **Types** *proposed (SA-67)*: PNG, JPEG and GIF only. **No SVG** (it can carry script); no WebP (Outlook for Windows
  doesn't show it). Key `images/<uuid>.<png|jpg|gif>`, extension from the type the api accepted, never the filename.

**2. Attachments (S-036).** The §1 design stands: the api checks `scan_status` and answers with a 302 to a **5-minute
presigned GET** carrying `response-content-disposition=attachment` and `response-content-type=application/octet-stream`.
Downloads are citizen clicks, not automatic fetches, so the ALB carries them easily, and the link stays in-region.
- Key `files/<uuid>`. The officer's filename lives only in Postgres: CloudTrail data events keep keys for 400 days, and
  filenames like `Tan_Ah_Kow_payslip.pdf` are personal data. *Proposed (SA-67):* the email link carries no filename
  either (legacy put it in the path, `legacy/backend/src/core/routes/common-attachment.routes.ts`), because paths, unlike
  query strings, aren't masked in WAF logs. The 302 sets the download name RFC 6266 style (`filename*=UTF-8''…`). Legacy
  wrote the raw name into an `inline` header with the officer's own content type
  (`legacy/backend/src/core/middlewares/file-attachment.middleware.ts:150-154`): not repeated.
- *Proposed (SA-67):* not under `/v1`, which is the Bearer-key public API. A path like `/a/<id>` on `APP_ORIGIN`.
- The api needs `s3:GetObject` on `attachments/files/*` (presigning) plus `kms:Decrypt` on `files`. It has no read on
  `images/*`.

**3. Upload path (both kinds).** As CSVs (§1.1): the browser PUTs straight to S3 with a presigned URL, so no file
crosses the ALB, the WAF or an api task.
- `Content-Length` signed, as §1.1 (S-036 cap 50 MiB; image cap *proposed (SA-67)* 5 MiB).
- **`Content-Type` signed too**, unlike CSVs: presign with `getSignedUrl(client, command, { expiresIn: 300,
  signableHeaders: new Set(['content-type']) })` (`RequestPresigningArguments`, `@smithy/types`). S3 then refuses a PUT
  whose type differs from the one the api accepted, so the stored type is the one CloudFront serves. FE-138 proves it on
  SeaweedFS as §1.1 did for size: a PUT with another `Content-Type` gets 403. Attachments are always signed as
  `application/octet-stream`; their real type check is server-side.
- After the scan passes, worker-jobs reads the first bytes (`Range: bytes=0-4095`, SA-67 §4; text attachments are checked as UTF-8 without NUL) and checks the magic number matches the
  type, so a mislabelled file is refused before the officer can use it.
- Bucket CORS on `attachments`: origin = the app origin, `PUT`, header `content-type`, max age 3000, **no exposed
  headers** (single PUT; the old `ETag` note in §1 was for a multipart plan that isn't happening).
- CSP `connect-src` adds the bucket's regional origin, derived from the presigner as `uploadsOrigin` is
  (`apps/api/src/app.ts:73`).
- Per-officer limits in Redis `rl:*` *proposed (SA-67)*: 100 images and 20 attachments a day, 1 GiB in total. They cap
  what one stolen session can turn into free public hosting.

**4. Malware scanning (D-006, D-163): GuardDuty Malware Protection for S3.** The human asked for it by name (D-163).
- **What is protected.**
  - One protection plan, on the **`attachments` bucket**, covering the whole bucket, i.e. both `images/` (S-138) and
    `files/` (S-036). Images are scanned too, because a file can be a valid image and malware at once.
  - Tagging is on: GuardDuty writes the object tag `GuardDutyMalwareScanStatus` = `NO_THREATS_FOUND`, `THREATS_FOUND`,
    `UNSUPPORTED`, `ACCESS_DENIED` or `FAILED`.
  - Quotas: 100 GB per object (S-036's cap is 50 MiB), 25 protected buckets per account
    (`docs.aws.amazon.com/guardduty/latest/ug/malware-protection-s3-quotas-guardduty.html`).
  - **Not protected: the `uploads` bucket** (recipient CSVs and, since D-177, the Singpass recipient file, §1.1, §1.6 d). Those files are parsed as
    text by `jobs:import`, never served or mailed, and deleted after the import. Scanning them would add cost and a delay
    to every import for no reader. The human ruled no plan on `uploads` (D-164).
- **The GuardDuty role** (`postwoman-<env>-guardduty-malware-s3`), per
  `docs.aws.amazon.com/guardduty/latest/ug/malware-protection-s3-iam-policy-prerequisite.html`:
  - Trust: `malware-protection-plan.guardduty.amazonaws.com`, `sts:AssumeRole`.
  - Permissions:
    - `events:PutRule`, `DeleteRule`, `PutTargets`, `RemoveTargets` on `rule/DO-NOT-DELETE-AmazonGuardDutyMalwareProtectionS3*`
      (condition `events:ManagedBy = malware-protection-plan.guardduty.amazonaws.com`), and `events:DescribeRule`,
      `ListTargetsByRule` on the same rules;
    - `s3:GetObject`, `GetObjectVersion`, `GetObjectTagging`, `GetObjectVersionTagging`, `PutObjectTagging`,
      `PutObjectVersionTagging` on `attachments/*`;
    - `s3:PutBucketNotification`, `GetBucketNotification`, `ListBucket` on the bucket;
    - `s3:PutObject` on `attachments/malware-protection-resource-validation-object` only;
    - `kms:Decrypt` and `kms:GenerateDataKey` on the `files` key with `kms:ViaService = s3.ap-southeast-1.amazonaws.com`.
  - The `files` key policy allows the role the same. No app role gets any GuardDuty permission.
- **Not clean unless proven clean.** Two independent gates:
  - **S3:** the bucket policy denies `s3:GetObject` (to every principal except the GuardDuty role, including the api's
    presigned downloads and CloudFront) unless `s3:ExistingObjectTag/GuardDutyMalwareScanStatus` equals
    `NO_THREATS_FOUND`. An object with no tag yet (scan pending, lost or never run) or any other value can't be read. It
    also denies `s3:PutObjectTagging` and `s3:PutObjectVersionTagging` to everyone but the GuardDuty role, so the tag
    can't be forged, and copies must never carry source tags.
  - **App:** `files.status` (SA-67 §5, bde93bc). The row is made at presign as `pending`. Only `ready` (a clean scan
    **and** a matching signature) lets the officer insert the image or link, lets a test or send go out, or lets
    `/a/<id>` redirect. `infected`, `unsupported` (for example a password-protected archive), `scan_failed` (`FAILED`,
    `ACCESS_DENIED`), `wrong_type`, `abandoned` (no object an hour after presign) and `removed` are final and not usable.
    [IE-59] A row with no scan result **20 minutes after presign** becomes `scan_failed` (aba27e2): the PUT URL lasts 5 minutes, so that is at least 15 minutes after the object arrived, and no `HeadObject` date is needed. A GuardDuty outage then
    shows as an alarm and an error to the officer, not as "Checking…" for ever.
- **How the result reaches the app.**
  - EventBridge rule (default bus) on `source = aws.guardduty`, `detail-type` in [`GuardDuty Malware Protection Object
    Scan Result`, `GuardDuty Malware Protection Post Scan Action Failed`], filtered on
    `detail.s3ObjectDetails.bucketName` = this bucket. Event shapes:
    `docs.aws.amazon.com/guardduty/latest/ug/monitor-with-eventbridge-s3-malware-protection.html`.
  - Fields read: `detail.s3ObjectDetails.bucketName`, `.objectKey`, and `detail.scanResultDetails.scanResultStatus`.
    `detail.scanStatus` is `COMPLETED`, `SKIPPED` (with `UNSUPPORTED` or `ACCESS_DENIED`) or `FAILED`, and nothing needs
    to read it. Our keys are a uuid and an extension, so key encoding can't matter.
  - **Post Scan Action Failed** means GuardDuty scanned the object but couldn't write the tag (a role or tag-limit
    problem). The S3 gate then refuses the object for ever, so worker-jobs sets `scan_failed` (it alarms).
  - **The tag can land after the event.** The magic-byte `Range` GET runs as worker-jobs' role, through the tag gate. A
    403 there means "not tagged yet": leave the row `pending` and let the reconciler retry. The 15-minute rule ends it.
    So a `ready` row also proves the tag exists.
  - The rule targets SQS **`scan-results`** (SSE-KMS `data`, visibility 60 s, retention 4 days, receive wait 20 s;
    redrive to **`scan-results-dlq`**, 14 days, at maxReceiveCount 5). The queue policy allows `sqs:SendMessage` from
    `events.amazonaws.com` with `aws:SourceArn` = the rule. The `data` key policy lets `events.amazonaws.com` use it.
  - worker-jobs long-polls the queue, the same consumer pattern as `provider-events` (§6.2). It maps the event's
    `scanResultDetails.scanResultStatus` and the object key to the row and updates only `WHERE status = 'pending'`, so
    a redelivered event changes nothing. For a clean object it then makes item 3's magic-byte check.
  - **Backstop:** the reconciler reads `GetObjectTagging` for rows `pending` for over 5 minutes (it needs `s3:ListBucket`, or a missing object answers 403, not `NoSuchKey`) and applies the tag,
    so a lost event costs minutes, not the upload.
- **Local stand-in (dev and tests). No GuardDuty, same code path.**
  - Compose's ElasticMQ (`docker-compose.yml`, service `sqs`) gets the `scan-results` queue beside `provider-events`.
  - A **fake scanner** runs only when `SCANNER=fake`, a config key that production refuses, like `SQS_ENDPOINT`. SA-67's flow has no completion call (the row is made at presign), so the fake polls: every second it
    `HeadObject`s the objects of `pending` rows, and when one has arrived it tags the SeaweedFS object and sends a
    GuardDuty-shaped scan-result event to the local `scan-results` queue, and worker-jobs consumes it exactly as in AWS.
    The result is chosen by content: the EICAR test string gives `THREATS_FOUND`, a file whose name contains
    `unsupported` gives `UNSUPPORTED`, and anything else gives `NO_THREATS_FOUND`. An optional delay (a few seconds by
    default) lets the "Scanning" state show in the UI.
  - Unit and int tests use the same event shape: a captured sample event, fixtures for each status, a missing event that
    the reconciler heals, and a redelivered event.
  - **SeaweedFS doesn't enforce the tag-condition bucket policy**, so locally only the app gate is tested. Staging must
    prove the S3 gate once: GET an unscanned image through CloudFront (403), the EICAR file (403 after the scan), and a
    clean image (200).
- **Metrics and alarms** (worker-jobs; no dimension beyond `result`, upload id as a property):
  - Metrics: `upload_scan{result=ready|wrong_type|infected|unsupported|scan_failed|abandoned}` (SA-67's final states) and
    `upload_scan_wait_ms` (upload finished to result).
  - Alarm: `infected` > 0 (notify security; the object is already unreadable and worker-jobs deletes it, item 5).
  - Alarm: `scan_failed` > 0 in 15 min (notify; usually a KMS or role mistake, or GuardDuty
    trouble).
  - Alarm: `upload_scan_wait_ms` p95 > 300,000 (notify).
  - Alarm: SQS `scan-results` oldest message > 5 min, and `scan-results-dlq` > 0 (notify).
- **Cost:** $0.09 per GB scanned plus about $0.215 per 1,000 objects, after a free 1 GB and 1,000 objects a month
  (`aws.amazon.com/guardduty/pricing`; these are us-east-1 figures, Singapore isn't shown, so verify). At 20,000 uploads
  and 50 GB a month, about $9.
- **Rejected:** ClamAV on Lambda or Fargate. It needs signature updates through the NAT, a scaling story and patching,
  to save a few dollars.

**5. Lifecycle and retention.** D-022's 30-day rule is about recipient data, not campaign content. The content rules are:
- **Kept, all of them, in wave 3** (SA-67 §8, Q-U3 ruled in D-164; I withdrew my 7-day deletion of never-referenced uploads in IE-59).
  "Referenced" can't be seen for images used only in protected Message B, which is encrypted in the browser (encrypted on the server under
  D-177, but still not readable by a cleanup job without `Decrypt`, §1.6), and a wrong
  delete breaks mail already sent. Deleting or duplicating a campaign never touches objects; a duplicate points at the
  same key. Storage is cheap (500 GB is about $12 a month), and the daily per-officer limits bound growth. A cleanup with
  recorded references can be a later story.
- `abandoned` rows have no object (the presign expired unused), so they cost nothing in S3.
- **Infected:** worker-jobs deletes all versions on `THREATS_FOUND`, after recording an audit row. Lifecycle backstop
  filtered on tag `GuardDutyMalwareScanStatus=THREATS_FOUND`: expire current and noncurrent versions after 1 day.
- Versioning stays on. Noncurrent versions expire after 30 days, so a delete is final within a month.
  `AbortIncompleteMultipartUpload` 1 day.
- **Takedown runbook** (an image found abusive after sending): ops deletes every version of the key, creates a
  CloudFront invalidation for `/images/<key>`, and the app marks the row removed. Emails then show a broken image.

**6. Allow-list and CSP (S-033).** `IMAGE_HOSTS` is a compile-time list (`packages/contracts/src/images.ts:9`), but the
files hostname differs per environment. New config key **`FILES_PUBLIC_ORIGIN`** (api and both workers), for example
`https://files.<app hostname>`. It joins the S-033 allowed hosts in the editor check and the renderer, the app CSP
`img-src` (`apps/api/src/app.ts:74`) and the preview CSP `img-src`. Locally it points at SeaweedFS (`http://localhost:8333/attachments`) with an `anonymous` read identity
(`docker/seaweedfs/s3.json`, aba27e2). That identity covers the whole bucket, so locally `files/*` is readable too and only
the app gate applies; in AWS only CloudFront reads `images/*`, and the tag gate holds; production refuses an `http:` value. The browser runs the S-033 check too, and one image serves every environment, so a `VITE_*` build-time value can't carry the host: the api hands it to the SPA at run time (a field on the session response or a `<meta>` that `spa.ts` writes into `index.html`; FE-138 picks). The renderer accepts only `<FILES_PUBLIC_ORIGIN>/images/…`, so an
attachment key can't be embedded as an image.

**7. The citizen message page (was protected email unlock; D-177, ADR 0006 §6, S-149 at 06cb93c).** The password unlock
(PBKDF2 in the browser, `POST /api/protected/kdf` and `/unlock`, the per-message lock, `protected_unlock` metrics, the
`pw-files-origin` meta) was removed in S-149. Login, limits, WAF, KMS and alarms are now in §1.6. What stays here is the
page and its message frame, which `unlock` serves at `/p` (ALB rule, §1.6 c). Until S-146 moves it, the policy lives in
`apps/api/src/protected-page.ts` (`unlockCsp`).
- **Page CSP, as built** (headers on every `/p` page, with `Cache-Control: no-store`, `Referrer-Policy: no-referrer`,
  `X-Robots-Tag: noindex`):
  `default-src 'none'; script-src 'self'; font-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' <the IMAGE_HOSTS over https> <FILES_PUBLIC_ORIGIN>/; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' <Singpass origin>`.
  - **`form-action` adds the Singpass origin (S-146, d3967ec).** The Log in form's 303 goes to Singpass, and Chromium
    applies `form-action` to the redirect target too.
  - **Gone in S-149:** `worker-src` and `connect-src`. With no derivation worker and no fetch, the pages are plain forms
    (`form-action 'self'`), and sanitising happens on the server, so `default-src 'none'` now blocks both.
  - **`FILES_PUBLIC_ORIGIN` stays in `img-src`** (ADR 0006 A11). The page no longer reads it at run time, but the
    `srcdoc` frame inherits this policy and Message B may show uploaded images (item 6). So `unlock` needs the plain env
    `FILES_PUBLIC_ORIGIN` like the api (§13).
  - No `data:` images (S-033), and nothing from another origin except images.
- **Script and CSS:** the frame-sizing script and the page CSS, from this origin under `/p/assets/` (ADR 0006 §6, served by
  `unlock`, so the ALB rule and `script-src 'self'` cover them). Hashed names stay `immutable`, and nothing else is cacheable.
- **Message frame (D-165), unchanged:** `sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"`, so the page
  can size the frame to the message. Three things keep that safe:
  - **`allow-scripts` is never added.** With `allow-same-origin` it would let the message script the parent and remove
    its own sandbox. A test asserts the exact sandbox value (M12 e2e, kept in S-149).
  - **Every link in Message B gets `rel="noopener noreferrer"`** (sanitiser), so a page it opens outside the sandbox
    can't reach `window.opener` (reverse tabnabbing). The parent's `no-referrer` is inherited by the `srcdoc` document.
  - **Two policies apply to the frame.** A `srcdoc` document gets the parent's CSP **and** its own `<meta>` policy
    (`frameCsp` in `packages/templating/src/unlock.ts`): `default-src 'none'; img-src <IMAGE_HOSTS> <FILES_PUBLIC_ORIGIN>/
    <APP_ORIGIN>/email/; style-src 'unsafe-inline'`. Both must list the same image hosts and `FILES_PUBLIC_ORIGIN`, or
    uploaded images break inside the frame only.
- **Ids stay out of paths:** the link is `/p?id=<link_id>`. Query strings are masked in WAF logs and dropped by the app
  logger, as for `/unsubscribe?t=` (D-147).
- **No WAF change** for the page itself. The `/p/` rule (§1.6 c) covers login and callback.
- **History:** legacy had no limit at all on `POST /protect/:id` (`legacy/backend/src/core/routes/protected.routes.ts`).
  The superseded password design is in SA-66 (`notes/system-architect-wave3-protected.md`) and in this file's git
  history before IE-63.

**8. System emails against the D-155 (4a) split (S-058, S-081).**
- Both are sent like the weekly digest: through **`rl:ses:other`** (never `rl:ses:tx`), with `RECIPIENT_ALLOWLIST`, the
  configuration set **`pw-<env>-no-tracking`**, from worker-jobs, one email at a time. Tags `kind=completion` and
  `kind=api_key_expiry` (and the ids as tags), so ingest and the `ses_events{kind}` metric tell them apart.
- **No number in §1.4 item 7 moves.** S-058 sends one email per run that finishes, halts or fails to start (D-022), to
  the officer (campaigns have no notification contacts; only API keys do): a few hundred a day at most. S-081
  sends one daily batch of a handful. Both sit inside the 30/s reserve with OTP, test sends and the digest.
- *Proposed (SA-68):* worker-send never sends the completion email itself. [IE-59] I withdraw my after-commit
  `jobs:notify` idea: BullMQ job ids can't contain `:` (arch §6.2), and a lost Redis job would lose the email.
  SA-68's Postgres marker polled by worker-jobs is more durable; it needs only the job heartbeat. Bounces
  from officer and contact addresses enter `email_blacklist` as OTP bounces do (D-101 (3)).
- No new IAM: worker-jobs already holds `ses:SendEmail` on the identity and the no-tracking set (wave 1 digest).
- **Restore (§8):** after a point-in-time restore, runs that ended between the restore point and the incident have
  `notified_at` null again, so their owners get a second completion email. That is acceptable, and the restore runbook
  says so. Scheduled campaigns held by `SEND_STARTS_PAUSED` email their owners "hasn't started" after 15 minutes, which is
  true.

**9. Expiry-reminder schedule (S-081).** Legacy ran a Lambda at 00:00 UTC (08:00 SGT) and matched keys whose expiry day
was exactly 28, 14, 3 or 1 days away (`legacy/sst/stacks/MyStack.ts:20-23`,
`legacy/sst/packages/functions/src/cron-jobs/api-key-expiry/cron.ts`), so a day the job missed was a reminder lost.
- A BullMQ job scheduler **`api-key-expiry`** on worker-jobs, pattern `0 8 * * *`, `tz: 'Asia/Singapore'`, re-upserted
  with the others every 5 minutes (§1.4 item 2). No EventBridge, no Lambda, no API key.
- SA-68 §8: send the current stage (28, 14, 3, 1) when it is lower than `api_keys.reminded_days`, then set that column,
  instead of matching an exact day. One column, no table. A missed day then sends late instead of never, and a re-run sends nothing twice.
- Heartbeat `job_heartbeat{job=api_key_expiry}` after each run; alarm when missing for 26 h (notify; missing data
  breaching). Failures already raise `job_failed`.

**10. Landing page at `/` (S-100).** No infra change: the api serves the same `index.html` (`no-cache`) and hashed
`/assets/*` (immutable) for every visitor (§1 `web` row).
- **CSP:** the app CSP covers it. Images and illustrations ship in the build, not from another host; no third-party
  script, font or analytics. A video or map embed would need a CSP change through the PM.
- **Counter** (F-90, D-159 (g) "only if cheap"). Legacy summed `statistics.sent` on every page view, unauthenticated, with
  no cache (`legacy/backend/src/core/middlewares/stats.middleware.ts:11`,
  `legacy/backend/src/core/services/stats.service.ts:285`). It is cheap if the number is computed by a job, not a visit:
  worker-jobs sums the campaign stats shards' sent-to count (accepted + delivered + opened + complained, SA-69) once an
  hour into Redis `stats:sent_total`. Transactional mail isn't in the shards and isn't counted; the label's wording is the
  PM's. a public `GET /api/stats` reads that key
  and answers `Cache-Control: public, max-age=600`. Missing key: answer without the number, never compute it inline. The
  site-wide WAF rule covers the endpoint; no rule of its own. **Not built (c1073580):** the landing page shipped
  without a counter, so there is no `/api/stats`, no `stats:sent_total` and no hourly job. The above is the plan if
  the counter is ever asked for.
- Budget: §1.2 (16); as built, §1.2 (17).

**11. Docs site (S-103, Fumadocs).** Two options; **(b) ruled** (D-164).
- (a) **The api serves the static export** at `/guide/*` from its image, like the SPA: no new resource or hostname. But a
  Next.js static export puts the page data in inline `<script>` tags, so `/guide/*` would need `script-src
  'unsafe-inline'` on the origin that holds the officer's session cookie (`__Host-pw_sess`, path `/`). An XSS in a docs
  page could then call `/api` as the officer. Docs changes would also need an app deploy.
- (b) **S3 + CloudFront on `guide.<app hostname>`** (Q-009). Legacy's guide was a separate site too
  (`https://postman-v1.guides.gov.sg/`, `legacy/frontend/src/locales/en/messages.po:256`).
  - Bucket `docs` (Block Public Access, SSE-S3: public content, no CMK needed, versioning off); OAC; default root object
    `index.html`.
  - A CloudFront Function on viewer request adds the index file to directory paths only. Build with
    `trailingSlash: true`. S3's REST origin doesn't resolve directory indexes. **Leave any path whose last segment has
    a dot alone**: `/search.json`, `/_next/static/*`, `/images/guide/*.png`, and the RSC payloads `/path/index.txt` and
    `/path/__next.*.txt` must reach S3 as they are. So: URI ends in `/` → append `index.html`; last segment has no `.`
    → append `/index.html`; else unchanged (IE-61). Viewer-request functions see the URI without the query string,
    so the router's `?_rsc=` doesn't matter.
    ```js
    function handler(event) {
      var r = event.request, u = r.uri;
      if (u.endsWith('/')) r.uri = u + 'index.html';
      else if (u.slice(u.lastIndexOf('/') + 1).indexOf('.') === -1) r.uri = u + '/index.html';
      return r;
    }
    ```
  - Custom error response: 403 and 404 → `/404.html` with status 404 (OAC without `ListBucket` returns 403 for a missing
    key).
  - Cache: managed `CachingOptimized`. CI uploads in two passes: `_next/static/*` (hashed names) with `Cache-Control:
    public, max-age=31536000, immutable`, then **everything else** with `max-age=0, must-revalidate`, then invalidates
    `/*`. One path, within the 1,000 free a month. "Everything else" is not just HTML and `search.json`: the export
    also has unhashed `index.txt` and `__next.*.txt` RSC payloads in every page directory (the client router fetches
    `/path/index.txt` on navigation), `/images/guide/*.png` and `/sg-crest.png`. A long max-age on any of those would
    serve old content after a deploy (IE-61). Upload `.txt` as `text/plain` (the `aws s3 sync` default): the Next
    router accepts only `text/x-component` or `text/plain`, and on anything else falls back to a full page load.
  - Response headers policy: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';
    img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none';
    frame-ancestors 'none'`, plus HSTS, `nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.
    `'unsafe-inline'` is acceptable here: the origin has no cookies, sessions or forms.
  - Search must be static: Fumadocs' prebuilt index, fetched same-origin. There's no server for its search route.
  - Images unoptimised (`images.unoptimized: true` for export), screenshots from the e2e suite compressed. Export about
    20 MB at most; FE-146 reports the size and IE-61 checks it.
  - **Checked (IE-61 docs half, 2026-12-19, build of `apps/docs` after 06936f26 with the 7 screenshots then present
    in `apps/docs/public/images/guide/`, uncommitted, more may land):**
    - **Size: pass.** `out/` is 6.6 MB, 139 files: 23 HTML, 84 TXT (RSC), 19 JS, 1 CSS, 3 WOFF2, 8 PNG, 1 JSON.
      Largest: `sign-in-code.png` 1.03 MB, `campaign-checklist.png` 0.64 MB, `search.json` 0.24 MB, the biggest JS
      chunk 0.23 MB, `api/transactional/index.html` 0.12 MB. The other five screenshots are 30-55 kB each. The two big
      ones are 1280 px full-colour PNGs; compress them (pngquant or WebP) the way the other five are. That isn't a
      budget failure; it is what one page costs on a slow line.
    - **Cache rule: pass with the two-pass rule above.** The first text ("HTML and the search index") missed the
      `.txt` payloads and the images. Fonts and CSS are under `_next/static/` and get immutable.
    - **Directory rewrite: fixed in the text above.** The first text rewrote every `/path` without saying that paths
      with an extension must pass through; `/search.json` would have become `/search.json/index.html` and search
      would 404.
    - **CSP: pass.** No `src`, `srcset`, stylesheet, preload or font from another origin in any page; the only
      `preconnect` is `/`. Fonts are self-hosted (`_next/static/media/*.woff2`, `url(../media/...)` in the CSS). No
      inline event handlers, no `iframe` or `object`, no `data:` URIs, no `eval` or `new Function`, no workers. Inline
      `<script>` tags, a `<style>` tag and `style=` attributes are covered by the `'unsafe-inline'` on script-src and
      style-src. Search fetches `/search.json` same-origin. Links out (go.gov.sg, open.gov.sg, tech.gov.sg,
      `https://email.postman.gov.sg`, `mailto:`) are navigation, not loads.
    - **404: pass.** `out/404.html` exists (also `out/404/index.html`, same bytes), so the 403/404 → `/404.html`
      rule works. Upload `404.html` with the no-cache header like other HTML.
    - **Paths: pass.** `out/api/keys/index.html` exists and holds `id="rotate"` once, so
      `${GUIDE_URL}/api/keys/#rotate` resolves through the function (D-206).
  - Deploy: a CI OIDC role **`docs-deploy`** (§4.2) with `s3:PutObject`, `s3:DeleteObject` and `s3:ListBucket` on `docs`
    and `cloudfront:CreateInvalidation` on that distribution only. Staging and prod; dev doesn't need one. Trust:
    `sub = repo:pregnantboy/postwoman:environment:docs-<env>` (§4.2; the environment name is a proposal), so only
    the docs job in that GitHub Environment can assume it; prod's environment accepts `main` only.
  - **Build switch (S-158):** the docs build follows the stack's `singpassVerifiedEmail`. For an environment with it
    on, build with `SINGPASS_VERIFIED_EMAIL=true next build` (in `apps/docs`), which keeps the Singpass-verified email
    page and its mentions. While it is off, leave the variable unset, and the guide leaves them out.
  - **Go-live (PM ruling for IE-62, 2026-11-29; D-206):** in prod the `guide` distribution and a docs deploy that has
    `/api/keys/#rotate` go live **before the first api and worker deploy**, with `GUIDE_URL=https://guide.<app
    hostname>`. If that slips, the `api_key_expiry` job stays off until the guide is live (§13 wave 3 item 7).
  - No WAF on this distribution (static, Shield Standard). A CloudFront `BytesDownloaded` alarm in `us-east-1` notifies
    on more than 100 GB in a day, for both distributions.

**12. Cost (prod, added to §10).** CloudFront: 1 TB and 10M requests a month free, then $0.12/GB and $0.012 per 10,000
HTTPS requests (`aws.amazon.com/cloudfront/pricing/pay-as-you-go`). If every one of 11M monthly emails carried a
150 kB image, that's about 1.6 TB, about $75; a realistic share is under the free tier. Docs: about $0. GuardDuty
scanning: about $10. SQS, EventBridge and the CloudFront Function: under $1. So **$10-85 a month**, mostly images.

### 1.6 Singpass-verified email: keys, audit, Singpass connectivity (IE-63, D-177, D-178, D-179)

**Draft, cross-reviewed with ADR 0006 (c400e11); not ruled.** D-177 replaces password-protected email with
Singpass-verified email. D-178 decides four things:
- the server encrypts each message under KMS with one data key per message;
- it keeps only a keyed hash (MAC) of each NRIC or FIN;
- the keys live in a separate account;
- the operator is trusted.

D-179 clarifies who may use the keys (below). This section covers the infrastructure.

**Launch without it (D-211, D-217).** The app stack has a switch, `singpassVerifiedEmail`, false until S-139, S-140,
S-141 and S-156 pass. Off, the stack builds none of this section's app-account parts: no `unlock` service, roles,
secrets or target group; no `/p`, `/p/*` or `/.well-known/jwks.json` rule (those paths reach the api); no Singpass WAF
rule; no key-account statements on worker-jobs; no `kms` endpoint; no `keysProjectInputs` output; and no KMS setting in
any task. So the key accounts and the `keys` project are not on the launch path. On, it builds everything below, and
only worker-jobs and unlock get `KMS_MSG_KEY_ARN` and `KMS_MAC_KEYS` (D-219, reversing D-217 (2); the app checks them
for those two only since 30262a6d). On also sets `SINGPASS_VERIFIED_EMAIL=true`, the app side of the switch (S-158),
on api, both workers and unlock; off leaves it unset, which the app reads as off. The app still requires the two key ARNs on worker-jobs whatever the switch says, so
with the switch off worker-jobs starts only once the app's S-158 switch skips those checks; fullstack-engineer builds
S-158 first (D-218 (4)). The message format, data model,
login flow, expiry and local fake Singpass are ADR 0006's (system-architect).

It replaces legacy's browser-encrypted, password-unlocked message (`legacy/frontend/src/services/crypto.service.ts`,
`legacy/backend/src/core/services/protected.service.ts`, `legacy/backend/src/core/routes/protected.routes.ts`). It
**supersedes §1.5 item 7**: the password unlock route, its limits, its WAF rule and the PBKDF2 notes. The message-frame
rules there (sandbox, inner CSP, `no-referrer`) carry over unchanged to the citizen pages.

**Singpass facts.** I can read AWS pages only. The Singpass details here come from ADR 0006, whose author read
Singpass's FAPI 2.0 integration guide on 2026-11-24:
- PAR, PKCE `S256`, DPoP and `private_key_jwt`;
- a JWE ID token with `sub_attributes.identity_number` under scope `user.identity`;
- a public JWKS that answers within 3 s, rotated at least yearly;
- no TLS pinning;
- `request_uri` and the authorisation code each live 60 s.

Points still unconfirmed are marked *(confirm, ADR 0006)*.

**What the app account may do (D-179).** Import roles generate data keys and MACs. Only the `unlock` role decrypts. No
app role can change, disable, delete or grant a key. Every KMS call is a CloudTrail **management** event, so no trail
may exclude `kms.amazonaws.com`.

**a. KMS key layout and the key account**

- **Accounts.** Two key accounts in the organization, with no workloads in either:
  - `postwoman-keys-nonprod` holds separate keys for dev and staging;
  - `postwoman-keys-prod` holds the prod keys.

  Staging exercises the same cross-account path as prod: key policy by role ARN, `aws:SourceVpce`, the key-account
  alarms, and the break when a role is replaced.

  Root credentials are removed from both accounts through IAM's centralised root access for member accounts
  (`docs.aws.amazon.com/IAM/latest/UserGuide/id_root-user.html`). Keep the root email and phone number valid: AWS
  Support recovers an unmanageable KMS key only after confirming through the root user's phone (same page).

  Humans get `ReadOnly` there, plus `BreakGlass` (§4.1: owner only, alarmed, D-209).
- **Two keys per environment.** Both are single-Region in `ap-southeast-1`, with AWS-generated material. Names follow
  ADR 0006 §5:

  | Key (alias) | Spec | Used for | Rotation |
  |---|---|---|---|
  | `alias/pw-<env>-msg` | `SYMMETRIC_DEFAULT` | Wraps each message's data key: `GenerateDataKey` at import, `Decrypt` at open | Automatic, every 365 days |
  | `alias/pw-<env>-nric-mac` | `HMAC_256` | MAC of each normalised NRIC or FIN: `GenerateMac` at import and at login | None (see below) |

- **Why a KMS HMAC key and not a secret.** There are only about 10^8 NRICs and FINs. A leaked MAC secret plus a
  database dump gives back every NRIC offline in seconds. A non-exportable KMS key turns every guess into a logged,
  counted KMS call made from inside our VPC.
- **Encryption context** (agreed with system-architect after ADR 0006 c72f710): `{"pw_purpose": "singpass-message",
  "pw_msg": "<internal row id>"}`.
  - The row has an internal `id bigint` and a separate `link_id uuid` that goes in the URL. The context carries only
    the internal id. CloudTrail writes the context in clear in both accounts, so it gets a per-message audit key without
    any link id, which keeps §1.5 item 7's rule that no log holds a link id.
  - The import reserves each chunk's internal ids from the sequence before encrypting, so `pw_msg` exists at
    `GenerateDataKey` time (ADR 0006 d070d74).
  - **First open is recorded (D-188).** After a successful decrypt, `unlock` sets the message's first-open time once.
    The owner sees who opened (recipient email) and when, never the NRIC or FIN. ADR 0006 §6a (31a285c):
    - one column, `singpass_messages.first_opened_at`, with no audit row and no opens table;
    - written on the writer by `UPDATE … SET first_opened_at = now() WHERE id = $1 AND first_opened_at IS NULL`;
    - best effort: a failure still shows the message and counts in `singpass_open_record_failed`. Alarm: > 0 in
      15 min → notify, not page;
    - a set-once trigger that refuses to change a non-null value (ADR 0006 d2c17a1);
    - the opener's email goes with the 30-day redaction (D-190); after that the owner sees totals and first-open times
      only.
    There is still no `audit_log` row per open, and KMS and CloudTrail are unchanged.
  - **What a database-only breach now exposes.** Before D-188 it gave ciphertexts, MACs and recipient emails (while
    unredacted). It now also gives first-open times for every message, and **within the 30 days that delivery data is
    kept (D-022), which email opened which campaign's message and when**. It still
    gives no message content (KMS) and no NRIC or FIN (KMS HMAC). The human accepted this in D-188.
  - The context never holds an NRIC, a FIN or a MAC.
  - **HMAC keys take no encryption context**: `GenerateMac` has no `EncryptionContext` parameter, so the context
    conditions sit on `msg` only. `nric-mac` is limited by principal, `kms:MacAlgorithm` and
    `aws:SourceVpce`.
  - **CloudTrail does not log `GenerateMac`'s `Message`** (the NRIC). The documented event's `requestParameters` holds
    only `macAlgorithm` and `keyId` (`docs.aws.amazon.com/kms/latest/developerguide/ct-generatemac.html`), and KMS
    leaves plaintext parameters out of its log entries (`…/logging-using-cloudtrail.html`). The MAC result isn't logged
    either, since KMS omits the response of every cryptographic operation. So CloudTrail is not an NRIC sink, and no
    pre-hash is needed.
  - The key names have no `:`, so CloudWatch Logs JSON filters can select them: property selectors take letters,
    digits, `-` and `_` (`docs.aws.amazon.com/AmazonCloudWatch/latest/logs/FilterAndPatternSyntax.html`). The names are
    permanent once data exists.
- **AES-GCM additional data binds the MAC** (IE review R1, taken in ADR 0006 c72f710 §2). The AAD binds the internal
  id, `link_id`, `mac_key` and the 32 `id_mac` bytes (exact layout in the ADR).
  - Anyone who can write `singpass_messages` could otherwise point a victim's row at their own MAC and then open it with
    their own Singpass login. That attacker could have code execution in the api (which holds `server_user`, D-050) or
    a SQL injection anywhere.
  - With the MAC bound, the swap makes decryption fail, and only worker-jobs can create new ciphertexts.
- **Key policy for `msg`.** Principals are named by exact role ARN. Neither the app account root nor
  `*` is ever allowed.

  | Sid | Principal | Actions | Conditions |
  |---|---|---|---|
  | `KeyAccountRoot` | `arn:aws:iam::<keys acct>:root` | `kms:*` | None. This keeps the key manageable if a role is lost. The SCP below decides who in the key account may manage it; `DenyUseExceptAppRoles` stops anyone there from using it |
  | `Import` | `arn:aws:iam::<app acct>:role/postwoman-<env>-worker-jobs` | `kms:GenerateDataKey` | `kms:EncryptionContext:pw_purpose = singpass-message`; `ForAllValues:StringEquals kms:EncryptionContextKeys = [pw_purpose, pw_msg]`; `aws:SourceVpce = <app kms endpoint>` (staging, prod) |
  | `Open` | `…:role/postwoman-<env>-unlock` | `kms:Decrypt` | The same three conditions |
  | `DenyUseExceptAppRoles` | `*` | `kms:Decrypt`, `kms:ReEncrypt*`, `kms:GenerateDataKey*`, `kms:GenerateMac`, `kms:VerifyMac` | **Deny** unless `aws:PrincipalArn` is the worker-jobs or unlock role ARN (D-217 (4)). Without it, `KeyAccountRoot`'s `kms:*` plus an admin IAM policy (`keys-deploy-<tier>`, `BreakGlass`) could decrypt or MAC with no key-policy change and no `KeyChange` page. `ReEncrypt*` is listed because ReEncryptFrom decrypts. Management actions are not denied, so `PutKeyPolicy` still passes the lockout safety check |
  | `DenyDelete` | `*` | `kms:ScheduleKeyDeletion` | **Deny**, no exceptions. An explicit deny blocks only the actions it names, so it can't lock out other management |
  | `DenyLockoutBypass` | `*` | `kms:PutKeyPolicy` | **Deny** when `kms:BypassPolicyLockoutSafetyCheck = true` |

  `nric-mac` has the same shape:
  - `worker-jobs` and `unlock` each get `kms:GenerateMac`, with `kms:MacAlgorithm = HMAC_SHA_256` and the
    `aws:SourceVpce` condition.
  - The same `DenyUseExceptAppRoles` statement.
  - No principal gets `kms:CreateGrant`, `ReEncrypt*`, `Encrypt` or `GenerateDataKeyWithoutPlaintext`.
  - The api and worker-send get nothing on either key.
- **Config holds key ARNs, never aliases.** A cross-account call must name the key by key ARN or alias ARN; a bare
  alias or key id resolves in the caller's account and fails as not found. The local fake KMS (ADR 0006 §9a) refuses
  anything but an ARN, so a wrong config fails locally.
- **IAM on the app side too.** Cross-account KMS needs the key-policy grant **and** an allow in the caller's IAM
  policy. The `worker-jobs` and `unlock` task policies name these key ARNs, and `postwoman-boundary` (§4.2) allows
  `kms:GenerateDataKey`, `Decrypt` and `GenerateMac` on them.
- **A recreated role loses access.** A key policy stores a role's unique principal id, so a new role with the same name
  doesn't match (`docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_elements_principal.html`, "IAM role
  principals").
  - If Pulumi replaces `worker-jobs` or `unlock`, imports or opens fail with `AccessDenied` until the key policy is
    re-applied through CI, which takes the owner's approval of a `keys` run.
  - So give both roles `protect: true`, and make `pulumi preview` in CI fail on any replacement of them.
- **One approver for key changes (D-209, changes D-178).** AWS has nothing built in for KMS: Multi-party approval in
  Organizations covers AWS Backup and Payment Cryptography only (`docs.aws.amazon.com/mpa/latest/userguide/what-is.html`).
  D-178 asked for two people on every key change. Only one person has approve rights on the repo, so D-209 drops that.
  The rest stays:
  1. **One CI-only project.** Every resource in the key accounts lives in one Pulumi project, `keys`. Only the CI role
     `keys-deploy-<tier>` applies it, and that role trusts GitHub OIDC
     `sub = repo:pregnantboy/postwoman-infra:environment:keys-<tier>` (the IaC repo, D-213).
  2. **The GitHub gate.** The GitHub Environment `keys-<tier>`:
     - requires a reviewer, with **"Prevent self-review" off**, so the owner approves their own run. It is a deliberate
       confirm step, not a second person;
     - accepts `main` only, with no admin bypass.

     **What is lost:** one stolen owner login (GitHub plus its MFA) can merge to `main`, approve the `keys` run and
     change the key policy. Nothing stops it in advance. What still holds: the change can only go through `main` and CI,
     it is in git history, and it pages `pw-keys-alerts` (item 5) from the key account, where nobody in the app account
     can mute it. The owner accepted this in D-209.
  3. **The SCP.** An SCP on both key accounts denies these actions to every principal except `keys-deploy-<tier>` and
     `BreakGlass`:
     - `kms:PutKeyPolicy`, `CreateGrant`, `DisableKey`, `EnableKey` (D-215: so nobody else can undo a `BreakGlass` kill
       switch), `DisableKeyRotation`, `CreateAlias`, `UpdateAlias`,
       `DeleteAlias`, `TagResource`, `UntagResource`;
     - `iam:*` writes;
     - `cloudtrail:StopLogging`, `DeleteTrail`, `UpdateTrail`, `PutEventSelectors`;
     - the alarms' own resources (D-217 (4)): `cloudwatch:DeleteAlarms`, `PutMetricAlarm`, `DisableAlarmActions`,
       `SetAlarmState`; `logs:DeleteMetricFilter`, `PutMetricFilter`, `DeleteLogGroup`, `PutRetentionPolicy`,
       `DisassociateKmsKey`; `sns:DeleteTopic`, `SetTopicAttributes`, `Subscribe`, `Unsubscribe`, `RemovePermission`,
       `AddPermission`.

     It denies `kms:ScheduleKeyDeletion` to everyone. SCPs bind every principal in a member account.
  4. **This differs from §4.2,** where the human may run `pulumi up` for prod by hand. Nobody runs `keys` by hand, apart from the one targeted bootstrap apply that creates the CI role (item 7). The
     human's only route outside CI is `BreakGlass`, which is owner only and alarmed (D-209).
  5. **Every change alerts** (item b), including changes made through `BreakGlass`.
  6. **What it doesn't cover.** The `keys` gate guards the key policy, not who can run code as the `unlock` role.
     Anyone who can deploy a task definition with that role through `gha-deploy-prod` (reviewer required, §4.2) can
     decrypt. That is inside D-178's trusted-operator model, but it is the real boundary.
  7. **Bootstrap.** The SCP denies IAM writes, so it is attached last. Once per key account, the human runs one targeted `keys` apply
     by hand (`pulumi up --target`) that creates only the GitHub OIDC provider and `keys-deploy-<tier>`. The keys,
     trail and alarms are first created by CI, like every later change. Once one CI
     apply works, the human attaches the SCP (`keys/key-account-scp.json` in `postwoman-infra`) from the org
     management account.
  8. **If the landing zone owns the organization (GCC, Q-I7),** the SCPs, root removal and `CloseAccount` control are
     its operators'. Ask for equivalents, as for the §4.3 SCPs.
     - Without them, the key policy alone still enforces the exact role principals, no deletion, no lockout bypass
       and the context conditions.
     - What is lost is the guarantee that nobody in the key account can change the policy outside CI. The alerts still
       show any change.
- **Deletion protection, every route.**
  - `ScheduleKeyDeletion` is denied in the key policy and in the SCP.
  - **`DisableKey` stays possible for `BreakGlass` only** (SCP), and it alarms. It is the one fast kill switch if
    `unlock` or its role is compromised: disabling is reversible, while a policy change has to go through CI.
    ADR 0006 §5 proposed a key-policy deny here; that is review point R2.
  - Account closure would delete the keys after the post-closure period. Root credentials are removed, and
    `organizations:CloseAccount` in the management account belongs to `BreakGlass` only, held by the owner (D-209).
  - Pulumi: `protect: true` and `retainOnDelete: true` on both keys.
  - **Imported key material is rejected.** It would allow an escrow copy, but we would then guard that copy for ever.
    AWS-generated material can't be exported, so these controls are the backup.
- **Key policy backup.** The source is the `keys` project in git. Every `PutKeyPolicy` event also carries the full
  policy in `requestParameters.policy` (`docs.aws.amazon.com/kms/latest/developerguide/ct-put-key-policy.html`), so the
  trail (item b) holds every version.
- **Rotation, and what it means for envelope encryption.**
  - Automatic rotation adds new backing material each year and keeps every old version.
  - A wrapped data key names its version, so old messages still decrypt and **nothing is re-encrypted**.
  - Rotation limits how much new data each material protects. It does nothing for data already stored.
  - Price: the first and second rotations each add $1 a month; later ones are free (`aws.amazon.com/kms/pricing`).
  - **On suspected compromise:** re-wrap every stored data key under a new key with `ReEncrypt`. A one-off role does it
    with `kms:ReEncryptFrom` on the old key and `kms:ReEncryptTo` on the new one; the plaintext never leaves KMS.
- **The HMAC key never rotates.** KMS offers neither automatic nor on-demand rotation for HMAC keys
  (`docs.aws.amazon.com/kms/latest/developerguide/rotate-keys.html`). NRICs are dropped after import, so old MACs
  can't be recomputed.
  - Replacing the key means a new key with the next `mac_key` number for new imports (ADR 0006 §4).
  - At login the session computes one MAC per active key, so old rows still match.
  - Old keys stay for as long as any row uses them.
- **Region: single-Region keys only.** A multi-Region replica would put key material outside Singapore, and §8 has no
  cross-region DR, so it would buy nothing. The choice is fixed at creation
  (`docs.aws.amazon.com/kms/latest/developerguide/multi-region-keys-overview.html`).
- **Quota and import concurrency.**
  - Cross-account requests count against **the calling account's** quota: 20,000 symmetric requests a second in
    Singapore, shared with S3's SSE-KMS in the same account
    (`docs.aws.amazon.com/kms/latest/developerguide/requests-per-second.html`).
  - **As built (S-145, 45b7435):** `KMS_CONCURRENCY = 16` rows in flight per import job
    (`packages/core/src/recipients/import.ts`). Each row makes `GenerateMac` then `GenerateDataKey` in turn, so at
    most 16 calls are in flight, with the SDK's adaptive retry mode on `ThrottlingException`. The KMS calls run
    before the chunk's DB transaction opens, so a slow KMS never holds a transaction.
  - **16 is right; no change.** At about 10-20 ms per call across accounts, that is roughly 800-1,600 calls a second
    per import, so a 10,000-row import's 20,000 calls take about 15-25 s. Ten imports at once stay under 10 % of the
    20,000-a-second quota, which leaves room for S3's SSE-KMS and the `unlock` calls. KMS sets no row cap below
    100,000 (ADR 0006 Q-S6). Raise it only if import time matters: 50 would still be far under quota.
  - **Config, as built:** `KMS_MSG_KEY_ARN` (one key or alias ARN) and `KMS_MAC_KEYS` (`1=<arn>,2=<arn>`, highest is
    current). Production refuses the local fake ARNs and any `KMS_ENDPOINT` (`packages/core/src/config.ts`). Today
    that refusal covers the `worker` service only; S-146 must add `unlock`.
- **Network.** A `kms` interface endpoint in staging and prod, so `aws:SourceVpce` stops stolen task credentials from
  working outside the VPC (the same pattern as SES, §4.3). Dev uses NAT, and its key policy leaves that condition out.

**b. Audit and alarms**

- **What logs where.**
  - A cross-account KMS call is logged in both the caller's account and the key account.
  - **A call denied for lack of access is logged only in the caller's account**
    (`docs.aws.amazon.com/kms/latest/developerguide/logging-using-cloudtrail.html`).
  - So alarms on key use live in the key account, and the wrong-policy alarm lives in the app account.
- **Trails.**
  - Each key account has its own multi-Region trail. It includes global service events and logs management events
    **including KMS**, writing to:
    1. the log-archive bucket (Object Lock compliance);
    2. CloudWatch Logs group `pw-keys-trail` in that account, encrypted with a `logs` key local to the account and
       kept 90 days, for metric filters and Logs Insights.
  - If the landing zone already runs an organization trail (§2), this is a second, paid copy (item f).
  - **Check that no landing-zone trail excludes KMS** in the app or key accounts (D-179, Q-I20). The SCP denies
    `cloudtrail:PutEventSelectors` except to the deploy role.
- **Retention.** S3 copies follow Q-I8. I propose **3 years** for the key-account trail: the longest time a message
  can be opened (2 years, ADR 0006 §7) plus a year for complaints. Move to Glacier Deep Archive after 90 days.
- **Alarms in the key account.**
  - Each alarm is a metric filter on `pw-keys-trail` feeding namespace `Postwoman/Keys`.
  - Each posts to SNS `pw-keys-alerts` in that account, which emails the security on-call (the owner, D-209) and posts to the ops
    Slack channel through Amazon Q Developer in chat applications.
  - The topic lives in the key account, so nobody in the app account can mute it.
  - Missing data is not breaching except where noted.

  | Metric (filter) | Alarm | Why |
  |---|---|---|
  | `MsgDecrypts`: `eventName = "Decrypt"`, `resources[0].ARN` = `msg`, `errorCode NOT EXISTS`, `requestParameters.encryptionContext.pw_msg != "canary"` | (1) **Static ceiling:** Sum > **500 in 5 min**. Assumes a 10,000-recipient campaign with a third opening in the first hour, which peaks near 300 per 5 min; retune after the first month. (2) **Anomaly detection** on the same metric: band width 3, above the band for 3 of 3 periods, turned on after 2 weeks of data. In ADR 0006 one open is one `Decrypt`, so this metric also tracks `singpass_open{result=ok}` | Bulk decryption by stolen credentials or a compromised `unlock` task |
  | `MsgDecryptsOtherPrincipal`: `eventName` `Decrypt` or `ReEncrypt` on `msg`, **including denied attempts** (no `errorCode` test), where `userIdentity.accountId` isn't the app account **or** `userIdentity.arn` doesn't match the `unlock` role's assumed-role ARN | Sum > 0 → page | Anyone else trying means stolen key-account credentials or a drifted policy. The account-id test catches every key-account principal without relying on `arn` or wildcards (see the staging check below); denials by key-account principals are logged here, cross-account denials only in the caller's account |
  | `MacCallsOtherPrincipal`: `GenerateMac` or `VerifyMac` on `nric-mac`, including denied attempts, by anyone but worker-jobs or unlock (same two tests) | Sum > 0 → page (D-217 (4)) | NRIC guessing by anyone else, which `MacCalls` misses below 50,000 per 5 min |
  | `MacCalls`: `GenerateMac` on `nric-mac`, any principal | Sum > **50,000 in 5 min** → page (about five 10,000-row imports at once) | NRIC guessing through the key |
  | `MacCallsUnlock`: as above, with `userIdentity.arn` matching the `unlock` role | Sum > **500 in 5 min** → page, plus an anomaly band as for `MsgDecrypts` after 2 weeks. `unlock` makes one call per login per active `mac_key`, so this tracks logins, not imports | A compromised `unlock` hashing guesses, which `MacCalls` alone would miss under worker-jobs' larger import budget |
  | `KeyChange`: `eventSource = kms.amazonaws.com` and `eventName` in `PutKeyPolicy`, `CreateGrant`, `RevokeGrant`, `RetireGrant`, `DisableKey`, `EnableKey`, `DisableKeyRotation`, `ScheduleKeyDeletion`, `CancelKeyDeletion`, `CreateAlias`, `UpdateAlias`, `DeleteAlias`, `ImportKeyMaterial`, `ReplicateKey`, `TagResource`, `UntagResource`, `UpdateKeyDescription` | Sum > 0 → page, **every time**, approved or not; the approver acknowledges it | D-178: alert on every key policy change |
  | `AccountChange`: any `iam.amazonaws.com` write; CloudTrail `StopLogging`, `DeleteTrail`, `UpdateTrail` or `PutEventSelectors`; `ConsoleLogin` | Sum > 0 → page | The root statement delegates to IAM in this account, so an IAM change is a key-access change |
  | `MonitoringChange`: CloudWatch `DeleteAlarms`, `PutMetricAlarm`, `DisableAlarmActions`, `SetAlarmState`; Logs `DeleteMetricFilter`, `PutMetricFilter`, `DeleteLogGroup`, `PutRetentionPolicy`, `DisassociateKmsKey`; SNS `DeleteTopic`, `SetTopicAttributes`, `Subscribe`, `Unsubscribe`, `RemovePermission` | Sum > 0 → page | Since D-209 the alarms are the last control on a key change, so changing them pages too (D-217 (4)) |
  | Trail heartbeat: `IncomingLogEvents` of `pw-keys-trail` | < 1 in 1 hour → page (**missing data breaching**) | A stopped trail must not look like silence |

  Delivery to CloudWatch Logs takes **minutes**, so these alarms report after the fact. The key policies are the hard
  limits.
  - **Protecting the alarms (D-217 (4)).** Every alarm, metric filter, the log group, the topic and its subscriptions,
    the trail role and the trail are Pulumi `protect`ed, and the SCP limits changes to `keys-deploy` and `BreakGlass`.
    Deleting one takes a commit that drops `protect`, which shows in git, then a `MonitoringChange` page.
  - **Accepted under D-209:** one `keys-deploy` run could still delete an alarm and change a key policy in the same
    commit, with the page lost if the alarm is gone before the event arrives. A copy outside the key account needs the
    org trail in log-archive or security (Q-I20). Email subscribers can also unsubscribe from the link in each email,
    which no SCP covers; `MonitoringChange` pages the rest, so keep Slack as a second subscriber.
  - **Staging check before S-156 (SA-73 P1-5).** Two filter facts are unverified: whether the key owner's copy of a
    cross-account KMS event carries `userIdentity.arn`, and whether a trailing `*` matches inside a quoted string. AWS
    confirms that cross-account KMS calls are logged in both accounts (`kms/latest/developerguide/logging-using-cloudtrail.html`)
    and that `*` is a wildcard in JSON filter strings (`AmazonCloudWatch/latest/logs/FilterAndPatternSyntax.html`), but
    its example is unquoted. In staging: one `unlock` open and one decrypt by another principal; read the key account's
    events; confirm `MsgDecryptsOtherPrincipal`, `MacCallsOtherPrincipal` and `MacCallsUnlock` fire or stay quiet as
    expected. `MacCallsUnlock` depends on `arn` alone.
- **Alarms in the app account.**
  - **As built (S-146, d3967ec):** `singpass_open{result}` and `singpass_login{result}` are EMF lines in namespace
    `Postwoman`, with `service=unlock` since S-157 (b38b02f). They carry no error code.
    - `singpass_open{result=kms_error}` > 5 in 5 min → page.
    - `singpass_login{result=ok}` (starts) above an anomaly band for 15 min → notify (billing exposure, item c).
    - `singpass_login{result=unavailable}` ratio → notify (item c).
  - **`singpass_open_record_failed`** is a log event (`event` field), not EMF. A metric filter on the `unlock` log group
    (`{ $.event = "singpass_open_record_failed" }`) feeds it; > 0 in 15 min → notify.
  - **Import KMS failures** surface as `job_failed` (§7.1); there is no separate import KMS metric.
  - **`AccessDenied`** (wrong policy or replaced role) is told apart only by the app account's trail: a metric filter
    `eventSource = kms.amazonaws.com && errorCode = AccessDenied` → page. This needs that trail in CloudWatch Logs
    (Q-I20). Until then the `unlock_selftest` page and `job_failed` catch it, without the cause.
  - **`unlock_selftest{result}`** (item c): 2 failures in a row → page. Built in S-157 (b38b02f); a failure also logs
    `event=unlock_selftest_failed` with the error name only.
  - **Role tampering.** *Assumes the app account has a trail delivering to CloudWatch Logs; an organization trail alone
    doesn't (Q-I20).* A metric filter for `UpdateAssumeRolePolicy`, `PutRolePolicy`, `AttachRolePolicy` and
    `DeleteRole*` on the `unlock` and `worker-jobs` roles → page.
- **Never logged** by the app logger, traces, WAF logs, error reports, metrics or audit rows (ADR 0006 N1):
  - NRIC or FIN, whole or partial, or its MAC;
  - Message B, its ciphertext or the wrapped key;
  - the Singpass `code`, `state`, `nonce`, PKCE verifier, ID token, access token or DPoP proofs;
  - our client assertion or any private JWK;
  - the message id, in app logs (CloudTrail's context is the exception above).

  Citizen routes (`/p`, `/p/*`) already have their query strings dropped by the logger and redacted by WAF data
  protection (§13), and bodies are never logged. OIDC and JOSE library errors can quote the token they failed on, so
  log only the error's class and code. X-Ray, if turned on (§7), must not record these routes' payloads.

**c. The `unlock` service, Singpass connectivity and the callback**

**The unlock service: recommended, in ADR 0006's shape (named `unlock`, as D-179).** It does the whole Singpass flow itself:
PAR, callback, token exchange, JWE decryption and ID-token checks, then `GenerateMac`, the compare and `Decrypt`. It is
the only holder of `Decrypt` and of the Singpass client keys.
- **What it buys.** The api is the large internet-facing surface (officer sessions, CSVs, the editor, API keys).
  - With the split, code execution in the api can't decrypt a message: it holds no KMS permission and no Singpass key.
  - With R1's AAD binding, it can't re-point a row at another MAC either.
  - Without the split, that attacker could call `Decrypt` on every row, and the volume alarm would only fire minutes
    later.
  - The `unlock` surface is a handful of routes.
- **What it doesn't stop.** Code execution in `unlock` itself. It holds `Decrypt` and reads the DB, so it could
  decrypt everything. That is why the volume and other-principal alarms exist, and why `DisableKey`
  stays available to `BreakGlass`.
- **Shape.**
  - Same image, new entry `--role=unlock` (ADR 0002: one image, now four services: api, worker-send, worker-jobs, unlock).
  - ECS service `unlock`: 2 tasks in prod (one per AZ), 0.25 vCPU and 0.5 GB each, scaling on CPU up to 4. One task
    in dev and staging.
  - **ALB:** one listener rule on the existing HTTPS listener, with a priority above the api default. Condition
    `path-pattern` `/p`, `/p/*`, `/.well-known/jwks.json` → target group `unlock` (HTTP 8080, health check `/health`).
    The query string isn't part of the path, so `/p?id=` matches `/p`. `/email/*` (the crest the pages show) stays on
    the api. Singpass fetches `/.well-known/jwks.json` from the internet through this rule.
  - Its frame-sizing script and CSS are served by `unlock` under `/p/assets/` (ADR 0006 11d46e4).
  - **Security groups:** ALB → `unlock` 8080; `unlock` → Aurora 5432 (rows read from the writer) and ElastiCache 6379
    for the `rl:*` rate limits only; interface endpoints 443; Singpass through NAT.
  - **No trust input in Redis.** The login state is sealed into the binding cookie (ADR 0006 11d46e4), and the session into the session
    cookie, both under `unlock`-only keys (ADR 0006). Redis holds only rate-limit counters. Code in the api could reset
    those through the shared Redis user, but that only lifts a limit; it opens nothing. If ADR 0006 drops Redis from
    `unlock` altogether, the WAF rule (below) is the only per-IP limit, and the 1,000 per 5 min stands.
  - **Recommended (Q-I22, ADR 0006 §6a):** a third DB user, `unlock_user`, instead of `server_user` (D-050). The human
    creates it, like the other two users. Without it, `unlock`'s `server_user` login could rewrite ciphertexts and
    MACs or touch officer data.
    - Grants: `SELECT` on `singpass_messages` and `campaigns`, plus column-level **`UPDATE (first_opened_at)`** on
      `singpass_messages` (D-188), and nothing else.
    - Code running in `unlock` could then at worst mark unopened messages as opened, which shows false "opened" times
      to owners. It couldn't change content, MACs or any other column, or rewrite an existing time (the trigger).
    - The api's DB login can't be used from `unlock`.
    - Its URL secret is `postwoman/<env>/unlock/database-url`, in the same format as `DATABASE_URL` (§5): writer
      endpoint, no query string. `unlock`'s execution role reads that secret, not `DATABASE_URL`. The security-group
      rule to Aurora is unchanged.
    - **As built (S-151, 0cbd220).** Migration `0020_singpass_opens` grants `unlock_user`, but only if the user
      already exists: `USAGE` on schema `public`, `SELECT` on `singpass_messages` and `campaigns`, and
      `UPDATE (first_opened_at)` on `singpass_messages`. For a user created after 0020 has run, the human runs
      `packages/core/src/db/unlock-user-grants.sql` (the same three grants) as `migrator_user`, as for `server_user`
      (D-050). The 0019 set-once trigger binds every login. `packages/core/src/singpass/opens.int.test.ts` proves:
      - the reads and the single first-open write succeed;
      - updating the ciphertext, deleting a message, updating a campaign, and reading `import_rows` or `deliveries`
        are all denied.
  - **WAF:** the web ACL sits on the ALB, so it already covers both target groups and nothing moves.
- **Task role `postwoman-<env>-unlock`:** `kms:Decrypt` on `msg` and `kms:GenerateMac` on
  `nric-mac`, with the item a conditions. Nothing on S3, SES or SQS. The execution role reads
  `postwoman/<env>/unlock/*` (Singpass keys, session key, `database-url`) and `REDIS_URL` only, never `DATABASE_URL`.
- **Self-test** *(built in S-157, b38b02f)*. `unlock` decrypts the canary blob in plain config `KMS_CANARY_BLOB`
  (context `{pw_purpose: "singpass-message", pw_msg: "canary"}`), which `MsgDecrypts` filters out. Production refuses
  to start `unlock` without it.
  - **Making the blob** (once per environment, before the first `unlock` deploy): run
    `node apps/worker/dist/singpass-canary.js` as a one-off **worker-jobs** task. Only that role may
    `GenerateDataKey`. It prints a base64 blob; store it as `unlock`'s `KMS_CANARY_BLOB`.
  - **Rerun it only if the message key itself is replaced.** Automatic rotation keeps old backing keys, so the blob
    keeps opening.
  - **At start-up:** a failure exits the task, so a `unlock` deploy with a broken role rolls back through the circuit
    breaker (§8).
  - **Every 5 minutes:** the result is the metric `unlock_selftest{result}` (alarm above). It is not the ECS health
    check, because a KMS blip would then cycle every task at once.
  - A key-policy change ships through `keys`, not the app pipeline, so this alarm is what catches a bad one, usually
    before a citizen does.
- **Rejected:** Lambda for `unlock`. It would add a second runtime and packaging path, and a cold start in the
  citizen's path, to save about $20.

**Outbound to Singpass.**
- `unlock` calls Singpass's discovery, PAR, token and JWKS endpoints through the NAT gateways.
  - §3's internet-egress list adds `stg-id.singpass.gov.sg` (dev, staging) and `id.singpass.gov.sg` (prod)
    *(confirm, ADR 0006)*.
  - The Route 53 Resolver DNS Firewall allowlist adds the same names.
  - No TLS pinning (Singpass says not to).
- If Singpass allowlists client IPs *(confirm)*, give it the NAT Elastic IPs, which are static per environment.
- Dev and CI use ADR 0006's fake Singpass in compose (`oidc-provider`), never a real login.

**Callback and citizen routes** (ADR 0006 §6).
- Routes: `GET /p?id=`, `POST /p/login`, `GET /p/callback?code&state&iss`, `POST /p/logout`, `GET /p/test`,
  `GET /.well-known/jwks.json`. All are on the app origin through the ALB and regional WAF.
- There is no new hostname and no CloudFront (D-027's reasons hold: the callback's query string is a credential).
- The redirect URI is registered exactly per environment.
- Pages send `Cache-Control: no-store` and `Referrer-Policy: no-referrer`, and the callback answers with a 303 to
  `/p?id=`, so `code` doesn't stay in history or leak through Referer.

**Rate limits** (IE review R5 of ADR 0006). Citizens open from mobile carrier NAT and agency networks, and a 10,000
campaign lands all at once, so per-IP limits must allow many citizens behind one address.
- **App:**
  - 300 `POST /p/login` starts per IP per 15 min;
  - 300 failed callbacks per IP per 15 min;
  - 60 opens per citizen session per 15 min, as ADR 0006.
- **WAF:** this replaces §1.5 item 7's `/api/protected/` rule. Per source IP, URI path starts with `/p/` (so
  `/p/login` and `/p/callback`; plain `/p?id=` falls under the site-wide rule), 300-second window, **1,000** requests,
  Block with the custom 429 body. Count mode first, with Q-I18's shared-NAT caveat.
- **Billing exposure.** Each login start may be a billed Singpass transaction, and an attacker with many IPs gets past
  any per-IP number. Exposure is therefore bounded by monitoring: `singpass_login` starts above an anomaly band for
  15 min → notify.

**Our private keys and JWKS.**
- **Keys.** An ES256 signing key (`private_key_jwt`) and an ECDH-ES+A256KW P-256 encryption key (the ID token's JWE)
  *(confirm, ADR 0006)*. They are held as one JWK set in Secrets Manager, `postwoman/<env>/unlock/singpass-keys`:
  - encrypted with `data`;
  - injected by ECS;
  - readable only by `unlock`'s execution role.
- **Session key.** `postwoman/<env>/unlock/session-key` (`CITIZEN_SESSION_KEY`, 32 random bytes) seals the citizen
  session cookie (ADR 0006 c72f710 §6). It is readable only by `unlock`'s execution role, never by the api. That is
  what stops code in the api from forging a session, which a Redis record could not stop (the shared Redis user is
  `~* +@all`, §4.3). Rotating it ends only the sessions in flight (15 min), so it is not irreplaceable.
- Each key carries a status: `active`, `next` or `retiring`.
- DPoP keys are ephemeral, made per login, and never stored.
- **KMS-held asymmetric keys** (ECC `Sign`; `DeriveSharedSecret` for ECDH-ES) are left as an upgrade. They need custom
  JOSE glue, count against the 1,000-per-second ECC quota, and buy little under this threat model: a stolen signing key
  still needs a citizen's Singpass login, and a stolen encryption key opens only tokens already intercepted.
- **JWKS.** `unlock` serves `GET /.well-known/jwks.json` from the public halves of every key in the set, with
  `Cache-Control: public, max-age=300`. Singpass needs it public and answering within 3 s. The route is outside the
  `/p/` WAF rule.
- **Rotation** (yearly per Singpass, and at once on suspected compromise):
  1. Add the new pair as `next`. It is published now.
  2. Wait longer than Singpass's JWKS cache time *(confirm)*.
  3. Make it `active` and mark the old one `retiring`. Keep the retiring encryption key, because Singpass may still
     encrypt to it.
  4. After another cache period, remove the retiring key.

**Clock, timeouts and retries.**
- **Clock.** Fargate keeps time through the Amazon Time Sync Service. Client assertions carry `iat` = now and `exp` =
  now + 60 s with a fresh `jti`. ID-token checks allow **60 s** of skew; DPoP `iat` must fall inside Singpass's window
  *(confirm)*.
- **Timeouts.** Each Singpass call has a **5-second** per-attempt timeout.
- **PAR retries** (ADR 0006's, which follows Singpass's guidance; agreed over my earlier "once"). PAR retries up to 3 times on `server_error`, `temporarily_unavailable` or `upstream_dependency_error`
  (ADR 0006), with backoff 0.5, 1 and 2 s. The worst case is about 24 s, inside the ALB's 60 s.
- **Token exchange: never retried.** The code lives 60 s and is single-use.
- **Discovery and Singpass JWKS** are cached and refreshed hourly. An unknown `kid` refetches, at most once a minute.

**When Singpass is down.**
- The message stays stored. The citizen sees ADR 0006's "Singpass isn't available" page (503), with nothing to work
  around. Officers aren't affected: sending only emails a link.
- **Alarms.**
  - `singpass_login{result=unavailable}` ≥ 10 **and** > 20 % of starts in 5 min → notify, not page: it isn't ours to
    fix.
  - Token-endpoint `invalid_client` > 0 → page, because that is our key or our JWKS.
- **Canary.** §7's protected-email Synthetics canary is repointed to `GET /p/test` plus a fetch of Singpass's public
  discovery document through the NAT. That separates "Singpass is down" from "our egress or DNS Firewall is broken",
  with no extra canary.

**d. The raw officer upload (NRICs in clear)**

The officer's browser builds a file `recipient,nric,message` (ADR 0006 §2), with Message B already filled in, in clear.
It is the most sensitive object we store, if only for minutes. It follows the §1.1 path with these differences:
- **Prefix `singpass/<campaign_id>/<uuid>.csv`** in `uploads` (review point R4).
  - S3 lifecycle filters and these bucket-policy rules need a fixed leading prefix; `campaigns/*/singpass/` can't be
    matched.
  - The key holds ids only, because CloudTrail S3 data events keep keys for 400 days (§1.1).
- **Encryption.** The bucket default, SSE-KMS with `files` and a Bucket Key. The key accounts guard stored messages,
  not files in transit, and using `msg` here would put S3's own calls into the decrypt alarm.
- **Access.**
  - The bucket policy **denies `s3:GetObject` on `singpass/*` to every principal except the `worker-jobs` role**
    (`aws:PrincipalArn`). That includes operators, `ReadOnly` and `BreakGlass`; `BreakGlass` could change the policy,
    but that alarms.
  - The api only presigns the PUT and needs `s3:PutObject` on `uploads/singpass/*` (§4.3).
- **Deletion.**
  - `jobs:import` deletes the object as soon as the import's status commits (`packages/core/src/recipients/import.ts`,
    as §1.1).
  - The lifecycle backstop for this prefix is **1 day** instead of 7, the smallest unit S3 lifecycle has.
  - The bucket stays unversioned, so the delete is final.
- **No replication.** `uploads` has no replication configuration. The bucket policy denies
  `s3:PutReplicationConfiguration` and `s3:PutBucketVersioning` to everyone, so only a bucket-policy change, which
  alarms, could undo that.
- **No NRIC after the file.** ADR 0006 §2 closes every other sink:
  - `import_rows.params` holds only `recipient` and `protectedlink`;
  - invalid rows report row numbers and codes;
  - downloads and reports stream `import_rows` and `deliveries`.

  That is what keeps a database-only breach from yielding NRICs (D-178).

**e. Cost (prod unless stated; added to §10)**

Assumptions:
- 20 Singpass campaigns a month × 10,000 recipients = **200,000 messages a month**.
- Half the recipients open, on average 1.5 logins and 1.5 opens each.
- An import makes one `GenerateDataKey` and one `GenerateMac` per row. A login makes one `GenerateMac`, and an open
  makes one `Decrypt`.
- HMAC requests are priced as symmetric, $0.03 per 10,000; KMS's pricing page doesn't list them separately, so verify.
- There is a free tier of 20,000 requests a month.
- Singpass's own per-transaction price is not public (ADR 0006 B1) and is not included.

| Item | Per unit | Prod / month |
|---|---|---|
| KMS, one 10,000-row upload | 20,000 requests ≈ **$0.06** | — |
| KMS, 10,000 opens with 10,000 logins | 20,000 requests ≈ **$0.06** | — |
| KMS requests, all | 400,000 import + 300,000 open = 700,000 | ~$2 |
| KMS keys (2 per env; `msg` reaches $3 after its second rotation) | $1-3 per key | $4 prod; $8 nonprod key account |
| CloudTrail, key account | ~700,000 KMS events. Free as the account's first copy; **$2 per 100,000 = ~$14** if a landing-zone organization trail is the first (`aws.amazon.com/cloudtrail/pricing`) | $0-14 |
| CloudWatch Logs, `pw-keys-trail` | ~1 GB ingested | ~$1 |
| Trail archive (3 years, Deep Archive) | ~12 GB a year | < $1 |
| `kms` interface endpoint | 2 AZs | ~$19 (staging the same) |
| `unlock` service | 2 × (0.25 vCPU, 0.5 GB) Fargate; no new ALB (one listener rule, within the existing LCUs) | ~$23 (dev, staging ~$11 each) |
| Singpass keys secret | | < $1 |
| The two key accounts | Accounts are free; their cost is in the rows above | — |
| **Total** | | **~$50-65 prod; ~$35 staging; ~$15 dev; ~$10-25 nonprod key account** |

At 10× the volume (2M messages a month), KMS requests come to about $21 and a second trail copy to about $140. The
trail then dominates, which is the reason to make the key account's trail its first copy if the landing zone allows.

**f. Failure cases**

| Failure | Citizen sees | Officer sees | Alarm |
|---|---|---|---|
| KMS unreachable or throttled at open (endpoint, KMS outage, quota) | After login: "We can't open messages right now. Try again later." (ADR 0006 §6). The 15-minute citizen session means a retry needs no new login | — | `singpass_open{result=kms_error}` > 5 in 5 min → page; `unlock_selftest` failing |
| KMS unreachable at import | — | The import retries with backoff (BullMQ attempts). If it still fails, it ends `failed` with "try again", and its messages are deleted (ADR 0006 §2) | `job_failed`; `singpass_import_kms_error` |
| Wrong key policy or replaced role (`AccessDenied`) | As above, for every citizen | Every import fails | `AccessDenied` > 0 → page (logged only in the app account); `unlock_selftest` failing; a `unlock` deploy that caused it fails its start-up check and rolls back |
| Key disabled (`BreakGlass` kill switch, or a mistake) | As KMS unreachable | As KMS unreachable | `KeyChange` (`DisableKey`) pages first |
| Singpass down or slow | "Singpass isn't available" (503) | Nothing; sending continues | `singpass_login{result=unavailable}` ratio → notify; canary step fails |
| Our client rejected (`invalid_client`: our key or JWKS) | As Singpass down | — | → page |
| Identity doesn't match, unknown or malformed id | "This message wasn't sent to this Singpass account" (identical for all three; no `Decrypt`, ADR 0006 N3) | — | `singpass_open{result=mismatch}` > 100 in 5 min → notify (a wrong NRIC column, or probing) |
| Bulk decryption by stolen credentials or a compromised `unlock` | — | — | `MsgDecrypts` ceiling or anomaly; `MsgDecryptsOtherPrincipal` → page in the key account. Response: `BreakGlass` `DisableKey` |

**g. Cross-review with ADR 0006 (system-architect, c400e11 → 11d46e4; their review of this section at be3f0be)**

**No open disagreements.** Every point below is agreed in both documents; nothing went to the PM.

Agreed (ADR c400e11, then c72f710):
- the service's shape: `unlock` serves the citizen pages behind ALB path rules and runs the whole login. I proposed
  an api-to-unlock relay at be3f0be and dropped it at 7812be6 for the architect's shape: the api then never sees an ID
  token or any plaintext, and there is no internal hop or pinned certificate. The architect's review of be3f0be raised
  this as a disagreement before seeing 7812be6; it is settled;
- names: service `unlock` (D-179), aliases `pw-<env>-msg` and `pw-<env>-nric-mac`;
- the sealed session and login-state cookies;
- the KMS HMAC key and replacement by `mac_key`;
- the role table: `unlock` uses `GenerateMac`, not `VerifyMac`, so the session carries only MACs, never an NRIC. A
  compromised `unlock` precomputing a table is bounded by `MacCallsUnlock` (500 per 5 min) against about 10^8 guesses;
- trail retention follows ADR 0006 §7's expiry (2 years at most) plus a year: 3 years, not 7;
- the encryption context `pw_purpose`, `pw_msg` = internal id, with a separate `link_id` in the URL (closes Q-S9);
- the key-policy deny on deletion is safe;
- no multi-Region;
- import concurrency (16 as built in S-145; §1.6 a);
- PAR retries with bounded time;
- the upload rules.

| # | Point | Infra view | Outcome |
|---|---|---|---|
| R1 | AES-GCM AAD is the id only | Must also bind `mac_key` and `id_mac`. Otherwise DB write access re-points a row at the attacker's MAC, and the `unlock` split doesn't stop an api compromise | **Agreed**, ADR c72f710 §2 and N4. The architect also closed the same hole one level up: a Redis session could be forged from the api, so sessions became sealed cookies under a `unlock`-only key. Agreed |
| R6 | ADR c72f710 asks: does CloudTrail log `GenerateMac`'s message; do context conditions apply to HMAC keys; a `unlock` MAC alarm | No; no (there is no context parameter); yes (`MacCallsUnlock`) | **Agreed**, in items a and b |
| R2 | ADR denies `DisableKey` in the key policy | Keep it for `BreakGlass` only (SCP plus alarm), as the reversible kill switch | **Agreed** (ADR 11d46e4) |
| R3 | ADR lets dev and staging keep keys in their own accounts | `postwoman-keys-nonprod` for both, so staging tests the cross-account path | **Agreed** (ADR 11d46e4) |
| R4 | ADR asks for a shorter backstop under `campaigns/<id>/singpass/` | Lifecycle needs a top-level prefix: `singpass/<campaign_id>/` with 1 day | **Agreed** (ADR 11d46e4) |
| R5 | ADR proposes 60 login starts per IP per 15 min | 300, because of carrier NAT; WAF 1,000 per 5 min on `/p/` | **Agreed** (ADR 11d46e4: 300 starts and 300 failed callbacks per IP per 15 min, anomaly alert on starts) |

## 2. Accounts and environments

**Accounts.** One AWS account per environment: `postwoman-dev`, `postwoman-staging`, `postwoman-prod`.
- Two key accounts, `postwoman-keys-nonprod` (dev and staging keys) and `postwoman-keys-prod`, hold only the
  Singpass-verified email keys and their alarms (§1.6 a, b).
- If they come from a government landing zone (GCC, §11), reuse its log-archive and security
  accounts. Otherwise add a `log-archive` account for CloudTrail and backup copies.
- Legacy appears to run staging and prod in one account (IE-1 assumption 8).
- §6 covers what new accounts mean for SES identities.

| | dev | staging | prod |
|---|---|---|---|
| Purpose | Integration of `main` | Release candidates, load tests, VAPT target | Live, on Postwoman's own hostname (Q-009). No pilot in MVP (D-045) |
| Deploy | Every merge to `main` | Manual promotion of a dev-tested image digest | Same digest, GitHub Environment with required reviewers |
| Data | Synthetic only | Synthetic only; **no copies of prod data** | Real |
| SES | Sandbox (verified recipients only) | **Production access with max send rate ≥ 500/s**, plus an app-level recipient allowlist (OGP test domains, `*@simulator.amazonses.com`). The sandbox's 1/s cap makes load tests impossible (§9) | Production access, raised quota (§6) |
| AZs | 2 | 2 | 2 |
| Aurora PostgreSQL | 1 × `db.t4g.medium` writer, no reader (Aurora Standard) | 1 × `db.t4g.medium` writer, no reader (Aurora Standard); `db.r7g.large` + a reader for load tests | Writer + 1 reader `db.r7g.large`, other AZ, reader promotion tier 0 (Aurora I/O-Optimized, §10) |
| ElastiCache | 1 × `cache.t4g.small` | 1 × `cache.t4g.small` (prod class for load tests) | 2 × `cache.m7g.large`, Multi-AZ |
| ECS | api 1, worker-send 1, worker-jobs 1 | Same as dev, scaled for load tests | §9 |
| NAT | 1 | 1 | 1 per AZ |
| Log retention | 14 days | 30 days | 400 days (Q-I8) |

**Build once, promote by digest.** Configuration differs per environment through Pulumi stack
config and SSM parameters, never through image rebuilds. There are no per-PR environments.

## 3. Network layout

One VPC per environment, with non-overlapping CIDRs:
- dev: `172.20.0.0/16`
- staging: `172.21.0.0/16`
- prod: `10.30.0.0/16`

As built: the org `Vpc` wrapper allows only `172.16-30.x` outside prod (`postwoman-infra` README, deviation 2). Confirm
with the landing zone (Q-I7) that `172.20-21` isn't used by a transit network.

| Subnet tier | Per AZ | Contains | Route |
|---|---|---|---|
| Public | `/24` | ALB, NAT gateways | IGW |
| Private-app | `/20` | ECS tasks (`api`, `worker-send`, `worker-jobs`, `migrate`), interface endpoints | NAT |
| Isolated-data | `/24` | Aurora, ElastiCache | **No route outside the VPC** |

Security groups (only these flows):

| From | To | Port |
|---|---|---|
| Internet (via WAF) | ALB | 443 (80 redirects to 443) |
| ALB | `api` | 8080 |
| `api`, `worker-*`, `migrate` | Aurora (writer and reader endpoints) | 5432 (TLS) |
| `api`, `worker-*` | ElastiCache | 6379 (TLS) |
| App tasks | Interface endpoints | 443 |
| — | Workers | No inbound |

**No RDS Proxy for MVP** (agreed with system-architect, architecture v3).
- AWS's PostgreSQL pinning triggers include `SET`, session-level advisory locks (`pg_advisory_lock`;
  the `_xact_` variants are fine), `DECLARE CURSOR`, `LISTEN`, `nextval`/`setval`, and any statement
  over 16 KB (`docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy-pinning.html`). Batched
  `UPDATE … FROM unnest(…)`, `COPY` imports and streamed exports are exactly this workload, so most
  worker connections would pin.
- Sessions, OTPs and rate limits are now in Redis (architecture v2), so DB connection churn from the
  API is low.
- Legacy's problem was a 150-connection pool per process (`legacy/backend/src/core/config.ts:286-304`).
- Fixed pools are enough: 10 per task, about 160 at max scale (§9), against about 1,700
  `max_connections` on a 16 GiB Aurora instance (Aurora's default is derived from instance memory).
- **Session timeouts are per service, set at connect time** (D-050: one `server_user` for every app
  service, so `ALTER ROLE` can't differ by service). Config key **`DB_OPTIONS`** (plain, not secret,
  validated by the app config schema), set per service in each ECS task definition and compose
  service, is passed as `options` to both the writer and reader pools and sent as libpq startup
  options. **Required in production** (the app refuses to start without it). **The URL secrets carry no query
  string at all**, and the app refuses any `?` (D-053): node-postgres merges the parsed connection
  string over explicit pool fields, so a URL `options` would silently replace `DB_OPTIONS`
  (`pg` 8.23.1 `lib/connection-parameters.js:57-60`; every query parameter is copied, `pg-connection-string`
  `index.js:40`). `DB_OPTIONS` does take precedence over `PGOPTIONS`. A test asserts the effective
  settings on both pools (`packages/core/src/db/migrate.int.test.ts`). The reader pool also adds
  `-c default_transaction_read_only=on`, so a write sent to it fails locally too. Not in the URL: the `server_user`
  URL secrets are shared by three services whose timeouts differ (agreed with fullstack-engineer).
  No RDS Proxy, so startup options don't pin anything.

  | Service | `DB_OPTIONS` |
  |---|---|
  | `api`, `worker-send` | `-c statement_timeout=30s -c lock_timeout=10s -c idle_in_transaction_session_timeout=60s -c transaction_timeout=60s` |
  | `worker-jobs` | `-c statement_timeout=5min -c lock_timeout=10s -c idle_in_transaction_session_timeout=60s -c transaction_timeout=10min` (matches the oldest-transaction alarm, §7) |
  | `migrate` | `-c lock_timeout=10s -c idle_in_transaction_session_timeout=60s` |

  Local `worker --role=all` uses the `worker-jobs` value.

  Cluster parameter group safety net: `idle_in_transaction_session_timeout = 60000` cluster-wide (also catches
  human `psql` sessions holding back vacuum on `deliveries`). Never a cluster-wide `statement_timeout`
  or `transaction_timeout`: they would break migrations and operator work. The maintenance wrapper sets
  its own `lock_timeout` of 5 s (§9). A specific long step may still raise a limit with `SET LOCAL`
  inside its own transaction.
- Revisit if total pool size passes about 500. Adding the proxy later is a change of endpoint only.

**Egress.**
- S3 gateway endpoint (free) everywhere.
- Prod interface endpoints: `email`, `sqs`, `secretsmanager`, `logs`, `ecr.api`, `ecr.dkr`, `kms` (§1.6 a). Dev and
  staging use NAT, except that staging also gets `kms`.
- Internet egress through NAT goes **only to one.gov.sg OIDC** (F-02) **and the Singpass host of the tier** (§1.6 c). The allowed-image-host check
  (F-21) validates the URL host against config and never fetches the image (architecture §8.2).
- Prod uses Route 53 Resolver DNS Firewall with an allowlist of those domains plus AWS. AWS Network
  Firewall is the upgrade path if mandated (about $290/month per AZ).

**Ingress.** ALB with TLS 1.2+ (`ELBSecurityPolicy-TLS13-1-2-2021-06`) and the default 60 s idle
timeout.
- **IPv4 only** (`ipAddressType: ipv4`) for MVP; the VPCs have no IPv6 CIDR. If the ALB ever goes dual-stack, the
  app's per-IP limits must key IPv6 clients by /64 first (one client can rotate through a /64).
- The api sets `TRUST_PROXY_HOPS=1` in every AWS environment (the ALB is the only proxy; WAF adds no hop),
  so `req.ip` is the client. Production refuses to start without it.
- Uploads go straight to S3, so neither the legacy 51 MB body limit nor the 100 s timeout is needed
  (`legacy/backend/.platform/nginx/conf.d/client_max_body_size.conf`,
  `legacy/backend/.ebextensions/00-elb-timeout.config`).
- The transactional email size limit (1 MiB body + 10 MB attachments,
  `legacy/backend/src/core/config.ts:511-517,737-743`) is enforced in the app.

**Operator access.** SSM Session Manager port forwarding (a small SSM-managed instance, or ECS Exec
into a `db-shell` task) replaces the jumphost + EC2 Instance Connect + SSH (`legacy/connect-rds.sh`).
There is no SSH and no public IP. Sessions are logged to CloudWatch Logs and S3. Operators log in to
the DB with personal credentials issued by the human, never the app users' passwords.

## 4. IAM and least privilege

### 4.1 Humans

- **IAM Identity Center (SSO) only; no IAM users or access keys.** An SCP denies `iam:CreateUser`
  and `iam:CreateAccessKey`.

| Permission set | dev | staging | prod |
|---|---|---|---|
| `ReadOnly` | yes | yes | yes (no S3 object or DB data access) |
| `Developer` | broad | deploy + logs | — |
| `Operator` | — | yes | time-bound with approval: scale services, run `migrate`, open a DB session |
| `BreakGlass` | — | — | admin, alarmed, owner only (D-209: one human, so no two-person rule) |

- Prod data access is logged by CloudTrail and by the SSM session log.

### 4.2 CI/CD (replaces static keys in `legacy/.github/workflows/deploy-*.yml`)

- A GitHub Actions OIDC provider (`token.actions.githubusercontent.com`, audience `sts.amazonaws.com`)
  in each account.
- Roles per account:

| Role | Trust (`sub` claim) | Can do |
|---|---|---|
| `gha-preview` | `repo:pregnantboy/postwoman-infra:pull_request` (the IaC repo, D-213) | `ReadOnlyAccess` (its preview runs with refresh, which reads every resource) with an explicit **deny** on log events and queries, queue messages, secret values and objects outside the state bucket; read of `postwoman-pulumi-state-<account id>` plus its lock files, and `kms:Decrypt` on the Pulumi key by `kms:ResourceAliases`; runs `pulumi preview`. It can still decrypt the stack's secrets (the Redis app password); the Aurora master password isn't among them (§4.3). Accepted while the repo has one writer (SA-73 P1-8) |
| `gha-build` (dev only) | `repo:pregnantboy/postwoman:ref:refs/heads/main` | ECR push |
| `gha-deploy-<env>` | `repo:pregnantboy/postwoman-infra:environment:<env>` | `pulumi up` + ECS deploys. Every IAM role it creates **must carry the `postwoman-boundary` permissions boundary**, **not yet enforced** (as built, `gha-deploy-<env>` is `AdministratorAccess`, because roles made inside the org wrappers can't take a boundary yet; the workload roles all carry it), to be enforced by an `iam:PermissionsBoundary` condition on `iam:CreateRole`/`iam:PutRolePolicy`/`iam:AttachRolePolicy` |
| `docs-deploy` (staging, prod) | `repo:pregnantboy/postwoman:environment:docs-<env>` (name proposed) | Upload the docs export: `s3:PutObject`, `s3:DeleteObject`, `s3:ListBucket` on `docs`; `cloudfront:CreateInvalidation` on `guide` only (§1.5 item 11) |
| `keys-deploy-<tier>` (key accounts) | `repo:pregnantboy/postwoman-infra:environment:keys-<tier>` | The `keys` Pulumi project only (§1.6 a). As built it has `AdministratorAccess` in the key account, which holds nothing else; the SCP exempts it, and its IAM writes page through `AccountChange` |

- The `prod` environment requires reviewers and only accepts `main`.
- Branch `main` requires passing CI checks and blocks force pushes and deletion. It needs no approving PR review, because there is only one approver; the deploy gates are the GitHub Environments (D-210).
- **Migrations** run as a one-off ECS task (`migrate` command, same image), not from a runner holding
  `DB_URI` (`legacy/.github/workflows/db-migration.yml:42`).
- Whether CI or the human runs `pulumi up` for prod is the human's choice; these roles work either way.

### 4.3 Workloads

Each ECS service has its own task role; the execution role is separate.

| Role | Allowed | Not allowed |
|---|---|---|
| `api` | `s3:PutObject` on `uploads/campaigns/*`, `uploads/lists/*` (wave 2, §1.4), `uploads/singpass/*` (§1.6 d; only with `singpassVerifiedEmail`) and `attachments/images/*` and `attachments/files/*` (presign, SA-67), with `kms:GenerateDataKey` on `files` via S3 (presigned PUTs run as the signer, §1.1); `s3:GetObject` on `attachments/*` and `exports/*` (presign); `ses:SendEmail` on the Postwoman sender identity ARN and the configuration-set ARNs (transactional + test sends) | `s3:DeleteObject`, any SES identity management (`ses:CreateEmailIdentity`, `ses:DeleteEmailIdentity`, `ses:PutEmailIdentity*`; D-052), `iam:*`, SQS |
| `worker-send` | `ses:SendEmail` on the Postwoman sender identity ARN + configuration-set ARNs | S3, SQS, SES identity management |
| `worker-jobs` | `s3:GetObject` and `s3:DeleteObject` on `uploads/*`, plus `s3:ListBucket` on the `uploads` bucket with `s3:prefix` like `campaigns/*` or `lists/*` (so a missing CSV is 404 `NoSuchKey`, not 403, §1.1), with `kms:Decrypt` on `files` via S3; `s3:PutObject` on `exports/*` and `audit/*` (no delete on audit); `sqs:ReceiveMessage`/`DeleteMessage` on `provider-events` (not the DLQ; the consumer calls nothing else, `apps/worker/src/events.ts`), with **`kms:Decrypt` on `data`** conditioned on `kms:ViaService = sqs.ap-southeast-1.amazonaws.com` (the queue is SSE-KMS; without it every receive fails); `ses:SendEmail` from the system sender (digests, notifications; nothing in Sprint 6 sends from worker-jobs); **Singpass-verified email (§1.6, only with `singpassVerifiedEmail`):** `kms:GenerateDataKey` on the key account's `msg` and `kms:GenerateMac` on `nric-mac`, and `s3:GetObject` on `uploads/singpass/*` (its `ListBucket` prefixes add `singpass/*`) | SES identity management, the DLQ (operators redrive it, §6.2), `kms:Decrypt` on the key account's keys |
| `unlock` (§1.6 c, ADR 0006) | `kms:Decrypt` on the key account's `msg` and `kms:GenerateMac` on `nric-mac` (conditions §1.6 a) | S3, SES, SQS, any other KMS action |
| `migrate` | Nothing beyond its execution role reading the `migrator_user` URL secret | Everything else |
| Execution role (per service) | ECR pull; `logs:CreateLogStream`/`PutLogEvents`; `secretsmanager:GetSecretValue` on that service's secret ARNs only | — |

**SES conditions.**
- There is one sender identity (D-052), so `ses:SendEmail` is scoped to its single identity ARN
  `arn:aws:ses:ap-southeast-1:<account>:identity/mail.postman.gov.sg` plus the two configuration-set ARNs
  `…:configuration-set/pw-<env>-tracking` and `…/pw-<env>-no-tracking` (SES v2 checks both resources when a
  configuration set is named). The app sends from exactly one address (D-099), so add the condition
  **`ses:FromAddress` = `info@mail.postman.gov.sg`**: stolen task credentials can't send as any other
  address on a domain legacy also uses. The app sends `FromEmailAddress` with a display name; `ses:FromAddress` should
  compare the address only (SES has a separate `ses:FromDisplayName` key), but **confirm with one real staging send
  before the load test**: if wrong, the condition denies every send.
- Add `aws:SourceVpce` = the `email` endpoint, so stolen task credentials can't send from outside the
  VPC.

**ElastiCache.**
- RBAC user `app`; its password lives only inside the `REDIS_URL` secret (§5). The default user is disabled.
- The access string starts permissive (`on ~* &* +@all`, as in the local TLS test). Tighten it only after staging confirms the
  exact command set BullMQ Pro uses: it needs `EVAL`/`EVALSHA`, `INFO` and `CLIENT SETNAME`, which
  the `@dangerous` category partly covers.
- Reachable only from the app security groups.

**Database users (D-046).**
- **`migrator_user`** owns every app table, schema `ops` and the pg_partman partitions; only the
  `migrate` task uses it.
- **`server_user`** is used by `api`, `worker-send` and `worker-jobs`: DML on app tables, granted by a
  migration that `migrator_user` runs (§9). `audit_log` stays INSERT/SELECT only and `suppression_policy` SELECT only for
  it (architecture §8.3, D-033). Accepted loss: no per-module or per-service DB least privilege; module boundaries are enforced
  in code (lint rule) and IAM still differs per service.
- `server_user` may `EXECUTE` `ops.run_partition_maintenance()`, its only DDL path. `api` can therefore
  call it too, which is harmless (idempotent, 5 s lock timeout).
- The two user names are the same in every environment (D-051), so migrations can name `server_user`.
- The master password stays break-glass only; the human uses it once per environment for the
  pg_partman script (§9). As built it is RDS-managed (`manageMasterUserPassword`, in Secrets Manager under `data`),
  so it is not in Pulumi state (SA-73 P1-8).

**SCPs** (ours, or confirm the landing zone has equivalents):
- Deny every region except `ap-southeast-1`, with exemptions for IAM, STS, Route 53, Support and
  Budgets (plus CloudFront and ACM in `us-east-1` only if CloudFront is kept).
- Deny `cloudtrail:StopLogging`/`DeleteTrail` and `guardduty:Delete*`.
- Deny `kms:ScheduleKeyDeletion` in prod except for `BreakGlass`.
- Deny changes to S3 Block Public Access.

## 5. Secrets and keys

**The fix for the plaintext `.env` dump.** Legacy writes one shared Secrets Manager JSON to `.env`
at container start using the AWS CLI (`legacy/backend/docker-entrypoint.sh:4`,
`legacy/worker/docker-entrypoint.sh:4`). It shares that secret between backend and worker
(`legacy/backend/src/core/config.ts:20`). Postwoman instead:
1. Uses **one secret per purpose** at `postwoman/<env>/<service>/<name>`.
2. **Injects secrets natively through ECS.** Task-definition `secrets` (`valueFrom` = secret ARN) are
   resolved by the ECS agent using the execution role and exposed as environment variables. There is
   no AWS CLI in the image, nothing is written to disk, and the image is identical across
   environments.
3. Keeps non-secret config in SSM Parameter Store or plain environment variables.
4. Keeps DB passwords only inside the DB URL secrets (D-051), injected by ECS; never in the image or
   task definition. **DB TLS comes from plain config** (D-053): `DB_SSL_ROOT_CERT=/app/packages/core/certs/rds-ap-southeast-1-bundle.pem`,
   the committed ap-southeast-1 bundle (the three G1 roots, sha256 `3c696020a3b7c6721085d182211c28024ab01873ade35dcc7eeebb89c20ee979`; downloaded by the human from
   `truststore.pki.rds.amazonaws.com/ap-southeast-1/ap-southeast-1-bundle.pem`, Q-028), giving verify-full on every pool. Production refuses to
   start without it. Assumes the cluster uses an `rds-ca-*-g1` CA, default `rds-ca-rsa2048-g1` (Q-028). Rotation: update the secret, then redeploy the services that use it.
5. Needs no SMTP credentials: SES API with the task role.

| Secret | Used by | Notes |
|---|---|---|
| `UNSUBSCRIBE_TOKEN_KEYS` (AES-256-GCM, comma-separated `<id>:<base64 32 bytes>`, SA-53 §3, §1.3 item 5) | api, worker-send, worker-jobs (config requires it of both worker roles, D-147 (9)). Ids are 1-255. Production refuses to start if the value contains the local dev key, even alongside a real one (`packages/core/src/config.ts:125`, da9bdc0) | **Irreplaceable**: losing it breaks every unsubscribe link already sent from Postwoman. 30-day recovery window, deny-delete resource policy, offline escrow copy (OGP key custody). Versioned for rotation |
| one.gov.sg OIDC private key (`legacy/backend/src/core/config.ts:381-403`; not built yet, F-02) | api | |
| `REDIS_URL` | api, worker-* | Plain string `rediss://<rbac user>:<percent-encoded password>@<primary endpoint>:6379`; production refuses `redis://`. Node's trust store verifies the ElastiCache certificate (no CA setting). Rotate via an RBAC user swap. Disable the ElastiCache `default` user; the app user's access string is `on ~* &* +@all` (the same string as the local TLS test, `packages/testkit/src/redis.ts`) |
| `DATABASE_URL` (cluster endpoint) + `DATABASE_READ_URL` (reader endpoint) as `server_user` (D-050, D-051, D-053) | api, worker-* | Plain strings (not JSON; ECS `valueFrom` is the bare secret ARN): `postgresql://server_user:<percent-encoded password>@<cluster or reader endpoint>:5432/postwoman`. **No query string**: the app refuses any `?` (D-053), because URL parameters would override the app's TLS and `DB_OPTIONS`. Percent-encode the password, or generate it without `@:/?#%&=` (Q-028). `DATABASE_READ_URL` is required by api and workers |
| `DATABASE_URL` as `migrator_user` | migrate | Same format, cluster endpoint; no read URL |
| `OTP_HMAC_KEY` (`postwoman/<env>/api/otp-hmac-key`) | api | Keys the stored OTP hash (S-010), at least 16 characters (generate 32 random bytes, base64). Rotation only invalidates OTPs in flight (10 min) |

There is **no session signing key**: the session cookie `__Host-pw_sess` is an opaque random id, stored in Redis as
`sess:<sha256(id)>` (S-011), so there's nothing to sign or rotate.

**BullMQ Pro licence token (npm private registry).**
- It is a **build-time secret only**, never in a task definition, image or runtime secret.
- Its canonical copy lives in OGP's credential vault.
- It is **injected as a GitHub Actions secret** (repo-level; it is not environment-specific).
- In the image build it is passed as a **BuildKit secret mount** (`--secret id=npm_token`), so it
  never lands in an image layer.
- pnpm 11 does not expand environment variables in a committed project `.npmrc`, so the committed
  `.npmrc` only names the `@taskforcesh` registry. The auth line
  `//npm.taskforce.sh/:_authToken=${NPM_TASKFORCESH_TOKEN}` (a placeholder, never the literal token)
  goes in the **user** `.npmrc`: a CI step writes it to `~/.npmrc`, the image build stage writes it the
  same way, and developers add it once. The value comes from the environment: the repo secret on the
  CI install step only, the BuildKit secret mount in the image build, and the developer's shell locally.
- Developers need it too, for local `pnpm install`. Each developer sets the environment variable from
  the vault. Revoke and reissue it when people leave.
- The licence terms for government production use are open (Q-013).

**KMS customer-managed keys per environment.** Each has annual rotation. As built, each key policy delegates to the
account root (the usual AWS pattern), and each role's IAM policy scopes its use, often with `kms:ViaService` and the
encryption context. No key policy allows `*` (SA-73 P2-1). The key-account keys are different: they name exact roles
(§1.6 a).
- `data`: Aurora, snapshots, Backup vault, ElastiCache, SNS `ses-events`, SQS (§6.2 lists the service grants).
  `worker-jobs` gets `kms:Decrypt` via SQS.
- `files`: S3 (Bucket Key on). Used via S3 by `api` (`GenerateDataKey`, presigned PUTs) and `worker-jobs` (`Decrypt`), §1.1. Also granted to the GuardDuty malware-protection role via S3 (§1); without it, scans
  fail and the tag gate blocks every attachment.
- `logs`: CloudWatch Logs, CloudTrail.

**Key-account keys (§1.6 a):** `msg` and `nric-mac` per environment, in `postwoman-keys-<tier>`, never
deleted. Singpass client keys: one JWK set `postwoman/<env>/unlock/singpass-keys` (unlock only); the citizen session
seal key `postwoman/<env>/unlock/session-key` (citizen only, §1.6 c); `unlock_user`'s URL `postwoman/<env>/unlock/database-url` (unlock only, Q-I22); `unlock` publishes the
public halves at `/.well-known/jwks.json` (§1.6 c).

## 6. SES setup

**Account settings (`ap-southeast-1`, each environment's account):**
- prod: production access; quota request **max send rate ≥ 500/s, ≥ 5 M per 24 h** (§9; the real legacy quota is open, Q-012).
  staging: production access at ≥ 500/s for the load test (§2, §9). dev: sandbox.
- **Account-level suppression list enabled for BOUNCE and COMPLAINT.** This backs up the app's
  `email_blacklist` (architecture §5). SES accepts a send to a suppressed address but doesn't deliver it, and counts it
  under the `Bounce` metric, not `Reputation.BounceRate`
  (`docs.aws.amazon.com/ses/latest/dg/sending-email-suppression-list.html`). Ingest treats that bounce as a hard
  bounce (`bounced`, SA-30 P-13; v0.13 said `skipped_blacklisted`, which is only for materialise); its sub-type
  (`OnAccountSuppressionList`) is not stated in that page, so confirm it in staging.
  The list is per account: Postwoman's starts empty, and legacy's stays in legacy's account (Q-I17).

**Sender identity (D-099): `info@mail.postman.gov.sg`, the domain shared with legacy.**
Every Postwoman email (campaign, test, OTP) comes from `info@mail.postman.gov.sg`, the address legacy sends from today
(`legacy/backend/src/core/config.ts:842`). The domain identity **`mail.postman.gov.sg`** is verified in Postwoman's
accounts as well as legacy's. SES allows one domain in several accounts, each with its own Easy DKIM keys, so legacy's
records are not touched. The identity, its DKIM and MAIL FROM settings are created by IaC; the DNS records are added by
the `postman.gov.sg` zone owner (Cloudflare, legacy's operators, `legacy/docs/downtime-procedure/index.md:20`; Q-030).

| Record | Name | Value | One per | Notes |
|---|---|---|---|---|
| DKIM (Easy DKIM, RSA 2048) | `<token>._domainkey.mail.postman.gov.sg`, 3 names | CNAME `<token>.dkim.amazonses.com` | **account** (tokens differ per account) | dev, staging and prod all run the production image (`NODE_ENV=production`), so all three must send from exactly `info@mail.postman.gov.sg` (FE-48) and verify the identity: **9 CNAMEs in total**. dev needs it even in the sandbox, where the sender must be verified |
| MAIL FROM MX | `pw-bounce.mail.postman.gov.sg` | `10 feedback-smtp.ap-southeast-1.amazonses.com` | region (one record serves all three Postwoman accounts) | Exactly one MX on the name. It must be a subdomain of the identity and not be used to send or receive mail (`docs.aws.amazon.com/ses/latest/dg/mail-from.html`). It must differ from legacy's MAIL FROM, which is not in the repo (Q-030 asks), so neither app's records depend on the other's lifecycle |
| MAIL FROM SPF | `pw-bounce.mail.postman.gov.sg` | TXT `"v=spf1 include:amazonses.com ~all"` | region | AWS's published value. Behaviour on MX failure: **use default MAIL FROM**, so a DNS slip costs SPF alignment, not mail (DKIM still aligns) |
| DMARC | none from Postwoman | — | — | See below |

`bounce.postman.gov.sg` (v0.13) is withdrawn: it isn't under the new identity.

**DMARC.** v0.13's plan for Postwoman to publish `_dmarc.postman.gov.sg` and move it from `p=none` to `p=reject` is
withdrawn. The From domain carries live legacy mail, so the policy belongs to the zone owner, and any change affects
both apps. Receivers look up `_dmarc.mail.postman.gov.sg`, then fall back to `_dmarc.postman.gov.sg`. Postwoman passes
DMARC through:
- **DKIM:** Easy DKIM signs with `d=mail.postman.gov.sg`, the From domain, so it aligns even under `adkim=s`;
- **SPF:** `pw-bounce.mail.postman.gov.sg` aligns only under relaxed `aspf` (the default). Under `aspf=s`, DMARC still
  passes on DKIM.

So Postwoman's mail passes whatever policy exists, `p=reject` included, once its DKIM verifies. Before the first
staging send: read the current record (Q-030) and get OGP access to its `rua` reports, so Postwoman's mail can be seen
in them.

**What sharing the domain means.**
- Mailbox-provider reputation (Gmail, Outlook) is per domain, so Postwoman and legacy share it while both send. A bad
  Postwoman campaign hurts legacy's inbox placement, and the reverse.
- SES reputation (bounce and complaint rates, review, pause) is per account. An SES pause on one app doesn't stop the
  other.
- Events don't cross: each app names its own account's configuration set, so legacy's events never reach Postwoman's
  queue, and Postwoman's never reach legacy's callback.
- The Gmail and Yahoo bulk-sender rules (SPF or DKIM, DMARC, one-click unsubscribe) apply to the domain. One-click
  unsubscribe comes with S-070, which D-098 (5) already puts before any send to citizens.

**Alternative for dev and staging (PM call, only if the zone owner refuses 9 CNAMEs).** dev and staging could verify a
non-prod subdomain such as `nonprod.mail.postman.gov.sg`, but the exact `MAIL_FROM` check (D-099) would then need a
way to tell environments apart, which D-101 (1) chose not to add. Recommendation: verify `mail.postman.gov.sg` in all
three accounts. Staging is only a real rehearsal if it sends exactly as prod does, and dev stays in the sandbox.

**App side.** `MAIL_FROM=info@mail.postman.gov.sg` in every AWS environment; production refuses anything else (D-099;
FE-48 replaces the D-089 domain check at `packages/core/src/config.ts:64,75`). The display name is set per email:
`"<from name> via Postman"` for campaigns and tests (D-066), `Postman` for OTP (D-089), RFC 5322/2047-encoded
(`packages/core/src/providers/mail.ts`). SES tags (values `[A-Za-z0-9_-]`, never an address):
- campaign mail: `delivery_id`, `run_id`, `kind=campaign` (FE-49, SA-30 R16);
- OTP: `kind=otp` (`packages/core/src/identity/otp.ts:117`);
- test send: `kind=test`, `campaign=<id>` (`packages/core/src/campaigns/test-send.ts:227`).

**Configuration sets: static, defined in IaC, not created at runtime.**
- Legacy has two: `postman-email-open` (open tracking) and `postman-email-no-tracking`
  (`legacy/backend/src/core/config.ts:490-498`). Tracking can only be toggled per configuration set
  (`legacy/shared/src/clients/mail-client.class/index.ts:20-27`).
- Postwoman keeps the same two:
  - **`pw-<env>-tracking`** for campaign mail. Legacy's worker always sends campaigns with the open-tracking set
    (`legacy/worker/src/core/loaders/message-worker/email.class.ts:28`).
  - **`pw-<env>-no-tracking`** for OTP and test sends now, and transactional mail with `disable_tracking` later (as
    `legacy/backend/src/core/services/mail.service.ts:7-9`).
- Each has:
  - an SNS event destination to `ses-events` (§6.2);
  - TLS policy `REQUIRE`;
  - reputation metrics enabled;
  - a custom tracking domain for opens, if the human wants branded open links (optional; without one the open pixel
    loads from an AWS tracking host).
- Event types: `DELIVERY`, `BOUNCE`, `COMPLAINT`, `REJECT`, `DELIVERY_DELAY`, plus `OPEN` on the
  tracking set (architecture §6.4).
  - `SEND` is omitted: the API already returns the message ID, and `unconfirmed` rows reconcile from
    any later event.
  - **Wave 2, if the PM picks SA-61 Q-A2 (a):** two more sets for transactional mail only, `pw-<env>-tx-tracking` and
    `pw-<env>-tx-no-tracking`, the same as the two above plus `SEND`, so legacy's `SENT` status keeps its meaning
    without adding a Send event to every campaign email (10M a month). Same SNS destination, TLS and reputation
    metrics. Separate sets also give transactional mail its own bounce and complaint figures in CloudWatch (IE-56).
    Cost: about 1M more events a month, under $1 in SNS and SQS.
  - `RENDERING_FAILURE` is omitted because no SES templates are used.
  - `CLICK` is omitted because legacy doesn't track clicks.
  - Legacy subscribes to Sends (`legacy/README.md:180`).
- useSend makes the same per-tracking-mode split, with four sets
  (`reference/usesend/apps/web/src/server/service/ses-settings-service.ts`).
- **No agency custom From domains in MVP** (D-052; S-113 is below the cut line). Agencies publish no
  DNS records, the app creates no SES identities at runtime, and there is no admin console. If custom
  From domains return, they come back with the runtime identity flow and the IAM above.

### 6.1 Event contract (FE-53's fake and FE-54's ingest both match this)

With raw message delivery, the SQS message body **is** the SES event JSON: no SNS envelope, no SNS `MessageId`, no
signature (`docs.aws.amazon.com/sns/latest/dg/sns-large-payload-raw-message-delivery.html`). Shapes are from
`docs.aws.amazon.com/ses/latest/dg/event-publishing-retrieving-sns-examples.html`, with Postwoman's values filled in.

A full campaign `Delivery` event:

```json
{
  "eventType": "Delivery",
  "mail": {
    "timestamp": "2026-11-02T03:00:00.120Z",
    "source": "\"Ministry of Health via Postman\" <info@mail.postman.gov.sg>",
    "sourceArn": "arn:aws:ses:ap-southeast-1:111122223333:identity/mail.postman.gov.sg",
    "sendingAccountId": "111122223333",
    "messageId": "0107019a2b3c4d5e-6f708192-a3b4-c5d6-e7f8-091a2b3c4d5e-000000",
    "destination": ["success+42@simulator.amazonses.com"],
    "headersTruncated": false,
    "headers": [
      { "name": "From", "value": "\"Ministry of Health via Postman\" <info@mail.postman.gov.sg>" },
      { "name": "To", "value": "success+42@simulator.amazonses.com" },
      { "name": "Subject", "value": "Your flu jab reminder" }
    ],
    "commonHeaders": {
      "from": ["\"Ministry of Health via Postman\" <info@mail.postman.gov.sg>"],
      "to": ["success+42@simulator.amazonses.com"],
      "messageId": "0107019a2b3c4d5e-6f708192-a3b4-c5d6-e7f8-091a2b3c4d5e-000000",
      "subject": "Your flu jab reminder"
    },
    "tags": {
      "ses:configuration-set": ["pw-prod-tracking"],
      "ses:source-ip": ["10.30.16.25"],
      "ses:from-domain": ["mail.postman.gov.sg"],
      "ses:caller-identity": ["worker-send"],
      "ses:outgoing-ip": ["192.0.2.10"],
      "kind": ["campaign"],
      "delivery_id": ["1234567"],
      "run_id": ["89"]
    }
  },
  "delivery": {
    "timestamp": "2026-11-02T03:00:01.480Z",
    "processingTimeMillis": 1360,
    "recipients": ["success+42@simulator.amazonses.com"],
    "smtpResponse": "250 2.6.0 Message received",
    "remoteMtaIp": "192.0.2.20",
    "reportingMTA": "a8-1.smtp-out.ap-southeast-1.amazonses.com"
  }
}
```

**`mail.tags` maps each tag name to an array of strings**, and SES adds its own `ses:*` tags. Every message carries
`kind` (`campaign`, `otp`, `test`); campaign mail adds `delivery_id` and `run_id`, test mail adds `campaign`. The other types carry the same `mail` object (Open and
DeliveryDelay may omit `headers`, `commonHeaders` or `sourceArn`, so nothing may depend on them) plus one block:

```json
{ "eventType": "Bounce", "bounce": {
    "bounceType": "Permanent", "bounceSubType": "General",
    "bouncedRecipients": [{ "emailAddress": "bounce+7@simulator.amazonses.com", "action": "failed",
                            "status": "5.1.1", "diagnosticCode": "smtp; 550 5.1.1 user unknown" }],
    "timestamp": "2026-11-02T03:00:01.900Z",
    "feedbackId": "0107019a2b3c4d60-1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d-000000",
    "reportingMTA": "dsn; a8-1.smtp-out.ap-southeast-1.amazonses.com" } }

{ "eventType": "Complaint", "complaint": {
    "complainedRecipients": [{ "emailAddress": "complaint+3@simulator.amazonses.com" }],
    "timestamp": "2026-11-02T03:00:05.000Z",
    "feedbackId": "0107019a2b3c4d61-2b3c4d5e-6f7a-8b9c-0d1e-2f3a4b5c6d7e-000000",
    "complaintFeedbackType": "abuse", "arrivalDate": "2026-11-02T03:00:04.800Z" } }

{ "eventType": "Reject", "reject": { "reason": "Bad content" } }

{ "eventType": "Open", "open": {
    "ipAddress": "192.0.2.1", "timestamp": "2026-11-02T04:12:00.000Z",
    "userAgent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", "isBotEvent": "Unlikely" } }

{ "eventType": "DeliveryDelay", "deliveryDelay": {
    "timestamp": "2026-11-02T03:10:00.000Z", "delayType": "TransientCommunicationFailure",
    "expirationTime": "2026-11-02T15:00:00.000Z",
    "delayedRecipients": [{ "emailAddress": "someone@example.com", "status": "4.4.1",
                            "diagnosticCode": "smtp; 421 4.4.1 Unable to connect to remote host" }] } }
```

`bounceType` is `Permanent`, `Transient` or `Undetermined`; `complaintFeedbackType` may be absent. A Permanent bounce
to an address on SES's suppression list has sub-type `Suppressed` (global) or `OnAccountSuppressionList` (account).

**Fields the ingest reads** (nothing else):

| Field | Use |
|---|---|
| `eventType` | `Delivery`, `Bounce`, `Complaint`, `Reject`, `Open`, `DeliveryDelay`. Any other type (say `Send`, if someone adds it to a set) is deleted from the queue and counted as `ses_events{type=other}` |
| `mail.tags.kind[0]`, `mail.tags.delivery_id[0]`, `mail.tags.run_id[0]` | `kind=campaign` with `delivery_id`: the delivery row. `kind=otp` or `test`: no row (D-101 (3) still blacklists) |
| `mail.messageId` | SES message id, the same as `SendEmail`'s `MessageId`; reconciles an `unconfirmed` row |
| `<block>.timestamp` | When it happened. `Reject` has none: use `mail.timestamp` |
| `bounce.bounceType`, `bounceSubType` | `Permanent` = hard bounce (blacklist); `Transient`/`Undetermined` = soft |
| `bounce.feedbackId`, `complaint.feedbackId` | Part of the dedupe key |

What each event does to a row (precedence, blacklist) is SA-30 P-8 and P-13, not this section. Blacklisted
addresses go through `normaliseEmail` (P-13).

**Dedupe key: SES events have no event id**, raw delivery removes the SNS `MessageId`, and the SQS `MessageId` differs
when SNS delivers twice. Key (SA-30 P-13): `<eventType>:<mail.messageId>:<feedbackId for Bounce and Complaint, else the block's timestamp>`,
with `mail.timestamp` for Reject, which has no block timestamp.

**Mailbox simulator** (`docs.aws.amazon.com/ses/latest/dg/send-an-email-from-console.html`). Labels work
(`success+42@simulator.amazonses.com`), which is how a load test gets unique addresses. Simulator sends count against
the max send rate but not the daily quota or reputation, and are billed.

| Recipient (any `+label`) | Real SES | Fake SES (FE-53) |
|---|---|---|
| `success@simulator.amazonses.com` | Delivery | Delivery |
| `bounce@simulator.amazonses.com` | Bounce `Permanent`/`General`, `5.1.1` | Same |
| `complaint@simulator.amazonses.com` | Delivery, **then** Complaint | Same, in that order |
| `suppressionlist@simulator.amazonses.com` | Bounce `Permanent`/`Suppressed` | Same |
| `ooto@simulator.amazonses.com` | Delivery (the auto-reply goes to MAIL FROM, no event) | Delivery |
| `reject@simulator.amazonses.com` | **Not a real simulator address.** Real SES has none for Reject (it uses an EICAR attachment); never use it in staging | Reject (fake only) |
| Any other address | Delivery (or whatever the real mailbox does) | Delivery |

Fake SES specifics: `sendingAccountId` `000000000000`; `sourceArn`
`arn:aws:ses:ap-southeast-1:000000000000:identity/mail.postman.gov.sg`; `ses:configuration-set` = the request's
`ConfigurationSetName` (no event if none was named, as real SES); the request's `EmailTags` as one-element arrays;
headers may be just From, To and Subject. Events go out after the `200` response, with **no ordering promise against the
worker's own writes**: real SES can report a Delivery within a second, before the chunk's results are written (§6.2).

### 6.2 Event path settings and the ingest consumer

| Resource | Settings |
|---|---|
| SNS topic `ses-events` (standard) | SSE-KMS with `data`. Topic policy: `ses.amazonaws.com` may `sns:Publish` with `aws:SourceAccount` = this account and `aws:SourceArn` = the two configuration-set ARNs. The `data` key policy grants `ses.amazonaws.com` `kms:GenerateDataKey*` and `kms:Decrypt` (SES publishing to an encrypted topic) |
| Subscription | `sqs` → `provider-events`, `RawMessageDelivery=true`, no filter policy |
| SQS `provider-events` (standard) | SSE-KMS with `data`; the key policy grants `sns.amazonaws.com` `kms:GenerateDataKey*`/`kms:Decrypt` with `aws:SourceArn` = the topic. Queue policy: `sqs:SendMessage` only from `sns.amazonaws.com` with `aws:SourceArn` = the topic; deny without `aws:SecureTransport`. Visibility timeout **60 s**, retention **4 days**, `ReceiveMessageWaitTimeSeconds` **20**, redrive to the DLQ at **maxReceiveCount 10** (10 × 60 s rides out a database failover or a short outage before a message reaches the DLQ) |
| SQS `provider-events-dlq` | SSE-KMS with `data`; retention **14 days**; redrive-allow from `provider-events` only. Operators inspect it and redrive after a fix (`StartMessageMoveTask`, `Operator` permission set) |

**Consumer (FE-54).** Runs in `worker-jobs` (and in `--role=all` locally).
- `ReceiveMessage` with `MaxNumberOfMessages` 10, `WaitTimeSeconds` 20, the queue's 60 s visibility. **4 receive loops
  per task** (a constant): about 800 events/s per task at about 50 ms per batch, against about 350/s of Delivery events
  at full send rate; opens trickle in over hours.
- Per receive: parse all, apply them in one transaction (dedupe insert, forward-only updates, blacklist), then
  `DeleteMessageBatch` for the ones handled. A batch must finish well inside 60 s; a late one is redelivered and dedupe
  absorbs it. If the transaction fails, retry the messages one by one, so one bad message doesn't hold back nine.
- What's left on the queue (SA-30 P-13): a database error, malformed JSON or a missing `eventType`. After 10 receives SQS moves it to the DLQ, so a person sees
  it. An unknown `delivery_id` (redacted, or a bad tag) is deleted with the `ses_event_unmatched` metric. OTP and test
  events (`kind` tag) change no `deliveries` row, but their hard bounces and complaints still blacklist the address
  (D-101 (3)).
- SQS calls keep the SDK's default retries (receive and delete are idempotent), unlike SES (`maxAttempts: 1`).
- On SIGTERM: stop receiving (abort the long poll), finish the batch in hand, exit. Worker tasks get ECS
  `stopTimeout` 120 s (§13).
- **Never log the raw body:** `mail.destination`, `headers` and `commonHeaders` hold the recipient's address and the
  subject. Log `eventType`, `mail.messageId` and `delivery_id`. The queue keeps that personal data for up to 4 days and
  the DLQ for 14, both encrypted with `data`.

**Ordering race (settled in SA-30 P-8, revised after IE-26).** A Delivery can arrive while its row is still `sending`,
because the chunk writes its results in one UPDATE after all 50 sends, or because the worker died. Ingest **applies**
events to `sending` rows (they rank with `accepted`) and fills `provider_message_id` and `sent_at` from the event when
they are empty; the worker's result write keeps its guard and skips such a row, so nothing counts twice. Nothing is
deferred, so a dead worker's events no longer pile up towards the DLQ.

### 6.3 SES tenants (optional)

**Optional, recommended for evaluation: SES tenants per agency.**
- SES tenant management isolates reputation per tenant. SES can automatically pause only the
  offending tenant instead of putting the whole account under review, and AWS Trust & Safety can
  enforce at tenant level (`docs.aws.amazon.com/ses/latest/dg/tenants.html`).
- With one shared sender identity (D-052), every agency shares one reputation, so this matters more:
  it stops one agency's bad list from stopping every agency's mail.
- Costs:
  - extra per-tenant pricing;
  - `TenantName` on every send;
  - associating identities and configuration sets per tenant;
  - a tenant-paused state the app must surface.
- useSend supports it (`reference/usesend/apps/web/src/server/aws/ses.ts:106-124,254`).
- Not in MVP by default. Q-I12.

## 7. Observability

Proposal: **AWS-native, all in `ap-southeast-1`.**
- Legacy sends traces/logs to Datadog US (`legacy/backend/.ebextensions/99datadog.config:20`) and
  errors to Sentry (`legacy/amplify.yml:6-9`).
- Keeping them is a residency decision for the human (Q-010).

| Need | Service | Detail |
|---|---|---|
| Logs | CloudWatch Logs (awslogs driver), group per service, `logs` CMK | Structured JSON with a request ID. **PII redaction in the shared logger**: emails and CSV params are masked; bodies and query strings are dropped on citizen routes. Retention per §2 |
| Metrics | Container Insights; Aurora Database Insights (standard); ElastiCache metrics; SES account + reputation metrics; app metrics via Embedded Metric Format | Emails/s, send errors, BullMQ waiting/active/delayed/failed per queue, SQS oldest-message age, import rows/s, event-ingest lag, reconciler re-enqueues |
| Traces | OpenTelemetry → ADOT sidecar → X-Ray, 5% sampling (100% on errors) | Optional for MVP |
| Errors | Logs Insights + metric filter on `level=error` with alarms | Replaces Sentry |
| Frontend | CloudWatch RUM (optional, `ap-southeast-1`) | Replaces Datadog RUM (`legacy/frontend/src/index.tsx:36-39`) |
| Uptime | Synthetics canaries every 5 min: login page, `/health`, an unsubscribe page, `/p/test` plus Singpass's discovery document (§1.6 c) | Replaces Pingdom |
| Scheduled jobs | Success metric per job scheduler; alarm treats missing data as breaching | Replaces Cronitor |
| Alerting | CloudWatch alarms → SNS → email + Slack (Amazon Q Developer in chat applications) | |
| Audit | CloudTrail (management + S3 data events on `uploads`, `attachments`, `exports`) + `audit_log` export (§11 item 8) | |

**Prod alarms (initial):**

| Area | Alarm |
|---|---|
| API | ALB 5xx > 1% for 5 min; p95 > 2 s |
| Queues | SQS `provider-events` oldest > 5 min; DLQ > 0; `job_failed` > 0 per 5 min (§7.1); **stuck runs**, reconciler re-enqueues > 0 (signals lost jobs) and **reconciler heartbeat missing**, as defined in §7.1 |
| Delivery health | `unconfirmed` deliveries > 0.1% of a run; `account_blocked` > 0 (§7.1) |
| SES | Bounce rate > 4%, complaint rate > 0.08% (below AWS's 5% / 0.1% review levels); throttling sustained; 24 h quota usage > 80% |
| Aurora | CPU > 70% (writer and reader); connections > 80%; oldest transaction > 10 min; **`AuroraReplicaLag` > 2 s for 5 min** (normally milliseconds); `deliveries` dead tuples > 20%; **furthest-ahead partition fewer than 2 intervals away** for `deliveries` or `delivery_events`, and **any row in a default partition** (`partman.check_default()`), both published by the maintenance job (catch a silent pg_partman maintenance failure) |
| ElastiCache | Memory > 60% (with `noeviction`, full means writes fail and sending stops); replication lag; failover event; CPU > 70% (Redis is single-threaded) |
| Login (OTP) | App metrics via EMF from `api` log lines (namespace `Postwoman`; the awslogs driver needs no EMF header): `rate_limited` (dimensions `service=api`, `limiter` = `ip`, `email` or `global`) with `limiter=global` **> 0** → alarm (the D-056 ceiling tripped; treat missing data as not breaching); `otp_sent` (dimension `service=api`) above its anomaly-detection band for 15 min → alarm. Bounces on OTP mail > 50 per hour once SES event ingest lands (S-060; OTP sends carry the SES tag `kind=otp`). Thresholds PROPOSED until Q-012. Under D-052 anyone can make Postwoman mail any `.gov.sg` address, and bounces count against the one shared sender |
| SES other bucket | EMF metric `ses_busy` (namespace `Postwoman`, dimensions `service`, `limiter=ses_other`; from `apps/api/src/auth.ts` for OTP and test send) **> 10 in 5 min** → alarm: the 90/s `rl:ses:other` reserve is exhausted (OTP flood or a reserve too small). Missing data is not breaching |
| ECS | Task restarts > 3 per 10 min; **worker-jobs memory utilisation > 70% for 5 min** (no Node heap cap, so this is the early warning before an out-of-memory kill) |
| Synthetics | Failing 2 runs in a row |
| Security | `BreakGlass` sign-in; GuardDuty high findings |

### 7.1 Send and event-ingest metrics (Sprint 6, IE-25)

EMF from the worker's logs, namespace `Postwoman`, dimension `service` (`worker-send` or `worker-jobs`) plus the ones
listed. **Never a run, campaign or delivery id as a dimension:** each distinct dimension set is a billed custom metric;
put ids in the log line as plain properties.

| Metric | Emitted by | Extra dimensions | Alarm |
|---|---|---|---|
| `send_result` (count) | worker-send, once per chunk, one datapoint per class | `class` = the six classes in architecture §7.1 | `class=account_blocked` **> 0** → page: the `send` queue is paused and needs ops (FE-50); `class=throttled` > 0 in 5 consecutive minutes → warn (the limiter is above the real SES rate, Q-012); `class=rejected_permanent` > 1% of `accepted` over 15 min → warn |
| `job_heartbeat` (count) | worker-jobs, after each successful run of a job scheduler | `job` = `reconciler` (its tick includes the sweep, SA-30 P-10), `partition_maintenance` | reconciler: sum < 1 over 3 min; partition maintenance: < 1 over 2 h. Missing data is breaching |
| `reconciler_reenqueued` (count) | reconciler | — | > 0 → warn (jobs were lost: Redis flush or failover) |
| `unconfirmed_marked` (count) | reconciler's sweep step: rows a dead worker left `sending` (since ae709f1 a live worker writes ambiguous results as `unconfirmed` itself and counts them as `send_result{class=ambiguous}`) | — | > 0 → warn (a worker died mid-chunk) |
| `run_unconfirmed_pct` (0-100) | once, when a run becomes `done`: by worker-send when a chunk finishes it, by worker-jobs when the reconciler does | — | > 0.1 → alarm on **both** `service` values (metric math `MAX` over the two, or one alarm each) |
| `runs_stalled` (gauge) | reconciler tick: runs it found stalled (SA-30 P-10) | — | **Stuck runs:** > 0 in 10 consecutive minutes → alarm (re-adding jobs didn't help: paused queue, `account_blocked`, a broken worker) |
| `runs_running`, `send_waiting`, `send_active`, `send_delayed` (gauges) | reconciler tick (BullMQ `getJobCounts` on `send`) | — | None; `send_waiting` drives worker-send scaling (§9) |
| `ses_events` (count) | ingest, per batch | `type` (`eventType`, or `other`), `kind` (`campaign`, `otp`, `test`) | `type=Bounce, kind=otp` > 50 per hour (the §7 Login row) |
| `ses_event_unmatched` (count) | ingest, a `delivery_id` with no row (deleted, SA-30 P-13) | — | > 10 in 15 min → warn (bad tags, or events for redacted rows) |
| `ses_event_unexpected_state` (count) | ingest, an event for a `queued`, `failed` or `unsent` row (SA-30 P-13, E18) | — | > 0 → warn: a call classed `not_sent_transient` was in fact sent |
| `images_dropped` (count, S-033, IE-42, D-134) | worker-send, once per chunk: images the renderer removed (ADR 0005, row R) | — | None. Ops reads it with the per-chunk log line (run id, chunk no and count, like every worker-send line; no host, no URL; note I5; the run gives the campaign) when an officer asks why an image is missing |
| `job_failed` (count) | worker-send and worker-jobs (alarm on both `service` values), BullMQ `failed` event after the last attempt | `queue` (`send`, `jobs`), `job` (name) | > 0 per 5 min → warn. Failed jobs are removed at once (`removeOnFail: true`, SA-30 P-4, P-6), so Redis holds nothing to count; the log line is the record |

SES's own `AWS/SES` metrics (`Reputation.BounceRate`, `Reputation.ComplaintRate`, `Send`, `Bounce`) keep the alarms in
the SES row above.

## 8. Backup and disaster recovery

| Asset | Protection | Retention |
|---|---|---|
| Aurora | Storage replicated across 3 AZs; reader as failover target (prod); continuous backup with PITR | 14 days |
| Aurora | AWS Backup daily cluster snapshot, copied to a **same-region** vault in the log-archive/backup account with Vault Lock (compliance mode) | 14 days |
| ElastiCache | Multi-AZ replica; daily snapshot | 1 day. Not source of truth: the reconciler rebuilds jobs from Postgres (architecture §6.5); sessions are lost on flush |
| S3 `attachments` | Versioning; noncurrent versions expire after 30 days | While links in sent Postwoman emails must resolve |
| S3 `uploads` / `exports` | `uploads`: deleted by `jobs:import` when the import ends, unversioned, lifecycle backstop (§1.1); `exports`: lifecycle delete | 7 / 7 days |
| S3 `audit` | Object Lock compliance in prod; governance in dev and staging, so test objects can be removed (SA-73 P2-3) | Q-I8 (placeholder 2 years) |
| Secrets / KMS | 30-day recovery windows, deny-delete, escrow for the unsubscribe token key | — |
| Infrastructure | Recreated from Pulumi stacks; no hand-made resources (legacy is click-ops apart from the crons, IE-1 §7) | — |

**Backups extend retention.** Redaction is at 30 days (F-52, D-022), but backups keep data up to 14
more days. Either state this in the retention schedule or shorten backup retention (Q-I5).

**Targets (proposed; need human sign-off):**

| Scenario | RPO | RTO | How |
|---|---|---|---|
| AZ loss | 0 for Postgres; seconds of Redis writes | < 5 min (Aurora failover to the reader typically < 60 s, often < 30 s) | Aurora reader in the other AZ + ElastiCache Multi-AZ; ECS/ALB in 2 AZs; NAT per AZ |
| Bad deploy | 0 | < 15 min | ECS deployment circuit breaker with rollback |
| Data corruption / operator error | ≤ 5 min | ≤ 4 h | PITR to a new instance, repoint |
| Account compromise | ≤ 24 h | ≤ 1 day | Restore from the locked cross-account vault |
| **Region loss** | — | Until AWS recovers | **No cross-region DR**, because data must stay in `ap-southeast-1` (Q-I5) |

**Lease vs failover.** Aurora failover to a replica typically takes under 60 s (`docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Concepts.AuroraHighAvailability.html`). The `sending`
lease is **180 s** (architecture v3 §6.2, agreed), so a failover does not push in-flight rows to
`unconfirmed`. After a failover, a pooled connection may still reach the old writer (now a reader)
and fail with SQLSTATE `25006` (read-only transaction): the pool discards that connection and the
operation retries, like any other connection error.

**Redis loss.** BullMQ jobs reference Postgres rows only. Rows are claimed before the SES call and
never resent once they have a provider ID. A reconciler re-enqueues missing chunks from Postgres
(architecture v3 §6.2, §6.5; ADR 0001). A Redis failover or flush therefore costs about a minute of
sending, plus officer sessions.

**Restoring production data without re-sending (wave 2, IE-54).** A point-in-time or snapshot restore brings back
campaigns as `scheduled` (and runs as `running`) that had already started after the restore point. Started normally,
the `scheduled-sends` poller and the reconciler would email citizens again. So a restore always starts worker-jobs with
`SEND_STARTS_PAUSED=true` (the poller starts nothing, the reconciler re-enqueues no `send` chunks) and the `send` queue
paused. An operator then compares campaigns and runs with SES sending statistics and the event log after the restore
point, marks what was already sent, and only then sets it to `false`. Built in FE-107 (D-155 (2)).
While paused, the poller keeps emitting `scheduled_overdue` and its heartbeat (SA-63 on 9341e6e), so the overdue alarm
would page for campaigns held on purpose. The runbook therefore **disables the actions of the `scheduled_overdue` alarm**
(and `runs_stalled`, which paused runs also trip) before setting the flag, and re-enables them right after setting it back
to `false`. Anything still overdue then pages as normal. The heartbeat alarm stays on: a dead poller during a restore is
still worth knowing about. No code change.

**Restore drill.** Each quarter, restore a prod snapshot into an isolated VPC with no SES access,
check row counts, then destroy it. This replaces the manual steps in
`legacy/docs/downtime-procedure/index.md:28-33`.

**Schema changes.** Expand/contract migrations; Blue/Green deployments (supported for Aurora PostgreSQL) for major upgrades (legacy prepared
for it: `legacy/backend/src/core/utils/find-or-create.ts:21`).

## 9. Scaling for large campaigns

**Assumptions** (architecture §6.3; replace when Q-012 is answered):

| Dimension | Value |
|---|---|
| SES max send rate (prod) | 500/s; daily 5 M |
| Largest campaign | 500k planning, 1M design headroom |
| Monthly volume | 10 M campaign + 1 M transactional |
| Split (D-028; same formula as architecture v3 §6.2) | `usable = 0.9 × quota` = 450/s. Campaigns `0.8 × usable` = 360/s, rounded down to whole chunk jobs: **7 jobs/s = 350/s** (D-103) via the BullMQ Pro global limiter on `send`. `other_reserve` = the remaining **90/s** via the Redis bucket `rl:ses:other` (transactional peak 50/s, plus test sends, OTP, digests, completion emails; used by `api` and `worker-jobs`). The split is static, because BullMQ's limiter can't borrow unused reserve |

**Throughput is set by the SES account rate.**
- At 350/s (D-103), a 500k campaign takes about 24 min and 1M takes about 48 min. Legacy runs at 225/s per
  campaign (`legacy/backend/src/core/config.ts:505-509`).
- The `send` queue's global limiter is `floor(0.8 × 0.9 × quota / C)` jobs/s. With C = 50, that is 7 chunk jobs/s.
  The limiter is a fixed 1 s window that releases jobs at its edge, so each job paces its 50 sends across about 1 s
  (D-103, SA-30 R17); SES then sees an even rate, not 350 messages at once.
- useSend splits its SES quota the same way, as a transactional percentage
  (`reference/usesend/apps/web/src/server/service/email-queue-service.ts:51-64`).

**`worker-send`.**
- Tasks are 1 vCPU / 2 GB, BullMQ worker concurrency **12** chunk jobs per task (D-104). A paced job takes about
  1 s against the fake and may take 1.1-1.2 s against real SES (claim, result write, latency); keeping 7 job starts/s
  needs 7 × that many slots, and 8 holds only up to 1.14 s per job, while 12 holds up to 1.7 s. One task reaches the
  full 350/s; CPU follows throughput, not slots. Each job has at most 10 SES
  calls in flight (pacing keeps the real number near 5).
- Use an SES client with a keep-alive HTTPS agent and `maxSockets` of about 120 (= 12 × 10). The SDK default of
  50 caps concurrency.
- CPU: FE-51 measured one worker at 350/s using 29% median, 47% peak of one core and 286 MiB, with event ingest in the
  same process (legacy measured about 200/s per process, `legacy/docs/sending.md:126`). Staging confirms on Fargate;
  if a task runs hot, the CPU step below adds a second one.
- One task covers 350/s; a second comes from scaling. Autoscaling: min 1, max 6. **Not target tracking on waiting jobs:** the global limiter keeps
  thousands of chunk jobs waiting for the whole of a large run by design, so that target would always ask for the
  maximum. Instead, step scaling on `send_waiting` (§7.1): > 0 → 2 tasks; plus one task when CPU > 70% for 5 min, up
  to 6. Back to 1 when `send_waiting` = 0 for 15 min.
- ECS `stopTimeout` 120 s, so a chunk in flight finishes on deploy or scale-in; the 180 s lease covers a kill.

**`worker-jobs`.**
- **1 vCPU / 2 GB** per task. Min 1, max 3, scaling on SQS oldest-message age and the `jobs` backlog.
- A 1M-row import is a streamed parse plus 10k-row chunked inserts (`IMPORT_CHUNK_ROWS`). Measured in the Linux
  image (FE-29): 1M rows in 12 s, peak RSS 336 MB at one import per worker and 376 MB at two; the process idles at
  216 MB and each import adds about 25 MB, flat in the row count. **No `--max-old-space-size` cap**: a 160 MB heap
  would keep a pure import under 300 MB but risks out-of-memory kills for later jobs (exports); the memory alarm in §7 covers it.
- Each import holds a session advisory lock on its own pool client for the whole run (IE-21), so one import uses
  2 of the task's connections. From Sprint 6 worker-jobs also runs 4 ingest loops (one connection each per batch),
  materialise and the reconciler, so **worker-jobs sets `DB_POOL_MAX=15`** (two imports 4 + ingest 4 + materialise 1 +
  reconciler 1 + partition maintenance 1 = 11, with room; IE-26).
- Event ingest of about 1-1.5 M events per 500k campaign (architecture §6.3) arrives over hours and
  is batched per SQS receive (10 messages).

**ElastiCache sizing.**
- A 1M campaign is 20,000 chunk jobs (ADR 0001). A BullMQ job hash with IDs-only payload is about
  1-2 KB, so about 40 MB per 1M campaign.
- Sessions, OTPs and rate-limit keys are a few MB. The Sprint 5 keys are small and always carry a TTL: `rl:ses:other`
  (one hash, `PEXPIRE` 10 s), `rl:test:user:<userId>` (a rolling-hour sorted set of at most 20 entries, about 2 KB per
  officer who tested in the last hour, `PEXPIRE` 1 h, D-084), and an import job is about 2 KB whatever the file size
  (data `{ importId }`, `removeOnComplete: true`, `removeOnFail` 1,000 or 7 days).
- **Set `removeOnComplete` (e.g. `{ age: 3600, count: 1000 }`) and `removeOnFail` (e.g. 7 days) on
  every queue.** BullMQ keeps completed jobs by default, and with `noeviction` memory only grows.
- Keep the events stream trimmed (BullMQ `streams.events.maxLen`, default ≈ 10k).
- Memory is not the constraint. CPU is: Redis is single-threaded, and BullMQ's Lua scripts run on it.
  `cache.m7g.large` (2 vCPU, ~6.4 GB, no burst credits) gives steady CPU.
- Load-test check: CPU < 50% at 7 jobs/s plus API traffic. If it is comfortably below, consider
  `cache.t4g.medium` (burstable; saves about $200/month).

**Postgres** (architecture §6.3): per message, about 1 insert + 2 batched updates + 1-2 event
updates (no `SEND` events), so about 2,000-3,500 row writes/s at 360 emails/s, plus index writes.
- **Aurora `db.r7g.large` writer, I/O-Optimized.** Storage grows automatically; there is no volume or
  IOPS to size. I/O-Optimized because the send path is write-heavy (§10).
- **Reader endpoint (D-046, D-051):** one Aurora Replica at the writer's class (`db.r7g.large`) in the other AZ, promotion tier 0. It
  is the failover target, so a smaller reader would leave an underpowered writer after failover. Use
  it only for lag-tolerant reads: exports, reports, dashboards and officer list views. Never for the
  send pipeline, claims, idempotency checks or any read-after-write path. Aurora's reader endpoint
  connects to the writer when no reader is available, so dev and staging (no reader) need no special
  config. Alarm on lag (§7). Queries on an Aurora PostgreSQL reader can be cancelled with "canceling statement due
  to conflict with recovery", for example during replication recovery after a writer restart; AWS
  says the client can retry once the reader catches up
  (`docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/AuroraPostgreSQL.Replication.html`).
  Exports keep keyset pages in short transactions and retry a cancelled page. No reader parameter is
  tuned for this; leave the cluster's replication settings at their defaults.
- **Load-test gate:** CPU > 60% or rising commit latency at target rate means moving to
  `db.r7g.xlarge` (add the larger reader first, fail over to it, then resize the old writer).
- **Partitioning** (architecture v3 §5, agreed):
  - `deliveries` monthly by `queued_at`, using `pg_partman` (available on Aurora PostgreSQL), which creates
    partitions ahead.
  - `delivery_events` weekly by `occurred_at`, with partitions dropped after 30 days.
  - Redaction **deletes** rows, so emptied `deliveries` partitions are dropped.
  - **Installing pg_partman (D-046, replaces D-040's bootstrap).** pg_partman is **not** a trusted
    extension on Aurora/RDS (`docs.aws.amazon.com/AmazonRDS/latest/UserGuide/PostgreSQL.Concepts.General.FeatureSupport.Extensions.html`),
    so `CREATE EXTENSION` needs `rds_superuser`. **The human runs this script once per environment**
    as the master user, connected to the app database, before the first `migrate` (D-051). It creates
    no roles and sets no role defaults, and it is idempotent, so re-running it is safe. The same file
    runs locally from `/docker-entrypoint-initdb.d` and in the Testcontainers setup: `packages/core/src/db/pg-partman.sql`
    (statements identical to the block below, checked at IE-13).

    ```sql
    -- Postwoman pg_partman setup (infra.md §9, D-050/D-051). Run as the master user
    -- (rds_superuser), connected to the Postwoman database. Idempotent.
    CREATE SCHEMA IF NOT EXISTS partman;
    CREATE EXTENSION IF NOT EXISTS pg_partman SCHEMA partman;  -- 5.x on Aurora PG 17.10+

    -- migrator_user calls create_parent, owns the partitions, and runs maintenance through
    -- ops.run_partition_maintenance() (pg_partman README grants for a non-superuser).
    GRANT ALL ON SCHEMA partman TO migrator_user;
    GRANT ALL ON ALL TABLES IN SCHEMA partman TO migrator_user;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA partman TO migrator_user;
    GRANT EXECUTE ON ALL PROCEDURES IN SCHEMA partman TO migrator_user;

    -- Drizzle's migrator runs CREATE SCHEMA IF NOT EXISTS for its journal (schema ops), which
    -- checks CREATE on the database; pg_partman needs TEMPORARY. Skip if migrator_user owns the DB.
    DO $$ BEGIN
      EXECUTE format('GRANT CREATE, TEMPORARY ON DATABASE %I TO migrator_user', current_database());
    END $$;
    -- On PG15+ only the database owner can create in schema public by default.
    GRANT USAGE, CREATE ON SCHEMA public TO migrator_user;
    ```

    *Check first:* if `migrator_user` already owns the database or schema `public`, the last two
    grants are no-ops. After an engine minor upgrade that ships a newer pg_partman, run
    `ALTER EXTENSION pg_partman UPDATE;` and then the four `partman` grants again (new functions aren't
    covered by the earlier `ON ALL FUNCTIONS`).
  - **Everything else needs no superuser** and lives in migrations run by `migrator_user`: tables,
    schema `ops` (needs `CREATE` on the database), `create_parent`, and the grants to `server_user`
    (`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES` and `USAGE, SELECT ON ALL SEQUENCES IN SCHEMA
    public`, plus `ALTER DEFAULT PRIVILEGES IN SCHEMA public` with no `FOR ROLE`, because the owner
    sets its own defaults; `REVOKE UPDATE, DELETE ON audit_log`). That removes the earlier
    "master acts as migrator" problem entirely.
  - **Maintenance:** an hourly BullMQ job scheduler in `worker-jobs` (connected as `server_user`) calls
    `ops.run_partition_maintenance()`, a `SECURITY DEFINER` function owned by `migrator_user` (so new
    children are owned by `migrator_user` and retention drops work) with a fixed `search_path` and
    `SET lock_timeout = '5s'`, whose body only calls `partman.run_maintenance()` (not
    `run_maintenance_proc()`: a definer routine can't commit). `server_user` gets `EXECUTE` on it and no
    other DDL. The lock timeout stops partition DDL from queuing behind a long transaction and stalling every
    insert on `deliveries`; a timed-out run retries next hour. Not pg_cron: one scheduler, no
    parameter-group restart. Premake: `deliveries` ≥ 3 months, `delivery_events` ≥ 4 weeks.
  - **Default partitions are kept**, so an insert never fails mid-send. Rows in a default partition
    block creating the partition for that range, so maintenance for it fails until the rows are moved
    (`partman.partition_data_proc`, run by an operator as `migrator_user`). Two alarms in §7 catch this
    long before it happens.
- **Vacuum:**
  - `deliveries` has 3 indexes (architecture §5.1 is canonical): PK `(id, queued_at)`,
    `(active_run_id, chunk_no)`, and `UNIQUE (first_run_id, import_row_no, queued_at)`.
  - `status` is not indexed and `fillfactor=85` is set, so status updates can be HOT.
  - Per-table `autovacuum_vacuum_scale_factor=0.01` and `autovacuum_vacuum_cost_limit=2000`.
    A partitioned parent has no storage, so these and `fillfactor` go on the pg_partman template
    table **before** `create_parent` makes the first children (or are also set on the children it
    already made); template changes only reach children created afterwards.
  - Aurora **DB cluster parameter group**: `autovacuum_max_workers=5`, `maintenance_work_mem=1GB`,
    `autovacuum_naptime=15s`, `idle_in_transaction_session_timeout=60000` (§3), `rds.force_ssl=1`.
    Check them against the existing cluster's group; a change to `autovacuum_max_workers` needs a reboot.
  - `REINDEX CONCURRENTLY` only when the bloat alarm fires (§7), not on a schedule.
- **No giant transactions** (agreed): CSV import uses chunked `COPY` into `import_rows` with an atomic
  status flip, and exports read in keyset pages in short transactions. The alarm on oldest
  transaction age (§7) catches regressions.
- **Stats** (agreed): 16 counter shards per campaign (`campaign_stats_shards`), summed on read, so no
  hot row.

**API.** Min 2, max 6 tasks (1 vCPU / 2 GB), scaling on ALB requests per target and CPU at 60%.

**Max DB connections at full scale.** api 6 × 10, plus worker-send 6 × 10, plus worker-jobs 3 × 15,
plus migrate 5, gives about 170.

**Load test before launch:** a 500k-recipient campaign in staging at 350/s (D-103), ≤ 25 min, zero duplicates
(backlog S-052b), then a run with a worker kill, a Redis failover and an Aurora failover mid-send. Steps, what to
watch and pass criteria are in the runbook, §9.2. An optional 1M run checks headroom.

### 9.1 Send-path configuration (Sprint 6, IE-25)

Every key goes through the schema in `packages/core/src/config.ts` (D-082); no code reads an SDK environment variable.
Every AWS environment runs `NODE_ENV=production` (the image sets it, §13), so "production requires" below means dev,
staging and prod alike.
"worker" means both roles unless a role is named.

| Key | Services | Local compose | dev | staging | prod | Rule |
|---|---|---|---|---|---|---|
| `RECIPIENT_ALLOWLIST` (new) | api, worker | unset = everyone (the sink) | `*@simulator.amazonses.com,*@open.gov.sg` (OGP officer domain, so officers can test to their own inboxes; D-101 (6)) | same | Same as staging until the S-111 launch go/no-go sets `*` (D-218 (5)) | D-101 (1): **required whenever `NODE_ENV=production`** (every AWS environment), so a deployment that forgets it won't start; `*` is the explicit "everyone". Exact addresses and `*@domain` entries, comma-separated, lower case. Checked by the send route (refuses the send, D-101 (2)), the test send (400 per address, D-101 (6)), and worker-send before each `SendEmail` (SA-30 P-12) |
| `MAIL_FROM` | api, worker | `donotreply@postwoman.localhost` (default) | `info@mail.postman.gov.sg` | same | same | Production refuses anything else (D-099, FE-48) |
| `APP_ORIGIN` | api, **worker** | `http://localhost:3000` (default) | `https://<app host>` | same | same | worker-send renders the crest URL and the placeholder unsubscribe link `${APP_ORIGIN}/unsubscribe/test` into every campaign email, so production must require an `https://` value for `worker` too, not only `api` (`config.ts:77` today) |
| `SES_MAX_SEND_RATE` (new) | worker-send | `500` (default) | `1` (sandbox) | granted rate (≥ 500) | granted rate (500 assumed, Q-012) | The account's max send rate. Limiter max = `floor(0.8 × 0.9 × SES_MAX_SEND_RATE / SEND_CHUNK_SIZE)` jobs per 1 s (D-103: 7 at 500, so 350 messages/s); each job paces its sends across about 1 s. In the dev sandbox this floors to 0: the code must use at least 1 job per window there, or dev never sends |
| `SES_OTHER_RATE_PER_S` | api, worker-jobs | `90` (default) | `1` | `0.18 × granted` | `90` | Exists (Sprint 5). Set it to `0.2 × 0.9 × SES_MAX_SEND_RATE` whenever the quota changes |
| `SEND_CHUNK_SIZE` (new) | worker | `50` (default) | 50 | 50 | 50 | C in architecture §6.2. A key only so a load test can try another size without a rebuild. It **must divide 10,000**, materialise's batch, so `chunk_no` stays continuous across batches (SA-30 P-4); the schema should refuse other values. Materialise and the limiter read the same value, so change it only with no run in flight |
| `SEND_JOB_CONCURRENCY` (new) | worker-send | `12` (default) | 12 | 12 | 12 | BullMQ worker concurrency per task (D-104): one task keeps 7 starts/s with paced jobs of up to 1.7 s (§9). Each job holds a DB connection only for its claim and result write, so `DB_POOL_MAX` 10 fits; a brief peak waits in the pool queue rather than failing |
| `SEND_INFLIGHT_PER_JOB` (new) | worker-send | `10` (default) | 10 | 10 | 10 | Cap on SES calls in flight per chunk job. The SES client's keep-alive agent needs `maxSockets` ≥ `SEND_JOB_CONCURRENCY × SEND_INFLIGHT_PER_JOB` (120) |
| `SES_CONFIGURATION_SET_TRACKING` (new) | worker (both roles: the production check is per service `worker`) | `pw-local-tracking` (default) | `pw-dev-tracking` | `pw-staging-tracking` | `pw-prod-tracking` | Sent as `ConfigurationSetName` on campaign mail. Production refuses the local default |
| `SES_CONFIGURATION_SET_NO_TRACKING` (new) | api (OTP, test send), worker-jobs (later) | `pw-local-no-tracking` (default) | `pw-dev-no-tracking` | … | `pw-prod-no-tracking` | Same rule |
| `SES_EVENTS_QUEUE_URL` (new) | worker-jobs (required in production for the jobs role, `apps/worker/src/main.ts`) | `http://sqs:9324/000000000000/provider-events` | `https://sqs.ap-southeast-1.amazonaws.com/<account>/provider-events` | same pattern | same pattern | The full URL. Don't call `GetQueueUrl`: ElasticMQ answers with `localhost`, which is wrong inside compose |
| `SQS_ENDPOINT` (new) | worker-jobs | `http://sqs:9324` | unset | unset | unset | Local only; replaces the SDK's `AWS_ENDPOINT_URL_SQS` (D-082 pattern); production refuses it |
| `SES_ENDPOINT` | api, **worker** | `http://ses:8005` | unset | unset | unset | Exists; compose must now set it on the worker too (§12) |

`DB_POOL_MAX` 10 stays enough for worker-send: 12 concurrent jobs, each holding a connection only for its claim and
its result transaction.

### 9.2 Runbook: 500k staging load test (IE-29)

**Status: ready for the human.** Local reference numbers come from FE-51
(`docs/rewrite/notes/fullstack-engineer-s052b-load.md`, 1eb0925): one worker (`--role=all`, 8 × 10, rate 500) sent
100k at 334/s with a 15 s injected throttle and a mid-chunk kill. Results: 0 duplicates, 0 failed, 7 `unconfirmed` from
the kill; worker CPU median 29% and peak 47% of one core, 286 MiB; Redis peak 4 MiB; materialise of 1M rows took
11.1 s. A clean 100k run at the D-104 setting (one worker, 12 × 10, no faults) sent at **349/s** with CPU median 36%
and peak 50% of one core, 295 MiB, Redis 4 MiB. The human runs this after Pulumi staging exists. Nobody on the team runs it or calls AWS.

**Goal (backlog S-052b, D-103):** a 500,000-recipient campaign sent at 350/s on a 500/s quota, from Send to Sent in
**≤ 25 min**, with **zero duplicate sends** and **zero rows left `failed` because of throttling**. Run B adds failures
mid-send.

#### A. Before the day

| # | Step | Check |
|---|---|---|
| A1 | Pulumi staging at prod data classes for the day: Aurora writer + reader `db.r7g.large` (§2), ElastiCache `cache.m7g.large`, worker-send max 6 tasks, worker-jobs max 3 | Stack outputs show the classes |
| A2 | SES staging account has production access with max send rate ≥ 500/s | SES console, Account dashboard: "Maximum send rate" ≥ 500 |
| A3 | Identity `mail.postman.gov.sg` verified in the staging account: DKIM "Successful", MAIL FROM `pw-bounce.mail.postman.gov.sg` "Success" (Q-030 records in place) | SES console, Identities |
| A4 | Configuration sets `pw-staging-tracking` and `pw-staging-no-tracking` exist with their SNS destination; SNS → SQS raw delivery; account-level suppression on (§6, §6.2) | SES and SQS consoles |
| A5 | Config (§9.1): `SES_MAX_SEND_RATE=500` (7 jobs/s = 350/s); `SEND_CHUNK_SIZE=50`; `SEND_JOB_CONCURRENCY=12` (D-104); `SEND_INFLIGHT_PER_JOB=10`; `SES_OTHER_RATE_PER_S=90`; `RECIPIENT_ALLOWLIST` includes `*@simulator.amazonses.com` and the officer's own domain (`*@open.gov.sg`); worker-jobs `DB_POOL_MAX=15` | ECS task definitions |
| A6 | **One real send first** (a test send to your own inbox): it proves the `ses:FromAddress` IAM condition (§4.3), and in the received headers `dkim=pass header.d=mail.postman.gov.sg`, SPF pass for `pw-bounce.mail.postman.gov.sg`, `dmarc=pass`. Also send one quoted and one non-ASCII sender name (Sprint 5 to-do) | Message arrives; Authentication-Results headers as listed |
| A7 | Alarms from §7 and §7.1 deployed; a CloudWatch dashboard with the metrics in section D | Dashboard open before Send |
| A8 | worker-send stays at 1 vCPU / 2 GB, `SEND_JOB_CONCURRENCY=12` (D-104), minimum 1 task: locally one worker at concurrency 12 sent a clean 100k at 349/s with CPU median 36%, peak 50%, while also ingesting the events (FE-51 run 3). Fargate confirms it in section D | FE-51 note |

#### B. The recipients file

500,000 unique simulator addresses (labels keep them unique, so dedupe removes nothing; §6.1). About 98.9% success,
1% hard bounce, 0.1% complaint. No auto-halt this sprint (D-098 (3)), so bounces don't stop the run. Simulator mail
doesn't touch the reputation metrics or daily quota, but it is billed. About 25 MB, under the 200 MiB cap:

```sh
node -e '
const out = ["recipient,name"];
for (let i = 1; i <= 500000; i++) {
  const box = i % 1000 === 0 ? "complaint" : i % 100 === 0 ? "bounce" : "success";
  out.push(`${box}+lt${i}@simulator.amazonses.com,Recipient ${i}`);
}
require("fs").writeFileSync("load-500k.csv", out.join("\n") + "\n");'
```

That gives 4,500 `bounce+…`, 500 `complaint+…` and 495,000 `success+…` rows. Use a new label prefix (`lt`, `lt2`, …)
for each run: bounced and complained addresses are blacklisted (D-101 (3)), so a rerun with the same labels would
lose them at review.

#### C. Run A: clean run (the pass/fail run)

1. Sign in to staging as a test officer. Create a campaign: sender name, subject and a short body that uses
   `{{name}}`.
2. Upload `load-500k.csv`, wait for the import, and check Review shows 500,000 will receive.
3. Send a test to your own inbox (allowed by `*@open.gov.sg`).
4. Note the time, press Send and confirm. Write down the run id from the status page URL or `campaign_runs`.
5. Leave the run alone. Watch section D. The run ends when the status page shows Sent.
6. Wait 15 minutes after Sent for late events, then run the checks in section E.

Expected, scaled from FE-51: materialise a few seconds (1M rows in 11.1 s locally); sending about 24 min at 350/s;
peak Redis memory about 20 MiB (4 MiB per 100k); **0 reconciler stalls** in a clean run. **Tail (D-104 (4a)):** a live worker writes
an `ambiguous` result as `unconfirmed` itself, so a clean run, or one with late ambiguous calls, goes from its last
chunk to Sent with **no tail**. Only rows left `sending` by a dead worker wait for the reconciler: 2 minutes without
progress plus up to a minute for the next tick (and the 180 s lease for rows claimed in the last 3 minutes), so a run
with a fault near its end can take 3-5 minutes longer (FE-51: 211 s). Record the last `sent_at` too, so a miss can be
told apart from that tail.

#### D. What to watch during the run

| Signal | Expect at 350/s | Act if |
|---|---|---|
| `send_result{class=accepted}` (sum per minute) | about 21,000/min | Under 18,000/min for 3 min: check `send_waiting`, worker CPU, `throttled` |
| `send_result{class=throttled}` | 0, or rare blips | Sustained for 5 min: the limiter is above the real SES rate; stop and check A2 |
| `send_result{class=account_blocked}` | 0 | Any: the send queue is paused (§7.1); stop the test and read the SES account status |
| `send_waiting` | Falls steadily from about 10,000 to 0 | Flat for 10 min: `runs_stalled` should fire; check workers and Redis |
| `runs_stalled`, `job_failed`, `reconciler_reenqueued` | 0 in run A | Any non-zero in run A: record and investigate before signing off |
| AWS/SES `Send` (1 min sum) | About 21,000/min | Mismatch with `accepted`: note it for the duplicate check |
| worker-send CPU, task count | About 36% median, 50% peak (FE-51 run 3, with ingest in the same process); 1 task | CPU > 70% for 5 min adds a task (§9); sustained > 70% at 350/s means minimum 2 tasks or 4 × 2 |
| Aurora writer CPU, commit latency, connections | CPU < 60%; connections about 170 at most | CPU > 60% or rising commit latency: §9 load-test gate (`db.r7g.xlarge`) |
| ElastiCache engine CPU, memory | CPU < 50%; memory about 20 MiB above baseline (FE-51: 4 MiB per 100k) | CPU ≥ 50%: keep `cache.m7g.large` in prod; well below: consider `t4g.medium` (§9) |
| SQS `provider-events` oldest message age, DLQ depth | Age < 1 min, DLQ 0 | Age > 5 min: worker-jobs scaling; DLQ > 0: read a message (no raw bodies in tickets) |
| `ses_event_unexpected_state` | 0 | Any: a call classed `not_sent_transient` was in fact sent |

#### E. Pass criteria (run A)

Run these as an operator through the SSM DB session (§3), with `$run` = the run id.

1. **Duration ≤ 25 min (D-104 (3)):** record both
   `SELECT finished_at - created_at FROM campaign_runs WHERE id = $run;` (Send to Sent) and
   `SELECT max(sent_at) - (SELECT created_at FROM campaign_runs WHERE id = $run) FROM deliveries WHERE active_run_id = $run;`
   (Send to last send). **Pass** if Send to Sent ≤ 25 min, **or** if Send to last send ≤ 25 min and the only reason
   Sent came later is the dead-worker tail of `unconfirmed` rows that E2 explains (section C). A clean run A should
   show no tail at all.
2. **Every row accounted for:**
   `SELECT status, error_class, count(*) FROM deliveries WHERE active_run_id = $run GROUP BY 1, 2;`
   No `queued` or `sending` left; `unconfirmed` ≤ 0.1% (500 rows); **no `failed` row at all**. Throttling never fails
   a row (SA-30 R23), and nothing else should fail on simulator mail.
3. **Zero duplicate sends**, in two ways:
   - no delivery with two different SES message ids (the `type` value and `raw` layout follow FE-54; IE-30 checks
     this query against the code):
     `SELECT delivery_id FROM delivery_events WHERE type = 'Delivery' AND delivery_id IN (SELECT id FROM deliveries WHERE active_run_id = $run) GROUP BY delivery_id HAVING count(DISTINCT raw->'mail'->>'messageId') > 1;`
     returns no rows;
   - AWS/SES `Send` summed over the run window equals the run's rows with a `provider_message_id`, plus the few test and
     OTP sends made in that window.
4. **Events landed** (15 min after Sent): about 495,000 delivered (`delivered` or later, since complaint addresses
   are delivered first), 4,500 `bounced`, 500 `complained`; 5,000 new `email_blacklist` entries on
   `simulator.amazonses.com`; DLQ empty.
5. **Status page** shows Sent with the same counts.
6. No alarm fired except the expected SES bounce-rate warning, if any (simulator bounces don't count, so expect none).

#### F. Run B: failures mid-send (resilience, after run A passes)

New labels (`lt2`), same file size. At about minutes 5, 10 and 15 of the send:
- stop one worker-send task (ECS `StopTask`); ECS replaces it;
- ElastiCache `TestFailover` on the primary;
- Aurora `FailoverDBCluster`.

Pass: E2 and E3 hold. Any `unconfirmed` rows are explained (at most 12 × 50 per killed task; FE-51 saw 7). The run
finishes Sent, possibly past 25 min (sweep tail). `reconciler_reenqueued` and `runs_stalled` may fire and must return to 0.

#### G. Clean-up

1. Revert the staging Pulumi config to its normal classes (§2): Aurora `db.t4g.medium` without a reader,
   `cache.t4g.small`, worker maxima.
2. Remove the test blacklist entries:
   `DELETE FROM email_blacklist WHERE recipient_normalised LIKE '%@simulator.amazonses.com';`
   This is an audited operator action; note it in the run log. The SES account-level list is untouched: simulator
   addresses are never added to it.
3. If the DLQ holds anything, read it, then purge it.
4. The CSV is deleted by the import itself (§1.1). The campaign and its rows age out under the normal retention rules
   (D-022).
5. Record the results (durations, peaks, alarms, pass/fail per E item) in a note and send it to the PM. Cost is about
   $50 of SES per 500k run, plus a day of staging at prod classes (§10).

## 10. Monthly cost estimate

**Rough order of magnitude.**
- Prices are **`ap-southeast-1` on-demand list prices from my own knowledge, not from the AWS
  calculator**; the pricing pages I can fetch don't show Singapore figures.
- SES's $0.10 per 1,000 emails is from `aws.amazon.com/ses/pricing`.
- Verify in the AWS Pricing Calculator before budgeting.
- No Savings Plans or reserved nodes. One-year Aurora/ElastiCache reservations plus a Compute Savings
  Plan would cut prod fixed cost by about 30-40%.

| Item | dev | staging | prod | Prod assumptions |
|---|---:|---:|---:|---|
| ECS Fargate | 40 | 60 | 200 | api 2 × (1 vCPU, 2 GB); worker-send 1-2 + burst; worker-jobs 1 |
| ALB + public IPv4 | 30 | 30 | 45 | ~10 LCU; 4 IPv4 |
| Aurora PostgreSQL | 70 | 80 | 650 | Writer + reader `db.r7g.large`, I/O-Optimized (instance and storage cost more, no per-I/O charge; usually cheaper once I/O is above about a quarter of the bill, which a write-heavy send path reaches), ~50 GB in year one, backups. dev/staging: 1 × `db.t4g.medium`, Aurora Standard. The cluster already exists (D-051); these lines are its run cost |
| ElastiCache (Redis OSS) | 20 | 20 | 290 | 2 × `cache.m7g.large`; dev/staging 1 × `t4g.small`. Valkey would be ~20% less |
| NAT gateways | 45 | 45 | 100 | 1 / 1 / 2; low egress |
| VPC interface endpoints | 0 | 0 | 115 | 6 × 2 AZs |
| S3 | 5 | 5 | 25 | Attachments and uploaded images, growing from zero; 500 GB assumed after the first year |
| CloudFront (wave 3: `files`, `guide`) | 0 | 0 | 75 | 1 TB and 10M requests a month free; worst case every email carries a 150 kB image (§1.5 item 12); docs about $0 |
| AWS WAF (regional) | 15 | 15 | 25 | 1 web ACL, ~10 rules (IE-40 adds the session and site-wide rate rules), ~5 M requests; WAF logs to CloudWatch add little at this volume |
| SES | 1 | 5 | 1,100 | 11 M emails × $0.10 per 1,000; no dedicated IPs; tenants not included |
| SNS + SQS | 1 | 2 | 25 | ~25 M events/month (no `SEND`) |
| KMS + Secrets Manager | 8 | 8 | 10 | 3 CMKs, ~8 secrets |
| Singpass-verified email (§1.6 e) | 15 | 35 | 60 | `unlock` service, `kms` endpoint, KMS keys and requests at 200k messages a month, key-account trail. Plus ~$10-25 per key account. Not yet in the total below |
| CloudWatch | 25 | 40 | 160 | 50 GB logs/month, 4 canaries, alarms, EMF metrics |
| GuardDuty (incl. S3 malware), CloudTrail data events, Security Hub/Config | 20 | 30 | 100 | Lower if the landing zone already pays |
| AWS Backup, ECR, Route 53, DNS Firewall, misc | 10 | 10 | 40 | |
| **AWS total (USD / month)** | **~250** | **~345** | **~2,890** | Prod ≈ $1,715 fixed + ≈ $1,100 SES (linear with volume) + up to $75 CloudFront (wave 3, usually under the free tier) |
| **BullMQ Pro licence** (not AWS) | — | — | **TBD** | Vendor quote needed; a team licence may cover all environments. Procurement is open (Q-013). Not in the AWS total |

**One-off:** the 500k-recipient load test costs about $50 of SES ($100 with the optional 1M run), plus a day of staging at prod size

**One-off (migration):** none; no legacy data is ported (D-045).

**Cost levers, biggest first:**
1. SES volume ($100 per million emails).
2. Aurora class and storage configuration (Standard vs I/O-Optimized; check the Billed I/O metric after a month).
3. ElastiCache class and engine (`t4g.medium` and/or Valkey could save up to about $230).
4. CloudWatch log volume.
5. Interface endpoints (about $115).
6. Scaling dev to zero overnight.

Optional add-ons not included:
- SES dedicated IPs: about $25 per IP per month.
- SES tenants (Q-I12).
- Virtual Deliverability Manager.
- Shield Advanced: $3,000/month.

## 11. Data residency, audit and government hosting assumptions

1. **All data at rest stays in `ap-southeast-1`.** This covers Aurora, ElastiCache, S3, SQS/SNS,
   CloudWatch Logs, Backups, KMS and Secrets Manager. There is no cross-region replication or backup
   copy. *Confirm* that in-region-only DR is acceptable (Q-I5).
2. **Global services that may see data.**
   - **CloudFront: none (agreed with system-architect, §1).** If the human ever wants it back:
     - TLS for citizen URLs (unsubscribe, protected-email unlock) terminates at global edges;
     - standard logs must exclude the query string;
     - the cache policy must forward no query strings;
     - a CloudFront WAF web ACL lives in `us-east-1`, and its logs must be in the web ACL's region
       (`docs.aws.amazon.com/waf/latest/developerguide/logging-cw-logs.html`).
     The human would have to accept that.
   - Route 53: hostnames only. IAM/STS: identities only.
3. **SES region and identities** (§6). Postwoman sends only from `ap-southeast-1`, from one sender
   address, `info@mail.postman.gov.sg`, on a domain legacy also sends from (D-099).
4. *Withdrawn:* Tokyo upload buckets (Q-001), moot after D-045.
5. **Third parties.**
   - Datadog/Sentry (Q-010).
   - **BullMQ Pro** runs in our VPC. The licence check is at install time from the vendor's private
     npm registry, and no job data leaves. *Confirm* against the vendor terms (Q-013).
   - **Pulumi state** must not go to Pulumi Cloud without approval (§13, Q-015).
6. **Government landing zone.** *Assumption:* GCC 2.0 or an OGP-managed organization (Q-I7). GCC
   guardrails (mandated ingress/WAF, provided VPCs, central logging, egress controls) could change
   §3-§4. These sections are written to fit a typical landing zone, not a spec I have seen.
7. **Data classification.** *Assumption:* recipient lists and content are Confidential
   (Cloud-Eligible) / Sensitive-Normal personal data under IM8. That implies:
   - CMK encryption;
   - TLS everywhere, including Redis;
   - privileged-access logging;
   - **VAPT before go-live**. Legacy's README says VAPT was pending (`legacy/README.md:271`).

   *Confirm* with OGP security. **Singpass-verified email (D-177)** adds NRICs and FINs in the officer's file and a
   keyed MAC of each in the database (§1.6): confirm whether that raises the classification or needs an agency
   NRIC-handling approval (PM plan §5.5). D-188 adds who opened which message and when (§1.6 a) to what the database
   holds.
8. **Audit.**
   - CloudTrail goes to the log-archive bucket with Object Lock.
   - App `audit_log` (architecture §8.3) is exported nightly by `worker-jobs` as NDJSON per day to the
     `audit` bucket (Object Lock **compliance** mode, SSE-KMS, writer has PutObject only). The DB copy
     stays online for 1 year.
   - Retention placeholder: 2 years (Q-I8).
9. **Hostnames** (D-045; the human decides the name, Q-009). Postwoman has **its own hostname**;
   legacy hostnames (`legacy.postman.gov.sg`, `api.postman.gov.sg`, `postman.gov.sg`) stay with legacy
   and are not touched. Proposal: a subdomain delegated to a Route 53 hosted zone in the prod account,
   an ACM certificate in `ap-southeast-1` (DNS validation in that zone), and an ALIAS record to the
   ALB. Integrators move to the new base URL and a new API key (S-082). The sender domain
   `mail.postman.gov.sg` and its MAIL FROM subdomain are **not** in that zone: they sit in `postman.gov.sg` with its
   current owner (§6, Q-030).

## 12. Local development

The service list is owned by fullstack-engineer (D-026); the built `docker-compose.yml` is the
source of truth. This section records what infra needs from it, as built and reviewed in Sprint 1
(IE-8, `docs/rewrite/notes/infra-expert-sprint1-checklist.md`) Sprint 2 (IE-13..IE-16, code at 3ebb365,
`docs/rewrite/notes/infra-expert-sprint2-checklist.md`) and Sprint 5 (IE-22..IE-24, code at 3d45b97,
`docs/rewrite/notes/infra-expert-sprint5-checklist.md`). It matches `architecture.md` §4.3 (v4.9).

| Service | Image | Prod counterpart and parity notes |
|---|---|---|
| `postgres` | `docker/postgres/Dockerfile`: `postgres:17.11-trixie` + `postgresql-17-partman` (5.x) | Prod PostgreSQL 17.11 (§1). Locally `docker/postgres/local-users.sql` creates `migrator_user` and `server_user` (they already exist in AWS, D-050), then `packages/core/src/db/pg-partman.sql`, the same script the human runs in AWS (§9), runs from `/docker-entrypoint-initdb.d`. Both only run on an empty volume: after the Sprint 2 migration squash, run `docker compose down -v` once; passwords are local-only, and both DB URLs point at the one local server. Healthcheck uses TCP (`pg_isready -h 127.0.0.1`), because the init server answers on the socket while the bootstrap is still running |
| `redis` | `redis:7.2`, `--maxmemory-policy noeviction` | ElastiCache Redis OSS 7.1 (Valkey after Q-017). Plain TCP locally. TLS + RBAC come from the `rediss://` URL (S-007); int tests run a TLS-only Redis with the `default` user off and the `app` ACL user (`packages/testkit/src/redis.ts`) |
| `sqs` | `softwaremill/elasticmq-native:1.6.14`, `docker/elasticmq.conf` | SQS `provider-events` + `provider-events-dlq`, visibility 60 s; `docker/elasticmq.conf` has maxReceiveCount 5 and must move to 10 (§6.2). From S-060 the fake SES writes events to it and the worker reads them, both by the full queue URL `http://sqs:9324/000000000000/provider-events` (§9.1). No SNS locally: the fake writes the raw event body, which is what SNS raw delivery hands SQS |
| `s3` + `s3-init` | `chrislusf/seaweedfs:4.48` (D-041; MinIO images are no longer published) | S3 buckets `uploads`, `attachments`, `exports`, `audit`, created by `s3-init`. Path-style and a static key locally; CORS is server-wide locally (`-s3.allowedOrigins=http://localhost:5173,http://localhost:3000`: Vite and the api-served SPA), per bucket in prod (§1.1). Presigned URLs are signed for `localhost:8333` via `S3_PRESIGN_ENDPOINT` (§1.1). `pnpm smoke:s3` proves presigned PUT/GET (content-disposition override), multipart and CORS |
| `ses` | app image, `packages/testkit` fake SES v2 | SES v2 `SendEmail` (`Content.Simple`), stores messages, web UI on :8005. `pnpm smoke:email` sends through the AWS SDK. From S-060 (FE-53): events per §6.1 (prod event set only, no `Send`, the simulator-address mapping), a throttle hook, and a counting mode for load tests. As built (FE-53, d246ba3..aed988f): publishes with `fetch` in the SQS JSON protocol (`SendMessageBatch` of 10) straight to `SES_EVENTS_QUEUE_URL`, so it needs only that key and `depends_on: sqs` (healthy), no SDK, region or credentials; throttle hook `PUT /hooks/throttle {maxPerSecond}` or `{dailyQuotaExceeded}`; `/stats` counts sends and duplicate `delivery_id`s while only the latest 1,000 messages are kept |
| `migrate` | app image, as `migrator_user` | One-off ECS task, same image (§4.2). Locally it also runs the dev seed, which refuses to run in prod |
| `api` | app image, as `server_user` | ECS service `api`. Serves the built SPA on `:3000` (S-014). Locally it sends OTP and test mail to the fake SES (`SES_ENDPOINT=http://ses:8005`) and signs uploads with `S3_ENDPOINT=http://s3:8333` + `S3_PRESIGN_ENDPOINT=http://localhost:8333`; dummy credentials `local` / `localsecret` (SeaweedFS checks them, the fake SES doesn't) |
| `worker` | app image, `--role=all`, as `server_user` | Prod runs `worker-send` (`--role=send`) and `worker-jobs` (`--role=jobs`); locally `docker compose --profile split-workers up --scale worker=0` runs that split. `worker` and `worker-jobs` get `S3_ENDPOINT=http://s3:8333`, `AWS_REGION` and the dummy credentials for `jobs:import` (`x-jobs-env`), and wait for `s3-init`. **From Sprint 6:** `worker` and `worker-send` send mail, so they need `SES_ENDPOINT=http://ses:8005`, `AWS_REGION`, the dummy credentials and `depends_on: ses` (today `worker-send` uses `x-server-env`, which has none of them); `worker` and `worker-jobs` need `SES_EVENTS_QUEUE_URL`, `SQS_ENDPOINT` and `depends_on: sqs` (§9.1) |
| `web` | Dockerfile `build` stage, Vite dev server :5173 | In prod the SPA is served by `api` (D-027) |
| `fake-singpass` (S-142, cca586c) | Dockerfile `build` stage, `packages/testkit` (`oidc-provider`), issuer `http://localhost:8006` | Singpass Login (§1.6 c): PAR, PKCE, DPoP, `private_key_jwt`, JWE ID token with `sub_attributes`; the tester types the NRIC or FIN. **Never in the app image:** `oidc-provider` is a testkit dev dependency, and the runtime stage copies the `--prod` install, so the compiled `fake-singpass-main.js` is there but can't load its provider. No ECS service or AWS resource. The real Singpass issuer must be `https://` and one of the two Singpass hosts in production (§1.6 c); `http://localhost:8006` is local and CI only |

All ports are bound to `127.0.0.1`. `migrate` connects as `migrator_user`, every app service as `server_user`, each with its own `DB_OPTIONS` (§3).

**Image** (`Dockerfile`, one image for api, worker, migrate and the local fake SES): Node 24 slim
runtime, production dependencies only, runs as `node` (uid 1000) with root-owned app files. The BullMQ
Pro token enters only as a BuildKit secret (`npm_token` from `NPM_TASKFORCESH_TOKEN`) in the install
step, through a user-level `.npmrc` placeholder line (§5); it is in no layer and no file of the image.
Compose sets `init: true`; ECS needs `initProcessEnabled` (§13).

**Configuration.** One config schema in `packages/core`; compose uses only its names. `APP_ORIGIN` (api; public origin for email images and links, production requires `https://`). `SES_OTHER_RATE_PER_S` (90). S3 (§1.1, D-082): `S3_BUCKET_UPLOADS`, and locally `S3_ENDPOINT=http://s3:8333` (api, worker) and `S3_PRESIGN_ENDPOINT=http://localhost:8333` (api); production refuses both endpoints; path-style is on whenever `S3_ENDPOINT` is set. AWS endpoint
overrides are schema keys too (D-082): `S3_ENDPOINT`, `S3_PRESIGN_ENDPOINT` and `SES_ENDPOINT` (FE-37; replaces the SDK's
`AWS_ENDPOINT_URL_SESV2`); `AWS_ENDPOINT_URL_SQS` is replaced by `SQS_ENDPOINT` when S-060 adds an SQS client (§9.1; production refuses it). Prod leaves them unset (and refuses the S3 and SES ones), so code has no endpoint branch. Database settings are `DATABASE_URL`, `DATABASE_READ_URL`, `DB_OPTIONS`, `DB_POOL_MAX` (10),
`DB_READ_POOL_MAX` (5) and `DB_SSL_ROOT_CERT` (§3, §5). Login (api only): `OTP_HMAC_KEY` (secret, §5); `MAIL_FROM` (api and worker;
plain bare address, production requires exactly `info@mail.postman.gov.sg` from FE-48, D-099), `CONTACT_URL` (plain URL, `mailto:` allowed, required in production, D-058), `TERMS_URL` and `PRIVACY_URL` (plain URLs, footer links; production requires both to be set explicitly, D-077), `TRUST_PROXY_HOPS` (`1` in AWS for the ALB, `0` locally; production requires ≥ 1), and the
OTP limits `OTP_EMAIL_SENDS_PER_HOUR` (5), `OTP_EMAIL_FAILS_PER_HOUR` (10), `OTP_IP_SENDS_PER_15_MIN` (100),
`OTP_IP_VERIFIES_PER_15_MIN` (200), `OTP_GLOBAL_SENDS_PER_10_MIN` (3000) (D-054, D-056; PROPOSED until Q-012). SES uses the SDK's
`AWS_REGION` and the task role. Build-time, test only: `VITE_EDITOR_HARNESS=1` compiles the `/editor` test harness into the SPA. Only
`apps/web/playwright.config.ts` sets it. The image build must never set it: `.dockerignore` excludes `.env*`, and an e2e test
proves the default build has no harness. locally both URLs point at the one server, with no TLS. Redis is
`REDIS_URL`. The local users come from `docker/postgres/local-users.sql`, then `packages/core/src/db/pg-partman.sql`
(the §9 script) runs; compose and the Testcontainers setup use both files. The TLS paths are tested only in int tests
(TLS-only Postgres and Redis containers, `packages/testkit`), not in compose. Local-only settings: S3 path-style, dummy AWS credentials, the endpoint overrides, and compose's host-port
overrides (`POSTGRES_HOST_PORT`, `API_HOST_PORT`). Secrets are plain placeholder environment variables
locally (no Secrets Manager stand-in), under the names the ECS task definitions inject in prod.

**CI** (`.github/workflows/ci.yml`) runs the same root `pnpm` scripts as local development: lint,
typecheck, `db:check` (`drizzle-kit check`), unit tests, build, integration tests on Testcontainers
(the same `docker/postgres` image and extension step), a no-push image build, and gitleaks over the git
history. It has `contents: read`, no AWS credentials, and the token only on install and image-build
steps. A future deploy job uses the OIDC roles in §4.2.

**What can't be emulated locally** (test these in dev/staging):
- **SES deliverability and real events.** There are no real bounces, complaints, opens or
  suppression-list behaviour. The fake SES emits synthetic events so ingest and auto-halt can be
  exercised; staging uses the SES mailbox simulator.
- **SES quotas and throttling.** The global limiter is tested against the real account in staging.
- **GuardDuty malware scan.** Locally, a dev-only job marks uploads `clean`. Staging tests the tag
  gate with the EICAR test file.
- **IAM and KMS.** Task roles, the permissions boundary, `aws:SourceVpce` conditions, KMS key policies
  and SSE-KMS (SeaweedFS/ElasticMQ don't enforce them). The Singpass KMS calls run against a fake KMS from
  `packages/testkit` through the local-only `KMS_ENDPOINT` (ADR 0006 §9a, refused in production). It copies the role
  table, the context conditions, ARN-only key ids and the error codes, but cross-account policy, `aws:SourceVpce` and
  CloudTrail are staging only (§13).
- **SNS** (local events go straight to ElasticMQ), S3 object tags and the GuardDuty tag gate.
- **Aurora TLS (`verify-full`), failover and the reader endpoint; ElastiCache TLS/RBAC and failover.**
- **ALB host rules, WAF, DNS Firewall, VPC endpoints, autoscaling, CloudWatch alarms, Object Lock
  compliance mode.**
- **BullMQ Pro licence:** developers need the npm token locally (§5).

## 13. Notes for the Pulumi implementation

infra-expert writes the IaC in the separate `postwoman-infra` repo (D-213, replacing D-018); the human runs it. These are the requirements that code follows.

- **State backend: S3 in `ap-southeast-1`**: `pulumi login s3://postwoman-pulumi-state-<12-digit account id>` (exactly this name: `gha-preview` may read only it)
  with versioning, Block Public Access and SSE-KMS, plus a KMS secrets provider
  (`awskms://alias/pulumi-<env>`). Pulumi Cloud would hold state, including resource metadata and
  encrypted secrets, outside Singapore. Avoid it unless approved (Q-015).
- **One stack per environment**, each in its own account. Use typed stack config with values from
  §2, not `if (prod)` branches.
- **Protect stateful resources.** The Aurora cluster (if Pulumi manages it), ElastiCache, S3 buckets, KMS keys, the unsubscribe token key secret
  and Route 53 zones get `protect: true` and `retainOnDelete: true`. Aurora gets deletion protection.
- **Suggested project split:**
  - `network`;
  - `data` (Aurora cluster + cluster and instance parameter groups §3/§9, or references to the existing cluster; ElastiCache + parameter group, S3, KMS, secrets);
  - `app` (ECS services and task definitions, ALB + rules, WAF, SNS/SQS, SES account settings,
    configuration sets and system identity);
  - `edge` (ACM, Route 53);
  - `observability` (alarms §7, dashboards, canaries);
  - `ci` (OIDC roles §4.2, permissions boundary).

  Stack references link them.
- **ECS task definitions:** set `linuxParameters.initProcessEnabled = true` (compose uses `init: true`), so
  SIGTERM reaches Node and BullMQ workers drain on scale-in and deploys. The image runs as `node`
  (uid 1000); `readonlyRootFilesystem` can be enabled once the app is confirmed not to write outside `/tmp`.
- **ECS task environment** (names from `packages/core/src/config.ts` at 16a16a5; the image sets `NODE_ENV=production`):

  | Task | Plain env | Secrets (`valueFrom` = bare secret ARN) |
  |---|---|---|
  | `api` | `PORT=8080` (the target group's port; the app defaults to 3000), `DB_OPTIONS` (api value, §3), `DB_SSL_ROOT_CERT=/app/packages/core/certs/rds-ap-southeast-1-bundle.pem`, `TRUST_PROXY_HOPS=1`, `MAIL_FROM=info@mail.postman.gov.sg` (D-099), `APP_ORIGIN=https://<app hostname>` (Q-009), `RECIPIENT_ALLOWLIST` (§9.1), `SES_CONFIGURATION_SET_NO_TRACKING=pw-<env>-no-tracking`, `SES_CONFIGURATION_SET_TX_TRACKING=pw-<env>-tx-tracking` and `SES_CONFIGURATION_SET_TX_NO_TRACKING=pw-<env>-tx-no-tracking` (wave 2, required), `SES_TX_RATE_PER_S` (wave 2, default 60, at least 50), `S3_BUCKET_UPLOADS`, `CONTACT_URL=https://go.gov.sg/postman-contact-us` (every AWS environment, D-061), `TERMS_URL=https://go.gov.sg/postman-legal-tnc`, `PRIVACY_URL=https://go.gov.sg/postman-privacy` (D-077), `AWS_REGION=ap-southeast-1`, `LOG_LEVEL`; optional `FEEDBACK_URL` (D-100 (4)), `DB_POOL_MAX`, `DB_READ_POOL_MAX`, `SES_OTHER_RATE_PER_S`, `OTP_*` limits (§12) | `DATABASE_URL`, `DATABASE_READ_URL` (`server_user`), `REDIS_URL`, `OTP_HMAC_KEY`, `UNSUBSCRIBE_TOKEN_KEYS` (wave 1) |
  | `worker-send` | `DB_OPTIONS` (api value), `DB_SSL_ROOT_CERT` (never the KMS key ARNs, D-219), `MAIL_FROM`, `APP_ORIGIN`, `RECIPIENT_ALLOWLIST`, `SES_CONFIGURATION_SET_TRACKING=pw-<env>-tracking`, `SES_CONFIGURATION_SET_NO_TRACKING=pw-<env>-no-tracking` (wave 1, required, unused), `SES_MAX_SEND_RATE` (granted rate), `AWS_REGION`, `LOG_LEVEL`; optional `SEND_JOB_CONCURRENCY` (12), `SEND_INFLIGHT_PER_JOB` (10), `SEND_CHUNK_SIZE` (50); command `node apps/worker/dist/main.js --role=send`; `stopTimeout` 120 | `DATABASE_URL`, `DATABASE_READ_URL`, `REDIS_URL`, `UNSUBSCRIBE_TOKEN_KEYS` (wave 1) |
  | `worker-jobs` | `DB_OPTIONS` (jobs value), `DB_POOL_MAX=15`, `DB_SSL_ROOT_CERT`, `MAIL_FROM`, `APP_ORIGIN`, `RECIPIENT_ALLOWLIST`, `SES_CONFIGURATION_SET_TRACKING=pw-<env>-tracking`, `SES_CONFIGURATION_SET_NO_TRACKING=pw-<env>-no-tracking` (wave 1, the weekly digest), `SES_EVENTS_QUEUE_URL` and `SCAN_RESULTS_QUEUE_URL` (both required since 30262a6d), `S3_BUCKET_UPLOADS`, `AWS_REGION`, `LOG_LEVEL`; optional `SEND_CHUNK_SIZE` (must match worker-send), `SEND_STARTS_PAUSED` (wave 2, default `false`; `true` only during a restore, §8); `KMS_MSG_KEY_ARN` and `KMS_MAC_KEYS` (S-145, the key account's full ARNs, §1.6 a; only with `singpassVerifiedEmail`; never `KMS_ENDPOINT`); command `... --role=jobs`; `stopTimeout` 120 | `DATABASE_URL`, `DATABASE_READ_URL`, `REDIS_URL`, `UNSUBSCRIBE_TOKEN_KEYS` (wave 1) |
  | `unlock` (S-146, d3967ec; §1.6 c; only with `singpassVerifiedEmail`) | Command `node apps/api/dist/unlock-main.js`; `PORT=8080` (the target group's port); `DB_OPTIONS` (api value, §3), `DB_SSL_ROOT_CERT`, `TRUST_PROXY_HOPS=1`, `APP_ORIGIN`, `FILES_PUBLIC_ORIGIN`, `CONTACT_URL`, `TERMS_URL`, `PRIVACY_URL`, `KMS_MSG_KEY_ARN`, `KMS_MAC_KEYS` (key-account ARNs), `SINGPASS_ISSUER` (`https://stg-id.singpass.gov.sg` or `https://id.singpass.gov.sg`), `SINGPASS_CLIENT_ID`, `SINGPASS_ENV=staging\|production`, `KMS_CANARY_BLOB` (required in production; made by the canary command, §1.6 c). Never `KMS_ENDPOINT`, `SINGPASS_FETCH_REWRITE` or `UNLOCK_IN_API` (production refuses them; `UNLOCK_IN_API` is local only, where the api serves the routes) | `DATABASE_URL` from `postwoman/<env>/unlock/database-url` (`unlock_user`; `server_user`'s URL only if Q-I22 is declined), `REDIS_URL` (rate limits only), `SINGPASS_CLIENT_JWKS` from `postwoman/<env>/unlock/singpass-keys` (private JWKS, one `sig` and one `enc` key, each with `status`), `CITIZEN_SESSION_KEY` from `postwoman/<env>/unlock/session-key` |
  | `migrate` | `DB_OPTIONS` (migrate value), `DB_SSL_ROOT_CERT`, `LOG_LEVEL`; command `node packages/core/dist/db/migrate.js` (never the seed) | `DATABASE_URL` (`migrator_user`) |

  Production checks run per service (`loadConfig(env, service)`, `packages/core/src/config.ts`). Since 30262a6d the
  two worker roles are checked apart, as `worker-send` and `worker-jobs`. Most worker checks still apply to both,
  which is why worker-jobs carries `APP_ORIGIN`, `RECIPIENT_ALLOWLIST` and `SES_CONFIGURATION_SET_TRACKING` though it
  sends no campaign mail. Only worker-jobs needs the KMS key ARNs and the two queue URLs.
  - **`SINGPASS_VERIFIED_EMAIL=true`** on api, worker-send, worker-jobs and unlock only when `singpassVerifiedEmail`
    is on (S-158, §1.6); unset otherwise. Off, the api hides E14 and its routes, worker-jobs skips its KMS checks and
    `unlock` refuses to start.
  - **`DEMO_MODE` is never set in any task definition** (SA-72 §5.1, the Vercel demo's switch). A `postwoman-infra`
    test checks every stack.
  - **Contract test:** `postwoman-infra`'s `npm run task-envs` writes every task's command, env and secret names to
    `tests/generated/ecs-task-envs.json`. The app repo's copy, `packages/core/fixtures/ecs-task-envs.json`, feeds a
    test that runs `loadConfig` on each one (FE-150, SA-73 P1-7). Refresh the copy whenever a task env changes.
  - All three: `DB_SSL_ROOT_CERT`, `DB_OPTIONS`.
  - `api`, `worker-send` and `worker-jobs`: `rediss://` `REDIS_URL`; `MAIL_FROM` exactly `info@mail.postman.gov.sg`; `RECIPIENT_ALLOWLIST`
    set (D-101); `https://` `APP_ORIGIN`; no `S3_ENDPOINT`/`SES_ENDPOINT`.
  - `api` and `worker` (wave 1): `SES_CONFIGURATION_SET_NO_TRACKING` not the local default; `UNSUBSCRIBE_TOKEN_KEYS`
    without the local dev key (`packages/core/src/config.ts:115,125`).
  - `worker` only: `SES_CONFIGURATION_SET_TRACKING` not the local default; no `SQS_ENDPOINT`. The jobs role also
    refuses to start without `SES_EVENTS_QUEUE_URL` (`apps/worker/src/main.ts`, not the config table).
  - `api` only: `SES_CONFIGURATION_SET_NO_TRACKING` not the local default; no `S3_PRESIGN_ENDPOINT`; `OTP_HMAC_KEY`,
    `CONTACT_URL`, `TERMS_URL`, `PRIVACY_URL` set; `TRUST_PROXY_HOPS >= 1`.
  Each task gets only what this table lists.
- **SES in IaC:** the one sender identity `mail.postman.gov.sg` in each account (Easy DKIM 2048, MAIL FROM
  `pw-bounce.mail.postman.gov.sg`, behaviour on MX failure "use default"), both configuration sets and their event
  destinations, account-level suppression (BOUNCE, COMPLAINT). The DKIM CNAMEs and the MAIL FROM MX and TXT go in the
  `postman.gov.sg` zone through its owner (Q-030, §6); Postwoman publishes no DMARC record. Nothing is created at
  runtime (D-052).
- **Sprint 6 checklist for Pulumi (IE-30, as built).** Everything new this sprint, so nothing is missed:
  1. **Environment:** the three task rows above. New this sprint: `RECIPIENT_ALLOWLIST` (api, both workers; dev and
     staging `*@simulator.amazonses.com,*@open.gov.sg`, prod the same as staging until the S-111 launch go/no-go sets `*`; D-101, D-218 (5));
     `SES_CONFIGURATION_SET_NO_TRACKING` (api); `SES_CONFIGURATION_SET_TRACKING`, `APP_ORIGIN` (both workers);
     `SES_MAX_SEND_RATE` (worker-send); `SES_EVENTS_QUEUE_URL`, `DB_POOL_MAX=15` (worker-jobs); `MAIL_FROM` is now
     exactly `info@mail.postman.gov.sg`; optional `FEEDBACK_URL` (api). Both worker services: `stopTimeout` 120 s.
  2. **SES (each account):** domain identity `mail.postman.gov.sg` (Easy DKIM 2048; MAIL FROM
     `pw-bounce.mail.postman.gov.sg`, MX failure "use default"); account-level suppression BOUNCE + COMPLAINT;
     configuration sets `pw-<env>-tracking` (events DELIVERY, BOUNCE, COMPLAINT, REJECT, DELIVERY_DELAY, OPEN) and
     `pw-<env>-no-tracking` (the same without OPEN), each with TLS `REQUIRE`, reputation metrics, and an SNS event
     destination to `ses-events` (§6). DNS records through the zone owner (Q-030): 3 DKIM CNAMEs per account, one
     MX + SPF TXT for all; no DMARC change.
  3. **SNS/SQS/KMS (§6.2):** topic `ses-events` (SSE-KMS `data`; policy: `ses.amazonaws.com` Publish with
     `aws:SourceAccount` and `aws:SourceArn` = both configuration sets); queue `provider-events` (SSE-KMS `data`,
     visibility 60 s, retention 4 d, receive wait 20 s, redrive maxReceiveCount 10; policy: SendMessage only from the
     topic, TLS only); `provider-events-dlq` (14 d, redrive-allow from `provider-events`); subscription with
     `RawMessageDelivery=true`; `data` key policy grants `ses.amazonaws.com` and `sns.amazonaws.com`
     `kms:GenerateDataKey*`/`kms:Decrypt`.
  4. **IAM (§4.3):** `ses:SendEmail` for api and worker-send on the identity ARN and both configuration-set ARNs with
     `ses:FromAddress = info@mail.postman.gov.sg` (confirm with one real staging send, §9.2 A6); worker-jobs
     `sqs:ReceiveMessage` + `sqs:DeleteMessage` on `provider-events` and `kms:Decrypt` on `data` via SQS; nothing on
     the DLQ for tasks (operators redrive).
  5. **Alarms (§7, §7.1):** `send_result{class=account_blocked}` > 0 (page); `throttled` sustained;
     `rejected_permanent` > 1%; `job_heartbeat` missing for `reconciler` (3 min) and `partition_maintenance` (2 h);
     `reconciler_reenqueued`, `unconfirmed_marked`, `job_failed` (both services) > 0; `run_unconfirmed_pct` > 0.1 on
     both services; `runs_stalled` > 0 for 10 min; `ses_event_unmatched`, `ses_event_unexpected_state`; SQS
     `provider-events` age > 5 min and DLQ > 0. worker-send step scaling on `send_waiting` (§9).
  6. **Deploy order:** (a) SES identity verified and both configuration sets with their destinations, the SNS topic,
     queues, subscription and KMS grants exist; (b) `migrate` (0007, 0008); (c) worker-jobs, worker-send, then api.
     The api must not deploy before `pw-<env>-no-tracking` exists: OTP mail names it, and SES answers
     `NotFoundException`, so nobody can sign in. A missing tracking set makes worker-send pause the `send` queue
     (`account_blocked`). worker-jobs won't start without `SES_EVENTS_QUEUE_URL`.
  7. **Before the first send to citizens:** S-070 (unsubscribe), then prod `RECIPIENT_ALLOWLIST=*` at the S-111 launch go/no-go (D-098 (5), D-101, D-218 (5)).
- **P0 wave 1 checklist for Pulumi (IE-47, as ruled in D-147; §1.3). Checked against the code at c31711b (IE-52):**
  config keys and their production checks (`packages/core/src/config.ts:115,125`), the four job schedulers
  (`apps/worker/src/jobs.ts:81-85`, `redaction` and `report-digest` in `Asia/Singapore`), heartbeats
  (`apps/worker/src/jobs.ts:41-53,100`), `stop_latency_ms` and `runs_halted`, the 2-stream report cap
  (`apps/api/src/run.ts:10`), the api closing its server on SIGTERM (`apps/api/src/main.ts:27`) and the redaction
  stop at 05:00 SGT (`packages/core/src/delivery/retention.ts:20`) are built as written. Static compression (FE-99,
  404f5aa) is in the image: nothing for Pulumi. One gap: `unsubscribe{via, result}` is not emitted (§1.3 item 9), so
  there was no alarm on it (built in b7110a0, FE-117; alarm in item 1 below). Per story:
  1. **S-070 unsubscribe:**
     - New secret `UNSUBSCRIBE_TOKEN_KEYS` (§5), `postwoman/<env>/unsubscribe-token-keys`, injected into api,
       worker-send and worker-jobs. `protect`, `retainOnDelete`, a deny-delete resource policy, offline escrow, no
       automatic rotation.
     - No new route, port or listener. Every `/unsubscribe*` path (page GET, its form POSTs, the one-click POST,
       `/unsubscribe/test`, and the page's stylesheet and paper texture, FE-103) is answered by the api. The ALB has one
       target group for everything (D-027), so no path rule is needed. There is no CloudFront.
     - WAF data protection substitutes the query string for every request in the web ACL, so `?t=` is masked on all
       of these paths with no extra setting (§13 Build v4).
     - The two static assets carry no token, so they can be cached; `no-store` is only for the token pages.
     - WAF: no unsubscribe rate rule (§1.3 item 3). Before `Block`, check WAF logs for managed-rule matches on
       `POST /unsubscribe`.
     - ALB access logs stay off.
     - Synthetic canary: the "unsubscribe page" canary (§7) loads `/unsubscribe?t=invalid` and expects the
       invalid-link page, never a real token.
     - Alarm: `unsubscribe_rate_limited` > 0 in each of three consecutive 5-min periods (notify, not page), to learn
       whether 300/15 min is too tight behind carrier NAT.
     - Alarm: `unsubscribe{result=error}` > 5 in 5 min, either `via` (notify): citizens or mailbox providers are failing
       to unsubscribe, which is an RFC 8058 and Gmail/Yahoo bulk-sender problem. Missing data is not breaching.
  2. **S-063 blacklist, S-053 skipped rows:** nothing (data only; events already published, §6).
  3. **S-055 stop and resume, S-057 halt:** nothing new to deploy. Alarm on `stop_latency_ms` p95 > 5 s over 5 min
     (the S-055 bound; worker-send, no dimensions; missing data is not breaching, because most periods have no Stop). `runs_halted` > 0 (worker-jobs) notifies ops (not a page); the officer sees it on the status page (D-147 (5)).
  4. **S-062 report and retention:**
     - api target group deregistration delay **120 s** and api `stopTimeout` 120 s (streamed reports, §1.3 item 6).
     - **Both worker services** get `SES_CONFIGURATION_SET_NO_TRACKING=pw-<env>-no-tracking`: production config now
       requires it of the `worker` service (`packages/core/src/config.ts:102`, FE-96), and both roles run as that
       service. worker-send carries it unused, as worker-jobs carries the tracking set.
     - worker-jobs gets `ses:SendEmail` on the identity and the no-tracking set's ARN with
       `ses:FromAddress = info@mail.postman.gov.sg`. It sends the weekly digest through `rl:ses:other` and
       `RECIPIENT_ALLOWLIST`. worker-send's grant is unchanged.
     - Schedules live in the app (BullMQ job schedulers, `Asia/Singapore`): `redaction` at 03:00 daily and
       `report-digest` on Mondays at 09:00. Pulumi creates no EventBridge rule.
     - Heartbeat alarms on `job_heartbeat{job=redaction}` missing > 26 h and `job_heartbeat{job=report_digest}` missing
       > 8 days (worker-jobs). Missing data is breaching. The digest is its own commit (b2598f3) in case it moves to wave 2.
     - The `exports` bucket and its grants are not needed by wave 1.
  5. **Deploy order:** `migrate` (`0010`, `0011`), then worker-jobs, worker-send, api (as Sprint 6 item 6). All three
     refuse to start in production without `UNSUBSCRIBE_TOKEN_KEYS`, so the secret goes in first.
  6. **Before the first citizen send:** all of wave 1 done (D-146 (1)), the DKIM `h=` check on a staging send
     (§1.3 item 8), then prod `RECIPIENT_ALLOWLIST=*`.
- **P0 wave 2 checklist for Pulumi (IE-57, as built at 7f84e08; rulings D-155; §1.4).** No new AWS service. Per story:
  0. **WAF, needed before the managed rules leave Count (§1.4 item 1):**
     - on `AWSManagedRulesCommonRuleSet`, override `SizeRestrictions_BODY` → Count for the whole web ACL;
     - `CrossSiteScripting_BODY` → Count only for `PUT /api/campaigns/*/message` and `POST /v1/transactional/email/send`
       (a scope-down on a copy of the rule, or a label-match rule after the group); Block elsewhere;
     - a WAF IP set **`ops-blocklist`** (IPv4), created **empty**, with a Block rule at priority 0 (before the managed
       groups and rate rules), so ops can block an abusive source by editing the set, without a deploy (§1.4 item 7).
  1. **S-032 templating:** nothing.
  2. **S-042, S-043 lists:**
     - api task role `s3:PutObject` on `uploads/lists/*` (beside `uploads/campaigns/*`); worker-jobs `s3:ListBucket`
       condition `s3:prefix` adds `lists/*`. Same bucket, CORS, KMS grants and lifecycle. Keys are
       `lists/<listId>/<uuid>.csv` (`packages/core/src/lists/index.ts:241`).
     - Migration `0012_lists.sql`.
     - Alarms (worker-jobs, notify, missing data not breaching): `list_apply_ms` > 300,000 or `list_snapshot_ms` > 300,000.
  3. **S-054, S-061 schedule and progress:**
     - Migration `0013_schedule.sql`. The `scheduled-sends` job scheduler (every 15 s) lives in the app; no EventBridge.
     - worker-jobs plain env `SEND_STARTS_PAUSED` (default `false`; the restore runbook sets it, §8).
     - Alarms (worker-jobs): `scheduled_overdue` > 0 for 3 consecutive 1-min periods (page; missing data breaching,
       the tick emits 0); `job_heartbeat{job=scheduled_sends}` missing for 2 min (page); `scheduled_start_lag_ms` max
       > 120,000 (notify; missing data not breaching).
  4. **S-080 API keys:** no secret (SHA-256 of a random secret, no pepper, D-155). Alarm
     `api_key_auth{result=bad_secret}` + `{result=unknown}` > 100 in 5 min (notify). The metric also has `ok`,
     `malformed`, `deleted`, `expired`, `disabled` and `limited` (the per-IP-and-client-id bad-key limiter). Expiry
     reminders are S-081 (P1), not built.
  5. **S-082 transactional:** `/v1` is on the existing target group; no route, listener or ALB change.
     - SES: configuration sets **`pw-<env>-tx-tracking`** and **`pw-<env>-tx-no-tracking`** (§6: the same settings as the
       campaign pair, plus the `SEND` event type), with the SNS destination to `ses-events`. Add both ARNs to the api's
       `ses:SendEmail` grant (with the `ses:FromAddress` condition) and to the `ses-events` topic policy's `aws:SourceArn`.
     - api plain env: `SES_CONFIGURATION_SET_TX_TRACKING`, `SES_CONFIGURATION_SET_TX_NO_TRACKING` (both required in
       production), `SES_TX_RATE_PER_S=60` beside `SES_OTHER_RATE_PER_S=90`. The 30/s OTP reserve is their
       difference; change both together when the quota changes (§1.4 item 7).
     - Alarms (api): `tx_email{result=ses_error}` > 1% of `{result=accepted}` over 15 min (page);
       `tx_email{result=rate_limited}` > 0 in 3 consecutive 5-min periods (notify); `ses_busy{limiter=ses_tx}` > 10 in
       5 min (notify).
     - Alarms (SES reputation metrics of `pw-<env>-tx-*`): bounce rate > 4% or complaint rate > 0.08% over 1 h (page).
       To find the integrator: `tx_hard_bounce` and `tx_complaint` (worker-jobs; `userId`, `apiKeyId` as properties) in
       Logs Insights.
  6. **Wave 1 alarm added late:** `unsubscribe{result=error}` > 5 in 5 min, either `via` (api, notify), from b7110a0
     (item 1 of the wave 1 checklist above).
  7. **Deploy order:** the two transactional configuration sets and their grants first (the api refuses to start in
     production without the names, and SES rejects an unknown set). Then `migrate` (`0012`, `0013`, `0014`), then
     worker-jobs, worker-send, api, as before.
- **P0 wave 3 checklist for Pulumi (IE-58, as ruled in D-164; §1.5), as built at 214eb870 (IE-62).** New: two
  CloudFront distributions, one SQS queue pair, one EventBridge rule. Per story:
  1. **S-036, S-138 uploads (§1.5 items 1-6):**
     - Bucket `attachments` (already in §1; now built): prefixes `images/` and `files/`; SSE-KMS `files` with Bucket Key;
       versioning on, noncurrent versions expire after 30 days; lifecycle rule filtered on tag
       `GuardDutyMalwareScanStatus=THREATS_FOUND` expiring current and noncurrent versions after 1 day;
       `AbortIncompleteMultipartUpload` 1 day. CORS: the app origin, `PUT`, header `content-type`, max age 3000, no
       exposed headers. `protect`, `retainOnDelete`.
     - Bucket policy: TLS only; deny `s3:GetObject` unless tag `GuardDutyMalwareScanStatus=NO_THREATS_FOUND` (except the
       GuardDuty role); deny setting that tag by anyone but the GuardDuty role; allow `cloudfront.amazonaws.com`
       `s3:GetObject` on `images/*` with `aws:SourceArn` = the `files` distribution.
     - **GuardDuty Malware Protection for S3 (D-163, §1.5 item 4):** one protection plan on `attachments`, whole
       bucket (`images/` and `files/`), tagging on. **No plan on `uploads`** (human, D-164). Role `postwoman-<env>-guardduty-malware-s3`, trusted
       by `malware-protection-plan.guardduty.amazonaws.com`, with the permissions listed in §1.5 item 4: the managed
       EventBridge rule, read and tag on `attachments/*`, bucket notification and `ListBucket`, the validation object, and
       `kms:Decrypt` and `GenerateDataKey` on `files` through S3. The bucket policy's tag gate is above: anything not
       `NO_THREATS_FOUND`, including no tag, is unreadable.
     - EventBridge rule: `source = aws.guardduty`, `detail-type` in [`GuardDuty Malware Protection Object Scan Result`,
       `GuardDuty Malware Protection Post Scan Action Failed`], `detail.s3ObjectDetails.bucketName` = this bucket → SQS **`scan-results`** (SSE-KMS `data`, visibility 60 s, retention 4 d, receive wait 20 s, redrive to
       **`scan-results-dlq`** (14 d) at maxReceiveCount 5; queue policy `events.amazonaws.com` with the rule's
       `aws:SourceArn`, TLS only). `data` key policy: `events.amazonaws.com` `kms:GenerateDataKey`, `kms:Decrypt`.
     - `files` key policy: `cloudfront.amazonaws.com` `kms:Decrypt` with `aws:SourceArn` = the distribution and
       `kms:EncryptionContext:aws:s3:arn` = the bucket ARN.
     - CloudFront distribution **`files`**: alias `files.<app hostname>`, ACM certificate in `us-east-1`, Route 53 alias
       records (A and AAAA). OAC (S3, sign always). One default behaviour to the bucket; the bucket policy limits CloudFront to
       `images/*`, so other paths are 403. `GET`/`HEAD`, redirect to HTTPS, `TLSv1.2_2021`, HTTP/2
       and 3, price class 200, standard logging off. Cache policy `CachingOptimized`. Custom error responses 403 and 404
       with error-caching TTL 0. Response headers policy: `Cache-Control: public, max-age=31536000, immutable`
       (override), `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`,
       `Cross-Origin-Resource-Policy: cross-origin`, HSTS 31536000.
     - IAM: api `s3:PutObject` on `attachments/images/*` and `attachments/files/*`, `s3:GetObject` on
       `attachments/files/*` (presigned downloads), `kms:GenerateDataKey` and `kms:Decrypt` on `files` (conditions as
       §1.1, with this bucket's ARN). worker-jobs `s3:GetObject`, `s3:GetObjectTagging`, `s3:DeleteObject`,
       `s3:DeleteObjectVersion` on `attachments/*`, `s3:ListBucket` and `s3:ListBucketVersions` on the bucket,
       `kms:Decrypt` on `files`, `sqs:ReceiveMessage` and `sqs:DeleteMessage` on `scan-results`. worker-send: nothing.
     - Plain env: `S3_BUCKET_ATTACHMENTS` (api, worker-jobs); `FILES_PUBLIC_ORIGIN=https://files.<app hostname>` (api,
       worker-send, worker-jobs, and `unlock` for the citizen page CSP, §1.5 item 7); `SCAN_RESULTS_QUEUE_URL` (worker-jobs); `SCANNER` is local only (`fake`), and production refuses it. As built in
       `packages/core/src/config.ts:98-106`; production refuses to start `api`, `worker` or `unlock` without an
       `https://` `FILES_PUBLIC_ORIGIN` (`config.ts:213`).
     - Migration `0016`.
     - Alarms (worker-jobs, notify): `upload_scan{result=infected}` > 0; `upload_scan{result=scan_failed}` > 0 in
       15 min; SQS `scan-results` oldest message > 5 min and DLQ > 0. `upload_scan` is emitted per result by
       `apps/worker/src/scan.ts:74,88`. **`upload_scan_wait_ms` was not built**, so there is no p95 alarm: a scan that
       never answers becomes `scan_failed` 20 minutes after presign (`packages/core/src/uploads/index.ts:210`), which the
       `scan_failed` alarm catches, and a slow queue shows in the oldest-message alarm.
     - In `us-east-1` (CloudFront metrics live there), one alarm per distribution, notify: `files` `BytesDownloaded`
       > 100 GB in a day; `guide` (item 7) the same.
  2. **S-037, S-044, S-072 protected email: removed (S-149, D-177, 06cb93c7).** Don't build the `/api/protected/` WAF
     rule or the `protected_unlock` alarms: the routes and the metric are gone from the code. Migration `0015` still
     runs and `0018_drop_protected.sql` drops its tables. The `/p` WAF rule, the `unlock` service and its alarms are in
     the Singpass list below (§1.6).
  3. **S-022, S-035, S-038, S-056:** nothing (app and data only). BCC me is option (B) (D-164): one copy per campaign
     through `rl:ses:other`, tag `kind=bcc_copy`, no `delivery_id`. No §9 capacity change.
  4. **S-058 completion email, S-081 expiry reminders (§1.5 items 8, 9):** no IAM or SES change (worker-jobs already
     sends on `pw-<env>-no-tracking`). Schedulers live in the app (`apps/worker/src/jobs.ts:113-123`: `api-key-expiry`
     08:00 `Asia/Singapore`, `notify` every 60 s). There is no landing counter job (not built, §1.5 item 10), so no
     alarm for one. Alarm `job_heartbeat{job=api_key_expiry}` missing for 26 h (notify; missing data breaching). SA-68's `notify` tick
     (every 60 s): alarm `job_heartbeat{job=notify}` missing for 5 min (notify) and `notify_gave_up` > 0 (notify).
     Migration `0017` (SA-68 §9).
  5. **S-064, S-065, S-101:** nothing (in the image).
  6. **S-100 landing:** nothing (in the image; a lazy chunk of the app entry, D-164). The canary on `/` keeps checking the CSP header.
  7. **S-103 docs (§1.5 item 11, option (b), ruled in D-164):** bucket `docs` (Block Public Access, SSE-S3, versioning off, TLS-only
     policy, allow `cloudfront.amazonaws.com` `s3:GetObject` with the distribution's `aws:SourceArn`). Distribution
     **`guide`**: alias `guide.<app hostname>`, `us-east-1` certificate, Route 53 alias records; OAC; default root object
     `index.html`; CloudFront Function (viewer request) adding `index.html` to directory paths; 403 and 404 →
     `/404.html` with status 404; `CachingOptimized`; the response headers policy of §1.5 item 11. CI role `docs-deploy`
     (OIDC, §4.2): `s3:PutObject`, `s3:DeleteObject`, `s3:ListBucket` on `docs`, `cloudfront:CreateInvalidation` on
     `guide`, trusting `sub = repo:pregnantboy/postwoman:environment:docs-<env>` (§4.2). Staging and prod. The
     `guide` `BytesDownloaded` alarm is in item 1.
     - Plain env **`GUIDE_URL`** (`packages/core/src/config.ts:87,188`), **required in production on api,
       worker-send and worker-jobs**. Both worker roles run as service `worker`, so both need it. worker-jobs puts it
       in the S-081 reminder emails (`${GUIDE_URL}/api/keys/#rotate`, 98df21d0) and the api sends it to the landing
       page's Guide link (`apps/api/src/auth.ts`). The value must be `https://`, and any trailing slash is stripped.
     - **Prod value and order (PM ruling for IE-62, 2026-11-29; D-206):** `GUIDE_URL=https://guide.<app hostname>`
       from the first deploy. The `guide` distribution and a docs deploy that has `/api/keys/#rotate` go live
       **before the first api and worker deploy**. Don't use the legacy guide (`https://postman-v1.guides.gov.sg`,
       the local default) in prod: it has no such page, and the emails can't be fixed once sent. A key lasts
       6 months (`packages/core/src/api-keys/index.ts:16`), and no legacy keys move over (migration.md), so the first
       28-day reminder goes about 5 months after the first prod key is made. The order still holds, because a
       reminder sent with a wrong link can't be recalled, but a slip of days or weeks breaks nothing. This is a
       go/no-go line in S-111.
     - **Only the runbook enforces this.** `config.ts:188` checks that `GUIDE_URL` is set, not where it points, so the
       legacy URL would pass. **If the guide slips, the ruling keeps `api_key_expiry` off until it is live, but there
       is no switch for that today** (with the 6-month key life above, a switch only matters if the slip runs to months): `scheduleJobs` upserts `api-key-expiry` on every jobs-role start and every
       5 minutes (`apps/worker/src/jobs.ts:107-123`), so deleting the scheduler by hand doesn't hold. It needs a code
       change first (sent to `main`).
  8. **Deploy order:** bucket, GuardDuty plan, EventBridge rule, queues and KMS grants; then the `files` distribution and
     its DNS; in prod, the `guide` distribution, its DNS and the first docs deploy (item 7); then `migrate` (`0015` to
     `0018`; `0019` and `0020` follow the Singpass order below), then worker-jobs, worker-send, api. worker-jobs must
     have `SCAN_RESULTS_QUEUE_URL` before the api offers uploads, or every upload waits for the reconciler. After
     launch, docs deploy on their own; in staging they may come later.
- **Singpass-verified email (§1.6, draft until ADR 0006 is ruled):**
  1. Human creates `postwoman-keys-nonprod` and `postwoman-keys-prod` in the organization, removes their root
     credentials (centralised root access) and attaches the key-account SCP (§1.6 a).
  1a. **`unlock_user` runbook (per environment, Q-I22, S-151):**
     1. As the master user, create login role `unlock_user` with a generated password (no `@:/?#%&=`, or
        percent-encode it, §5). Give it no other role.
     2. If migration `0020` has already run there, run `packages/core/src/db/unlock-user-grants.sql` as
        `migrator_user`. If the user exists before `0020` runs, the migration grants it.
     3. Store `postgresql://unlock_user:<password>@<cluster endpoint>:5432/postwoman` (no query string) in
        `postwoman/<env>/unlock/database-url`. Only `unlock`'s execution role may read it.
     4. Check: as `unlock_user`, `SELECT 1 FROM singpass_messages LIMIT 1` works, and `SELECT 1 FROM import_rows`
        fails with permission denied.
  2. New Pulumi project **`keys`**, applied only by CI role `keys-deploy-<tier>` through GitHub Environment
     `keys-<tier>` (required reviewer, "Prevent self-review" off, D-209). It holds both keys per environment with the §1.6 a key
     policies, `protect: true` and `retainOnDelete: true`; the trail, log group `pw-keys-trail`, metric filters,
     alarms and SNS `pw-keys-alerts` (§1.6 b).
  3. App accounts: `kms` interface endpoint (staging, prod); `unlock` service, target group, ALB listener rule
     (`/p`, `/p/*`, `/.well-known/jwks.json`), task and execution roles, security group (§1.6 c); `protect: true` on the
     `unlock` and `worker-jobs` roles and a preview check that fails on their replacement; secrets
     `postwoman/<env>/unlock/singpass-keys`, `postwoman/<env>/unlock/session-key` and
     `postwoman/<env>/unlock/database-url` (the human creates `unlock_user`, Q-I22); `uploads` bucket policy and 1-day lifecycle on `singpass/*` (§1.6 d); WAF
     rule on `/p/`; DNS Firewall entries; the app-account alarms (§1.6 b, c, f).
  4. Order: key accounts and `keys` (with the app role ARNs, so the roles exist first); then app resources; then the
     image with the new role; then, per environment, the canary command as a one-off worker-jobs task, with its output
     set as `unlock`'s `KMS_CANARY_BLOB`; then `unlock`.
  5. **Staging checks before prod, and after any `keys` change** (real KMS is first used here; CI uses the fake,
     ADR 0006 §9a):
     1. `unlock`'s start-up canary passes, and `unlock_selftest` is ok (S-157, b38b02f).
     2. One 3-row Singpass import and one open through staging Singpass.
     3. `MsgDecrypts` and `MacCalls` in the key account show those calls.
     4. A one-off task as `worker-jobs` calling `Decrypt` gets `AccessDenied` (logged only in the app account), and
        the app's `AccessDenied` alarm fires.
     5. A `keys` apply that touches the key policy fires `KeyChange`.
     6. For the human, with real credentials: the same call from outside the VPC is refused (`aws:SourceVpce`).
- **Guardrails:** CrossGuard policy packs (run locally with `--policy-pack`; no Pulumi Cloud needed)
  in `pulumi preview` on PRs. Keep `detect-secrets` from legacy (`legacy/.github/workflows/ci.yml`).
- **Before the first deploy (S-014):** the api serves the SPA with the helmet CSP (§1 `web` row), long-cache headers on
  hashed `/assets/*` and `no-cache` on `index.html`; a synthetic canary on `/`
  checks the `Content-Security-Policy` header contains `font-src 'self'`.
- **Build v4 (Envelope redesign, IE-40):** two new WAF rate-based rules on the web ACL (§1 "DNS, certificates, edge":
  per session `IP + __Host-pw_sess` 3,000/5 min on `/api/` except `/api/auth/`; site-wide per IP 50,000/5 min), in
  Count mode first, and WAF logging to a CloudWatch log group named `aws-waf-logs-postwoman-<env>` (the prefix is
  required) with the §2 log retention (14 / 30 / 400 days), encrypted with the `logs` CMK. Set **web ACL data
  protection** (it applies to logs and sampled requests alike, unlike logging-only field redaction, which covers only
  the components rules match on): the cookies `__Host-pw_sess`, `__Secure-pw_cit` and `__Secure-pw_spl` **hashed** (the citizen session is replayable
for 15 minutes, ADR 0006 N1) (AWS then hashes the whole cookie
  header, including in the `RateBasedRule` key values of full logs, so ops can still see "one session hit 3,000"
  without a replayable session ID); the `authorization` and `referer` headers and the query string **substituted**
  (`REDACTED`; query-string protection covers every argument and the rate-rule lists too). AWS docs:
  `waf/latest/developerguide/data-protection-limitations.html`. This keeps session cookies and citizen URLs (`/unsubscribe/v1?r=<email>`)
  out of WAF logs and the console's samples (the app logger redacts the same headers and drops the query,
  `apps/api/src/app.ts`); rules still match on the unmasked request. Q-I18 decides the final site-wide number. Everything else in the
  redesign is in the image: the CSP (`img-src` adds the five image hosts, D-127; the canary can also check
  `img-src 'self' data: https://file.go.gov.sg`), the `/email/*` day-long cache (D-111 (3)) and the fonts. Storybook
  is dev-only and never deployed (D-116, D-125).
- **S-132 + S-033 (IE-46):** nothing new for Pulumi. No new environment variable, port, asset path or service; the
  preview CSP is set by the api; `images_dropped` is an EMF line from worker-send (`apps/worker/src/metrics.ts`), so the
  metric appears without IaC and has no alarm. The email theme still loads only the crest from `/email/` under its
  existing name (D-111 (3)). Reminder: S-070's one-click unsubscribe headers land before any citizen send (D-098 (5)).
- **Checklist:** every §1 row, §3 SG flow, §4.3 role, §5 secret, §6 SES item, §7 alarm and §9
  parameter value.

## 14. Open questions

PM-tracked IDs are in brackets. Withdrawn items keep their number.

| # | Question | Why it matters |
|---|---|---|
| Q-I1, Q-I3 | *Withdrawn:* Twilio/SMS (D-015) | — |
| Q-I2 [Q-010] | Observability outside Singapore (Datadog US1, Sentry) acceptable, or AWS-native in-region only? | Residency |
| Q-I4 [Q-009] | Postwoman's own hostname, and who owns the parent zone (delegation to Route 53)? MOM part withdrawn (Q-014 moot, D-045) | ACM, ALB (the sender domain is `mail.postman.gov.sg`, D-099, in a different zone) |
| Q-I16 [Q-030] | The `postman.gov.sg` zone owner (Cloudflare, legacy's operators) is asked, before the first staging send, to: (1) add **9 DKIM CNAMEs** `<token>._domainkey.mail.postman.gov.sg`, 3 per Postwoman account (dev, staging, prod; tokens come from IaC); (2) add MX `10 feedback-smtp.ap-southeast-1.amazonses.com` and TXT `"v=spf1 include:amazonses.com ~all"` on **`pw-bounce.mail.postman.gov.sg`**, and confirm legacy doesn't use that name (which MAIL FROM subdomain does legacy use?); (3) tell us what `_dmarc.mail.postman.gov.sg` and `_dmarc.postman.gov.sg` say today and give OGP access to the `rua` reports. Postwoman asks for **no** DMARC change (D-099). v0.13's request (DKIM on `postman.gov.sg`, `bounce.postman.gov.sg`, a new `_dmarc.postman.gov.sg`) is withdrawn | SES identity verification and DMARC alignment (§6) |
| Q-I17 | Postwoman's SES account-level suppression list and `email_blacklist` start empty (D-045), while legacy's accounts know which addresses hard-bounce or complained, on the same From domain. Import legacy's account-level suppression list into Postwoman's (SES `CreateImportJob`, addresses and reason only), or start empty and accept a higher bounce rate on the first campaigns? | Shared domain reputation (§6); SES review at 5% bounces |
| Q-I5 [Q-016] | Accept in-region-only DR, and backups that keep data up to 14 days past redaction? | Residency vs resilience; privacy notice |
| Q-I6 [Q-016] | *Answered:* Aurora PostgreSQL (D-051) | — |
| Q-I7 [Q-016] | GCC 2.0 accounts (which guardrails?) or an OGP-managed organization? | §3-§4 |
| Q-I8 [Q-016] | Audit and log retention periods (IM8 / agency)? | §7, §11 item 8 |
| Q-I9 [Q-012] | Expected volumes and the SES quota to request (legacy's numbers as a guide) | Sizing (§9) |
| Q-I10 [Q-015] | Pulumi state backend: S3 in `ap-southeast-1` (proposed) or Pulumi Cloud? | Residency of IaC state |
| Q-I11 [Q-017] | Does the BullMQ Pro vendor support Valkey on ElastiCache? If yes, switch from Redis OSS to save about 20% | Cost, support |
| Q-I12 [Q-018] | SES tenants per agency (reputation isolation, extra cost): evaluate for MVP or later? | With one shared sender (D-052), one agency's bounces stop everyone otherwise |
| Q-I13 [Q-019] | *Withdrawn:* sending authorization from legacy; agencies publish new DKIM (D-045, S-113) | — |
| [Q-013] | BullMQ Pro licence for government production | Cost line §10 |
| Q-I15 (D-046) | *Answered (D-051):* Aurora PostgreSQL ≥ 17.10; the human installs pg_partman (§9); passwords in the DB URLs with TLS, no IAM DB auth for now; same user names everywhere | — |
| Q-I14 [Q-022] | *Withdrawn:* legacy-hosted logos (D-045) | — |
| Q-I19 | *Answered (D-163):* CloudFront in front of officer-uploaded email images (`files.<app hostname>`) and the docs site (`guide.<app hostname>`) is accepted, including edge caching outside Singapore and `us-east-1` certificates and metrics. Both hostnames join Q-009 | — |
| Q-I18 | How many officers reach Postwoman from one public IP (GSIB or agency internet gateways, proxies, virtual-desktop egress), and do those gateways keep the client IP in `X-Forwarded-For`? IE-40 assumes up to about 100 busy officers behind one IP and keys on the source IP only (a forwarded header can be spoofed) | Sizes the site-wide per-IP WAF rule (§1, limit 50,000 per 5 min). Too low blocks a whole agency mid-campaign; the Count-mode period in prod measures it before Block |
| Q-I20 (D-178) | Does the landing zone's organization trail log KMS events in the app and key accounts (no `ExcludeManagementEventSources`), and may the key accounts' own trail be their first copy? Retention of the key-account trail: 7 years proposed (Q-I8) | Decrypt audit; cost (§1.6 f) |
| Q-I21 (D-178) | ~~Who holds `organizations:CloseAccount` and `BreakGlass` in the management account, who is the security on-call for `pw-keys-alerts`, and who is the second approver for GitHub Environment `keys-<tier>`?~~ **Answered by D-209:** the owner holds all three; no second approver, "Prevent self-review" off | Key deletion by account closure; key-change approval (§1.6 a, b) |
| Q-I22 (D-178, D-188) | *Recommended (ADR 0006 §6a):* the human creates `unlock_user` (`SELECT` on `singpass_messages` and `campaigns`; column-level `UPDATE (first_opened_at)` on `singpass_messages`; nothing else) and its secret `postwoman/<env>/unlock/database-url` | Keeps `unlock`'s DB login from rewriting ciphertexts, MACs or officer data (§1.6 c) |

## 15. Review log

| Date | Reviewer → author | Item | Concern | Outcome |
|---|---|---|---|---|
| 2026-10-15 | infra-expert → system-architect | Early constraints (14 points) | ECS Fargate one image; SES→SNS→SQS; SES v2; account-wide limiter; idempotent sends; drop Redis; RDS + Proxy; partitioning; CSV ingest in worker; CloudFront only for SPA; KMS for Twilio credentials; Twilio callback signing; DKIM per region; CDK | SA agreed to all. Superseded by D-015..D-018: no Twilio, BullMQ brings Redis back, Pulumi by the human. SA accepted BullMQ job schedulers over EventBridge Scheduler; **I agree**, with a per-job success-metric alarm |
| 2026-10-15 | infra-expert → system-architect (IE-4, v1) | `architecture.md` v1 + ADRs | Drop RDS Proxy (pinning); lease vs failover; hot `statistics` row; partition + vacuum plan; no giant import transaction; remove the email callback route and SNS signature code; GuardDuty + presigned download; audit Object Lock; split the worker into 2 ECS services; hostnames incl. MOM; 400 GiB gp3 | Partitioning **agreed** (monthly, all three tables). Others carried into the v2 review below |
| 2026-10-15 | infra-expert → system-architect (IE-4, v2) | `architecture.md` v2 + ADR 0001 (BullMQ) | Still open: (1) RDS Proxy (§3); (2) 60 s lease < failover (§8); (3) single-transaction import (§9); (4) `statistics` hot row (§9); (5) SNS signature check redundant behind a topic-restricted SQS policy; (6) `worker` as 2 ECS services; (7) CloudFront vs ALB-only (§1, §11); (8) DKIM is per *account*, so new accounts need new DKIM or sending authorization (§6). Answered: noeviction (Serverless not confirmed, so node-based); Redis sizing (§9); BullMQ token (§5); SES API VPC endpoint exists (§1) | **All agreed** in architecture v3: no RDS Proxy; 180 s lease; 16 stats shards; chunked import + keyset exports; no signature code, no `SEND` events; worker-send + worker-jobs; PG17; CloudFront dropped. DKIM-per-account and sending authorization go into migration.md (SA-5) |
| 2026-10-15 | system-architect → infra-expert (SA-4) | `infra.md` v0.2/v0.3 | 14 points: (1) ALB-only agreed; (2) one limiter formula, usable 0.9 × quota, campaigns 360/s, `rl:ses:other` 90/s; (3) chunk 50; (4) `status` no longer indexed, fillfactor 85, REINDEX on alarm only; (5) v2 unsubscribe-token key protected like v1; (6) NAT for one.gov.sg only; (7) staging recipient allowlist; (8) DB users incl. `jobs`; (9) queue name `provider-events`; (10) add reconciler/sweeper heartbeat, unconfirmed > 0.1%, stuck-group alarms; (11) BullMQ Pro licence cost line; (12) backups vs redaction is for the human; (13) cite architecture for the Redis-failover design; (14) hostnames as the Q-009 default | **All applied in v0.4.** No escalations |
| 2026-10-15 | team-lead | Version alignment | PG17 everywhere; one cache-engine wording | Applied: PostgreSQL 17 (prod + compose); "ElastiCache for Redis OSS 7.1 until Q-017 confirms Valkey, then Valkey" in both docs (system-architect asked to update architecture §3/§4/§4.3) |
| 2026-10-15 | infra-expert → system-architect (IE-5) | `migration.md` v1 | 14 feasibility findings sent: (1) SNS can't deliver HTTPS to an `elasticbeanstalk.com` hostname (no certificate is possible), so use a `legacy-callback.postman.gov.sg` name with an ACM certificate on the legacy callback ALB; (2) RDS snapshots encrypted with the default `aws/rds` key can't be shared cross-account: copy with a CMK, share, grant, then re-encrypt with the Postwoman `data` key; (3) take the T0 data path off snapshot restore and use VPC peering + a read-only user against the drained legacy primary (also serves the pilot sync); (4) leave an id **gap** above the legacy max for delta rows, and run deltas after DNS propagation (T0+15m, +1h, +24h); (5) the pilot hostname must be the final hostname (v2 links live forever); (6) add SES sending authorization from the legacy account as the fallback for agencies that miss T-14d, and keep the legacy SES identities until then; (7) use a separate custom MAIL FROM subdomain for Postwoman (MX is region-bound); (8) the quota for a new account may come in stages, so make the limiter config-driven and gate T0 on granted quota; staging also needs production access; (9) S3 Batch Operations copy without tags, bulk at T-14d so GuardDuty finishes before T0; check the legacy attachment bucket's region and KMS; (10) Cloudflare-proxied records must become DNS-only at T0, the apex needs ALIAS/flattening, and TTLs stay at 60 s through the rollback window; (11) stop SMS/Telegram sends at T-1d so Twilio callbacks finish on legacy; (12) the archived legacy snapshot holds unredacted history: redact a copy and archive it in the Postwoman backup account so the legacy account can close; (13) decommission order (§ in message); (14) Q-001: a global ListBuckets + GetBucketLocation, plus a multi-region resource sweep (incl. SES identities) in the legacy account | Pending SA reply; SA records outcomes in `migration.md` §11 |
| 2026-10-15 | infra-expert (IE-6) | Consistency pass | Checked against D-001..D-031, backlog v1.0, architecture v3, migration v1 | Changed in infra.md: cited D-027/D-028; pilot runs in prod on the final hostname (D-029); load-test acceptance is 500k at 360/s per S-052b (cost $50); worker `--role` flags and the compose profile per FE-5; question IDs mapped to Q-016/Q-020; section-renumbering map added. Sent to owners (not mine to edit): backlog S-052b says 400/s (D-028 gives 360/s); S-113 should mention per-account DKIM and the Q-019 fallback; architecture and migration.md cite old infra § numbers; decisions Q-010/Q-015/Q-016 cite old § numbers; migration.md v2 must still absorb IE-5 |
| 2026-10-15 | infra-expert → system-architect (IE-5, v2) | `migration.md` v2 | Confirmed: under sending authorization, events go to the sender's (Postwoman's) configuration set, and bounces/complaints count against Postwoman's account. Pilot: sync over VPC peering (not a nightly snapshot share); Postwoman needs its own permanent primary hostname distinct from the legacy names (Q-009); restrict pilot login to synced users to avoid id/email collisions; SES production access is needed by T-35d. 12 of the 14 v1 findings are not yet in v2 (DKIM plan and id gap are in); stale infra § references listed | Pending SA's v3. The plan is feasible once these are applied; no escalation |
| 2026-10-15 | infra-expert (IE-6, final) | `migration.md` v3, architecture v3 cross-references | All 14 IE-5 findings present (D-032); stale § references fixed in both docs; peering at T-60d matches §3; pilot on final hostnames matches §2. One gap sent to system-architect: during the pilot, restrict Postwoman login to users already synced from legacy (or upsert by email keeping the legacy id), so a pilot officer's first login can't create a user that collides with the nightly sync | **Resolved:** system-architect applied it (pilot login limited to synced users, upsert by email), plus Postwoman's own primary hostname in Q-009, the T-35d quota gate and MAIL FROM at republish. IE-5 and IE-6 closed |
| 2026-10-16 | system-architect → infra-expert | infra.md §9 stale `deliveries` keys; arch §5.2 partman points (c5a8f98) | Index keys pre-dated FE-2 C1/C2; maintenance caller, template storage params, extension privilege | §9 aligned to arch §5.1 keys. Agreed: BullMQ hourly `run_maintenance()` (via a `migrator`-owned SECURITY DEFINER wrapper, short `lock_timeout`), storage params on the template before `create_parent`, extension created by the master user in a bootstrap (not `migrator` with `rds_superuser`); partitions-ahead alarm added to §7 |
| 2026-10-16 | system-architect → infra-expert | Bootstrap + maintenance detail (arch 2b469b8) | Roles/timeouts/extension in a master-user bootstrap; `ops.run_partition_maintenance()` wraps `run_maintenance()`; keep default partitions | **Agreed** and mirrored in §4.3, §7, §9. Added: `SET lock_timeout` on the wrapper; default-partition rows block that range's maintenance until moved |
| 2026-10-16 | infra-expert (IE-7..IE-11) | Sprint 1 compose, Dockerfile, CI, migrations | Parity checklist, then reviews of FE-7/FE-8/FE-9 ranges; full log in `notes/infra-expert-sprint1-checklist.md` | All blocking findings fixed (dev deps in runtime image, postgres healthcheck race, `infinite_time_partitions`, RDS-master membership in bootstrap, `--passWithNoTests`). Added from the build: role timeouts (§3), RDS engine ≥ 17.10 (§1), bucket CORS + presign checksum setting (§1), ECS init process (§13), SeaweedFS (D-041). §12 rewritten to the built stack. Open: S-007 (IAM auth + TLS) before the first AWS deploy |
| 2026-10-16 | infra-expert (IE-12) | `migration.md` v4 (a7c6e08, c6a04c7, 81ae4a1), D-043, D-044 | Infra assumptions about migrating campaign history | Changed: §3 peering window (T-60d, matching migration §5.1) and what it carries; §4.3 `migration-copy` role for the attachments-only Batch Ops copy; §8 legacy-archive row; §9 RDS starts nearly empty; §10 one-off migration costs. No volume or cost line assumed migrated history. D-032(2) wording sent to PM (archive holds no recipient-level rows) |
| 2026-10-16 | system-architect → infra-expert (IE-12) | Logo location | Logos in `attachments/logos/<agency_id>/<sha256>.<ext>`, served by `api` at a stable `/assets/agency-logos/...` URL after the scan-tag check (not presigned: emails load them for years) | Applied: `migrate` gets PutObject on `attachments/logos/*` only (§4.3); `api` already reads `attachments`. Q-I14 added for legacy-hosted logos. Archive wording waits for PM's D-032(2) ruling |
| 2026-10-16 | infra-expert (D-045) | Scope change: brand-new app, empty DB | Legacy-migration infrastructure | Removed: legacy VPC peering (§3), `migration-copy` role and logo PutObject (§4.3), sending authorization (§4.3, §6), imported v1 secrets (§5), legacy archive (§8), migration costs (§10), DNS takeover and Cloudflare notes (§11 item 9), Q-I13/Q-I14/Q-020/Tokyo. Kept from Sprint 1: bootstrap SQL, role timeouts, bucket CORS, ECS init, RDS ≥ 17.10. Older review-log rows describe superseded plans |
| 2026-10-16 | infra-expert (D-046) | Existing prod DB with `migrator_user`/`server_user`, writer + reader URLs | Per-service roles and the roles bootstrap no longer apply | §1, §2, §3, §4.3, §5, §7, §9, §10, §12, §14 updated: timeouts per service via `PGOPTIONS`; `server_user` grants and `audit_log` insert-only in migrations; wrapper owned by `migrator_user`, EXECUTE to `server_user`; extension install A/B/C pending Q-I15; reader at writer class, lag-tolerant reads only, lag alarm. DB-side details sent to system-architect |
| 2026-10-16 | infra-expert (D-051) | Q-I15 answers | RDS Multi-AZ instance assumptions | Switched to Aurora PostgreSQL ≥ 17.10: writer + reader `db.r7g.large`, I/O-Optimized in prod, `AuroraReplicaLag` alarm, PITR + locked-vault cluster snapshots, failover < 60 s, `25006` reconnect note, cost. pg_partman by the human's one-off script (§9). IAM DB auth removed; URLs with passwords in Secrets Manager; TLS forced (`rds.force_ssl`, `verify-full`) |
| 2026-10-16 | system-architect → infra-expert | Aurora reader conflicts; pg_partman major | Confirm behaviour without RDS-only knob names | Confirmed from the Aurora PostgreSQL replication doc: reader queries can be cancelled on recovery conflicts and should be retried; no parameter named or tuned. pg_partman on Aurora PG 17.10/17.11 is 5.4.3 (major 5) |
| 2026-10-16 | infra-expert ↔ fullstack-engineer | How timeouts reach node-postgres with URL config | `PGOPTIONS` env vs URL `options` vs a config key | Agreed: `DATABASE_URL`, `DATABASE_READ_URL` (secrets), `DB_OPTIONS` (plain, per service, includes idle-in-transaction). TLS source (URL `sslmode`/`sslrootcert` vs app `ssl.ca`) settled in S-007 |
| 2026-10-16 | infra-expert (D-052) | One Postwoman sender identity, no admin console | Agency custom From domains | Removed: runtime identity IAM on `api` (now explicitly denied), agency DKIM section, the "not in IaC" runtime identities note. SES `SendEmail` scoped to the single identity ARN; the identity and its DNS records are in IaC; Q-I12 rationale strengthened |
| 2026-10-17 | system-architect → infra-expert | DB_OPTIONS precedence (SA Sprint 2 C20) | infra §3 claimed `DB_OPTIONS` overrides URL `options` | **Corrected:** the parsed URL wins over explicit pool fields in pg 8.23.1, so the URL secrets must carry no `options` (and, if TLS comes from app config, no `ssl*` parameters). Test required |
| 2026-10-17 | infra-expert ↔ system-architect (IE-15) | OTP limits (D-054), global OTP ceiling (D-056) | Ops view of S-010/S-011: client IP via `trust proxy` hop count, per-IP/global checks before per-email keys, TTL with the increment, WAF outer cap, OTP alarms | **Agreed** (`notes/infra-expert-sprint2-checklist.md` §C R-1..R-8). Applied: OTP WAF rule (§1), Login (OTP) alarms (§7). Regional RDS CA bundle agreed |
| 2026-10-17 | infra-expert (IE-13, IE-14) | S-008 (1947258, 0bbe68f), S-007 (9867d60) | Local users + pg_partman script parity, per-service `DB_OPTIONS`, TLS clients | Both pass (S-008 orphaned 0001-0003 files removed in 4c4461c). §1, §5, §9, §12 now give the final secret format (plain URLs, no query string), `DB_SSL_ROOT_CERT` and the committed bundle's sha256, `REDIS_URL` as the secret, the OTP HMAC key, and the file paths |
| 2026-10-17 | infra-expert (IE-16) | Sprint 2 code at 3ebb365 | infra.md against config, compose and secrets | Updated: §3 (`DB_OPTIONS` required, no query string, read-only reader), §4.3 (Redis access string, password only in `REDIS_URL`), §5 (removed the session signing key, which isn't used; marked unbuilt secrets; OTP key size), §12 (init files, Redis TLS test, fake SES for api), §13 (ECS task environment per service). The per-service config-check gap was found here and fixed in 647967f; §13 matches it |
| 2026-10-20 | infra-expert (IE-20) | Browser CSV upload path for S-040/S-014 | Presign host, CORS, CSP, size cap, key layout, deletion, KMS | New §1.1: presigned PUT with signed `Content-Length` (verified on SeaweedFS), `S3_BROWSER_ENDPOINT` for the local host, CSP `connect-src` derived from the presigner, `uploads` unversioned + deleted after import + 7-day backstop, `kms:GenerateDataKey` for `api`; §1, §4.3, §5, §8, §12 aligned. Sent for SA-24 |
| 2026-10-20 | system-architect → infra-expert (SA-24) | IE-20 §1.1 | 9 agree; key name drift; path-style derived from a raw env var breaks the one-schema rule; worker S3 client settings missing | Took the FE-28 code's names: `S3_BROWSER_ENDPOINT`, explicit local-only `S3_FORCE_PATH_STYLE` (production refuses `true`); worker client settings added. Empty-file copy goes to the PM |
| 2026-10-20 | team-lead (D-082) | SA-24 dispute on S3 config | Schema-only S3 settings | `S3_ENDPOINT` + `S3_BROWSER_ENDPOINT` in the schema, path-style derived from them, `S3_FORCE_PATH_STYLE` dropped; worker client settings; 0-byte file gets the "no rows" error |
| 2026-10-20 | team-lead (D-082 final, 40117b0) | S3/SES config names | Final names | `S3_ENDPOINT` + `S3_PRESIGN_ENDPOINT`, path-style whenever `S3_ENDPOINT` is set, `SES_ENDPOINT` replaces `AWS_ENDPOINT_URL_SESV2`; no SDK env endpoint reads |
| 2026-10-20 | infra-expert (IE-24) | Sprint 5 code at 3d45b97 | infra.md against config, compose, SPA, upload and SES code | v0.13: §1 SPA as built, `/email/*` CORP, preview.html CSP (image-host IP leak until S-033); §6 `postman.gov.sg` identity, DKIM, MAIL FROM `bounce.`, DMARC none → quarantine → reject (D-089, Q-030), `MAIL_FROM` domain check; §7 `ses_busy` and worker-jobs memory alarms; §9 worker-jobs 1 vCPU / 2 GB without heap cap, Sprint 5 Redis keys; §12 `APP_ORIGIN`, `SES_OTHER_RATE_PER_S`. §1.1 upload bucket, CORS, lifecycle and D-082 keys checked: match |
| 2026-10-20 | infra-expert (after SA-28) | §12 vs `architecture.md` §4.3 v4.9 and compose | Stale §12 rows | `s3` origins now listed as built; `api` serves the SPA and carries the S3/SES endpoints; `worker`/`worker-jobs` S3 env; intro cites Sprint 5 |
| 2026-10-28 | infra-expert (IE-25) | Sprint 6 spec before code: SES events, send config, D-099 | Identity, event contract, consumer, config keys, metrics | v0.14: §6 identity `mail.postman.gov.sg` shared with legacy (9 DKIM CNAMEs across 3 accounts, MAIL FROM `pw-bounce.mail.postman.gov.sg`, no Postwoman DMARC record, shared-reputation notes), configuration-set use per mail kind; §6.1 event contract with samples, fields read, dedupe key proposal (no event id in SES events), simulator mapping; §6.2 SNS/SQS/KMS settings and the consumer; §7.1 metrics and alarms; §9 worker-send step scaling (not target tracking) and §9.1 config keys (allowlist per D-101 (1)); §4.3 `ses:FromAddress`, worker-jobs `kms:Decrypt` on `data`; §12 compose needs; §13 planned deltas; §14 Q-I16 rewritten, Q-I17. Aligned with SA-30 (d69608d) and D-101 after they landed: deferral of `sending`-row events and maxReceiveCount 10 (P-8), dedupe key and unknown-id deletion (P-13), suppression bounce is `bounced`, OTP/test blacklisting (D-101 (3)), sweep inside the reconciler (P-10) |
| 2026-10-28 | system-architect → infra-expert (SA-32), IE-26 replies | IE-25 v0.14; SA-30 ops review | SA-32 agreed the event contract, queue settings, consumer, config sets, allowlist row, IAM, metrics; raised limiter floor (D-103), worker-send concurrency, chunk size dividing 10,000, the E18 metric. IE-26: all five points agreed by SA (4c71a99), P-8 revised so ingest applies events to `sending` rows | Applied: 7 jobs/s = 350/s with in-job pacing; `SEND_JOB_CONCURRENCY` 8 (one task reaches the full rate, FE-51 included) and `SEND_INFLIGHT_PER_JOB` 10; `SEND_CHUNK_SIZE` must divide 10,000; `ses_event_deferred` dropped, `ses_event_unexpected_state` kept; worker-jobs `DB_POOL_MAX` 15 settled; staging allowlist adds `*@open.gov.sg` (D-101 (6)). No open disagreements |
| 2026-10-28 | infra-expert (IE-30) | Sprint 6 code at 16a16a5 | infra.md against config, compose, worker, ingest | v0.15: §13 task env rows as built (worker-jobs carries `APP_ORIGIN`, `RECIPIENT_ALLOWLIST`, `SES_CONFIGURATION_SET_TRACKING` because the `worker` production checks cover both roles), production-check list, Sprint 6 Pulumi checklist (env, SES, SNS/SQS/KMS, IAM, alarms, deploy order); §9.1 service columns; §7.1 `job_failed` on both services, `runs_running`. Reviews IE-27, IE-28 complete (`notes/infra-expert-sprint6-checklist.md`); IE-29 runbook filled (FE-51, D-104) |
| 2026-10-30 | infra-expert (IE-31) | Redesign phase (D-108, D-110) | Fonts, CSP, budgets, assets, motion, email assets | v0.16: new §1.2. Self-hosted fonts kept (CSP unchanged; legacy's Google Fonts CSP cited for contrast); font budget headroom 37 kB measured, fit table for families/axes/italics; measurement gap for `latin-ext`/`vietnamese` subsets on campaign pages sent to the PM; image/icon/illustration rules (nothing new in `public/` except `email/`); CSS-only motion, reduced motion at the token level; email assets: no web fonts, PNG from `/email/*`, files never changed in place, `max-age=86400` recommended |
| 2026-10-30 | system-architect → infra-expert (SA-38); PM D-111 | IE-31 §1.2 | Six points | All agreed; font budget also measured on `/campaigns/:id` with the send dialog open (D-111 (2)). §1.2 now cites D-111: display family latin-only, `/email/*` 86400 with a unit test and add-only files, focus moves not delayed by animation, IE-34 adds the HAR external-stylesheet check and the fonts-blocked stack e2e, JS headroom about 5 kB (D-111 (7)) |
| 2026-10-30 | infra-expert (IE-33) | `apps/web/DESIGN.md` at d37894a (Envelope, D-114) | Fonts, texture, shadows and motion, external requests, email | v0.18: §1.2 (2) Bricolage sizes (wght 40.4 / opsz 75.1 KiB latin, alternatives not additive), `opsz.css` recommended to match the approved screens; display latin-only rule dormant with one family. §1.2 (4) texture: CSP unchanged, composited, forced colours hidden, VDI assumption; colour transitions on controls allowed. §1.2 (6) checks updated. Email theme untouched |
| 2026-11-01 | infra-expert (IE-36, IE-37, IE-38) | FE-73 at 09765c9; SA-42; D-121 | Budgets on `/login` and `/campaigns/:id` with dialogs, fonts, CSP, Storybook delivery; SA-42 ops review | v0.19: §1.2 (7) as built. All pass. IE-38: four ops points agreed by system-architect (a276f5c); D-121 (editor on first use, orphaned FE-62 work to FE-73) |
| 2026-11-01 | infra-expert; PM D-127 | FE-75 part B at e143ac7 | D-121 (1) lazy editor and first input; CSP under real headers | v0.20: lazy load pass; first-input fail sent to fullstack-engineer; officer images blocked by `img-src`, ruled D-127 (five hosts added, amends D-111 (1) for `img-src` only). §1.2 (3) and (7) updated |
| 2026-11-01 | infra-expert (IE-39, IE-40) | HEAD d440d58 | Final D-075 budgets on every route and dialog; infra.md in step with Build v4 | v0.21: §1.2 (8) all budgets pass (home JS 146.2 kB, CSS 10.2, fonts 75.1 on every page); §1.2 (7) afad8c9 fix verified; §1 CSP row names D-127; §1 WAF: per-session (IP + `__Host-pw_sess`, 3,000/5 min) and site-wide per-IP (50,000/5 min) rate rules, Count first; Q-I18 shared egress IPs for the human to confirm |
| 2026-11-01 | infra-expert (IE-39 close); SA-45 | final HEAD de4d079 | Bundle test and per-route table re-run after D-128, D-129, FE-76/FE-81 | v0.22: §1.2 (8) final numbers (home JS 146.3 kB gzip, CSS 10.2, fonts 75.1 on every page, own origin only); lazy-editor hand-off 7 cases pass; IE-39 closed |
| 2026-11-01 | infra-expert (IE-41, IE-43) | d21d225 | Preview `img-src` after S-033; budget baseline for S-132 | v0.23: §1.2 (9) preview CSP narrowed to `APP_ORIGIN` plus `IMAGE_HOSTS`, `data:` follows SA-47 (FE-89); baseline: home JS 146.3 kB with the harness flag (3.7 kB headroom), CSS 10.2, fonts 75.1; editor and review chunks lazy and unbudgeted. §1 CSP row and D-127 passage updated |
| 2026-11-01 | infra-expert (IE-42) | SA-47 note, ADR 0005 at 3cf3dec | S-033 cross-review | v0.24: §1.2 (9) legacy citation corrected (the server never enabled the host check), preview `img-src` drops `data:`; §7.1 `images_dropped` proposed |
| 2026-11-01 | infra-expert (IE-44); SA-49 | UX-53 at 7a16483 | Citizen email size, images, fonts, dark mode, Outlook | v0.25: §1.2 (9) IE-44 pass (7.3 kB, about 95 kB body headroom to Gmail's clip); SA-49 agreed with IE-41, pre-S-033 images emptied by R |
| 2026-11-03 | infra-expert (IE-45) | eda32a7 (harness build) | Final D-075 budgets and the D-133 (8) editor cap after S-132 | v0.26: §1.2 (10) all pass: home JS 147.2 kB (2.8 left), CSS 10.1, fonts 75.1, editor chunk 142.5 of 150; Review out of `CampaignLayout`; nothing new in sign-in |
| 2026-11-03 | infra-expert (IE-45 final) | 634c01a (after FE-86) | Re-measure | v0.27: §1.2 (10) unchanged within 0.1 kB: home JS 147.2, CSS 10.1, fonts 75.1, editor 142.5; all pass |
| 2026-11-03 | infra-expert (IE-46) | 634c01a | infra.md against the phase as built | v0.28: §1 preview CSP as built (FE-89, D-136); §1.2 H4 note; §13 S-132 + S-033: nothing new for Pulumi |
| 2026-11-20 | infra-expert (IE-57) | 7f84e08 (after FE-110, FE-111, FE-116, FE-117, FE-122) | Final D-075 budgets; §13 as built | v0.32: home JS 144.7 kB, CSS 10.7, fonts 75.1, editor 142.5, all pass; §13 wave 2 checklist rewritten as built (WAF overrides and `ops-blocklist`, tx configuration sets and alarms, `SEND_STARTS_PAUSED`, the unsubscribe error alarm, deploy order with `0014`); D-155 (4a) items checked in code |
| 2026-11-19 | infra-expert (FE-120 check) | d79c1c4, f1cea86 | S-082 as built | Two atomic buckets (`rl:ses:other` + `rl:ses:tx`) accepted as equivalent to the ruled floor; §1.4 item 7 and §13 env updated. Missing vs D-155 (4a), sent to fullstack-engineer-3 and `main`: bad-key limiter still per IP, no per-officer recipient cap, no `tx_hard_bounce`/`tx_complaint`. aws-sdk-js-v3#8393 advisory: no custom logger passed to any SDK client, so not affected; upgrade in a normal dependency bump |
| 2026-11-19 | infra-expert (IE-56) | D-155 (7e889f9); SA-61 as ruled | Transactional abuse and deliverability | §1.4 item 7: one `rl:ses:other` bucket with a 30/s reserve floor (transactional ≤ 60/s; headroom ≥ 50 rule), per-officer 30 recipients/s, no auto-halt for API sends but per-config-set alarms and `tx_hard_bounce`/`tx_complaint`, leaked-key runbook with an empty `ops-blocklist` WAF IP set, bad-key limiter keyed by IP and client id |
| 2026-11-19 | system-architect → infra-expert (SA-62) | IE-53 §1.4 at 14e8c38 | Cross-review, per point | All agreed. Applied two disagreements: the run-status read stays on the writer (run state, arch §5.4); `from` as a display name alone stays 400 as legacy. Also: no paste route in the WAF check, per-IP bad-key limit, `api_key_auth` result set, reminders are S-081 (P1). SA folded IE-54 into SA-59 e5d26be, SA-60 bfce478, SA-61 f53ec15 |
| 2026-11-19 | infra-expert → system-architect (IE-54, SA-61) | `notes/system-architect-wave2-api.md` (8bf4848) | API keys and transactional note | Agree: SHA-256 without pepper, writer lookup, Postgres idempotency, redaction of bodies, per-officer limit, tags for events, Q-A1 (a). Disagree: SES tokens per message → per recipient. Q-A2 (a) shape: two transactional configuration sets with `SEND` (§6). Asked for an `api_key_auth{result}` metric. §1.4 items 5, 6, §6, §13 updated |
| 2026-11-19 | infra-expert → system-architect (IE-54, SA-60) | `notes/system-architect-wave2-schedule.md` (b9a6e0a) | Schedule and progress note | Agree: 15 s DB poll (replaces my delayed-job proposal), 5-min scheduler re-upsert, timestamptz + offset + DB clock, counts from shards. Added: per-campaign failure isolation, lag alarm 2 min plus `scheduled_overdue` and a heartbeat (lag alone can't see a dead poller), re-upsert test, `SEND_STARTS_PAUSED` for restores (§8). §1.4 item 2 updated |
| 2026-11-19 | infra-expert → system-architect (IE-54, SA-59) | `notes/system-architect-wave2-lists.md` (39abc94) | Lists note | Agree on the snapshot-as-import design, uploads, counts and logs. Asked: apply locks `FOR NO KEY UPDATE` (send's `FOR KEY SHARE` would hit the 10 s `lock_timeout`), upsert skips unchanged rows, CSV deleted at check, unapplied list imports purged after 7 days, `list_apply_ms`/`list_snapshot_ms` alarms. §1.4 item 4 updated |
| 2026-11-19 | infra-expert (IE-52, IE-53, IE-55) | c31711b; D-146..D-153; no SA-59..SA-61 drafts yet | Wave 1 as built; wave 2 infra; wave 2 budgets | v0.31: §13 wave 1 checked against the code (task env rows gain `UNSUBSCRIBE_TOKEN_KEYS` and the workers' no-tracking set; `unsubscribe{via, result}` not built, sent to `main`); new §1.4 (WAF `SizeRestrictions_BODY` and `CrossSiteScripting_BODY` vs autosave and `/v1`; schedule start from Postgres with the reconciler as backstop, DB clock, `+08:00` at the edges; counts from stats shards; lists reuse `uploads` under `lists/*`; API keys SHA-256 without a pepper; transactional limits, recipient-weighted SES rate, bodies nulled by `redaction`); §13 wave 2 checklist; §1.2 (13) budgets unchanged (home JS 147.2 kB) with a placement table. Sent for SA-62 |
| 2026-11-23 | infra-expert (IE-58, IE-60) | D-159; no SA-66..SA-68 drafts yet; build at 11ed919 | Wave 3 infra; wave 3 budgets | v0.33: new §1.5 (CloudFront `files` for uploaded images with OAC behind the scan-tag deny, error TTL 0, `nosniff` + sandbox CSP; attachments keep the presigned 302 without filenames in keys or links; `Content-Type` signed on presigned PUTs; GuardDuty on both prefixes with an EventBridge → SQS result path and a tag reconcile; retention by reference, takedown runbook; `FILES_PUBLIC_ORIGIN`; unlock WAF rule 1,000/5 min over D-023's app limits; PBKDF2 43 ms per derivation measured; system emails in the 30/s reserve; `api-key-expiry` 08:00 SGT with catch-up; hourly cached counter; docs on S3 + CloudFront, not the app origin, because of inline scripts). §1.2 (16): home JS 144.6, editor 142.5, landing and unlock first loads named; §13 wave 3 checklist; §10 CloudFront line; Q-I19. Sent for SA-69 |
| 2026-11-23 | team-lead (D-163) | Q-I19; GuardDuty asked for by the human | CloudFront accepted; scanning named concretely | §1.5 item 4 rewritten: plan on `attachments` (both prefixes), `uploads` not scanned and why, the GuardDuty role's trust and permissions, two not-clean-unless-proven gates (bucket policy and `scan_status`, 15-min timeout), EventBridge → `scan-results` + DLQ → worker-jobs with a tag reconcile, local fake scanner (`SCANNER=fake`, EICAR, ElasticMQ queue), alarms; §13 and Q-I19 updated |
| 2026-11-23 | system-architect → infra-expert (SA-69) | IE-58 §1.5, §13 at 8cae8bc | Cross-review, per item | All 12 items agreed. Applied: SA-66 took every IE-59 point (32d5934), so item 7 is rewritten as agreed (`/p?id=`, ids in bodies, 300 failures per IP, CSP, keep-alive); expiry reminders use one column `api_keys.reminded_days`; the counter is defined as campaign shards' sent-to, without transactional; §13 notes that Q-A1 (A) would double SES use for those campaigns |
| 2026-11-23 | infra-expert → system-architect (IE-59, SA-68) | `notes/system-architect-wave3-actions.md` (3bab96d) | Campaign actions, retry, notifications | Agreed throughout (BCC (B), retry by widening Resume, Postgres-marker `notify` tick, stage column). Added: the `bcc_copy` tag without `delivery_id`, `notify` heartbeat and `notify_gave_up` alarms, the restore note (item 8) |
| 2026-11-23 | team-lead (D-164, 738d259) | PM-16 rulings | §13 to match | v0.34: §1.5 and §13 marked as ruled; no GuardDuty plan on `uploads` (human); uploads kept (Q-U3); BCC (B), no §9 change; unlock page a separate entry, landing a lazy chunk; docs option (b); migration `0017` confirmed |
| 2026-11-23 | team-lead (D-165, 15e2491) | Unlock message frame sandbox | Ops and security check | No objection. §1.5 item 7: never `allow-scripts` beside `allow-same-origin` (tested); `rel="noopener noreferrer"` on Message B links; the srcdoc meta CSP lists the same image hosts; no WAF change |
| 2026-11-24 | team-lead (D-177, D-178) | Singpass-verified email infra (IE-63) | Brief asked for CloudTrail data events on KMS decrypt and an app account that may decrypt only | §1.6 drafted. Corrected, sent to the PM (accepted as D-179): KMS calls are management events (the risk is a trail excluding KMS); import needs `GenerateDataKey` and `GenerateMac`, so "decrypt only" becomes "no app role can change, disable, delete or grant; only `unlock` decrypts". Cross-review with system-architect (ADR 0006) pending |
| 2026-11-24 | infra-expert → system-architect (IE-63) | ADR 0006 at c400e11 | Cross-review | §1.6 rewritten to the ADR: the architect's service shape (replaces my api-to-unlock relay), key names, encryption context with message ids (Q-S9 accepted), import concurrency 50, PAR retry bounds. Raised R1 (bind the MAC in the AES-GCM AAD), R2 (`DisableKey` for `BreakGlass`), R3 (nonprod key account), R4 (`singpass/` top-level prefix), R5 (300 per IP, WAF 1,000 on `/p/`); outcomes in §1.6 g |
| 2026-11-24 | system-architect → infra-expert | §1.6 at be3f0be; ADR 0006 c72f710 → 11d46e4 | Cross-review closed | Architect's service shape, names and internal-id context adopted here; R1-R5 adopted in the ADR. No open disagreements (§1.6 g) |
| 2026-11-24 | team-lead (D-188) | First-open time per Singpass message | `unlock` needs a narrow write | §1.6 a, c, Q-I22: column `first_opened_at`, set once after a successful decrypt; `unlock_user` gets column-level `UPDATE (first_opened_at)`; breach exposure now includes who opened what and when (no content, no NRIC). KMS and CloudTrail unchanged. Shape proposed to system-architect for ADR 0006 |
| 2026-11-24 | system-architect (ADR 0006 31a285c) | D-188 shape | One column; `unlock_user` recommended | Agreed. §1.6 matches: secret `unlock/database-url` (not `DATABASE_URL`), `singpass_open_record_failed` notify alarm, breach note with the 30-day window. A set-once trigger is suggested to the ADR |
| 2026-11-24 | team-lead (S-149, 06cb93c) | Citizen page CSP as built | §1.5 item 7 listed the password page | Item 7 rewritten as the citizen message page: CSP as built (no `worker-src` or `connect-src`; `FILES_PUBLIC_ORIGIN` kept in `img-src`, ADR A11), `/p/assets/`, frame rules unchanged; `unlock` gets `FILES_PUBLIC_ORIGIN` (§13) |
| 2026-11-24 | infra-expert → system-architect | ADR 0006 §9a fake KMS (e581f65) | Review | Agreed, with seven additions sent (ARN-only key ids, key-policy conditions, `ThrottlingException`, `DisabledException`, 500s, response shapes, opaque blobs, context capture). Staging checks added to §13; config holds key ARNs (§1.6 a); §12 notes the fake |
| 2026-11-24 | team-lead (S-145, 45b7435) | KMS concurrency and config as built | Check against quota | 16 in flight agreed (about 15-25 s per 10,000 rows, under 10 % of quota at ten imports at once); KMS calls run outside the DB transaction. `KMS_MSG_KEY_ARN` and `KMS_MAC_KEYS` added to §13 for worker-jobs. S-146 must extend the production refusal to `unlock` |
| 2026-11-25 | fullstack-engineer (S-151, 0cbd220) | `unlock_user` grants as built | Runbook note | §1.6 c records 0020's guarded grants, the late-user script and the tests; §13 adds the human's per-environment `unlock_user` runbook |
| 2026-11-25 | fullstack-engineer (S-146, d3967ec) | `unlock` task as built | Env, ALB, CSP, metrics | §13 `unlock` task row; §1.5 item 7 `form-action` adds Singpass; §1.6 b alarms match the built metrics (no error code; record-failed is a log metric filter; AccessDenied from the app trail); self-test canary not built, sent to the PM; asked for `service=unlock` on unlock's EMF lines |
| 2026-11-25 | fullstack-engineer (S-157, b38b02f) | `unlock` self-test and `service=unlock` | Built | §1.6 b, c and §13 marked built: `KMS_CANARY_BLOB` (plain, required in production), the one-off canary command as worker-jobs, rerun only if the key is replaced; staging check 1 can run |
| 2026-11-29 | team-lead (IE-61, IE-62; PM ruling on GUIDE_URL) | 214eb870 | Wave 3 budgets, landing, §13 as built, GUIDE_URL, counter, docs-deploy trust | v0.36: §1.2 (17): home JS 148.4 kB (1.6 left; +3.8 kB in wave 3, causes and the lazy `CampaignLayout` option named), CSS 11.0, fonts 75.1, editor 144.5, landing 1.2 + 1.3 CSS, unlock 0.5; postie SVGs 4.0-5.9 kB gzip, SVGO defaults make the animated ones larger. §13: protected-email items removed (S-149), `upload_scan_wait_ms` not built, counter not built (§1.5 item 10 too), one `BytesDownloaded` alarm per distribution, `GUIDE_URL` must point at the live guide before the first prod api deploy; the fallback (reminders off) has no switch yet, sent to `main`. §4.2 gains `docs-deploy` and `keys-deploy-<tier>`. Docs half of IE-61 waits for FE-146 |
| 2026-12-19 | team-lead (IE-61 docs half) | `apps/docs` build after 06936f26 (8f7fca34, f252578e, 06936f26; 7 screenshots uncommitted) | Export size, cache headers, CSP, 404, `/api/keys/#rotate` | v0.37: all pass. 6.6 MB (two 1280 px screenshots are 1.03 and 0.64 MB, compress them). Fixes to this doc: the CloudFront Function must leave paths with an extension alone (else `/search.json` breaks), shown as code; the upload rule is two passes, immutable for `_next/static/*` and `max-age=0, must-revalidate` for everything else (it missed the `index.txt` and `__next.*.txt` RSC payloads and images), `.txt` as `text/plain`. §13: keys last 6 months, not "30 days (D-186)"; first reminder about 5 months after the first key. IE-61 done |

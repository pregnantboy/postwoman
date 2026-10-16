# Postwoman infrastructure (AWS)

Owner: infra-expert. Status: **v0.6, after Sprint 1 and the IE-12 check against migration v4.** Checked against:
- `decisions.md` D-001..D-044;
- `backlog.md` v1.0;
- `architecture.md` v3 and ADR 0001 (BullMQ Pro);
- `migration.md` v4 (D-043, D-044: no legacy campaign history is migrated), which keeps all 14 IE-5 findings.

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
| `web` (officer + citizen SPA) | Amplify Hosting (`legacy/amplify.yml`) | **Served by the `api` container** (D-027) (Express static, built into the image), behind the ALB + regional WAF. Security headers (HSTS, CSP, X-Frame-Options, nosniff) set by Express (helmet), replacing `legacy/customHttp.yml` | Citizen URLs carry personal data in the query string. Legacy v1 unsubscribe links contain the recipient's email (`/unsubscribe/v1?c=…&r=<email>&h=…`, ADR 0004), and these links live in inboxes forever. With CloudFront, TLS terminates at global edges and standard logs record the query string. With the ALB, everything stays in `ap-southeast-1`, and there is no OAC, no `us-east-1` certificate and no edge caveat. The edge buys little: officers and most citizens are in Singapore |
| `api` (Express 5, D-037: officer routes, public API `/v1`, citizen routes; transactional email sent synchronously) | Elastic Beanstalk Docker + a second "callback" EB environment (`legacy/.github/workflows/deploy-eb.yml:71-216`) | ECS on Fargate, behind a public ALB with a regional AWS WAF | No public provider callbacks exist any more, so one service is enough |
| `worker` (BullMQ Pro `send` and `jobs` workers, SQS consumer for SES events) | ECS Fargate sender/logger (`legacy/README.md:247-260`), bee-queue in the API (`legacy/backend/src/core/loaders/upload-queue.loader.ts`), SST crons (`legacy/sst/stacks/MyStack.ts`) | ECS on Fargate. **One image, two ECS services** (agreed, architecture v3) selected by command: `worker-send` (the `send` queue) and `worker-jobs` (the `jobs` queue + SQS ingest) | Separate scaling: `send` scales on backlog, while `jobs` has memory-heavy imports and exports. A 1M-row import cannot starve sending. IAM is also tighter (§4.3). ADR 0002 is unchanged: still one deployable |
| Queue + TTL store (BullMQ Pro; sessions, OTPs, rate limits) | Postgres `job_queue` (`legacy/docs/sending.md`), five Redis stores (`legacy/backend/src/core/config.ts:421-447,711-735`) | **ElastiCache for Redis OSS 7.1, node-based**, cluster mode **disabled**. Prod: 1 primary + 1 replica in two AZs, Multi-AZ with automatic failover. TLS in transit, at-rest encryption with the `data` CMK, RBAC user. Parameter group: **`maxmemory-policy noeviction`** | BullMQ requires `noeviction`, because an evicted key is a lost job or lock. Node-based lets us set it. I could not confirm ElastiCache Serverless supports `noeviction`, so Serverless is not used. Cluster mode is off, so no `{hash-tag}` queue prefix is needed (add one if cluster mode is ever enabled). **Engine (shared wording with architecture.md):** "ElastiCache for Redis OSS 7.1 until BullMQ Pro's Valkey support is confirmed (Q-017), then Valkey." I could not verify the vendor's Valkey statement (vendor docs are outside what I can fetch). Valkey is about 20% cheaper per node, and the switch is an engine change with no app change |
| PostgreSQL (source of truth for per-recipient state) | RDS PostgreSQL + read replica (`legacy/backend/src/core/loaders/sequelize.loader.ts:20-27`) | RDS for **PostgreSQL 17** (engine **17.10 or later**, which ships pg_partman 5.4.3; local and tests use `postgres:17.11`, so target 17.11) with the `pg_partman` extension, Multi-AZ instance (prod), gp3 400 GiB, IAM DB auth, users `api`/`worker`/`jobs`/`migrator`/`readonly`, no read replica for MVP, **no RDS Proxy** (agreed, §3) | §9 covers sizing and the partitioning/vacuum plan. Aurora is the alternative (Q-I6) |
| SES event path | SNS → HTTPS callback with the secret in the URL (`legacy/README.md:171-197`) | SES configuration sets → SNS topic `ses-events` → SQS `provider-events` (+ DLQ, maxReceiveCount 5). Raw message delivery on. The queue policy allows `sqs:SendMessage` only from that topic ARN. SSE-KMS (`data` key; the SNS service principal is granted `kms:GenerateDataKey`/`Decrypt`). Visibility timeout 60 s, retention 4 days | No public endpoint (D-006). Authenticity comes from the queue policy, so the app does not need to check SNS signatures |
| Email sending | SES SMTP via nodemailer (`legacy/shared/src/clients/mail-client.class/index.ts:40-48`) | SES API v2 `SendEmail` in `ap-southeast-1` with the task role, through the **`email` VPC interface endpoint** (the SES *API* endpoint, port 443; AWS documents it alongside the SMTP endpoint at `docs.aws.amazon.com/ses/latest/dg/send-email-set-up-vpc-endpoints.html`) | No SMTP passwords. §6 covers identities, configuration sets and quotas |
| S3 | Upload + common-attachments buckets (`legacy/backend/src/core/config.ts:242-246,745-756`) | `uploads` (CSV; lifecycle delete after 30 days), `attachments` (kept, D-007), `exports` (lifecycle delete after 7 days), `audit` (Object Lock, §11). All: SSE-KMS (`files`), Block Public Access, versioning, TLS-only bucket policy. **Bucket CORS** on `uploads` and `attachments` only (browsers PUT to presigned URLs): allowed origin = the app hostname (no `*`), methods `PUT`, headers `content-type`, expose `ETag` (browser multipart, S-044), max age 3000 s. App S3 clients that presign set `requestChecksumCalculation: 'WHEN_REQUIRED'`; the SDK default signs a checksum of the empty body into presigned PUT URLs and S3 rejects the upload (found with the local stand-in, D-041) | |
| Attachment malware scan (D-006) | None | GuardDuty Malware Protection for S3 on `attachments` only. EventBridge scan-result event → `worker` updates `scan_status`. Bucket policy **denies `GetObject` unless the tag `GuardDutyMalwareScanStatus=NO_THREATS_FOUND`**, except for the GuardDuty malware-protection role. That role (trusted by `malware-protection-plan.guardduty.amazonaws.com`) needs S3 read/tag permissions and `kms:Decrypt`/`GenerateDataKey` on `files` via S3 (`docs.aws.amazon.com/guardduty/latest/ug/malware-protection-s3-iam-policy-prerequisite.html`). The bucket policy also **denies tagging `GuardDutyMalwareScanStatus` by any other principal**, so nobody can forge a clean tag. Copies, including the legacy migration copy, must not carry source tags | CSVs are not scanned: they are parsed as text and never served. SES virus-scans every outbound message, which covers transactional attachments |
| "Separate download host" (architecture §8.2) | Inline from the API (`legacy/backend/src/core/routes/common-attachment.routes.ts`) | The API keeps `/v1/attachments/:id/:name`, checks `scan_status`, then returns a 302 to a **5-minute presigned S3 GET** with `response-content-disposition=attachment` and `response-content-type=application/octet-stream` | The S3 regional endpoint already is a different origin from the app, so there is no extra hostname, certificate or CloudFront, and it stays in-region |
| Secrets | One shared Secrets Manager JSON dumped to `.env` (`legacy/backend/docker-entrypoint.sh:4`) | Secrets Manager, one secret per purpose, injected by ECS (§5) | |
| Scheduled jobs | SST Lambdas + Cronitor (`legacy/sst/stacks/MyStack.ts`) | BullMQ job schedulers in the `jobs` queue (architecture §4.1). Each job emits a success metric; the alarm treats missing data as breaching | No extra runtime. Jobs no longer call the public API with an API key (`legacy/sst/packages/core/src/util/email.ts:18-20`) |
| Images | One ECR repo shared by all environments (`legacy/.github/workflows/deploy-worker.yml:137`) | ECR per environment account, immutable tags, scan on push | |
| DNS, certificates, edge | Cloudflare (`legacy/docs/downtime-procedure/index.md:20`) | Route 53 (delegated subdomain), ACM in `ap-southeast-1`. AWS WAF regional on the ALB: AWS managed common, known-bad-inputs and IP-reputation rule groups, plus rate-based rules on login/OTP, unsubscribe and protected-email unlock. Shield Standard | §11 item 9 covers the legacy hostnames |
| Uptime | Pingdom | CloudWatch Synthetics | §7 |

## 2. Accounts and environments

**Accounts.** One AWS account per environment: `postwoman-dev`, `postwoman-staging`, `postwoman-prod`.
- If they come from a government landing zone (GCC, §11), reuse its log-archive and security
  accounts. Otherwise add a `log-archive` account for CloudTrail and backup copies.
- Legacy appears to run staging and prod in one account (IE-1 assumption 8).
- §6 covers what new accounts mean for SES identities.

| | dev | staging | prod |
|---|---|---|---|
| Purpose | Integration of `main` | Release candidates, load tests, VAPT target | Live, including the pre-cutover **pilot** (D-029, S-114), which runs on the final prod hostname because pilot links live in inboxes forever |
| Deploy | Every merge to `main` | Manual promotion of a dev-tested image digest | Same digest, GitHub Environment with required reviewers |
| Data | Synthetic only | Synthetic only; **no copies of prod data** | Real |
| SES | Sandbox (verified recipients only) | **Production access with max send rate ≥ 500/s**, plus an app-level recipient allowlist (OGP test domains, `*@simulator.amazonses.com`). The sandbox's 1/s cap makes load tests impossible (§9) | Production access, raised quota (§6) |
| AZs | 2 | 2 | 2 |
| RDS | Single-AZ `db.t4g.small` | Single-AZ `db.t4g.medium` (prod class for load tests) | Multi-AZ `db.r7g.large` |
| ElastiCache | 1 × `cache.t4g.small` | 1 × `cache.t4g.small` (prod class for load tests) | 2 × `cache.m7g.large`, Multi-AZ |
| ECS | api 1, worker-send 1, worker-jobs 1 | Same as dev, scaled for load tests | §9 |
| NAT | 1 | 1 | 1 per AZ |
| Log retention | 14 days | 30 days | 400 days (Q-I8) |

**Build once, promote by digest.** Configuration differs per environment through Pulumi stack
config and SSM parameters, never through image rebuilds. There are no per-PR environments.

## 3. Network layout

One VPC per environment, with non-overlapping CIDRs:
- dev: `10.10.0.0/16`
- staging: `10.20.0.0/16`
- prod: `10.30.0.0/16`

| Subnet tier | Per AZ | Contains | Route |
|---|---|---|---|
| Public | `/24` | ALB, NAT gateways | IGW |
| Private-app | `/20` | ECS tasks (`api`, `worker-send`, `worker-jobs`, `migrate`), interface endpoints | NAT |
| Isolated-data | `/24` | RDS, ElastiCache | **No route outside the VPC** |

Security groups (only these flows):

| From | To | Port |
|---|---|---|
| Internet (via WAF) | ALB | 443 (80 redirects to 443) |
| ALB | `api` | 8080 |
| `api`, `worker-*`, `migrate` | RDS | 5432 |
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
  `max_connections` on a 16 GB instance.
- Session settings (`statement_timeout`, `idle_in_transaction_session_timeout`, `lock_timeout`) are
  set with `ALTER ROLE` in the master-user bootstrap SQL, not in migrations (D-040, §9).
  Values (IE-10, `packages/core/src/db/bootstrap.sql`):

  | Role | `statement_timeout` | `lock_timeout` | `idle_in_transaction_session_timeout` | `transaction_timeout` (PG17) |
  |---|---|---|---|---|
  | `api`, `worker` | 30 s | 10 s | 60 s | 60 s |
  | `jobs` | 5 min | 10 s | 60 s | 10 min (matches the oldest-transaction alarm, §7) |
  | `readonly` | 5 min, `default_transaction_read_only` | — | 60 s | 10 min |
  | `migrator` | — | 10 s | 60 s | — |

  `readonly` needs the idle and transaction caps most: an open reporting transaction holds back the
  vacuum horizon on `deliveries`. The maintenance wrapper overrides `lock_timeout` to 5 s (§9).
- Revisit if total pool size passes about 500. Adding the proxy later is a change of endpoint only.

**Egress.**
- S3 gateway endpoint (free) everywhere.
- Prod interface endpoints: `email`, `sqs`, `secretsmanager`, `logs`, `ecr.api`, `ecr.dkr`. Dev and
  staging use NAT.
- Internet egress through NAT goes **only to one.gov.sg OIDC** (F-02). The allowed-image-host check
  (F-21) validates the URL host against config and never fetches the image (architecture §8.2).
- Prod uses Route 53 Resolver DNS Firewall with an allowlist of those domains plus AWS. AWS Network
  Firewall is the upgrade path if mandated (about $290/month per AZ).

**Ingress.** ALB with TLS 1.2+ (`ELBSecurityPolicy-TLS13-1-2-2021-06`) and the default 60 s idle
timeout.
- Uploads go straight to S3, so neither the legacy 51 MB body limit nor the 100 s timeout is needed
  (`legacy/backend/.platform/nginx/conf.d/client_max_body_size.conf`,
  `legacy/backend/.ebextensions/00-elb-timeout.config`).
- The transactional email size limit (1 MiB body + 10 MB attachments,
  `legacy/backend/src/core/config.ts:511-517,737-743`) is enforced in the app.

**Migration-only connectivity** (`migration.md` §5; from T-60d, no later than T-40d, to T+14d, then
removed). Since D-043 it carries only officers and config, `legacy_campaigns(id, owner_user_id, name)`,
protected-message payloads, blacklist/unsubscribes and their deltas, and the pilot sync; no campaign
or delivery history:
- VPC peering between the legacy prod VPC (`vpc-0e71dfc6b3c022b7a`, `legacy/sst/stacks/MyStack.ts:99`)
  and the Postwoman prod VPC.
- Routes only between the legacy RDS subnets and the Postwoman private-app subnets.
- The legacy RDS security group allows 5432 only from the Postwoman `migrate` security group (a
  cross-account SG reference works over same-region peering).
- *Check first* that the legacy VPC CIDR doesn't overlap `10.30.0.0/16`. Pick the prod CIDR after
  reading the legacy one.
- The `migrate` task uses a password-auth read-only legacy DB user. Its credentials are a Postwoman
  Secrets Manager secret, deleted at T+14d.

**Operator access.** SSM Session Manager port forwarding (a small SSM-managed instance, or ECS Exec
into a `db-shell` task) replaces the jumphost + EC2 Instance Connect + SSH (`legacy/connect-rds.sh`).
There is no SSH and no public IP. Sessions are logged to CloudWatch Logs and S3, and the DB login uses
IAM auth.

## 4. IAM and least privilege

### 4.1 Humans

- **IAM Identity Center (SSO) only; no IAM users or access keys.** An SCP denies `iam:CreateUser`
  and `iam:CreateAccessKey`.

| Permission set | dev | staging | prod |
|---|---|---|---|
| `ReadOnly` | yes | yes | yes (no S3 object or DB data access) |
| `Developer` | broad | deploy + logs | — |
| `Operator` | — | yes | time-bound with approval: scale services, run `migrate`, open a DB session |
| `BreakGlass` | — | — | admin, alarmed, two-person rule |

- Prod data access is logged by CloudTrail and by the SSM session log.

### 4.2 CI/CD (replaces static keys in `legacy/.github/workflows/deploy-*.yml`)

- A GitHub Actions OIDC provider (`token.actions.githubusercontent.com`, audience `sts.amazonaws.com`)
  in each account.
- Roles per account:

| Role | Trust (`sub` claim) | Can do |
|---|---|---|
| `gha-preview` | `repo:pregnantboy/postwoman:pull_request` | Read-only + read of the Pulumi state bucket and its KMS key; runs `pulumi preview` |
| `gha-build` (dev only) | `repo:pregnantboy/postwoman:ref:refs/heads/main` | ECR push |
| `gha-deploy-<env>` | `repo:pregnantboy/postwoman:environment:<env>` | `pulumi up` + ECS deploys. Every IAM role it creates **must carry the `postwoman-boundary` permissions boundary**, enforced by an `iam:PermissionsBoundary` condition on `iam:CreateRole`/`iam:PutRolePolicy`/`iam:AttachRolePolicy` |

- The `prod` environment requires reviewers and only accepts `main`.
- **Migrations** run as a one-off ECS task (`migrate` command, same image), not from a runner holding
  `DB_URI` (`legacy/.github/workflows/db-migration.yml:42`).
- Whether CI or the human runs `pulumi up` for prod is the human's choice; these roles work either way.

### 4.3 Workloads

Each ECS service has its own task role; the execution role is separate.

| Role | Allowed | Not allowed |
|---|---|---|
| `api` | `s3:PutObject` on `uploads/*` and `attachments/incoming/*` (presign); `s3:GetObject` on `attachments/*` and `exports/*` (presign); `ses:SendEmail` on the identity ARNs and configuration-set ARNs (transactional + test sends); `ses:GetEmailIdentity`, `ses:CreateEmailIdentity`, `ses:PutEmailIdentityMailFromAttributes` on `identity/*` (custom From verification, F-80; admin-only route); `rds-db:connect` as `api` | `s3:DeleteObject`, `ses:DeleteEmailIdentity`, `iam:*`, SQS |
| `worker-send` | `ses:SendEmail` on the identity ARNs + configuration-set ARNs, **including the legacy account's authorized identity ARNs** during the sending-authorization period (`migration.md` §4; the same applies to `api` and `worker-jobs`). Events still go to Postwoman's own configuration set, and bounces/complaints count against Postwoman's account (`docs.aws.amazon.com/ses/latest/dg/sending-authorization-delegate-sender-tasks-notifications.html`); `rds-db:connect` as `worker` | S3, SQS, SES identity management |
| `worker-jobs` | `s3:GetObject` and `s3:DeleteObject` on `uploads/*`; `s3:PutObject` on `exports/*` and `audit/*` (no delete on audit); `sqs:ReceiveMessage`/`DeleteMessage`/`ChangeMessageVisibility` on `provider-events`; `ses:SendEmail` from the system sender (digests, notifications); `rds-db:connect` as `jobs` | SES identity management |
| `migrate` | `rds-db:connect` as `migrator`; `s3:PutObject` on `attachments/logos/*` only, with `kms:GenerateDataKey` on `files` (legacy agency logos, `migration.md` §2) | Everything else |
| `migration-copy` (S3 Batch Operations, prod only, T-14d to T+14d, then deleted) | Trusted by `batchoperations.s3.amazonaws.com`. `s3:GetObject`/`GetObjectVersion` on the legacy attachments bucket (granted by its bucket policy, `migration.md` §2) and `kms:Decrypt` on its key if it is a CMK; `s3:PutObject` and `s3:PutObjectTagging` on `attachments/*` (copies replace tags with an empty set) with `kms:GenerateDataKey` on `files`; read the manifest and write the completion report in a migration prefix of `audit` | Any other bucket, including legacy upload (CSV) buckets: they are not copied (D-043), only deleted at decommission |
| Execution role (per service) | ECR pull; `logs:CreateLogStream`/`PutLogEvents`; `secretsmanager:GetSecretValue` on that service's secret ARNs only | — |

**SES conditions.**
- The worker's `ses:SendEmail` may use a `ses:FromAddress` condition only if the From values are
  enumerable. With agency custom From domains they are not, so scope by identity ARN instead.
- Add `aws:SourceVpce` = the `email` endpoint, so stolen task credentials can't send from outside the
  VPC.

**ElastiCache.**
- RBAC user `app`, with its password in Secrets Manager. The default user is disabled.
- The access string starts permissive (`on ~* +@all`). Tighten it only after staging confirms the
  exact command set BullMQ Pro uses: it needs `EVAL`/`EVALSHA`, `INFO` and `CLIENT SETNAME`, which
  the `@dangerous` category partly covers.
- Reachable only from the app security groups.

**Database users.**
- `api` (api), `worker` (worker-send) and `jobs` (worker-jobs) get DML only on their modules'
  tables (architecture §4.1).
- `audit_log` is INSERT/SELECT only (architecture §8.3).
- `migrator` owns the schema; `readonly` is for reporting.
- Roles and their `ALTER ROLE` timeouts are created by the per-environment bootstrap SQL run by the
  master user, not by migrations (§9). `jobs` may `EXECUTE` `ops.run_partition_maintenance()`, its only
  DDL path.
- The RDS-managed master password lives in Secrets Manager for break-glass only.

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
4. Has no DB passwords in apps: IAM auth tokens per new connection.
5. Needs no SMTP credentials: SES API with the task role.

| Secret | Used by | Notes |
|---|---|---|
| Unsubscribe HMAC key + algorithm, **`v1` imported from legacy** (`UNSUBSCRIBE_HMAC_KEY_V1`, `UNSUBSCRIBE_HMAC_ALGO_V1`, `legacy/backend/src/core/config.ts:571-592`) | api | **Irreplaceable.** Losing it breaks every unsubscribe link already sent (D-007, ADR 0004). Protect with a 30-day recovery window, a deny-delete resource policy and an offline escrow copy (OGP key custody) |
| Unsubscribe token key **`v2`** (AES-GCM, architecture/ADR 0004) | api, worker-send | Same protection. Versioned for rotation |
| API-key salt, **`v1` imported from legacy** (`API_KEY_SALT_V1`, `legacy/backend/src/core/config.ts:547-559`) | api | Same protection. Needed until the last v1 key expires (6 months, ADR 0004) |
| Session signing key | api | Rotatable; keep the previous key for verification for 24 h |
| one.gov.sg OIDC private key (`legacy/backend/src/core/config.ts:381-403`) | api | |
| ElastiCache RBAC password | api, worker-* | Rotate via an RBAC user swap |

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

**KMS customer-managed keys per environment.** Each has annual rotation and key policies naming
specific roles, never `*` in the account:
- `data`: RDS, snapshots, Backup vault, ElastiCache, SQS.
- `files`: S3. Also granted to the GuardDuty malware-protection role via S3 (§1); without it, scans
  fail and the tag gate blocks every attachment.
- `logs`: CloudWatch Logs, CloudTrail.

## 6. SES setup

**Account settings (prod, `ap-southeast-1`):**
- Production access.
- Quota request: **max send rate ≥ 500/s, ≥ 5 M per 24 h** (§9; the real legacy quota is open, Q-012).
- **Account-level suppression list enabled for BOUNCE and COMPLAINT.** This backs up the app's
  `email_blacklist` (architecture §5). A send to a suppressed address returns a bounce event, which
  ingest maps to `skipped_blacklisted`.

**Configuration sets: static, defined in IaC, not created at runtime.**
- Legacy has two: `postman-email-open` (open tracking) and `postman-email-no-tracking`
  (`legacy/backend/src/core/config.ts:490-498`). Tracking can only be toggled per configuration set
  (`legacy/shared/src/clients/mail-client.class/index.ts:20-27`).
- Postwoman keeps the same two: `pw-<env>-tracking` and `pw-<env>-no-tracking`.
- Each has:
  - an SNS event destination to `ses-events`;
  - TLS policy `REQUIRE`;
  - reputation metrics enabled;
  - a custom tracking domain for opens, if the human wants branded open links (optional).
- Event types: `DELIVERY`, `BOUNCE`, `COMPLAINT`, `REJECT`, `DELIVERY_DELAY`, plus `OPEN` on the
  tracking set (architecture v3 §6.4).
  - `SEND` is omitted: the API already returns the message ID, and `unconfirmed` rows reconcile from
    any later event.
  - `RENDERING_FAILURE` is omitted because no SES templates are used.
  - `CLICK` is omitted because legacy doesn't track clicks.
  - Legacy subscribes to Sends (`legacy/README.md:180`).
- useSend makes the same per-tracking-mode split, with four sets
  (`reference/usesend/apps/web/src/server/service/ses-settings-service.ts`).

**Identities:**
- **System sender domain** (legacy `mail.postman.gov.sg`, `legacy/backend/src/core/config.ts:842-843`;
  Postwoman's is to be decided, Q-009):
  - Easy DKIM (2048-bit);
  - **custom MAIL FROM** subdomain (`bounce.<domain>`, MX + SPF), so SPF aligns for DMARC;
  - DMARC record published by the zone owner.
- **Agency custom From domains** (F-80): verified through the admin flow (`api` role above), with the
  same Easy DKIM + custom MAIL FROM pattern. useSend does the same (custom MAIL FROM `mail.<domain>`,
  `reference/usesend/apps/web/src/server/aws/ses.ts:99-102`). It uses BYODKIM with 1024-bit keys,
  which we do not copy: Easy DKIM rotates automatically and is 2048-bit.

**Migration constraint (feeds SA-5): DKIM tokens are per identity, per account and per region.**
Postwoman runs in **new AWS accounts** (§2), so every agency custom From domain needs new DKIM
CNAMEs before cutover, even if legacy used `ap-southeast-1`. Legacy's two SES regions
(`legacy/backend/src/email/services/custom-domain.service.ts:15-18,157-158`, Q-011) are moot for
this. Options:
- **(a) Agencies publish new DKIM CNAMEs** before cutover. Needs agency DNS-team lead time and
  tracking per domain.
- **(b) SES sending authorization**: the legacy account keeps the verified identities and authorizes
  the Postwoman prod account to send as them, with an identity policy naming the Postwoman account.
  No DNS changes at cutover. It only works if the identities are in `ap-southeast-1` and the legacy
  account stays alive.
- **(c) Both**: (b) at cutover, then (a) over the following months, then retire the legacy account.

Recommendation: (c). Verify that sending authorization behaves with configuration sets and event
destinations in the sending account before relying on it.

**Optional, recommended for evaluation: SES tenants per agency.**
- SES tenant management isolates reputation per tenant. SES can automatically pause only the
  offending tenant instead of putting the whole account under review, and AWS Trust & Safety can
  enforce at tenant level (`docs.aws.amazon.com/ses/latest/dg/tenants.html`).
- For a shared government sender, that stops one agency's bad list from stopping every agency's mail.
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
| Metrics | Container Insights; RDS Database Insights (standard); ElastiCache metrics; SES account + reputation metrics; app metrics via Embedded Metric Format | Emails/s, send errors, BullMQ waiting/active/delayed/failed per queue, SQS oldest-message age, import rows/s, event-ingest lag, reconciler re-enqueues |
| Traces | OpenTelemetry → ADOT sidecar → X-Ray, 5% sampling (100% on errors) | Optional for MVP |
| Errors | Logs Insights + metric filter on `level=error` with alarms | Replaces Sentry |
| Frontend | CloudWatch RUM (optional, `ap-southeast-1`) | Replaces Datadog RUM (`legacy/frontend/src/index.tsx:36-39`) |
| Uptime | Synthetics canaries every 5 min: login page, `/health`, an unsubscribe page, protected-email page | Replaces Pingdom |
| Scheduled jobs | Success metric per job scheduler; alarm treats missing data as breaching | Replaces Cronitor |
| Alerting | CloudWatch alarms → SNS → email + Slack (Amazon Q Developer in chat applications) | |
| Audit | CloudTrail (management + S3 data events on `uploads`, `attachments`, `exports`) + `audit_log` export (§11 item 8) | |

**Prod alarms (initial):**

| Area | Alarm |
|---|---|
| API | ALB 5xx > 1% for 5 min; p95 > 2 s |
| Queues | SQS oldest > 5 min; DLQ > 0; BullMQ failed > 0 per 5 min; `send` waiting > 0 while the limiter is idle, or not decreasing for 10 min while a run is `running` (stuck or paused group); reconciler re-enqueues > 0 (signals lost jobs); **reconciler or sweeper heartbeat missing** |
| Delivery health | `unconfirmed` deliveries > 0.1% of a run |
| SES | Bounce rate > 4%, complaint rate > 0.08% (below AWS's 5% / 0.1% review levels); throttling sustained; 24 h quota usage > 80% |
| RDS | CPU > 70%; free storage < 20%; connections > 80%; oldest transaction > 10 min; `deliveries` dead tuples > 20%; **furthest-ahead partition fewer than 2 intervals away** for `deliveries` or `delivery_events`, and **any row in a default partition** (`partman.check_default()`), both published by the maintenance job (catch a silent pg_partman maintenance failure) |
| ElastiCache | Memory > 60% (with `noeviction`, full means writes fail and sending stops); replication lag; failover event; CPU > 70% (Redis is single-threaded) |
| ECS | Task restarts > 3 per 10 min |
| Synthetics | Failing 2 runs in a row |
| Security | `BreakGlass` sign-in; GuardDuty high findings |

## 8. Backup and disaster recovery

| Asset | Protection | Retention |
|---|---|---|
| RDS | Multi-AZ (prod) + PITR | 14 days |
| RDS | AWS Backup daily snapshot, copied to a **same-region** vault in the log-archive/backup account with Vault Lock (compliance mode) | 14 days |
| ElastiCache | Multi-AZ replica; daily snapshot | 1 day. Not source of truth: the reconciler rebuilds jobs from Postgres (architecture §6.5); sessions are lost on flush |
| S3 `attachments` | Versioning; noncurrent versions expire after 30 days | While links must resolve (D-007) |
| S3 `uploads` / `exports` | Lifecycle delete | 30 / 7 days |
| S3 `audit` | Object Lock compliance | Q-I8 (placeholder 2 years) |
| Legacy archive (`migration.md` §9, D-032) | One **redacted** snapshot of the final legacy DB, copied into the backup account vault (same region, re-encrypted with our key, Vault Lock). It is the only record of legacy campaigns after D-043; it holds no recipient-level rows | Human (Q-I8 / Q-016) |
| Secrets / KMS | 30-day recovery windows, deny-delete, escrow for imported legacy keys | — |
| Infrastructure | Recreated from Pulumi stacks; no hand-made resources (legacy is click-ops apart from the crons, IE-1 §7) | — |

**Backups extend retention.** Redaction is at 30 days (F-52, D-022), but backups keep data up to 14
more days. Either state this in the retention schedule or shorten backup retention (Q-I5).

**Targets (proposed; need human sign-off):**

| Scenario | RPO | RTO | How |
|---|---|---|---|
| AZ loss | 0 for Postgres; seconds of Redis writes | < 5 min (RDS Multi-AZ failover typically 60-120 s) | Multi-AZ RDS + ElastiCache; ECS/ALB in 2 AZs; NAT per AZ |
| Bad deploy | 0 | < 15 min | ECS deployment circuit breaker with rollback |
| Data corruption / operator error | ≤ 5 min | ≤ 4 h | PITR to a new instance, repoint |
| Account compromise | ≤ 24 h | ≤ 1 day | Restore from the locked cross-account vault |
| **Region loss** | — | Until AWS recovers | **No cross-region DR**, because data must stay in `ap-southeast-1` (Q-I5) |

**Lease vs failover.** RDS Multi-AZ instance failover typically takes 60-120 s. The `sending`
lease is **180 s** (architecture v3 §6.2, agreed), so a failover does not push in-flight rows to
`unconfirmed`.

**Redis loss.** BullMQ jobs reference Postgres rows only. Rows are claimed before the SES call and
never resent once they have a provider ID. A reconciler re-enqueues missing chunks from Postgres
(architecture v3 §6.2, §6.5; ADR 0001). A Redis failover or flush therefore costs about a minute of
sending, plus officer sessions.

**Restore drill.** Each quarter, restore a prod snapshot into an isolated VPC with no SES access,
check row counts, then destroy it. This replaces the manual steps in
`legacy/docs/downtime-procedure/index.md:28-33`.

**Schema changes.** Expand/contract migrations; RDS Blue/Green for major upgrades (legacy prepared
for it: `legacy/backend/src/core/utils/find-or-create.ts:21`).

## 9. Scaling for large campaigns

**Assumptions** (architecture §6.3; replace when Q-012 is answered):

| Dimension | Value |
|---|---|
| SES max send rate (prod) | 500/s; daily 5 M |
| Largest campaign | 500k planning, 1M design headroom |
| Monthly volume | 10 M campaign + 1 M transactional |
| Split (D-028; same formula as architecture v3 §6.2) | `usable = 0.9 × quota` = 450/s. Campaigns `0.8 × usable` = **360/s** via the BullMQ Pro global limiter on `send`. `other_reserve` = the remaining **90/s** via the Redis bucket `rl:ses:other` (transactional peak 50/s, plus test sends, OTP, digests, completion emails; used by `api` and `worker-jobs`). The split is static, because BullMQ's limiter can't borrow unused reserve |

**Throughput is set by the SES account rate.**
- At 360/s, a 500k campaign takes about 23 min and 1M takes about 46 min. Legacy runs at 225/s per
  campaign (`legacy/backend/src/core/config.ts:505-509`).
- The `send` queue's global limiter is `floor(360 / C)` jobs/s. With C = 50, that is 7 chunk jobs/s.
- useSend splits its SES quota the same way, as a transactional percentage
  (`reference/usesend/apps/web/src/server/service/email-queue-service.ts:51-64`).

**`worker-send`.**
- Tasks are 1 vCPU / 2 GB, BullMQ worker concurrency 4 chunk jobs per task. Each job sends its 50
  messages with bounded concurrency (about 25 in flight).
- Use an SES client with a keep-alive HTTPS agent and `maxSockets` of about 100. The SDK default of
  50 caps concurrency.
- That is about 250 emails/s per task. Legacy measured about 200/s per process
  (`legacy/docs/sending.md:126`).
- 2 tasks cover 360/s. Autoscaling: min 1, max 6, target tracking on `send` waiting jobs per task,
  published as an EMF metric.

**`worker-jobs`.**
- Min 1, max 3, scaling on SQS oldest-message age and the `jobs` backlog.
- A 1M-row import is a streamed parse plus `COPY`, a few minutes in one task.
- Event ingest of about 1-1.5 M events per 500k campaign (architecture §6.3) arrives over hours and
  is batched per SQS receive (10 messages).

**ElastiCache sizing.**
- A 1M campaign is 20,000 chunk jobs (ADR 0001). A BullMQ job hash with IDs-only payload is about
  1-2 KB, so about 40 MB per 1M campaign.
- Sessions, OTPs and rate-limit keys are a few MB.
- **Set `removeOnComplete` (e.g. `{ age: 3600, count: 1000 }`) and `removeOnFail` (e.g. 7 days) on
  every queue.** BullMQ keeps completed jobs by default, and with `noeviction` memory only grows.
- Keep the events stream trimmed (BullMQ `streams.events.maxLen`, default ≈ 10k).
- Memory is not the constraint. CPU is: Redis is single-threaded, and BullMQ's Lua scripts run on it.
  `cache.m7g.large` (2 vCPU, ~6.4 GB, no burst credits) gives steady CPU.
- Load-test check: CPU < 50% at 7 jobs/s plus API traffic. If it is comfortably below, consider
  `cache.t4g.medium` (burstable; saves about $200/month).

**Postgres** (architecture §6.3): per message, about 1 insert + 2 batched updates + 1-2 event
updates (no `SEND` events), so about 2,000-3,500 row writes/s at 360 emails/s, plus index writes.
- **`db.r7g.large` Multi-AZ, 400 GiB gp3.** The database starts nearly empty (D-043: only officers, config, `legacy_campaigns` and protected payloads move), so 400 GiB is for the IOPS baseline, not data. At ≥ 400 GiB, RDS gp3 gives a 12,000 IOPS / 500 MiB/s
  baseline at no extra IOPS charge.
- **Load-test gate:** CPU > 60% or rising commit latency at target rate means moving to
  `db.r7g.xlarge` (one 60-120 s failover).
- **Partitioning** (architecture v3 §5, agreed):
  - `deliveries` monthly by `queued_at`, using `pg_partman` (available on RDS), which creates
    partitions ahead.
  - `delivery_events` weekly by `occurred_at`, with partitions dropped after 30 days.
  - Redaction **deletes** rows, so emptied `deliveries` partitions are dropped.
  - **Bootstrap vs migrations** (architecture §5.2): one bootstrap SQL file (owned by fullstack-engineer
    under `packages/core/src/db/`) runs once per environment as the RDS master user: in AWS by the human
    (Pulumi or by hand), locally from `/docker-entrypoint-initdb.d`, and in the Testcontainers setup. It
    creates the roles (`api`, `worker`, `jobs`, `migrator`, `readonly`), their `ALTER ROLE` timeouts, the
    `partman` schema and `CREATE EXTENSION pg_partman`, which need `CREATEROLE`/`rds_superuser`
    (`docs.aws.amazon.com/AmazonRDS/latest/UserGuide/PostgreSQL_Partitions.html`). `migrator` is **not**
    given `rds_superuser`. Drizzle migrations run as `migrator` and only create tables and call
    `partman.create_parent`. RDS PG17 ships pg_partman 5.x (5.2.4 on 17.6-17.9, 5.4.3 on 17.10+), so
    v5 syntax.
  - **Maintenance:** an hourly BullMQ job scheduler in `worker-jobs` calls
    `ops.run_partition_maintenance()`, a `SECURITY DEFINER` function owned by `migrator` (so new
    children are migrator-owned and retention drops work) with a fixed `search_path` and
    `SET lock_timeout = '5s'`, whose body only calls `partman.run_maintenance()` (not
    `run_maintenance_proc()`: a definer routine can't commit). `jobs` gets `EXECUTE` on it and no other
    DDL. The lock timeout stops partition DDL from queuing behind a long transaction and stalling every
    insert on `deliveries`; a timed-out run retries next hour. Not pg_cron: one scheduler, no
    parameter-group restart. Premake: `deliveries` ≥ 3 months, `delivery_events` ≥ 4 weeks.
  - **Default partitions are kept**, so an insert never fails mid-send. Rows in a default partition
    block creating the partition for that range, so maintenance for it fails until the rows are moved
    (`partman.partition_data_proc`, run by an operator as `migrator`). Two alarms in §7 catch this
    long before it happens.
- **Vacuum:**
  - `deliveries` has 3 indexes (architecture §5.1 is canonical): PK `(id, queued_at)`,
    `(active_run_id, chunk_no)`, and `UNIQUE (first_run_id, import_row_no, queued_at)`.
  - `status` is not indexed and `fillfactor=85` is set, so status updates can be HOT.
  - Per-table `autovacuum_vacuum_scale_factor=0.01` and `autovacuum_vacuum_cost_limit=2000`.
    A partitioned parent has no storage, so these and `fillfactor` go on the pg_partman template
    table **before** `create_parent` makes the first children (or are also set on the children it
    already made); template changes only reach children created afterwards.
  - Parameter group: `autovacuum_max_workers=5`, `maintenance_work_mem=1GB`,
    `autovacuum_naptime=15s`.
  - `REINDEX CONCURRENTLY` only when the bloat alarm fires (§7), not on a schedule.
- **No giant transactions** (agreed): CSV import uses chunked `COPY` into `import_rows` with an atomic
  status flip, and exports read in keyset pages in short transactions. The alarm on oldest
  transaction age (§7) catches regressions.
- **Stats** (agreed): 16 counter shards per campaign (`campaign_stats_shards`), summed on read, so no
  hot row.

**API.** Min 2, max 6 tasks (1 vCPU / 2 GB), scaling on ALB requests per target and CPU at 60%.

**Max DB connections at full scale.** api 6 × 10, plus worker-send 6 × 10, plus worker-jobs 3 × 10,
plus migrate 5, gives about 155.

**Load test before launch** (staging temporarily at prod RDS + ElastiCache classes):
- Acceptance (backlog S-052b): a **500k-recipient** campaign at the D-028 campaign rate. That is
  360/s on a 500/s quota, about 23 min, against S-052b's "≤ 25 min" with zero duplicates. An
  optional 1M run checks headroom.
- Send it to the SES mailbox simulator, mostly `success@`, with a few % `bounce@` and
  `complaint@` to exercise auto-halt.
- Simulator sends **are limited by the account's max send rate**, so the test exercises the global
  limiter and throttle alarms. They don't count toward the daily quota or reputation. They are
  **billed** normally, about $50 per 500k
  (`docs.aws.amazon.com/ses/latest/dg/send-an-email-from-console.html`).
- Requires staging SES production access at ≥ 500/s (§2).
- Also run an ElastiCache `TestFailover` and an RDS reboot-with-failover mid-send. Confirm that no
  delivery was sent twice, none was lost, and the reconciler re-enqueued any lost chunks.

## 10. Monthly cost estimate

**Rough order of magnitude.**
- Prices are **`ap-southeast-1` on-demand list prices from my own knowledge, not from the AWS
  calculator**; the pricing pages I can fetch don't show Singapore figures.
- SES's $0.10 per 1,000 emails is from `aws.amazon.com/ses/pricing`.
- Verify in the AWS Pricing Calculator before budgeting.
- No Savings Plans or reserved nodes. One-year RDS/ElastiCache reservations plus a Compute Savings
  Plan would cut prod fixed cost by about 30-40%.

| Item | dev | staging | prod | Prod assumptions |
|---|---:|---:|---:|---|
| ECS Fargate | 40 | 60 | 200 | api 2 × (1 vCPU, 2 GB); worker-send 1-2 + burst; worker-jobs 1 |
| ALB + public IPv4 | 30 | 30 | 45 | ~10 LCU; 4 IPv4 |
| RDS PostgreSQL | 30 | 75 | 580 | Multi-AZ `db.r7g.large`, 400 GiB gp3, backups |
| ElastiCache (Redis OSS) | 20 | 20 | 290 | 2 × `cache.m7g.large`; dev/staging 1 × `t4g.small`. Valkey would be ~20% less |
| NAT gateways | 45 | 45 | 100 | 1 / 1 / 2; low egress |
| VPC interface endpoints | 0 | 0 | 115 | 6 × 2 AZs |
| S3 | 5 | 5 | 25 | 500 GB attachments |
| AWS WAF (regional) | 15 | 15 | 25 | 1 web ACL, ~8 rules, ~5 M requests |
| SES | 1 | 5 | 1,100 | 11 M emails × $0.10 per 1,000; no dedicated IPs; tenants not included |
| SNS + SQS | 1 | 2 | 25 | ~25 M events/month (no `SEND`) |
| KMS + Secrets Manager | 8 | 8 | 10 | 3 CMKs, ~8 secrets |
| CloudWatch | 25 | 40 | 160 | 50 GB logs/month, 4 canaries, alarms, EMF metrics |
| GuardDuty (incl. S3 malware), CloudTrail data events, Security Hub/Config | 20 | 30 | 100 | Lower if the landing zone already pays |
| AWS Backup, ECR, Route 53, DNS Firewall, misc | 10 | 10 | 40 | |
| **AWS total (USD / month)** | **~250** | **~345** | **~2,815** | Prod ≈ $1,715 fixed + ≈ $1,100 SES (linear with volume) |
| **BullMQ Pro licence** (not AWS) | — | — | **TBD** | Vendor quote needed; a team licence may cover all environments. Procurement is open (Q-013). Not in the AWS total |

**One-off:** the 500k-recipient load test costs about $50 of SES ($100 with the optional 1M run), plus a day of staging at prod size

**One-off (migration, D-043 scope):** small. S3 Batch Operations for attachments only (per job plus
per million objects), the GuardDuty scan of the copied attachment GB, and two rehearsal restores of a
legacy snapshot for a few days each. Ongoing: the redacted legacy archive snapshot at backup storage
rates; its size is known after redaction.
(about $40).

**Cost levers, biggest first:**
1. SES volume ($100 per million emails).
2. RDS class.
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

1. **All data at rest stays in `ap-southeast-1`.** This covers RDS, ElastiCache, S3, SQS/SNS,
   CloudWatch Logs, Backups, KMS and Secrets Manager. There is no cross-region replication or backup
   copy. *Confirm* that in-region-only DR is acceptable (Q-I5).
2. **Global services that may see data.**
   - **CloudFront: none (agreed with system-architect, §1).** If the human ever wants it back:
     - TLS for citizen URLs (v1 unsubscribe with the email in the query string) terminates at global
       edges;
     - standard logs must exclude the query string;
     - the cache policy must forward no query strings;
     - a CloudFront WAF web ACL lives in `us-east-1`, and its logs must be in the web ACL's region
       (`docs.aws.amazon.com/waf/latest/developerguide/logging-cw-logs.html`).
     The human would have to accept that.
   - Route 53: hostnames only. IAM/STS: identities only.
3. **SES region and identities** (§6). Postwoman sends only from `ap-southeast-1`. Legacy may have
   used two regions (Q-011). The DKIM migration options are in §6.
4. **Tokyo upload buckets** (Q-001, `legacy/customHttp.yml:21-22`). Still open.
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

   *Confirm* with OGP security.
8. **Audit.**
   - CloudTrail goes to the log-archive bucket with Object Lock.
   - App `audit_log` (architecture §8.3) is exported nightly by `worker-jobs` as NDJSON per day to the
     `audit` bucket (Object Lock **compliance** mode, SSE-KMS, writer has PutObject only). The DB copy
     stays online for 1 year.
   - Retention placeholder: 2 years (Q-I8).
9. **Hostnames** (D-007; the human decides, Q-009; details in `migration.md`). Proposal:
   - All legacy hostnames point at the Postwoman ALB, with extra ACM certificates on the HTTPS
     listener:
     - `legacy.postman.gov.sg`: the SPA serves `/unsubscribe/v1` and `/p/1/:id`.
     - `api.postman.gov.sg`: host-header rules allow only the compatibility paths
       (`/v1/attachments/*`, `/v1/transactional/*`, `/v1/campaign*`, API-key routes); everything else
       returns 404, and SMS/Telegram/GovSG paths return 410 per architecture §4.2.
     - `postman.gov.sg`: an ALB redirect rule sends a 301 to `legacy.postman.gov.sg`, keeping path
       and query.
   - ACM DNS validation needs records in the `postman.gov.sg` zone (Cloudflare/GovTech today). Allow
     lead time and lower TTLs before cutover.
   - The MOM deployment (`api-mom.postman.gov.sg`, `legacy/amplify.yml:16-18`) is Q-014.

## 12. Local development

The service list is owned by fullstack-engineer (D-026); the built `docker-compose.yml` is the
source of truth. This section records what infra needs from it, as built and reviewed in Sprint 1
(IE-8, `docs/rewrite/notes/infra-expert-sprint1-checklist.md`).

| Service | Image | Prod counterpart and parity notes |
|---|---|---|
| `postgres` | `docker/postgres/Dockerfile`: `postgres:17.11-trixie` + `postgresql-17-partman` (5.x) | RDS PostgreSQL 17.11 (§1). `packages/core/src/db/bootstrap.sql` runs from `/docker-entrypoint-initdb.d` as superuser, as the master user runs it in AWS (D-040); `docker/postgres/local-passwords.sql` (password = role name) replaces RDS IAM auth. Healthcheck uses TCP (`pg_isready -h 127.0.0.1`), because the init server answers on the socket while the bootstrap is still running |
| `redis` | `redis:7.2`, `--maxmemory-policy noeviction` | ElastiCache Redis OSS 7.1 (Valkey after Q-017). Plain TCP locally; TLS + RBAC come from config (S-007) |
| `sqs` | `softwaremill/elasticmq-native:1.6.14`, `docker/elasticmq.conf` | SQS `provider-events` + `provider-events-dlq`, visibility 60 s, maxReceiveCount 5 (§1). Nothing writes to it until S-060 |
| `s3` + `s3-init` | `chrislusf/seaweedfs:4.48` (D-041; MinIO images are no longer published) | S3 buckets `uploads`, `attachments`, `exports`, `audit`, created by `s3-init`. Path-style and a static key locally; CORS is server-wide locally, per bucket in prod (§1). `pnpm smoke:s3` proves presigned PUT/GET (content-disposition override), multipart and CORS |
| `ses` | app image, `packages/testkit` fake SES v2 | SES v2 `SendEmail` (`Content.Simple`), stores messages, web UI on :8005. `pnpm smoke:email` sends through the AWS SDK. Event emission (prod event set only, SNS raw format, no `Send`) and force-bounce hooks come with S-060 |
| `migrate` | app image, as `migrator` | One-off ECS task, same image (§4.2). Locally it also runs the dev seed, which refuses to run in prod |
| `api` | app image, as `api` | ECS service `api` |
| `worker` | app image, `--role=all`, as `worker` | Prod runs `worker-send` (`--role=send`) and `worker-jobs` (`--role=jobs`); locally `docker compose --profile split-workers up --scale worker=0` runs that split (`worker-jobs` as `jobs`) |
| `web` | Dockerfile `build` stage, Vite dev server :5173 | In prod the SPA is served by `api` (D-027) |

All ports are bound to `127.0.0.1`. Every service connects to Postgres as its own role.

**Image** (`Dockerfile`, one image for api, worker, migrate and the local fake SES): Node 24 slim
runtime, production dependencies only, runs as `node` (uid 1000) with root-owned app files. The BullMQ
Pro token enters only as a BuildKit secret (`npm_token` from `NPM_TASKFORCESH_TOKEN`) in the install
step, through a user-level `.npmrc` placeholder line (§5); it is in no layer and no file of the image.
Compose sets `init: true`; ECS needs `initProcessEnabled` (§13).

**Configuration.** One config schema in `packages/core`; compose uses only its names. AWS endpoint
overrides use the SDK-native `AWS_ENDPOINT_URL_SESV2`, `AWS_ENDPOINT_URL_SQS` and
`AWS_ENDPOINT_URL_S3`, which prod leaves unset, so code has no endpoint branch. Local-only settings:
`PGPASSWORD`, S3 path-style, dummy AWS credentials, the endpoint overrides, and compose's host-port
overrides (`POSTGRES_HOST_PORT`, `API_HOST_PORT`). Secrets are plain placeholder environment variables
locally (no Secrets Manager stand-in), under the names the ECS task definitions inject in prod.

**CI** (`.github/workflows/ci.yml`) runs the same root `pnpm` scripts as local development: lint,
typecheck, `db:check` (`drizzle-kit check`), unit tests, build, integration tests on Testcontainers
(the same `docker/postgres` image and bootstrap), a no-push image build, and gitleaks over the git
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
  and SSE-KMS (SeaweedFS/ElasticMQ don't enforce them).
- **SNS** (local events go straight to ElasticMQ), S3 object tags and the GuardDuty tag gate.
- **RDS IAM auth, ElastiCache TLS/RBAC and failover, Multi-AZ.**
- **ALB host rules, WAF, DNS Firewall, VPC endpoints, autoscaling, CloudWatch alarms, Object Lock
  compliance mode.**
- **BullMQ Pro licence:** developers need the npm token locally (§5).

## 13. Notes for the Pulumi implementation

The human writes the IaC (D-018). These are requirements and suggestions, not code.

- **State backend: S3 in `ap-southeast-1`**: `pulumi login s3://postwoman-pulumi-state-<account>`
  with versioning, Block Public Access and SSE-KMS, plus a KMS secrets provider
  (`awskms://alias/pulumi-<env>`). Pulumi Cloud would hold state, including resource metadata and
  encrypted secrets, outside Singapore. Avoid it unless approved (Q-015).
- **One stack per environment**, each in its own account. Use typed stack config with values from
  §2, not `if (prod)` branches.
- **Protect stateful resources.** RDS, ElastiCache, S3 buckets, KMS keys, imported-legacy-key secrets
  and Route 53 zones get `protect: true` and `retainOnDelete: true`. RDS gets deletion protection.
- **Suggested project split:**
  - `network`;
  - `data` (RDS + parameter group §9, ElastiCache + parameter group, S3, KMS, secrets);
  - `app` (ECS services and task definitions, ALB + rules, WAF, SNS/SQS, SES account settings,
    configuration sets and system identity);
  - `edge` (ACM, Route 53);
  - `observability` (alarms §7, dashboards, canaries);
  - `ci` (OIDC roles §4.2, permissions boundary).

  Stack references link them.
- **ECS task definitions:** set `linuxParameters.initProcessEnabled = true` (compose uses `init: true`), so
  SIGTERM reaches Node and BullMQ workers drain on scale-in and deploys. The image runs as `node`
  (uid 1000); `readonlyRootFilesystem` can be enabled once the app is confirmed not to write outside `/tmp`.
- **Not in IaC:** agency custom From identities. The app creates them at runtime through the admin
  flow (F-80), as useSend does
  (`reference/usesend/apps/web/src/server/service/domain-service.ts`). IaC must not delete them on
  `pulumi up`.
- **Guardrails:** CrossGuard policy packs (run locally with `--policy-pack`; no Pulumi Cloud needed)
  in `pulumi preview` on PRs. Keep `detect-secrets` from legacy (`legacy/.github/workflows/ci.yml`).
- **Checklist:** every §1 row, §3 SG flow, §4.3 role, §5 secret, §6 SES item, §7 alarm and §9
  parameter value.

## 14. Open questions

PM-tracked IDs are in brackets. Withdrawn items keep their number.

| # | Question | Why it matters |
|---|---|---|
| Q-I1, Q-I3 | *Withdrawn:* Twilio/SMS (D-015) | — |
| Q-I2 [Q-010] | Observability outside Singapore (Datadog US1, Sentry) acceptable, or AWS-native in-region only? | Residency |
| Q-I4 [Q-009, Q-014] | Who owns the `postman.gov.sg` zone; Postwoman's hostname; does the MOM deployment migrate? | ACM, legacy links |
| Q-I5 [Q-016] | Accept in-region-only DR, and backups that keep data up to 14 days past redaction? | Residency vs resilience; privacy notice |
| Q-I6 [Q-016] | RDS PostgreSQL Multi-AZ instance (proposed) vs Aurora PostgreSQL (faster failover, higher cost, Standard bills per I/O) | Cost vs RTO |
| Q-I7 [Q-016] | GCC 2.0 accounts (which guardrails?) or an OGP-managed organization? | §3-§4 |
| Q-I8 [Q-016] | Audit and log retention periods (IM8 / agency), **and the retention of the archived (redacted) legacy snapshot** (IE-5 #12)? | §7, §11 item 8, `migration.md` §9 |
| [Q-020] | Protected-message retention (D-029: kept until a policy is set) | Backups and the legacy snapshot inherit it |
| Q-I9 [Q-011, Q-012] | Legacy SES regions, current quota and volumes | Sizing, DKIM migration (§6) |
| Q-I10 [Q-015] | Pulumi state backend: S3 in `ap-southeast-1` (proposed) or Pulumi Cloud? | Residency of IaC state |
| Q-I11 [Q-017] | Does the BullMQ Pro vendor support Valkey on ElastiCache? If yes, switch from Redis OSS to save about 20% | Cost, support |
| Q-I12 [Q-018] | SES tenants per agency (reputation isolation, extra cost): evaluate for MVP or later? | One agency's bounces stop everyone otherwise |
| Q-I13 [Q-019] | DKIM cutover: agencies republish DKIM, or SES sending authorization from the legacy account, or both (recommended)? | Agency DNS lead time; keeping the legacy account alive |
| [Q-013] | BullMQ Pro licence for government production | Cost line §10 |
| Q-I14 (T-90d sweep) | Are any legacy agency logos (`logo_uri`, embedded raw in already-sent emails, `legacy/backend/src/email/services/email.service.ts:93`) hosted in a legacy-account bucket? If yes, that bucket stays public-readable after decommission instead of being deleted (`migration.md` §2, §9 step 6) | Logos in sent emails break otherwise; the legacy account can't fully close |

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

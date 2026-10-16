# Legacy deployment survey (IE-1)

Owner: infra-expert. Source: read-only clone in `legacy/`. Every claim cites the file it came from.
Items I could not confirm from code are collected in [Unconfirmed](#unconfirmed-assumptions).

## 1. Hosting per component

All hosted AWS resources referenced are in `ap-southeast-1` unless noted
(`legacy/sst/sst.config.ts:9`, `legacy/backend/Dockerfile:29`, `legacy/.github/workflows/deploy-eb.yml:182`).

| Component | AWS service | How it is deployed | Source |
|---|---|---|---|
| Frontend (React SPA) | AWS Amplify Hosting, app `d3k3b7zs07zjio`; branches `master` (prod), `staging`, `momgovsg` (separate MOM backend `api-mom.postman.gov.sg`) | GH Actions calls `scripts/amplify-deploy.sh`; Amplify builds with Node 16, uploads Sentry source maps | `legacy/amplify.yml`, `legacy/.github/workflows/deploy-frontend.yml:9,45` |
| Frontend headers | Amplify custom headers: HSTS, X-Frame-Options DENY, CSP (report-only copy to Sentry) | `customHttp.yml` | `legacy/customHttp.yml` |
| Frontend SPA rewrite | Amplify rewrite rule, non-asset paths to `/index.html` | Manual console config | `legacy/README.md:234-245` |
| Backend API (Express, port 4000) | Elastic Beanstalk, single-container Docker (Dockerrun v1), image from ECR; nginx on host (51M body, 100s timeouts); ALB idle timeout 100s | GH Actions builds image, pushes to ECR, zips `.ebextensions` + `.platform` + `Dockerrun.aws.json` to S3 bucket `postmangovsg-elasticbeanstalk-appversion`, creates EB app version, deploys | `legacy/.github/workflows/deploy-eb.yml:71-183`, `legacy/backend/Dockerrun.aws.json`, `legacy/backend/.platform/nginx/conf.d/*.conf`, `legacy/backend/.ebextensions/00-elb-timeout.config` |
| Callback server | A second Elastic Beanstalk environment (`EB_CALLBACK_ENV_NAME`) running the **same** image/version label as the API | Same workflow, job `deploy_callback` | `legacy/.github/workflows/deploy-eb.yml:185-216` |
| Callback routes served | `/v1/callback/email`, `/sms`, `/telegram`, `/govsg` | Part of the backend app | `legacy/backend/src/core/routes/index.ts:276-282` |
| Workers (sender, logger) | ECS on Fargate (platform 1.4.0), cluster `postmangovsg-workers`, services `{staging,prod}-sending`, `{staging,prod}-logger` | GH Actions builds image to ECR repo `454894717801.dkr.ecr.ap-southeast-1.amazonaws.com/postmangovsg`, downloads the live task definition, swaps image, redeploys | `legacy/README.md:247-260`, `legacy/.github/workflows/deploy-worker.yml:103-190` |
| Cron jobs | 3 Lambdas via SST v2 `Cron` (EventBridge schedule), in existing VPC private subnets with hardcoded VPC and SG IDs; 10 min timeout | `npx sst deploy --stage prod|stg` on push to `master`/`staging` | `legacy/sst/stacks/MyStack.ts:11-12,19-90,93-116`, `legacy/.github/workflows/deploy-sst.yml:43` |
| Edge / DNS | Cloudflare in front of `postman.gov.sg` and `api.postman.gov.sg` (maintenance page is a Cloudflare Worker) | Manual | `legacy/docs/downtime-procedure/index.md:20,64-66` |
| Grafana product dashboards | Self-managed Grafana on an EC2 instance (public IP, reached via OGP VPN + SSH) | Manual | `legacy/README.md:285-295` |

Cron jobs (`legacy/sst/stacks/MyStack.ts`):
- `api-key-expiry-cron`: daily 00:00 UTC (line 23).
- `redaction-digest-cron`: Mondays 01:00 UTC (line 47).
- `unsub-digest-cron`: Mondays 01:30 UTC (line 72).
- All read Postgres directly (`POSTMAN_DB_URI`) and send email by calling Postman's own public API with `POSTMAN_API_KEY` (`legacy/sst/packages/core/src/util/email.ts:18-20`). Heartbeats via Cronitor (`legacy/sst/packages/functions/src/cron-jobs/*/cron.ts`).

Worker model:
- One worker per ECS task. Each task is either a sender or a logger, chosen by `MESSAGE_WORKER_SENDER` / `MESSAGE_WORKER_LOGGER` (`legacy/docs/configure/worker.md:34`, `legacy/worker/src/core/loaders/message-worker.loader.ts:9-10`).
- Worker ID is the ECS task ARN, read from `ECS_CONTAINER_METADATA_URI_V4` (`legacy/worker/src/core/loaders/message-worker/util/ecs.ts:17-56`).
- Workers call ECS `ListTasks` to find live peers (`util/ecs.ts:21-31`), so the task role needs `ecs:ListTasks`.
- Both kinds poll the `job_queue` Postgres table every 2s (`legacy/worker/src/core/loaders/message-worker/index.ts:448-471`). There is no message broker for sending; the queue is Postgres (`legacy/docs/sending.md:29-43`).

## 2. Databases

| Store | Details | Source |
|---|---|---|
| Postgres (RDS) | Main DB `DB_URI`; TLS required with bundled RDS CA | `legacy/backend/src/core/config.ts:10,255-285` |
| Read replica | Optional `DB_READ_REPLICA_URI`, wired as Sequelize `replication.read` | `legacy/backend/src/core/config.ts:263-268`, `legacy/backend/src/core/loaders/sequelize.loader.ts:20-27` |
| IAM DB auth | Optional `DB_USE_IAM`, token via `@aws-sdk/rds-signer` | `legacy/backend/src/core/utils/rds-iam.ts`, `legacy/worker/src/core/utils/rds-iam.ts`, `legacy/backend/src/core/loaders/sequelize.loader.ts:50` |
| Connection pool | Max 150 per process by default (backend and worker) | `legacy/backend/src/core/config.ts:286-304`, `legacy/worker/src/core/config.ts:157-173` |
| Blue/green | Code comment notes compatibility work for RDS blue/green (logical replication), so they have used or planned it | `legacy/backend/src/core/utils/find-or-create.ts:21` |
| "Flamingo" DB | Second Postgres (`FLAMINGO_DB_URI`) used by the GovSG/WhatsApp channel | `legacy/backend/src/core/config.ts:831-837`, `legacy/worker/src/core/loaders/message-worker/index.ts:452-456` |
| Redis | Five logical connections: OTP, session (`connect-redis`), rate limit, Twilio credential cache, upload queue | `legacy/backend/src/core/config.ts:421-447,711-735` |
| Local versions | Postgres 11, Redis 6 (docker-compose only; prod versions not in repo) | `legacy/docker-compose.yml` |
| Human DB access | MFA STS session, EC2 Instance Connect to a jumphost, SSH tunnel, RDS IAM token | `legacy/connect-rds.sh` |
| Migrations | Manual `workflow_dispatch` with `DB_URI` from GH secrets, Sequelize CLI | `legacy/.github/workflows/db-migration.yml` |

Ops and ground-truth tables:
- `email_ops`/`sms_ops` act as per-campaign working queues.
- The logger copies results back to `email_messages`/`sms_messages` (`legacy/docs/sending.md:31-39`).

## 3. Queues

- **Send pipeline:** Postgres `job_queue` table plus ops tables, polled by workers. No SQS (`legacy/docs/sending.md:43`).
- **CSV upload processing:** `bee-queue` on Redis (`REDIS_UPLOAD_URI`, queue `uploads`, concurrency 3). It runs inside the backend process (`legacy/backend/package.json:41`, `legacy/backend/src/core/config.ts:711-735`, `legacy/backend/src/core/loaders/upload-queue.loader.ts`).

## 4. S3 buckets

| Bucket | Use | Source |
|---|---|---|
| `postmangovsg-prod-upload` / `postmangovsg-dev-upload` | Recipient CSV uploads (presigned PUT and multipart) | `legacy/backend/src/core/config.ts:242-246,852`, `legacy/backend/src/core/services/upload.service.ts:59,82`, `legacy/backend/src/core/services/multipart-upload.service.ts` |
| `COMMON_ATTACHMENT_BUCKET_NAME` (default `development.common-attachments`) | Email attachments up to 50 MB | `legacy/backend/src/core/config.ts:745-756` |
| `file-staging.postman.gov.sg` / `file-production.postman.gov.sg` | Referenced in CSP connect-src | `legacy/customHttp.yml:23-24` |
| `public.postman.gov.sg` | Public media (CSP media-src/child-src) | `legacy/customHttp.yml:37-38` |
| `postmangovsg-elasticbeanstalk-appversion` | EB deploy bundles | `legacy/.github/workflows/deploy-eb.yml:130` |

## 5. Messaging providers

**Email: Amazon SES over SMTP**
- Sent with nodemailer, using SMTP credentials (`BACKEND_SES_*`, `WORKER_SES_*`, port 465) (`legacy/shared/src/clients/mail-client.class/index.ts:40-48`, `legacy/backend/src/core/config.ts:449-498`, `legacy/worker/src/core/config.ts:189-232`).
- Default From is `info@mail.postman.gov.sg` (`legacy/backend/src/core/config.ts:842-843`).
- Two configuration sets are chosen per message via the `X-SES-CONFIGURATION-SET` header: `postman-email-open` (open tracking) and `postman-email-no-tracking` (`mail-client.class/index.ts:7,20-27`, `legacy/backend/src/core/config.ts:490-498`).
- Delivery events (Send, Delivery, Bounce, Complaint, Open) go from the config set to an SNS topic. The topic has an HTTPS subscription to `https://{CALLBACK_SECRET}@<host>/v1/callback/email`, so the secret is in the URL as basic auth (`legacy/README.md:171-197`).
- Callbacks are verified with `EMAIL_CALLBACK_HASH_SECRET`. Campaigns auto-halt on bounces (`MIN_HALT_NUMBER` 10, `MIN_HALT_PERCENTAGE` 0.1) (`legacy/backend/src/core/config.ts:594-623`).

**Email fallback: SendGrid**
- Switched on with `EMAIL_FALLBACK_ACTIVATE`. Uses the same SMTP path, and the webhook is verified with `SENDGRID_PUBLIC_KEY` (`legacy/docs/configure/worker.md:74`, `legacy/backend/src/email/utils/callback/parsers/sendgrid.ts`).

**SMS: Twilio, using each agency's own credentials**
- Credentials are stored in Secrets Manager under names salted with `SECRET_MANAGER_SALT`. They are cached in Redis for 1 day (`legacy/backend/src/core/services/credential.service.ts:75-79`, `legacy/worker/src/core/services/credential.service.ts:10-12`, `legacy/backend/src/core/config.ts:672-678`, `legacy/docs/sending.md:79`).
- The status callback URL is derived from `BACKEND_URL` and protected by `TWILIO_CALLBACK_SECRET` (`legacy/README.md:199-201`).

**SMS fallback: Amazon SNS SMS**
- Switched on with `SMS_FALLBACK_ACTIVATE`. Sender ID is `Postman`, message type Transactional (`legacy/backend/src/sms/services/sns-sms-client.class.ts`, `legacy/docs/configure/worker.md:80-81`).

**Telegram: per-agency bot tokens (telegraf)**
- Bot tokens are stored in Secrets Manager.
- The webhook is set to `TELEGRAM_WEBHOOK_URL` when the credential is added (`legacy/README.md:203-207`, `legacy/backend/src/core/config.ts:529-539`).

**WhatsApp / GovSG: WhatsApp Business on-prem clients**
- Two client load-balancer URLs, reached through a proxy (`WHATSAPP_PROXY_URL`/`TOKEN`) (`legacy/backend/src/core/config.ts:758-830`, `legacy/worker/src/core/config.ts:331-390`).

**Login**
- Email OTP plus OneGov SG OIDC (`legacy/backend/src/core/config.ts:381-419`).

**Stale doc**
- `legacy/README.md:222-226` says Lambdas handle Twilio callbacks and links `serverless/README.md`. That directory no longer exists. Callbacks are now backend routes on the callback EB environment.

## 6. Secrets handling

- **One shared Secrets Manager JSON secret** (`SECRET_ID`) serves both backend and worker.
  - At container start, `docker-entrypoint.sh` runs `aws secretsmanager get-secret-value` and writes every key to a plaintext `.env` file. dotenv then loads it (`legacy/backend/docker-entrypoint.sh:4`, `legacy/worker/docker-entrypoint.sh:4`).
  - The config comment confirms that one secret set is shared (`legacy/backend/src/core/config.ts:20`).
  - The secret ID is baked into the image at build time with `sed` (`legacy/.github/workflows/deploy-eb.yml:93`, `deploy-worker.yml:75`).
- **Per-agency channel credentials** (Twilio, Telegram) live as individual Secrets Manager secrets. The backend creates them at runtime (`legacy/backend/src/core/services/credential.service.ts:75-79`).
- **SST crons** use SST `Config.Secret`, which is SSM Parameter Store (`legacy/sst/stacks/MyStack.ts:5-7`, `legacy/sst/README.md`).
- **CI** uses long-lived IAM access keys `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` in GitHub secrets, not OIDC (`legacy/.github/workflows/deploy-*.yml`).
- **Datadog API key** is `sed`-substituted into `.ebextensions/99datadog.config` and lands on the EB host disk (`legacy/.github/workflows/deploy-eb.yml:94`, `legacy/backend/.ebextensions/99datadog.config:19`).
- **Secret scanning** uses `detect-secrets` in CI (`legacy/.github/workflows/ci.yml`, `legacy/.secrets.baseline`).

## 7. CI/CD

- **Environments:** `staging` branch deploys to staging and `master` to production, both automatically on push (`legacy/README.md:218-220`, `legacy/.github/workflows/non-serverless-deploy.yml:8-12`).
- **Orchestration:** `non-serverless-deploy.yml` runs backend (EB), worker (ECS) and frontend (Amplify) deploys in parallel. It then runs the Playwright E2E suite and posts to Slack (`legacy/.github/workflows/non-serverless-deploy.yml:83-103`).
- **Rollback:** each deploy job emits a revert command, but auto-revert on E2E failure is commented out (`legacy/.github/workflows/non-serverless-deploy.yml:105-127`).
- **SST:** deployed separately by `deploy-sst.yml`.
- **Schema changes with downtime are a manual runbook:**
  - Cloudflare maintenance page.
  - Pause Pingdom.
  - Scale EB and ECS to 0.
  - Disable the pg_dump backup Lambda.
  - Take a snapshot, migrate, then reverse the steps.
  - Source: `legacy/docs/downtime-procedure/index.md:15-46,68-70`.
- **Infrastructure is not codified, apart from the 3 crons.** EB environments, the ECS cluster and task definitions, RDS, ElastiCache, SES and SNS are all click-ops. Nothing in the repo defines them (absence: only `legacy/sst/` contains IaC).

## 8. Observability

| Tool | Use | Source |
|---|---|---|
| Datadog APM | `dd-trace`, DB monitoring propagation `full`, profiling on 20% of processes | `legacy/shared/src/tracing.ts:5-14`, `legacy/backend/src/setup.ts:11` |
| Datadog agent | Installed on EB hosts via ebextension (agent 7.71), tails container logs; app talks to `172.17.0.1` | `legacy/backend/.ebextensions/99datadog.config`, `legacy/backend/docker-entrypoint.sh:7-10` |
| Datadog RUM | Frontend | `legacy/frontend/src/index.tsx:5,36-39`, CSP in `legacy/customHttp.yml` |
| Sentry | Backend and frontend | `legacy/backend/src/core/loaders/express.loader.ts:5,122`, `legacy/amplify.yml:6-8` |
| CloudWatch Logs | Backend writes directly through `winston-cloudwatch` to `postmangovsg-beanstalk-{prod,staging}`, stream = EC2 instance ID | `legacy/backend/src/core/loaders/cloudwatch.loader.ts`, `legacy/backend/src/core/config.ts:237-241` |
| CloudWatch memory | Legacy perl `mon-put-instance-data.pl` cron on EB hosts | `legacy/backend/.ebextensions/20-eb-memory-monitor.config` |
| Grafana | Product dashboards on EC2 | `legacy/README.md:285-295` |
| Pingdom, Cronitor, Slack | Uptime, cron heartbeats, deploy notices | `legacy/docs/downtime-procedure/index.md:19`, `legacy/sst/packages/functions/src/cron-jobs/*/cron.ts`, `legacy/.github/workflows/non-serverless-deploy.yml:15` |

## 9. Scale knobs

- Default email send rate is 225 msg/s (`EMAIL_DEFAULT_RATE`) (`legacy/backend/src/core/config.ts:505-509`).
- The per-job SMS/Telegram rate cap is 150 (`MAX_RATE_PER_JOB`) (`legacy/backend/src/core/config.ts:541-545`).
- One worker tops out at about 200 msg/s. Higher rates come from inserting several `job_queue` rows for the same campaign, so more sender tasks share it (`legacy/docs/sending.md:67,126`).
- The rule that one credential serves one active campaign is enforced in the job-selection SQL (`legacy/docs/sending.md:61-67`).
- Uploads: 51 MB nginx body limit (`legacy/backend/.platform/nginx/conf.d/client_max_body_size.conf`). Attachments total up to 10 MB per email (`legacy/backend/src/core/config.ts:737-743`).
- Transactional email body is capped at 1 MiB (`legacy/backend/src/core/config.ts:511-517`).
- The number of sender/logger tasks and EB instance counts or autoscaling are **not in the repo**.

## 10. Hazards worth designing out in the rewrite

1. **Plaintext `.env` and one shared secret.** Every process can read every secret.
2. **Pool max 150 per process.** Across N EB instances plus M Fargate tasks, this can exceed RDS `max_connections`. That points to RDS Proxy or smaller pools.
3. **Static CI access keys.** Replace them with GitHub OIDC roles.
4. **Click-ops infrastructure and hardcoded VPC/SG IDs.** See `legacy/sst/stacks/MyStack.ts:95-115`.
5. **Callback secret in the SNS subscription URL.** SNS message signature verification is the stronger control.
6. **Postgres-as-queue with 2s polling.** This works, but throughput is bounded by DB writes (`legacy/docs/sending.md:126`).
7. **Worker discovery via ECS `ListTasks`.** This couples the worker code to ECS.
8. **Downtime-based migrations.** They need a manual pg_dump-Lambda disable.

## Unconfirmed assumptions

1. **Data residency, needs confirming.** The frontend CSP allows the upload buckets at `postmangovsg-{dev,prod}-upload.s3.ap-northeast-1.amazonaws.com` (Tokyo) (`legacy/customHttp.yml:21-22`). The backend S3 client, however, uses `AWS_REGION`, default `ap-southeast-1` (`legacy/backend/src/core/utils/aws-endpoint.ts:15`, `legacy/backend/src/core/config.ts:225-229`). Recipient CSVs (citizen PII) may live, or once have lived, outside Singapore. The CSP entry may also just be stale.
2. **Callback EB environment.** I found no code switch that makes it different from the API environment. I assume it is the same app behind a separate hostname, with its own scaling, so provider webhooks cannot starve the API.
3. **Worker Datadog shipping on Fargate.** `worker/docker-entrypoint.sh` sets no agent host. I presume a Datadog agent sidecar and log driver are defined in the untracked task definition.
4. **Prod RDS details** are not in the repo: engine version, instance class, Multi-AZ, replica count, backup retention. The pg_dump "database backup lambda" is mentioned (`legacy/docs/downtime-procedure/index.md:23,68-70`) but its code is not in the repo.
5. **ElastiCache** is assumed to back the five Redis URIs, but the engine, version, cluster mode and whether they are one cluster or several are not in the repo.
6. **SES account setup** is not in the repo: production access, sending quota, dedicated IPs, identity domain `mail.postman.gov.sg`, and region.
7. **The `momgovsg` Amplify branch and `api-mom.postman.gov.sg`** (`legacy/amplify.yml:16-18`) suggest a second production deployment for MOM. I could not confirm whether it is a separate AWS account or stack, or whether it is still live.
8. **Whether staging and production share one AWS account.** The ECR repo and EB application name are shared across environments (`legacy/.github/workflows/deploy-worker.yml:137`, `deploy-eb.yml:138`), which suggests one account. The SST stage also uses the staging VPC for dev (`legacy/sst/stacks/MyStack.ts:105-107`).
9. **Network layout** (subnets, NAT, ALB public or internal, WAF) is not in the repo. Cloudflare sits in front. The README asks you to add your IP to the EB load balancer security group, which implies a public ALB restricted by SG (`legacy/docs/downtime-procedure/index.md:22`), possibly to Cloudflare IP ranges.
10. **Exposures in the public repo (findings, not acted on):**
    - AWS account ID `454894717801` (`legacy/.github/workflows/deploy-worker.yml:137`).
    - VPC and SG IDs (`legacy/sst/stacks/MyStack.ts:99-113`).
    - Grafana EC2 public IP (`legacy/README.md:294-295`).
    - Sentry DSN (`legacy/amplify.yml:9`).

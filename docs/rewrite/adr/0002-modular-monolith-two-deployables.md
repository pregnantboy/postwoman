# ADR 0002: Modular monolith with two deployables (api, worker)

- Status: accepted (2026-10-16, stack locked by D-037)
- Owner: system-architect. Reviewers: infra-expert (IE-4), fullstack-engineer (FE-2)
- Related: `docs/rewrite/architecture.md` section 4

## Context

Legacy has three code packages (`legacy/backend`, `legacy/worker`, `legacy/shared`) and five runtime
pieces: an API Elastic Beanstalk environment, a second "callback" EB environment running the same
image, ECS sender tasks, ECS logger tasks, and three SST cron Lambdas (IE-1 section 1). Logic is
duplicated across them: two Twilio clients with different callback hashing (FE-1 "Not in the brief"),
and two config schemas (`legacy/backend/src/core/config.ts`, `legacy/worker/src/core/config.ts`).
The crons even call the public API over the internet to send email (`legacy/sst/packages/core/src/util/email.ts`).

Postwoman has one channel (email via SES, CLAUDE.md) and a small team. It needs to be buildable by one fullstack engineer
at first, and splittable later if load or ownership demands it.

## Decision

- **One TypeScript codebase in pnpm workspaces (CLAUDE.md).** Domain modules (`identity`, `campaigns`,
  `recipients`, `delivery`, `transactional`, `providers`, `admin`) and libraries (`templating`,
  `theme`) are packages. Each module owns its tables and exposes a typed interface. Modules do not
  read each other's tables (enforced with a lint rule on imports).
- **Two deployables built from the same packages:**
  - `api`: Express 5 HTTP server (D-037; Zod validation middleware, pino-http) for officer routes, the public API (incl. synchronous transactional
    email) and the citizen pages' API. There is no public provider callback (SES events come via SQS).
  - `worker`: BullMQ Pro `send` and `jobs` workers (import, materialise, export, digests, reminders,
    redaction, sweeper, reconciler, job schedulers) and the SQS event-ingest consumer (ADR 0001).
- `web`: static SPA build.
- Deployment (infra-expert): the worker image runs as two ECS services, `worker-send` (send queue)
  and `worker-jobs` (jobs queue + SQS consumer). This is deployment only; the code stays one deployable.
- Local: docker-compose (owned by fullstack-engineer, FE-5 list authoritative per D-026) runs
  `postgres:17` with pg_partman, `redis:7.2` with `noeviction` (Valkey after Q-017), MinIO (S3),
  ElasticMQ (`provider-events` + DLQ), our own fake SES v2 server, `migrate`, `api`,
  `worker --role=all|send|jobs` and `web` (D-018; architecture §4.3).
- Exact workspace layout is fullstack-engineer's (FE-5).

## Alternatives considered

- **Microservices** (separate auth, campaign, sender, callback, notification services): independent
  scaling and deploys, but network calls replace function calls, there are many more failure modes and
  pipelines, and the data model (campaign <-> deliveries <-> lists) is too coupled to split cleanly
  now. Rejected for MVP.
- **Single deployable** (API and workers in one process): simplest deploy, but sending load would
  share CPU and event loop with officer requests, and the two can't be scaled separately. Rejected.
- **Serverless (Lambda per route/job)**: no servers to manage, but long-running claim loops and
  connection pooling to Postgres fit poorly, and cold starts hurt the API. Could suit the cron jobs,
  but BullMQ job schedulers cover those without another runtime. Rejected for MVP.
- **Keep the legacy split** (API, callback API, sender, logger, crons): the logger role disappears
  with ADR 0001, and the callback environment's job (isolating webhook bursts) is done by SNS -> SQS.

## Consequences

- One build, one config schema, one set of provider clients. Shared types between web and api (Zod schemas).
- api and worker scale independently (ECS services; infra-expert decides).
- A bad deploy affects both deployables at once. Mitigated by health-checked rolling deploys and by
  separate task definitions (infra).
- Module boundaries must be kept by discipline and lint. If they erode, the "split later" option is lost.
- Teams (G-01) land in `identity` plus `canAccess`, without touching other modules' storage.

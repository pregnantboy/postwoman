# Rewrite Plan v1 — shared task list

## Resume here (2026-10-16)

- **State:** Rewrite Plan v1 is **done**. All 7 kickoff deliverables exist and passed a cross-doc
  consistency pass. **Stack is locked (D-037). No application code has been written.**
- **Waiting on the human:** the go-ahead to start code (D-001 still applies until then).
- **Read first, in this order:** `decisions.md` (canonical facts + D-001..D-037), `backlog.md`
  (v1.0, MVP cut line, estimates), `architecture.md` (v3.1), `adr/0001-0004`, `infra.md` (v0.5),
  `migration.md` (v3), `ux/journeys.md`, `legacy-inventory.md`.
- **Scope in one line:** email only via SES; mailing lists with per-list/per-officer unsubscribe;
  officer "stop sending"; Express 5, React + Vite, Postgres 17 + Drizzle, BullMQ Pro, pnpm,
  docker-compose locally; Pulumi IaC written by the human; no OpenAPI.
- **First stories once the human says go:** S-001 (pnpm monorepo + Express skeleton + CI),
  S-002 (docker-compose), S-003 (migrations), S-031s (TipTap legacy-HTML spike, gates the editor).
- **Earliest-deadline open question:** Q-009 (Postwoman's own hostname + DNS ownership), needed by
  T-90d or the pilot slips. All open questions are in `decisions.md`.
- **Reference code:** `legacy/` (read-only) and `reference/usesend` (AGPL, study only; gitignored).
- **Effort:** MVP 231 engineer-days (P0 185, P1 46), ~277 with 20% contingency.

Owner: product-manager (lead). From phase 2, teammates report status **by message to the lead ("main")**
and the lead updates this file, so five agents don't overwrite each other's edits (D-002).

Scope (2026-10-15): **email only via SES**, BullMQ Pro, pnpm, Pulumi by the human, docker-compose locally. See `decisions.md`.

Goal: Rewrite Plan v1. **No application code and no IaC code this session** (docs only).
Hard rules: see `CLAUDE.md`. `legacy/` is read-only reference; never write to opengovsg/postmangovsg.
Every doc must cite the `legacy/...` files it draws on.

Phases (in order):
1. Legacy inventory (PM + system-architect)
2. Architecture, infra and UX in parallel, with cross-reviews
3. Backlog with engineer estimates
4. Consistency pass, then summary to the human

Notes files under `docs/rewrite/notes/` are owned by the teammate named in the file name.

## product-manager (PM)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| PM-1 | Build legacy feature inventory | `legacy/frontend/src/**`, `legacy/backend/src/**`, SA-1 notes | `docs/rewrite/legacy-inventory.md` | Every user-facing feature listed with `legacy/` code path, channel, officer weight (H/M/L), and proposed disposition (rebuild/change/drop-pending-human) | done |
| PM-2 | Decision log | all | `docs/rewrite/decisions.md` | Every product/cross-cutting decision dated, with why and who was consulted | done (D-001..D-035) |
| PM-3 | Ask human: drops + stack lock (stack partly answered: BullMQ Pro, pnpm, Pulumi by human, email-only; ORM + editor pending D-019/D-020) | PM-1, SA-2, SA-3 | decisions.md | Human answers recorded | done (drops + stack decided; see D-010..D-021) |
| PM-4 | Backlog with MVP cut line | PM-1, all phase 2 docs, FE-4 | `docs/rewrite/backlog.md` | Epics + stories with acceptance criteria, priority, owner, status, FE effort estimates, MVP cut line | done (v1.0) |
| PM-5 | Final consistency check + human summary | all docs | decisions.md + chat summary | No contradictions across the 7 deliverables; open questions listed | done |

## system-architect (SA)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-1 | Legacy backend/worker/serverless survey | `legacy/backend/`, `legacy/worker/`, `legacy/sst/`, `legacy/shared/`, `legacy/docs/` | `docs/rewrite/notes/system-architect-legacy-survey.md` | Lists every backend-exposed capability (routes, jobs, callbacks, crons, lambdas) with file paths; sending pipeline; data model summary; flags user-facing features PM may miss. Message PM when done | done |
| SA-2 | Target architecture | PM-1, SA-1 | `docs/rewrite/architecture.md` | Mermaid context + component diagrams; target stack (marked PROPOSED until human locks it); service boundaries; data model; sending at scale per channel; failure handling + idempotency; security + audit logging; legacy citations | done (v3.1) |
| SA-3 | ADRs (at least 3) | SA-2 | `docs/rewrite/adr/NNNN-title.md` | ≥3 ADRs, each with context, decision, alternatives considered, consequences | done (4 ADRs) |
| SA-4 | Review infra-expert's `infra.md` | IE-2, IE-3 | message to infra-expert; record outcome in "Review log" section of `architecture.md` | Concrete concerns sent; disagreements you can't settle escalated to PM | done |
| SA-5 | Migration and cutover plan | SA-1, SA-2, IE-2 | `docs/rewrite/migration.md` | Data migration (users, campaigns, credentials, stats, unsubscribes, API keys), side-by-side running, cutover + rollback, legacy citations | done (v3) |
| SA-6 | Consistency pass | all docs | your docs | Your docs agree with infra, ux, backlog, decisions; mismatches messaged to owners | done |

## infra-expert (IE)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| IE-1 | Legacy deployment survey | `legacy/sst/`, `legacy/amplify.yml`, `legacy/docker-compose*.yml`, `legacy/README.md` (Deployment, ECS, Serverless sections), `legacy/backend/src/core/config.ts`, `legacy/worker/src/core/config.ts`, `.github` if present | `docs/rewrite/notes/infra-expert-legacy-survey.md` | Current hosting, DBs, queues, workers, providers, secrets handling, with file paths | done |
| IE-2 | AWS mapping, networking, IAM, environments | SA-2, IE-1 | `docs/rewrite/infra.md` | Every architecture component mapped to an AWS service; VPC layout; IAM least privilege; secrets; dev/staging/prod; ap-southeast-1 residency assumptions flagged | done |
| IE-3 | Ops, scale and cost | IE-2 | `docs/rewrite/infra.md` | Observability, backup/DR, scaling for large campaigns, rough monthly cost per env with stated assumptions | done (Singapore prices to verify in AWS calculator) |
| IE-4 | Review system-architect's architecture + ADRs | SA-2, SA-3 | message to system-architect; record outcome in "Review log" section of `infra.md` | AWS fit, cost, operability concerns sent with alternatives | done |
| IE-5 | Review `migration.md` for infra feasibility | SA-5 | message to system-architect; Review log in `infra.md` | DB/S3/DNS/cutover steps feasible on AWS | done |
| IE-6 | Consistency pass | all docs | `infra.md` | No contradictions with architecture, migration, backlog | done |

## ux-designer (UX)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-1 | Legacy screen audit | `legacy/frontend/src/components/**`, `legacy/frontend/src/locales/`, PM-1 | `docs/rewrite/ux/legacy-screen-audit.md` | Every legacy screen, field and state, with file paths and pain points | done |
| UX-2 | Officer journeys | UX-1, PM-1 | `docs/rewrite/ux/journeys.md` | Create campaign, upload recipients, personalise, test send, schedule/send, track delivery, manage credentials and teams; legacy pain points + fixes; top 3 journeys named with rationale | done |
| UX-3 | Wireframes for top 3 journeys | UX-2 | `docs/rewrite/ux/wireframes/*.html` | Self-contained low-fi HTML; empty, loading, error, success states | done |
| UX-4 | Component inventory | UX-3 | `docs/rewrite/ux/components.md` | Components + interaction patterns, aligned with SGDS where useful | done |
| UX-5 | Accessibility note | UX-3 | `docs/rewrite/ux/accessibility.md` | How the design meets WCAG 2.2 AA | done |
| UX-6 | Buildability round with fullstack-engineer | FE-3 feedback | updated `docs/rewrite/ux/` | All FE-3 issues resolved or escalated to PM | done |

## fullstack-engineer (FE)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-1 | Legacy code read + technical risk list | `legacy/frontend/`, `legacy/backend/`, `legacy/worker/`, `legacy/shared/`, PM-1 | `docs/rewrite/notes/fullstack-engineer-risks.md` | Top risks/tricky behaviours to keep parity on (templating, CSV parsing, rate limits, callbacks), with file paths | done |
| FE-2 | Buildability review of architecture + ADRs | SA-2, SA-3 | message to system-architect; summary in `docs/rewrite/notes/fullstack-engineer-reviews.md` | Concerns sent; outcomes recorded | done (all 5 blockers fixed) |
| FE-3 | Buildability review of UX wireframes | UX-3, UX-4 | message to ux-designer; confirmation in `docs/rewrite/notes/fullstack-engineer-reviews.md` | Each wireframe marked buildable / buildable-with-changes, with reasons | done (buildable with changes) |
| FE-4 | Effort estimates for draft backlog | PM-4 draft | `docs/rewrite/notes/fullstack-engineer-estimates.md` | Every story estimated (S/M/L + engineer-days), assumptions stated | done |
| FE-5 | Proposed repo layout (no code) | SA-2, SA-3 | `docs/rewrite/notes/fullstack-engineer-estimates.md` (section) | npm workspaces layout for `apps/`, `packages/`; no files created under `apps/` or `packages/` | done |
| FE-6 | Re-estimate after MVP cut changes | PM-4 final | same estimates file | Estimates match final backlog | done |

# Rewrite Plan v1 — shared task list

## Resume here (2026-10-16, Sprint 1)

- **State:** Build phase started (D-038 lifts D-001). Sprint 1 = **S-001, S-002, S-003, S-031s** on
  branch `build/sprint-1`. Rewrite Plan v1 (below the Sprint 1 section) is done.
- **Process:** only fullstack-engineer writes code. Commit -> engineer messages the reviewer with the
  commit range -> reviewer reviews `git diff <range>` only -> findings to engineer + PM -> fix commit.
  A story is done when its backlog AC pass with lint, typecheck and test output pasted to PM.
- **No push, no PR** without the human. CI yaml is run locally with the same commands; GitHub
  Actions run is unverified until the human pushes (needs `NPM_TASKFORCESH_TOKEN` repo secret).
- **Sprint 1 result:** S-001, S-002, S-003, S-031s done (reviews passed; CI verified locally only).
  Decisions this sprint: D-038 (build starts), D-039 (merged cells, human to confirm), D-040 (bootstrap
  SQL per environment), D-041 (SeaweedFS), D-042 (TipTap accepted), D-043 (no legacy campaigns
  migrated), D-044, then **D-045: brand-new app, empty database, no legacy data or links** (supersedes D-007, D-029, D-032, D-035, D-043, D-044, ADR-0004; transactional API keeps the legacy contract).
- **Human actions:** push `build/sprint-1` (stacked on `docs/rewrite-plan-v1`) and add the
  `NPM_TASKFORCESH_TOKEN` repo secret; Pulumi needs the infra.md items listed in its Sprint 1 review log (being revised for D-045); capture Google Docs and
  Outlook paste samples for S-031b; answer Q-009 (Postwoman's own hostname).
- **Next sprint candidates:** S-004 audit log (also narrows DB grants), S-010/S-011 login + sessions,
  S-031a editor core, S-007 before any AWS deploy. MVP totals in backlog.md need re-totalling.
- **Open for the human:** Q-009 and the other open questions in decisions.md.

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

# Sprint 1 (build): foundations

Branch `build/sprint-1`. Teammates report by message to the lead; the lead edits this file (D-002).
Review protocol (D-038): engineer commits small, messages the reviewer with `git log`/commit range;
reviewers review only that range, never edit `apps/`, `packages/`, compose or CI, and send findings
to the engineer and PM. Disagreements go to PM in writing with a proposed resolution.

## fullstack-engineer (builds)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-7 | S-001 monorepo + Express 5 skeleton + CI | FE-5 layout (`notes/fullstack-engineer-estimates.md`), `architecture.md` §3, §4.1, §4.2, ADR-0002 | root `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.js`, `.npmrc`, `apps/{api,worker,web}`, `packages/{core,contracts,templating,crypto-protected,testkit}` (stubs where empty), `.github/workflows/ci.yml` | `pnpm i && pnpm build && pnpm test` from clean clone; strict TS; `route()` helper with required `auth`/`access` + Zod schemas; a test fails if a route lacks schemas or access policy; central error handler (legacy celebrate shape on `/v1`); pino-http redacting authorization, cookie, bodies, citizen query strings; module-boundary lint rule; health endpoint; CI runs lint, typecheck, unit, integration; output pasted | done |
| FE-8 | S-002 docker-compose full local stack (MinIO replaced by SeaweedFS, D-041) | FE-5 compose list, `infra.md` §12 points 1-7, `architecture.md` §4.3 | `docker-compose.yml`, Dockerfile(s), `packages/testkit` fake SES, `scripts/smoke-email.*`, README section | `docker compose up` starts postgres:17+pg_partman, redis:7.2 noeviction, MinIO (+bucket init), ElasticMQ (`provider-events` + DLQ), fake SES, migrate, api, worker (`--role=all`, `split-workers` profile), web; image build uses BuildKit secret for the BullMQ Pro token (never a copied `.npmrc`); fake SES accepts SES v2 `SendEmail`, stores and lists messages; smoke script sends via AWS SDK SES v2 with endpoint override and the message appears in the sink. **Not in scope:** event emission to ElasticMQ and force-bounce hooks (S-060 prerequisite) | done (SeaweedFS per D-041) |
| FE-9 | S-003 migrations + seed | `architecture.md` §5, §5.1, §5.2, ADR-0001, ADR-0003, ADR-0004 | `packages/core/src/db/**` (Drizzle schema, SQL migrations), seed script, `*.int.test.ts` | Every §5.1 table; deliveries partitioned monthly by `queued_at` and delivery_events weekly via pg_partman; deliveries ≤ 3 indexes, `fillfactor=85`; sequences start at legacy max + 10,000,000 (configurable placeholder); `suppression_policy` seeded; migrations run forward from empty against Testcontainers Postgres 17; `drizzle-kit check` clean; seed creates a whitelisted officer for local login. Land as two commits: tables, then partitioning | done |
| FE-10 | S-031s TipTap 3 legacy-HTML import spike | `ux/editor-survey.md` (exit criteria), `notes/fullstack-engineer-editor-notes.md`, UX-7 checklist, `legacy/frontend/src/components/common/rich-text-editor/**` incl. `test-utils/htmlFromWord/` | spike code under `apps/web` (or `packages/*`), report `docs/rewrite/notes/fullstack-engineer-s031s-spike-report.md` | Every Word fixture + ≥ 20 bodies loaded into TipTap 3 and serialised back; report lists every diff per fixture, classified (cosmetic / meaning-changing / dropped); states plainly that real stored bodies were not available (Q-021) and how many synthetic bodies were used; recommendation accept/reject TipTap; reviewed by UX-8 | done (TipTap accepted, D-042) |
| FE-11 | Address review findings | SA/IE/UX review messages | fix commits | Every finding fixed, or disputed in writing to PM with reasons | done (deferrals listed in FE report) |
| FE-12 | Local run guide | all of the above | `README.md` (Local development section) | A new engineer can go from clone to logged-in local stack and see a test email; commands verified by running them | done (login waits for S-010) |

## system-architect (reviews code fit)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-7 | Write review checklists before code lands | `architecture.md` §4.1, §4.2, §5, ADR-0001..0004 | `docs/rewrite/notes/system-architect-sprint1-checklists.md` | Checklist A (S-001: route() fields, enforcement test, error shapes, redaction paths, module boundaries, tx-first writes, one config schema); checklist B (S-003: table by table from §5.1, partitions, indexes, sequences, policy seed) | done |
| SA-8 | Review S-001 commit range | FE-7 commits, checklist A | message to engineer + PM; log in checklist file | Every checklist item pass/fail with file:line | done |
| SA-9 | Review S-003 commit range | FE-9 commits, checklist B | same | Same; mismatches with §5 resolved by code fix or by an architecture.md edit you make | done |
| SA-10 | Cross-review infra-expert's compose/CI findings | IE-8/IE-9 findings | message to infra-expert + PM | Agree or disagree per finding with reasons | done |
| SA-11 | Keep architecture.md in step | anything the build changed | `architecture.md` + review log | Docs match the code at sprint end; deviations logged | done |

## infra-expert (reviews compose/CI parity)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| IE-7 | Write parity checklist before code lands | `infra.md` §4.2, §5, §12, FE-5 compose list | `docs/rewrite/notes/infra-expert-sprint1-checklist.md` | §12 points 1-7; CI (no static AWS keys, OIDC later, token as secret, `drizzle-kit check`, Testcontainers); Dockerfile (BuildKit secret, non-root, one image for api+worker) | done |
| IE-8 | Review docker-compose + Dockerfile range | FE-8 commits | message to engineer + PM; log in checklist | Pass/fail per item with file:line; run `docker compose config` to check it parses | done |
| IE-9 | Review CI workflow range | FE-7 CI commits | same | Same | done |
| IE-10 | Cross-review architect's S-003 findings for RDS ops fit | SA-9 findings, migrations | message to system-architect + PM | Partitions, pg_partman maintenance, `ALTER ROLE` timeouts, IAM-auth readiness checked | done |
| IE-11 | Keep infra.md §12 in step | final compose | `infra.md` §12 + review log | Matches the built compose | done |

## ux-designer (reviews the editor spike)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-7 | Editor acceptance checklist, before the spike report | `ux/editor-survey.md` §2, §3 exit criteria, D-030, `ux/accessibility.md`, `ux/components.md` | `docs/rewrite/ux/editor-spike-checklist.md` | Numbered, testable items the report must answer (what an officer must see preserved, what may change, what triggers the D-030 read-only fallback); sent to engineer | done |
| UX-8 | Review S-031s report | FE-10 report + diff listing | message to engineer + PM; verdict appended to checklist file | Each checklist item pass/fail; accept/reject recommendation with reasons | done |
| UX-9 | Buildability of the D-030 fallback | FE-10 findings | `ux/` updates if needed | Read-only preview + "what was dropped" list wireframed or confirmed against spike reality | superseded by D-043 |
| UX-10 | Web skeleton a11y baseline check | FE-7 `apps/web` | message to engineer + PM | `lang`, page title, skip link, focus outline, error page per `accessibility.md`; findings or pass | done |
| UX-11 | Keep ux/ docs in step | spike outcome | `ux/editor-survey.md` | Survey reflects the spike verdict | done |

---

# Rewrite Plan v1 (done)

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

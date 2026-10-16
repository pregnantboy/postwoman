# Launch note (formerly the migration and cutover plan, SA-5)

Owner: system-architect. Status: **migration plan superseded by D-045 (2026-10-16)**. Postwoman is a
brand-new app with its own empty database. No legacy data is ported, legacy links and API keys are out
of scope, and legacy hostnames stay with legacy. The full migration plan (v1-v4: data mapping, pilot,
T0 runbook, deltas, rollback, decommission) is in git history up to commit `39d06a0`. It is not to be built.

## What launch still needs

| Item | Notes | Story |
|---|---|---|
| New AWS accounts and infra | Built by the human in Pulumi from `infra.md` (D-018) | S-006 |
| SES production access and quota | Requested early for prod and staging. A new account starts with a modest quota that grows with sending history, so the limiter rate is config (D-028). Go-live criterion: the granted quota covers the expected peak (Q-012) | S-006 |
| Agency custom From domains | DKIM is per AWS account, so every agency verifies its domain again in Postwoman's SES account (3 Easy DKIM CNAMEs; own MAIL FROM subdomain if used). No sending authorization from legacy (D-045). Postwoman's verification job shows status in the admin console | S-113 |
| Own primary hostname | Q-009, narrowed by D-045 to Postwoman's hostname and its DNS owner. Every link Postwoman sends uses it, so it must not change after launch. CNAME/ALIAS to the ALB, never A records; DNS-only if the zone is on Cloudflare | S-006 |
| Agencies, domain whitelist, first admin | The database starts empty, so before the first officer login an admin must create agencies and the email-domain whitelist (G-02 admin console), and the first admin user is created by a one-off, audited bootstrap step. *Open with PM: whether agencies/domains are seeded from an ops-maintained list rather than typed in.* | S-090, S-111 |
| Transactional API integrators | Same `/v1/transactional/email` request/response contract (S-082). Integrators get a new Postwoman API key and change the base URL; legacy keys are not accepted | S-080, S-082 |
| Go-live and rollback runbook | Go-live: deploy, smoke tests (officer login, test send, transactional send, unsubscribe, protected unlock, attachment download), then open logins. Rollback: switch Postwoman off; legacy is unaffected and nothing needs copying back | S-111 |

Below the MVP cut line (D-045): pilot (S-114) and sunset notices (S-112).

## Review log

| Date | Reviewer | Concern | Outcome |
|---|---|---|---|
| 2026-10-15 | infra-expert IE-5, IE-6 | Feasibility of the migration plan | Applied in v3 (history) |
| 2026-10-16 | product-manager / human (D-043, D-044) | No campaign migration; link artefacts only | Applied in v4 (history) |
| 2026-10-16 | human (D-045) | Brand-new app, no data ported | Plan superseded; cut to this launch note |

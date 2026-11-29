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
| Sender address | All mail goes from one Postwoman sender address on Postwoman's own domain, with the officer's display name and reply-to (D-052). That one domain needs DKIM, SPF, DMARC and a custom MAIL FROM in the new SES account. Agency custom From domains (S-090, S-113) are below the cut line | S-006 |
| Own primary hostname | Q-009, narrowed by D-045 to Postwoman's hostname and its DNS owner. Every link Postwoman sends uses it, so it must not change after launch. CNAME/ALIAS to the ALB, never A records; DNS-only if the zone is on Cloudflare | S-006 |
| `files.` and `guide.` hostnames | Two CloudFront hostnames under the app host (D-163, arch §9). `files.<app host>` serves uploaded images inside sent emails, so like the primary hostname it must not change after launch; config `FILES_PUBLIC_ORIGIN` is its bare `https:` origin. `guide.<app host>` serves the docs site (S-103); config `GUIDE_URL` points at it | S-006, S-103 |
| Docs site before api and worker (D-206; go/no-go for S-111) | Reminder emails link to `${GUIDE_URL}/api/keys/#rotate` and can't be fixed once sent. In prod the `guide` CloudFront distribution and a docs deploy that has `/api/keys/#rotate` go live **before the first api and worker deploy**, with `GUIDE_URL=https://guide.<app host>` (PM ruling, 2026-11-29; infra.md §13). If that slips, the `api-key-expiry` job stays off until the guide is live. The config default is the legacy guide, which lacks the path; production refuses to start without an explicit `GUIDE_URL` | S-081, S-103, S-111 |
| First login | None needed: any `.gov.sg` address can sign in by OTP and its user row is created then (D-052). No agencies, whitelist or admin user to seed | S-010 |
| Transactional API integrators | Same `/v1/transactional/email` request/response contract (S-082). Integrators get a new Postwoman API key and change the base URL; legacy keys are not accepted | S-080, S-082 |
| Singpass-verified email (ADR 0006) | Production Singpass Login app approved with the `user.identity` scope, JWKS registered, key account and keys in place before launch. Legacy's password-protected links stay on legacy until it is switched off; Postwoman has no password type (D-177), so nothing moves | Singpass epic |
| Go-live and rollback runbook | Go-live: deploy, smoke tests (officer login, test send, transactional send, unsubscribe, Singpass-verified open with a staging Singpass test account, image and attachment upload reaching `ready` through GuardDuty, the image loading from `files.`, attachment download through `/a/:id`, the landing page's Guide link reaching `guide.`), then open logins. Rollback: switch Postwoman off; legacy is unaffected and nothing needs copying back | S-111 |

Below the MVP cut line: pilot (S-114) and sunset notices (S-112) (D-045); custom From addresses (S-090), agency DKIM (S-113), admin console (S-091, S-092) (D-052).

## Review log

| Date | Reviewer | Concern | Outcome |
|---|---|---|---|
| 2026-10-15 | infra-expert IE-5, IE-6 | Feasibility of the migration plan | Applied in v3 (history) |
| 2026-10-16 | product-manager / human (D-043, D-044) | No campaign migration; link artefacts only | Applied in v4 (history) |
| 2026-10-16 | human (D-045) | Brand-new app, no data ported | Plan superseded; cut to this launch note |
| 2026-10-16 | human (D-052) | One sender, any .gov.sg login, no admin | Sender and first-login rows rewritten; agency DKIM below the cut line |
| 2026-11-24 | human (D-177, D-178) | Password-protected email replaced by Singpass-verified email | Smoke test and Singpass row updated (ADR 0006) |
| 2026-11-29 | system-architect SA-72 (D-163, D-206) | Wave 3 adds two hostnames and a docs link in system email | `files.`/`guide.` row, D-206 launch gate, smoke test extended |

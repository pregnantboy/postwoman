# ADR 0003: Mailing lists, two suppression scopes (list and officer), global blacklist

- Status: accepted (2026-10-16). Direction decided by the human (D-013). The Q-008 defaults were
  confirmed by the human in D-036: list and officer scopes, enforced, email-only. The legacy-import part
  of D-036 is superseded by D-045 (no legacy data, no legacy links; amended 2026-10-16). Originally proposed 2026-10-15.
- Owner: system-architect. Reviewers: fullstack-engineer (FE-2), product-manager
- Related: `docs/rewrite/architecture.md` sections 5.1, 5.3, 6.1, 9

## Context

- Legacy unsubscribe does not stop future sends. The email enqueue SQL only excludes `email_blacklist`
  (`legacy/backend/src/database/migrations/20210501133459-create-enqueue-messages-email-function.js`).
  `unsubscribers` is per campaign and only feeds stats, export and a weekly "use your judgment"
  digest (`legacy/backend/src/email/services/email-stats.service.ts`,
  `legacy/sst/packages/functions/src/cron-jobs/unsub-digest/helper.ts`).
- The human decided that unsubscribe is per **mailing list** and stops future sends to that list,
  with RFC 8058 one-click (D-013).
- PM default (revised): an unsubscribe from a **one-off CSV campaign** suppresses future one-off
  campaigns from the **same officer**. Legacy traffic is almost all one-off CSV, so advisory-only
  would leave most unsubscribes ignored (fullstack-engineer). Confirmed by the human (D-036). The
  scope stays data, not code (D-033).
- Lists belong to the creating officer. Teams are post-MVP but must not be blocked (D-014).
- Postwoman is email only (CLAUDE.md rule 4), so suppression is email-only.
- Legacy "lists" (2022-2023) were saved CSV files with no members or suppression, removed without a
  recorded reason (architecture 5.3).
- The global blacklist must also include complaints, which legacy misses (D-006; `legacy/backend/src/email/utils/callback/parsers/ses.ts`).

## Decision

1. **Lists are first-class data:** `mailing_lists` + `mailing_list_members(list_id,
   recipient_normalised, params)`, owned by `owner_user_id`, with a nullable `team_id` reserved.
   Members are added by CSV import (same validation and dedupe as campaigns), and can be removed or exported.
2. **A campaign targets either a list or a one-off import** (`campaigns.target_type`).
3. **One `suppressions` table with a scope:** `(scope_type, scope_id, recipient_normalised,
   source_campaign_id, reason, via, created_at, lifted_at)`.
   - List campaign unsubscribe -> `('list', mailing_list_id)`.
   - One-off campaign unsubscribe -> `('officer', owner_user_id)`.
   - Future `('team', team_id)` or `('agency', agency_id)` scopes are new values, not new tables.
4. **The mapping is data.** `suppression_policy(campaign_target_type, records_scope, enforced)`
   decides which scope an unsubscribe is written to, and whether it is applied. Default rows:
   `list -> list, enforced`; `import -> officer, enforced`. Setting `enforced = false` for `import`
   restores the legacy advisory behaviour without a release. Every change is audited.
5. **Applied once, at materialisation** (send or scheduled start), never at upload. So an unsubscribe
   that arrives between scheduling and sending still counts. The `deliveries` insert anti-joins:
   1. `email_blacklist` (global: hard bounce, complaint, manual), always; it also applies to transactional email.
   2. `suppressions` where `(scope_type, scope_id)` = the campaign's enforced scope and `lifted_at IS NULL`.
   It's one join on `(scope_type, scope_id, recipient_normalised)` with a partial index. Skipped
   recipients are kept as rows with `skipped_blacklisted` / `skipped_unsubscribed`, so counts and
   reports explain them. The review step (D-008) shows them before send, counted against the same scope.
   **Sprint 6 note (SA-35, 2026-10-28):** as built, materialise inserts only eligible rows
   (`recipients.eligibleRecipients`, D-098 (4)); skipped recipients are not yet written as `skipped_*` rows. The
   report half of S-053 waits for S-062, and that story must add them at materialise (status `skipped_*`, no chunk
   job, counted in the shards' existing `skipped_*` columns), so the report shows who was skipped *at send time*
   rather than a later live join.
6. **Scope is not cross-applied:** a list unsubscribe doesn't suppress the officer's one-off
   campaigns, and an officer-scope unsubscribe doesn't suppress the officer's lists. This is
   predictable for officers; widening it is a policy change.
7. **Links:**
   - Emails carry `/unsubscribe?t=<token>`. The token is **opaque**: AES-GCM encryption of
     `(version, scope_type, scope_id, source_campaign_id, recipient_normalised)` under a dedicated key.
     It can't be forged or moved to another address or scope, and unlike legacy's link (`r=<email>`) it
     puts no email in URLs or edge logs.
   - Headers: `List-Unsubscribe: <https://.../unsubscribe/one-click?t=...>` and
     `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058). One-click is a no-UI POST
     (`via='one_click'`). The browser link opens the page with reason and "subscribe me back"
     (sets `lifted_at`) (F-55).
   - **Amended by D-147 (2026-11-03, SA-53 §3-§4):**
     - One URL, `/unsubscribe?t=`, goes in the footer and in `List-Unsubscribe`. A GET renders a plain-HTML page from the
       api and changes nothing. A POST with the page's `action` field is `via='link'`; any other POST body is RFC 8058
       one-click.
     - The token is `keyId | iv | AES-256-GCM(JSON {scope, scopeId, campaignId, deliveryId, recipient})`, base64url,
       with **no expiry**. The key id lets old keys keep verifying after a rotation.
8. **Officer controls:** officers see suppressed recipients per list and for their one-off campaigns,
   with reason and date. They cannot lift a suppression the citizen created. Only the citizen can,
   via "subscribe me back". The weekly digest (F-56) lists new suppressions per scope.
9. **Identity:** `recipient_normalised` = trimmed and lowercased email, the same as the blacklist and
   imports (FE-1 2.4).

## Alternatives considered

- **List scope only, one-off campaigns advisory** (earlier PM default): leaves most unsubscribes
  ignored, because legacy usage is mostly one-off CSV. Replaced by the officer scope.
- **Global or per-agency opt-out:** strongest for citizens, but it blocks unrelated service mail the
  citizen still needs. Not chosen by the human. Still possible later as a scope value.
- **Separate tables per scope** (`list_unsubscribes`, `campaign_unsubscribes`): two joins and two
  code paths, and each new scope needs a new table. Rejected in favour of one table plus a scope column.
- **Hard-coded scope rules:** the human may still change the default. Rejected; the scope is data.
- **Suppress at upload:** misses late unsubscribes. Rejected.

## Consequences

- Unsubscribes now change who receives mail for almost all traffic. Imports must never re-add a
  suppressed recipient silently. The review screen shows them as suppressed.
- An officer can't route around their own officer-scope suppressions by uploading a new CSV, which is
  the point. They can still reach the citizen through a list (separate scope) if the citizen is on it.
  The review screen should make that visible (ux-designer).
- No legacy `unsubscribers` are imported (D-045), so suppressions start empty.
- Teams (G-01): a team-owned list uses `('list', id)` unchanged. A team-wide scope is one policy row
  plus one scope value.
- Gmail/Yahoo bulk-sender one-click requirements are met for new mail.

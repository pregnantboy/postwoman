# ADR 0004: Versioned compatibility for legacy unsubscribe links, protected email, attachments and API keys

- Status: **superseded by D-045 (2026-10-16)**: Postwoman is a brand-new app; legacy links and API keys are out of scope and no legacy data is ported. Kept for the record; nothing below is to be built. Previously accepted (2026-10-16, stack locked by D-037). Originally proposed 2026-10-15. Requirement decided (D-007)
- 2026-11-24 (D-177, ADR 0006): password-protected email itself is dropped. Legacy `/p/1/<uuid>` links never resolve on Postwoman; they work only on legacy until it is switched off.
- Owner: system-architect. Reviewers: fullstack-engineer (FE-2), infra-expert (IE-4, hostnames)
- Related: `docs/rewrite/architecture.md` section 9; `docs/rewrite/migration.md` (SA-5)

## Context

Citizens and agency systems hold artefacts issued by legacy that must keep working after cutover (D-007):

| Artefact | Legacy format | Source |
|---|---|---|
| Unsubscribe link | `<unsubscribeUrl>/v1?c=<campaignId>&r=<recipient>&h=<hex HMAC(algo, key, "campaignId.recipient")>`, default host `legacy.postman.gov.sg` | `legacy/worker/src/core/loaders/message-worker/email.class.ts`, `legacy/backend/src/core/services/unsubscriber.service.ts`, `legacy/backend/src/core/config.ts` |
| Protected email | `<protectedUrl>/1/<uuid>`; browser PBKDF2-SHA256 4000 iterations, AES-GCM, server compares `base64(sha256(derivedKey))` | `legacy/backend/src/core/services/protected.service.ts`, `legacy/frontend/src/services/crypto.service.ts` (FE-1 7) |
| Attachment link | `https://api.postman.gov.sg/v1/attachments/<uuid>/<fileName>`, unauthenticated | `legacy/backend/src/core/routes/common-attachment.routes.ts` |
| API key | `<name>_v1_<44 base64 chars>`; stored `name_v1_` + bcrypt(key, fixed `API_KEY_SALT_V1`) minus salt prefix | `legacy/backend/src/core/services/api-key.service.ts` |

Several of these are weak (4000-iteration KDF, inline attachments, secrets in URLs, the global API-key
salt). The rewrite must fix the weakness for new artefacts without breaking old ones.

## Decision

Every externally held artefact gets an explicit **version**. Postwoman **reads both v1 and v2 and only issues v2**.

1. **Unsubscribe:** `/unsubscribe/v1` validated with the migrated HMAC key and algorithm, using a
   constant-time compare that returns 400 on a length mismatch (legacy throws 500; FE-1 8). It records
   a `suppressions` row with `scope_type='officer'` for the legacy campaign's owner, `via='link_v1'`
   (legacy campaigns are one-off CSV; ADR 0003). Campaigns themselves are not migrated (D-043), so the
   owner comes from a `legacy_campaigns(id, owner_user_id, name)` map migrated for this purpose; the
   name feeds the weekly digest. A valid link whose `c` isn't in the map yet (only possible before the last T0 delta) shows "try again later" and logs an error; it never fakes success. Legacy would have failed on its foreign key (`legacy/backend/src/core/services/unsubscriber.service.ts`). `/unsubscribe/v2` per ADR 0003.
   v1 support is kept indefinitely (cheap, and old emails live in inboxes for years).
2. **Protected email:** `protected_messages.version` plus `kdf_params`. The v1 unlock path is a
   byte-compatible port with known-answer tests from legacy-encrypted fixtures. New campaigns write v2
   (D-023): the same browser-side model, **PBKDF2-SHA256 via WebCrypto at 600k iterations**, with the
   iteration count stored per message. It runs in a Web Worker pool with progress/ETA, because
   encryption is per row in the officer's browser (about 43 ms per row at 600k; fullstack-engineer
   measurement). Argon2id/WASM was rejected for MVP. Unlock is rate-limited: 5 failed tries per
   message, then a 15-minute lockout, plus per-IP limits. Protected messages are kept, not redacted,
   until a retention policy is set (D-029, Q-020).
3. **Attachments:** the legacy path `/v1/attachments/:id/:fileName` stays on the API host and
   redirects (302) to the new download host, which serves `Content-Disposition: attachment` and
   `nosniff` after the malware-scan check. Objects are copied with the same UUID keys.
4. **API keys:** `api_keys.scheme`. `v1` keys are verified with the legacy bcrypt-with-fixed-salt
   scheme. The salt moves to Secrets Manager. `v2` keys are `pw_<clientId>_<secret>`: lookup by
   the indexed `client_id`, then verify the 256-bit secret against `secret_hash` (SHA-256 is enough
   for a high-entropy secret). Same idea as useSend's keys (`reference/usesend/apps/web/src/server/service/api-service.ts`); no code reused. v1 keys expire
   naturally within 6 months (F-70). No new v1 keys are issued. The rotation reminders (F-71) point
   owners to v2.
5. **Legacy SMS/Twilio callbacks:** not carried over. Postwoman is email only (CLAUDE.md); legacy SMS sending stops at T-1d so its last status callbacks finish on legacy (D-032; migration.md §5.1).
6. **Hostnames:** links embed `legacy.postman.gov.sg` and `api.postman.gov.sg` (older mail may use
   `postman.gov.sg`). Whether Postwoman serves these hostnames directly or a redirect layer maps them
   is a human/PM decision, recorded in `migration.md`. The compatibility routes above work either way.

## Alternatives considered

- **Re-issue artefacts** (re-encrypt protected messages, rotate all API keys at cutover): impossible
  for protected email (server never sees passwords) and a forced breaking change for every agency
  integration. Rejected.
- **Keep legacy running for old links only:** keeps two systems and the legacy DB alive indefinitely.
  Rejected, except as a short cutover fallback (SA-5).
- **Serve v1 formats for new artefacts too** (no versioning): keeps known weaknesses forever. Rejected.

## Consequences

- Two code paths each for unsubscribe, protected unlock and API-key verification, each covered by
  known-answer tests against legacy-generated fixtures.
- Migration must carry `UNSUBSCRIBE_HMAC_*`, `API_KEY_SALT_V1`, the `protected_messages` table, the
  `legacy_campaigns` map and the attachment objects exactly (SA-5). Nothing else about legacy campaigns
  moves (D-043, 2026-10-16).
- Old weak artefacts stay valid. v1 API keys disappear within 6 months. v1 protected messages and
  unsubscribe links remain valid by design.

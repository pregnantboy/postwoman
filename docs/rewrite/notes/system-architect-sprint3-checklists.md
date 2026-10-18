# Sprint 3 review checklists (SA-17..SA-20)

Owner: system-architect-2. Date: 2026-10-18. Used for SA-18 (S-013), SA-19 (S-020, S-021, S-023),
SA-20 (S-030, S-031b save path).
Sources: `architecture.md` v4.4+ §4.2, §5.1 (campaigns changed at SA-17, see G0), §5.4, §8.2, §8.3;
backlog S-013, S-020, S-021, S-023, S-030, S-031b; D-022, D-024, D-048, D-052, D-057, D-059.

Same protocol as Sprint 2 (D-038): I review only the commits you send me; **pass**, **fail** (file:line
and the fix) or **n/a this range**. "Test" means a test in the range that fails if the behaviour breaks.
Int tests connect as `server_user`, as in Sprint 2.

---

## G0. Schema change decided at SA-17 (arch §5.1, before FE-20)

One new migration `0001` (0000 is applied in local volumes; don't edit it):

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| G0.1 | `campaigns` gains `version integer NOT NULL DEFAULT 1`, `updated_at timestamptz NOT NULL DEFAULT now()`, `sent_at timestamptz NULL` | arch §5.1 (SA-17) | | |
| G0.2 | Index `campaigns_owner_created_idx ON campaigns (owner_user_id, created_at DESC) WHERE deleted_at IS NULL`. No other new campaign index (filters and the sent sort run over one officer's rows) | arch §5.1 | | |
| G0.3 | `drizzle-kit check` clean; `server_user` grants unchanged (the matrix test still passes) | Sprint 2 E3 | | |
| G0.4 | `AUDIT_ACTIONS`: `campaign.template_saved` replaced by `campaign.renamed` (autosave writes no audit row, arch §8.3) | arch §8.3 (SA-17) | | |

## Checklist G: S-013 owner-only access (FE-19)

Legacy checks ownership only on PUT and DELETE (`legacy/backend/src/core/routes/campaign.routes.ts:69-80`),
answers **403** to another officer (`legacy/backend/src/core/middlewares/campaign.middleware.ts:230-246`,
which also tells them the campaign exists), and `POST /:campaignId/cancel` has no owner check at all (`:83`).

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| G1 | One owner-policy helper per resource type (campaign, mailing list, API key) in `apps/api`; it loads the row with `id = $id AND owner_user_id = $user AND deleted_at IS NULL` on the **writer** (arch §5.4: `canAccess` checks are writer reads) | arch §4.2, §5.4; backlog S-013 | | |
| G2 | Another officer's campaign, a deleted campaign and a non-existent id all get the **same 404** (same body, no "exists" hint). Test with two officers, for every campaign route in the range | backlog S-013; FE-19 DoD | | |
| G3 | The route-enforcement test fails if a route whose path has `:campaignId` (later `:listId`, `:keyId`) declares any policy other than the matching owner policy (`publicAccess` or `ownSession` included). Evidence: a test case registering such a route and asserting the check fails | arch §4.2, §8.1 | | |
| G4 | No check-then-act gap: a write to an owned row also carries `owner_user_id = $user` (and `deleted_at IS NULL`) in its own `WHERE`, so a row can't change owner or be deleted between the policy check and the write | arch §4.1 tx-first | | |
| G5 | Nested resources go through the parent: `email_templates` reads and writes are reachable only via an owned campaign; no route takes a template or child id that skips the campaign check | backlog S-013 | | |
| G6 | `:campaignId` is validated as a positive integer within `bigint` range; `abc`, `0`, `-1`, `1.5` and `99999999999999999999` give 400 or 404, never 500 | arch §4.2 | | |
| G7 | `team_id` is ignored by every policy this sprint (no team access, D-014) | D-014 | | |

## Checklist H: S-020 campaign list, S-021 create (FE-20)

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| H1 | Create: `name` trimmed, 1-255 chars (legacy `Joi.string().max(255).trim().required()`, `legacy/backend/src/core/routes/campaign.routes.ts:31`); `kind` `standard` or `protected`; status `draft`, `target_type` `import`; strict body | legacy; arch §5.1 | | |
| H2 | Create writes the `campaigns` row, an empty `email_templates` row (if the design makes one) and `campaign.created` (actor, ip, resource id; no message content) in **one `withTx`**. Test: a failure after the insert leaves no campaign and no audit row | arch §8.3; S-004 | | |
| H3 | Create answers 201 with the id and `version`; contracts in `packages/contracts` are the one shape used by api and web | arch §4.2 | | |
| H4 | List: `owner_user_id = $user AND deleted_at IS NULL` always; optional name search (`ILIKE` with `%`, `_` and `\` in the input escaped, so they match literally), status filter from the closed status set, sort `created` or `sent` (asc/desc; `sent` with NULLS LAST), page size capped (≤ 50) with a total | backlog S-020; legacy `legacy/backend/src/core/services/campaign.service.ts:200-260` (offset/limit 10, `iLike %name%`) | | |
| H5 | **Index used.** Test: with `SET LOCAL enable_seqscan = off`, `EXPLAIN` of the list query (default sort, and with a name search) shows `campaigns_owner_created_idx`. (Tiny test tables make the planner prefer a seq scan otherwise) | SA-17 DoD | | |
| H6 | List reads use `dbRead` (arch §5.4 reader table); create and the redirect to the Message step use the writer, so the new draft always loads | arch §5.4 | | |
| H7 | Sort and filter values come from a closed Zod enum, never interpolated into SQL; search goes through a bound parameter | arch §4.2 | | |
| H8 | Another officer's campaigns never appear in the list (test with two officers) | backlog S-013 | | |

## Checklist I: S-023 autosave and step navigation (FE-22)

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| I1 | Draft writes use the **version check** in arch §5.1: the request carries `version`; one conditional `UPDATE … WHERE … AND version = $version RETURNING version`; 409 `version_conflict` with the current version when the owner's row exists but moved on; 404 otherwise | arch §5.1 (SA-17) | | |
| I2 | Template save and the version bump are one transaction (`withTx`): `email_templates` update + `campaigns.version`/`updated_at` | arch §4.1 | | |
| I3 | Tests: two writers with the same version, exactly one wins and the other gets 409; a retry of a save that already landed gets 409, and the client then reads the draft, sees it matches, and carries on without telling the officer | arch §5.1 | | |
| I4 | Autosave requests don't extend the session: the save route is `touch: false` (D-059); test that a save leaves the idle expiry unchanged | D-054 (3), D-059 | | |
| I5 | Saves are debounced and serialised: at most one save in flight per campaign, the next one sends the version the previous returned | backlog S-023 | | |
| I6 | Drafts may be incomplete: autosave accepts an empty subject, body or from name and template syntax that doesn't parse yet; those become **blockers** on "Review and send", not save errors | backlog S-023 (J5) | | |
| I7 | No lost edits on reload: unsaved edits survive a reload. If they are kept in browser storage: `sessionStorage` (not `localStorage`), keyed by user and campaign, cleared on logout and after a successful save, because message bodies may be sensitive on a shared PC | FE-22 DoD; arch §8.2 | | |
| I8 | A 401 during autosave keeps the edits (I7) and sends the officer to login with `next` back to the step | arch §4.2 | | |
| I9 | Saves on a non-draft campaign (scheduled, sending, sent…) are refused (409 `not_editable`); only drafts are editable this sprint (legacy `canEditCampaign`, `legacy/backend/src/core/middlewares/campaign.middleware.ts:28-44`) | legacy | | |

## Checklist J: S-030 message fields and the S-031b save path (FE-21, FE-24)

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| J1 | **One allowlist.** The legacy `XSS_EMAIL_OPTION` (with D-048's `th` `colspan`/`rowspan`) and `xss@1.0.13` are ported into `packages/templating` and used by the api on save. `apps/web/src/editor/sanitise.ts` (today a test-only copy) is deleted or re-exports it, so the editor property test (T3) runs against the same allowlist the server applies | `legacy/shared/src/templating/xss-options.ts`; D-048; `apps/web/src/editor/sanitise.ts:3-4` | | |
| J2 | Server sanitises on every save: body via `filterXSS` with that option, subject via `replaceNewLinesAndSanitize` (legacy `legacy/backend/src/email/services/email-template.service.ts:178-179`); the stored value is the sanitised one | legacy; arch §8.2 | | |
| J3 | Tests: `<script>`, `onerror=`, `javascript:` hrefs, `style` with `expression(`/`url(` and an `<iframe>` are removed server-side even when the client is bypassed; editor output (including merged `th`/`td` tables and Word-paste fixtures) saves byte-identical. **Ruled 2026-10-18 (option a):** the editor's `onChange` emits `filterXSS(fromEditorHtml(…))` with the shared `@postwoman/templating` client, so the server's sanitise is a byte-for-byte no-op; tests: T3 and the corpus/Word fixtures assert `filterXSS(out) === out` (bytes), and loading a stored body then emitting it yields the same bytes (no phantom autosave on open) | D-048; S-031b AC | | |
| J4 | When sanitising leaves the subject or body empty, Review shows legacy's error: "Message template is invalid as it only contains invalid HTML tags!" (`email-template.service.ts:180-183`) | legacy | | |
| J5 | `reply_to`: trimmed, lower-cased, a valid email or null, defaulting to the officer's email (legacy `legacy/backend/src/email/routes/email-campaign.routes.ts:27-33`) | legacy; D-052 | | |
| J6 | `from_name`: display name only (D-052); no CR, LF, `<`, `>` or `"`, length-capped, so it can't inject or spoof a header; the From line is built by the providers module from `MAIL_FROM` and an encoded display name | D-052; arch §8.2 | | |
| J7 | `params[]` is derived on the server from the sanitised subject and body with the templating parser, never taken from the client | legacy `email-template.service.ts:177`; arch §5.1 | | |
| J8 | Body size has a stated cap enforced by the api (JSON limit or schema max), and the error says so | arch §4.2 | | |
| J9 | The `/editor` stand-in page is gone or needs a session | FE-21 DoD | | |
| J10 | The fixed sender shown on the page comes from the api (from `MAIL_FROM`), not a client constant (Q-027 open) | D-052 | | |

---

## Review log

| Date | Range | Story | Result | Findings sent |
|---|---|---|---|---|
| 2026-10-18 | `974368c` | S-013 | **No fails.** G4, G5, G0 n/a this range; 2 notes. At `974368c` in a clean worktree: lint, typecheck clean; 102 unit, 65 int tests green; my probe of bad ids all 400 | fullstack-engineer-2 + team-lead, 2026-10-18 |

### SA-18: S-013 (`974368c`)

| ID | Verdict | Evidence |
|---|---|---|
| G1 | pass | `apps/api/src/access.ts` `ownedBy` → `campaigns.campaignOwner`, `recipients.listOwner`, `identity.apiKeyOwner` (`packages/core/src/*/index.ts`), on `app.get('db')` = the writer (`apps/api/src/app.ts`); deleted counts as missing |
| G2 | pass | one `AppError(404, 'not_found', 'Not found')` for missing, other officer's and deleted; same single query in each case; `access.int.test.ts` (two officers; campaign, cancel POST, list, key; deleted) as `server_user` |
| G3 | pass | `apps/api/src/route.ts` throws at registration for a `:campaignId|:listId|:keyId` path unless `auth: 'session'` and the policy is in the `ownerPolicies` WeakSet (a hand-written `() => true` is refused); `app.test.ts` refusal cases. Note 1 |
| G4 | n/a | no writes to owned rows yet (FE-20/FE-22) |
| G5 | n/a | no template routes yet (FE-21) |
| G6 | pass | `idParam` `z.coerce.number().int().positive()`; my probe: `0`, `-1`, `1.5`, `99999999999999999999`, `9223372036854775808`, `1e30` all 400 (Zod 4 `int()` rejects unsafe integers) |
| G7 | pass | `access.ts` ponytail comment: `team_id` joins with teams (D-014) |

Notes (not blocking): (1) the WeakSet accepts any owner policy, so `ownCampaign` on a `:listId` route would register; it fails closed (no `campaignId` param, so 404), but a check that the policy's param is in the path would catch the mistake at boot. (2) A path with two owned params (e.g. `/campaigns/:campaignId/lists/:listId`) is checked by one policy only; none exists yet, so decide when the first one appears (a policy that checks every owned param in the path).

S-013 follow-up `88f7509`: G1 now `WHERE id AND owner_user_id AND deleted_at IS NULL` (`ownsCampaign`/`ownsList`/`ownsApiKey`), G6 capped at `MAX_SAFE_INTEGER` with a test. Pass.

### SA-19 part 1: S-020/S-021 (`8ff5075`, `22e9bd5`, `c60965f`, `b2b3e02`)

At `c60965f` in a clean worktree: lint, typecheck, `db:check` clean; 167 unit, 77 int tests green. **No fails.**

| ID | Verdict | Evidence |
|---|---|---|
| G0.1, G0.2 | pass | `0001_campaign_version.sql`: `version int DEFAULT 1 NOT NULL`, `updated_at`, `sent_at`, `campaigns_owner_created_idx (owner_user_id, created_at DESC NULLS LAST) WHERE deleted_at IS NULL`; no other index |
| G0.3 | pass | `db:check` clean; privilege matrix test unchanged and green |
| G0.4 | pass | `admin/index.ts` `campaign.renamed` replaces `campaign.template_saved` |
| H1 | pass | `apps/api/src/campaigns.ts` strict body, name trimmed 1-100 (D-065, deliberate change from legacy 255, `legacy/backend/src/core/routes/campaign.routes.ts:31`), kind `standard`/`protected`; draft + `import` |
| H2 | pass | `campaigns/index.ts` `createCampaign`: campaign, `email_templates` (reply-to = officer) and `campaign.created` (details: kind only) in one `withTx`; rollback test revokes INSERT on `audit_log` and finds no campaign or template |
| H3 | pass | 201 `{id, name, kind, version}`; shapes in `packages/contracts`, imported by web |
| H4 | pass | owner + `deleted_at IS NULL` always; `ILIKE` with `\`, `%`, `_` escaped (Postgres' default LIKE escape is `\`); closed enums; page size fixed at 10 (legacy), `count(*) OVER ()` total; sent sorts NULLS LAST both ways; tests `campaigns.int.test.ts:127-170` |
| H5 | pass | `campaigns.int.test.ts:171-203` captures the SQL the reader runs and EXPLAINs it with `enable_seqscan = off`: both plans use the index |
| H6 | pass | list on `dbRead`; create on the writer; the Message step loads from the writer (FE-21) |
| H7 | pass | sort/status via `ORDER` map and Zod enums; search is a bound parameter |
| H8 | pass | two-officer test |

Notes (not blocking): `ownsCampaign(db: Db, …)` accepts the reader type; taking `DbWriter` would make "owner checks on the writer" a type rule like `withTx`. A page past the end returns no rows and `total: 0` (ponytail comment); fine for MVP.

### SA-20 part 1: S-030 (`c496074`, `c56dd8a`), with the I and G items they carry

At `c56dd8a` in a clean worktree: lint, typecheck, `db:check` clean; 182 unit, 84 int tests green. **No checklist fails; 1 should-fix (NUL), J9 open, 1 deviation for PM.**

| ID | Verdict | Evidence |
|---|---|---|
| J1 | pass (server); editor switch open | `packages/templating/src/xss-options.ts` matches `legacy/shared/src/templating/xss-options.ts:33-108` line for line, plus D-048 `th` spans and one deviation: a style declaration containing `url(` is dropped (`css.onAttr`). I agree with it (legacy kept `background:url(…)`, which loads remote content when the mail opens); it changes the legacy sanitiser like D-048, so it needs a D-entry. `xss@1.0.13` and `mustache@4.2.0` pinned as legacy (`legacy/shared/package.json`). `apps/web/src/editor/sanitise.ts` still its own copy until fullstack-engineer-editor switches (checked in SA-20 part 2) |
| J2 | pass | `campaigns/index.ts` `saveMessage`: `filterXSS` on the body, `replaceNewLinesAndSanitize` on the subject (port of `legacy/shared/src/templating/template-client.ts:54-56`); sanitised value stored and returned |
| J3 | pass | int test (onclick, script, iframe, `javascript:` href, `background:url`, `th colspan`) + unit tests (`expression(`, editor-shaped HTML unchanged). Script text surviving as inert text is legacy `stripIgnoreTag` behaviour |
| J4 | pass (per D-067) | empty sanitised result is stored; the page shows the J2 error; Review blocker in FE-22 |
| J5 | pass (per D-067) | trimmed, lower-cased, blank → null (= officer); invalid kept, blocker later |
| J6 | pass for drafts; carried | CR/LF replaced, 200 cap. `<`, `>`, `"` are allowed in drafts (D-067); **carried to the send story**: the From display name is encoded (RFC 2047) or rejected at send, never pasted raw into the header |
| J7 | pass | `params` from `parseTemplate` on the stored (sanitised) subject + body; unparseable → `[]` |
| J8 | pass | 1,000,000-character cap with the message; express JSON limit above it; my probe: a 900k body saves |
| J9 | **open** | `apps/web/src/routes.tsx:111-112` `/editor` still public, pending the editor engineer |
| J10 | pass | `GET /api/campaigns/:id` sender from `MAIL_FROM` |
| I1, I2 | pass | one conditional `UPDATE … WHERE id, owner, deleted_at IS NULL, status = 'draft', version = $v RETURNING`, then the template update, in `withTx`; 404 / 409 `not_editable` / 409 `version_conflict` with `currentVersion`, `updatedAt` |
| I3 | pass (server) | int test: two writers same version → one 200, one 409; landed retry → 409; client half in FE-22 |
| I4 | pass | `touch: false`; test that the idle expiry is unchanged |
| I9 | pass | 409 `not_editable` on non-drafts; test |
| G4, G5 | pass | version `UPDATE` carries owner + `deleted_at IS NULL`; the template is written only after that row is locked in the same transaction; `getDraft` joins through the owned campaign |

Should-fix (fix now, small): **NUL characters give a 500.** My probe: `PUT …/message` with `bodyHtml` or `subject` containing `\u0000`, and `POST /api/campaigns` with such a `name`, all answer 500 (Postgres `text` can't hold NUL). Drafts take anything (D-067), so strip `\u0000` from subject, body and from name in `saveMessage`; reject it in the name schema (400). A test for each.

J3 ruling (2026-10-18): option (a) from the editor engineer. Byte identity can't hold with the browser serialiser alone (cssfilter rewrites `text-align: right;` as `text-align:right;`, xss writes empty attributes bare), and a byte difference between what the editor holds and what the server stores would make the autosave "already landed?" compare (I3) and every draft open see a change that isn't there. Sanitising in the editor makes them equal by construction; xss in the lazy editor chunk is an accepted cost. D-069 (2) already rules the multi-paragraph cell → `<br>` save shape.

### SA-19 part 2: S-023 client (`07aa090`)

At `07aa090` in a clean worktree: lint, typecheck clean; 183 unit, 84 int tests green (e2e:stack not re-run by me). **1 fail (I7 restore bypasses the version check), 2 should-fix.**

| ID | Verdict | Evidence |
|---|---|---|
| I3 (client) | pass | `useDraftSave.ts` on 409 `version_conflict` GETs the draft and compares through the same `@postwoman/templating` sanitiser and normaliser; equal → adopt version silently, else conflict state |
| I5 | pass | one pending change, 1 s debounce or blur, one save in flight, next sends the returned version; `useDraftSave.test.tsx` (maxInFlight 1, versions [1, 2]) |
| I6 | pass | `campaigns/blockers.ts`, shown on Review only (D-067) |
| I7 | **fail** | Storage is right (`sessionStorage`, `pw:draft:<userId>:<campaignId>`, cleared once saved and on sign-out). But restored edits are sent with the **freshly loaded** version: `CampaignLayout.tsx:71,75` merges `storedEdits(key)` over the server draft and `useDraftSave` flushes them with `draft.version`. If another tab or device saved between the edit and the reload (or the sign-in after a 401, I8), the restored fields overwrite that newer save silently, which is the last-write-wins D-064 rules out. Fix: store the base version with the edits (`{ version, edits }`), send restored edits with that version, so a newer save gives 409 and the D-064 conflict panel (with Copy) appears; test: tab B saves after tab A's edit, A reloads → conflict, B's text kept |
| I8 | pass, same fix applies | 401 → `/login?next=<step>`; edits kept in `sessionStorage` and saved after sign-in (inherits the I7 fix) |
| D-064 UI | pass | read-only fields, editor `inert`, banner focused, differing-fields panel with Copy, "Load the latest version" restarts from the server version; two-tab e2e |

Should-fix: (1) any error other than `version_conflict` retries every 5 s forever, including 404, 409 `not_editable` and 400 (e.g. the body cap); retry only network errors and 5xx, and show the failed state without retrying for 4xx. (2) The GET after a 409 uses `touch` (default true), so an autosave conflict check counts as officer activity; small, but it breaks D-059's rule; pass a `touch: false` read or a dedicated query flag. Note: when the server starts stripping NUL (SA-20 should-fix), `asStored` must strip it too, or a landed retry with NUL looks like a conflict.


Fix round `80f47f6` (2026-10-18): NUL stripped from every draft field in `saveMessage`, 400 in the name and search schemas, int tests (pass). J9 pass: `/editor` only with `VITE_EDITOR_HARNESS=1`, no route or chunk in production builds. Owner checks take `DbWriter` (pass). SA-18 note 1 deferred to the second owned route type (accepted: today it fails closed). I3 client compare now skips the sanitiser: body compared as is, which is right **only once the editor emits sanitised HTML** (J3 switch, pending from the editor engineer); subject with typed HTML may show a false conflict after a landed retry (ponytail, accepted). **I7 still fails** (not in this commit), and both SA-19 part 2 should-fixes are still open.

### SA-20 part 2: S-031b save path (`a8ab8f1`, `1fe8fa2`, `579cc66`, `552acec`, `1b051cb`, `bfa37eb`): **SA-20 closed**

At `bfa37eb` in a clean worktree: lint, typecheck clean; 186 unit tests green, including the 6 editor files (91 tests) run through the root `unit` project.

| ID | Verdict | Evidence |
|---|---|---|
| J1 | pass | `apps/web/src/editor/sanitise.ts` is now `emailTemplateClient.filterXSS` from `@postwoman/templating` (the api's own); no copy left |
| J3 | pass (option a) | `legacy-html.ts:82` `toStored = sanitise(fromEditorHtml(html))`, emitted by `RichTextEditor` `onUpdate`. `sanitise.test.ts` T3: 500 random documents, `sanitise(out) === out` bytes, > 10 with a spanned `th`; `resave.test.ts:52-75`: 43 corpus bodies `resave(once) === once` (no phantom autosave on open), `sanitise(once) === once`, canonical equal, no words lost; 19 Word fixtures same words, links, alignment, structure (except `tableMerged`, D-039), `resave` and `sanitise` byte-stable. Attack strings are server tests (SA-20 part 1) |
| J9 | pass | `/editor` only with `VITE_EDITOR_HARNESS=1` (`80f47f6`); `e2e/editor.spec.ts` builds the default bundle and asserts no `EditorPage` chunk |
| Save shapes | pass | image-only `<div>`, `<br>` cells (D-069 (2)), legacy table style on new rows/cells and re-spread widths (rewrites only `width:` inside the existing style), Word clean-up, image "Link to" as `<a><img data-link></a>`: all inside the allowlist, proven by T3 and the corpus running through the shared sanitiser |

This also discharges the FE-22 dependency noted at `80f47f6`: the editor emits sanitised HTML, so the client's direct body compare (I3) is exact.

Re-check `f367502` (2026-10-18): **SA-19 closed.** At `f367502` in a clean worktree: lint, typecheck, `db:check` clean; 187 unit, 86 int tests green.

| ID | Verdict | Evidence |
|---|---|---|
| I7, I8 | pass | `useDraftSave.ts` `StoredEdits { version, edits }`; restored edits start from the stored base version, so a newer save elsewhere gives 409 → landed check → D-064 panel; e2e "edits restored after a reload keep their base version" (A's PUTs aborted, B saves, A reloads, banner + A's text in the panel, "Load the latest" shows B's) |
| Should-fix 1 | pass | auto-retry only for network errors, 5xx, 429; other 4xx wait for "Try again"; unit test (400 tried once, nothing in 30 s) |
| Should-fix 2 | pass | `GET /api/campaigns/:campaignId` `touch: false`; page loads and the 409 re-read aren't activity, D-059 pings still are |
| Conflict panel | pass | the unsaved body is rendered with `dangerouslySetInnerHTML` only after the shared `filterXSS` (`CampaignLayout.tsx:286-289`), lazily imported |

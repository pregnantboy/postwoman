# Wave 2 lists note: mailing lists and list campaigns (SA-59)

Owner: system-architect. Cross-review: infra-expert (IE-54). Rules on: `main` (PM-11). Builds: fullstack-engineer-2 (FE-112, FE-114,
FE-116). Stories: S-042, S-043. Inputs: ADR 0003, arch §5.1, §6.1, D-013, D-014, D-024, D-152, D-153 (a)(b), `0000_init.sql`.
Status: **draft, revised after IE-54 (281bd97) and the engineers' reviews (2026-11-19)**, awaiting the PM's ruling. ADR 0003 is not amended: nothing here contradicts it.

## 1. What legacy did (M-01 history)

- Legacy "lists" (2022-2023) were saved CSV files: `lists(s3key, etag, filename, channel)` shared through `user_lists`, plus a
  campaign flag `should_save_list` (`legacy/backend/src/database/migrations/20220916073818-create-lists.js`,
  `20220916073818-create-userlists.js`, `20221005155310-add-should-save-list-col.js`). No members, no suppression. All three were
  dropped on 2023-07-10 (`20230710095720-remove-managed-list.js`); the repo doesn't say why (arch §5.3). The frontend class is
  `legacy/frontend/src/classes/List.ts`. There is nothing to port: M-01 is new scope (D-013), so this note designs it fresh.
- Legacy unsubscribes never stopped a send (ADR 0003 context). Wave 1 fixed that for one-off campaigns with the officer scope.

## 2. Postwoman today

- Tables exist and are unused (`0000_init.sql:203-220`): `mailing_lists(id, owner_user_id, team_id, name, member_count,
  created_at, deleted_at)`, `mailing_list_members(list_id, recipient_normalised, params, added_at, source_import_id)` with PK
  `(list_id, recipient_normalised)` and `ON DELETE CASCADE` from the list; `campaigns.target_type`, `mailing_list_id` with the
  check `(target_type = 'list') = (mailing_list_id IS NOT NULL)` and `protected → import` (`0000_init.sql:31-33`); `imports` may
  belong to a list (`imports_target_check`, `0000_init.sql:200`); `suppression_policy` already has `list → list, enforced`.
- `ownsList` and the `ownList` access policy exist (`packages/core/src/recipients/index.ts:15-21`, `apps/api/src/access.ts:24`).
- The audit actions `list.created`, `list.members_imported`, `list.member_removed`, `list.deleted` exist
  (`packages/core/src/admin/index.ts:28-31`).
- **The skip rule is hard-wired to the officer scope.** `suppressionJoins` joins `scope_type = 'officer'` and checks the
  `import` policy row (`packages/core/src/recipients/review.ts:20-25`); `classifiedRows`, `eligibleRecipients`,
  `materialisedRecipients` and Resume's `requeueBatch` all go through it (`delivery/materialise.ts:153-178`). The send job mints
  every token with `scopeType: 'officer'` (`packages/core/src/delivery/send.ts:172-174`).
- **Runs need an import.** `campaign_runs.import_id` is `NOT NULL` (`0007_send.sql:1`); `deliveries` is unique on
  `(first_run_id, import_row_no, queued_at)`; materialise keysets on `import_rows.row_no`; Resume orders by `import_row_no`; the
  report's Row column and redaction both read `import_rows`.

## 3. The one design choice: a list campaign's snapshot is an import

At send start, the list's members are copied into a new `imports` row of the campaign (its "snapshot"), with `import_rows`
numbered `1..n`. From then on a list campaign is a one-off campaign whose rows came from the list instead of a CSV: materialise,
chunking, Resume, the report, redaction and the run's `import_id NOT NULL` all work unchanged. Only two things differ: the
scope (list, not officer) and where the rows came from.

Alternatives considered: (a) materialise straight from `mailing_list_members`: batches are separate transactions, so an
upload landing mid-materialise would shift row numbers and mix old and new members; Resume and the report would need a second
code path. (b) A new `run_members` table: the same copy, plus a second classification and report path. Rejected for both.

## 4. Schema changes for `0012` (fullstack-engineer-2)

```sql
ALTER TABLE mailing_lists ADD COLUMN version integer NOT NULL DEFAULT 1;          -- bumped by every apply (§6)
ALTER TABLE mailing_lists ADD COLUMN columns text[] NOT NULL DEFAULT '{}';       -- union of members' param keys, for the field check
ALTER TABLE mailing_lists ADD COLUMN empty_counts jsonb NOT NULL DEFAULT '{}';   -- per column, members with it blank
ALTER TABLE mailing_lists ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE mailing_lists ADD CONSTRAINT mailing_lists_name_check CHECK (char_length(name) BETWEEN 1 AND 100);
CREATE INDEX mailing_lists_owner_idx ON mailing_lists (owner_user_id, created_at DESC) WHERE deleted_at IS NULL;

-- A list upload stages rows like a campaign upload; the snapshot is an import with no file.
ALTER TABLE imports ALTER COLUMN s3_key DROP NOT NULL;
ALTER TABLE imports ADD COLUMN source_list_id bigint REFERENCES mailing_lists(id);   -- set only on snapshots
ALTER TABLE imports ADD CONSTRAINT imports_source_check CHECK (num_nonnulls(s3_key, source_list_id) = 1);
-- Two shapes only: a campaign upload (campaign_id, s3_key), a list upload (mailing_list_id, s3_key), a snapshot
-- (campaign_id, source_list_id; never mailing_list_id).
ALTER TABLE imports ADD CONSTRAINT imports_snapshot_check CHECK (source_list_id IS NULL OR campaign_id IS NOT NULL);
ALTER TABLE imports ADD COLUMN list_version integer;   -- list uploads: the list version the diff was computed against
ALTER TABLE imports ADD COLUMN list_diff jsonb;        -- list uploads: §6 counts, written when the import turns ready
ALTER TABLE imports ADD COLUMN list_mode text CHECK (list_mode IN ('add','replace','remove'));  -- set by apply
-- imports.status gains 'applying' and 'applied' (list uploads only):
ALTER TABLE imports DROP CONSTRAINT imports_status_check;
ALTER TABLE imports ADD CONSTRAINT imports_status_check CHECK (status IN ('processing','ready','failed','superseded','applying','applied'));
-- imports.error gains 'list_changed' and 'too_many_members' (list uploads only); imports_error_check is a real
-- constraint (0004_malformed_csv.sql:3), so drop and re-add it with the two values.

-- Members page, newest first (UX-62): keyset on (added_at DESC, recipient_normalised), Previous/Next only.
CREATE INDEX mailing_list_members_added_idx ON mailing_list_members (list_id, added_at DESC, recipient_normalised);

CREATE INDEX campaigns_list_active_idx ON campaigns (mailing_list_id) WHERE status IN ('scheduled','sending') AND deleted_at IS NULL;
```

Nothing else changes: `mailing_list_members` and `suppressions` are used as they are. `team_id` stays reserved and is never
written (D-014): `ownList` checks `owner_user_id`; a team check would join it later.

## 5. Lists CRUD (officer-owned, Q-008a)

Routes (all `auth: 'session'`, `ownList` on `:listId`, writer reads per arch §5.4 except the index and member pages, which may
use the reader):

| Route | Does |
|---|---|
| `POST /api/lists { name }` | Create. Name trimmed, 1-100 characters (same rule as campaigns, D-065), not unique. Audits `list.created { name }` |
| `GET /api/lists` | The officer's lists, newest first: `id, name, memberCount, unsubscribedCount, updatedAt, columns, usedBy` (§9; `columns` lets the picker flag a list missing a message field) |
| `GET /api/lists/:listId/unsubscribed?after=` | The Unsubscribed tab: active `('list', id)` suppressions with `created_at`, the source campaign's name, `reason`, `reason_detail`; keyset pages on the scope index |
| `GET /api/lists/:listId` | Detail: the above, plus `columns`, `recentCampaigns` (last 5 by `sent_at`), `inUse` (scheduled or sending campaigns), and `applying: { importId, mode } \| null` (the list's import in status `applying`). The page polls the detail while `applying` is set, then reads `GET …/imports/:importId` for `applied` or the failure |
| `PUT /api/lists/:listId/name { name }` | Rename. Audited with a new action `list.renamed { name }` |
| `GET /api/lists/:listId/members?after=&q=` | Keyset pages of 50 by `recipient_normalised`; `q` is an exact address (no partial match, as D-087); each row says `unsubscribed` and `blacklisted` |
| `POST /api/lists/:listId/upload`, `POST /api/lists/:listId/imports { key, filename }` | §6 |
| `GET /api/lists/:listId/imports/:importId` | Import state and, once ready, its diff |
| `POST /api/lists/:listId/imports/:importId/apply { mode, version }` | §6 |
| `DELETE /api/lists/:listId` | §8 |

Members are added and removed only through §6 (paste or upload). There is no per-row edit: one path, one diff, one audit row.

## 6. Adding members: add, replace all, remove, with the diff before saving

**Paste and upload are one path.** The browser turns a paste (one address per line) into a one-column CSV with the header
`recipient` and uploads it exactly like a file. The server never sees a separate paste format.

1. **Upload.** `POST …/upload { filename, size }` returns a presigned PUT for `lists/<listId>/<uuid>.csv` (same caps and
   validity as campaign uploads, `apps/api/src/recipients.ts`; `isUploadKeyFor` gets a list twin). `POST …/imports { key,
   filename }` creates the `imports` row (`mailing_list_id`, `processing`) and enqueues `jobs:import` with the same job id rule.
2. **Check.** `runImport` runs unchanged up to the duplicate pass (same headers, validator, invalid and duplicate rules, 1M-row
   cap). For a list upload, the campaign flip (`import.ts:326-334`) is replaced by a list finish: in one transaction, read the
   list's `version`, compute the diff, write `list_diff` and `list_version`, set `ready`. No supersede: several uploads may be
   ready at once; only the first applied wins (step 4).
3. **Diff** (one query: valid, first-occurrence `import_rows` full-joined to the list's members on the address):
   `{ inFile, invalid, duplicate, new, changed, unchanged, notInFile, blacklisted, unsubscribed, resultAdd, resultReplace,
   resultRemove, newColumns, droppedColumns }`. `newColumns` = file columns the list lacks (add: they join the list, blank for
   existing members; replace: they are the list's); `droppedColumns` = list columns the file lacks (add: kept; replace: gone). `changed` = an existing member whose params differ. `notInFile` = members a replace would remove.
   `blacklisted` and `unsubscribed` (active `('list', listId)` suppressions) count addresses in the file, for information:
   they are still added, and stay skipped at send. `resultX` = the member count after each mode. The page shows the counts
   for the mode the officer picked; switching mode needs no new upload.
4. **Apply** (`POST …/apply { mode: 'add'|'replace'|'remove', version }`): the api checks the import is `ready` and the
   version matches the import's `list_version` (else 409 `list_changed`; the page re-uploads), sets `applying` and `list_mode`, audits, and
   enqueues `jobs:list-apply` (`jobId = list-apply-<importId>`). Result count over 1,000,000 is 409 `too_many_members` (D-022 cap).
   The job, **in one transaction**: lock the list `FOR NO KEY UPDATE` (it conflicts with another apply and with delete's
   `FOR UPDATE`, but not with send's `FOR KEY SHARE`, so a Send never waits behind a long apply and hits the api's 10 s
   lock timeout; the snapshot reads MVCC anyway); re-check `version = list_version` (else the import fails `list_changed`); then
   - `add`: `INSERT … ON CONFLICT (list_id, recipient_normalised) DO UPDATE SET params = mailing_list_members.params ||
     EXCLUDED.params, source_import_id = … WHERE (mailing_list_members.params || EXCLUDED.params) IS DISTINCT FROM
     mailing_list_members.params`: the file's columns update the member's, columns not in the file are kept, so a paste (no
     columns) changes nobody's fields; an unchanged member is not rewritten (a re-upload of the same 1M file writes no dead
     tuples; IE-54, fullstack-engineer-2);
   - `replace`: the list becomes the file: upsert with `params = EXCLUDED.params … WHERE mailing_list_members.params IS DISTINCT
     FROM EXCLUDED.params` (whole), then delete members not in the file;
   - `remove`: delete members whose address is in the file (params ignored);
   then `member_count`, `columns` (replace: the file's; add: the union; remove: unchanged), `empty_counts` (one aggregate pass
   over the list; **an absent key counts as blank**, since after an add older members lack the new columns), `version + 1`,
   `updated_at`; the import `applied`; delete its `import_rows` (staging only). The CSV is deleted when the check commits,
   as for campaign imports (`recipients/import.ts:282`), not at apply.
   On its last attempt a failed apply job fails the import `internal`, as `jobs:import` does (`apps/worker/src/jobs.ts:62`);
   the list is untouched because the work is one transaction. `list_changed` is an expected outcome and does not count in
   `job_failed`. Metrics `list_apply_ms` and `list_snapshot_ms` (rows and mode as properties; ids never dimensions; never the
   list name), alarm above 300 s (IE-54).
   **Uploads nobody applies** (`ready` list imports, up to 1M staging rows and a CSV each) are failed by the nightly redaction
   job after 7 days, which deletes their rows and object; an import is applied within minutes or not at all.
5. **Why one transaction.** A snapshot (§7) is one `INSERT … SELECT`, so it sees the list wholly before or wholly after an
   apply, never half. At the 1M cap the apply is a ~1M-row upsert, an estimated tens of seconds, inside worker-jobs' limits
   (statement 5 min, transaction 10 min, arch §5.2). **FE-114 measures it at 1M.** If it is over 60 s, the fallback is chunked
   transactions with the list marked busy, and the snapshot waiting for it; I'd only build that on the measurement.

**Uploads never resubscribe.** Membership (`mailing_list_members`) and suppression (`suppressions`) are separate rows. No list
code path reads or writes `suppressions.lifted_at`; only the citizen's "subscribe me back" lifts one (ADR 0003 §8). An
unsubscribed address re-added by add or replace is a member and is still skipped at send, Review and Resume. Removing and
re-adding a member doesn't lift it either, because the suppression is keyed by `(scope, address)`, not by membership.

## 7. List campaigns (S-043)

- **Choosing the target.** `PUT /api/campaigns/:id/recipients/target { type: 'import' } | { type: 'list', listId }`, drafts
  only, the list checked with `ownsList` (another officer's list is the same 404). Like `keep_duplicates`, an absolute write
  with no version bump (arch §5.1). A protected campaign can't target a list (D-024; the check constraint already refuses it:
  400 `list_not_allowed`). Switching to a list leaves the campaign's CSV import in place, so switching back needs no re-upload.
  Audited with a new action `campaign.target_set { type, listId }`.
- **Review for a list campaign** is live over the members, through the same skip rule with the list scope: `blacklisted >
  unsubscribed > ok`; no invalid or duplicate rows exist in a list. Counts, samples and Find read it; the field check reads
  `mailing_lists.columns` and `empty_counts`, so S-032's missing-column check works for lists (FE-113). Cost: one pass over
  the members, as Review already does over a 1M-row import.
- **The skip rule takes the scope.** `suppressionJoins(address, scope)` where `scope = { target: 'import', id: ownerId } |
  { target: 'list', id: listId }` joins `suppressions` on `scope_type = (records_scope of that target's policy row)` and
  `scope_id`, and checks that row's `enforced`. One function, still shared by Review, materialise and Resume (SA-57). The run
  query in materialise and in the send job gains `c.target_type, c.mailing_list_id`.
- **One lock order everywhere** (fullstack-engineer's review): flip lock `(4002, campaign)` → campaign (`FOR UPDATE` in
  send and schedule, `FOR NO KEY UPDATE` elsewhere) → list → run → deliveries. D-152's "campaign first" holds; the flip lock
  comes before the campaign because `startSend` and the import flip already take it first.
- **Snapshot at send start.** The send transaction (and the scheduled start, SA-60, which enters through the same lock
  sequence) takes the flip lock, the campaign, then the list `FOR KEY SHARE`, refuses a deleted list (409 `send_blocked`
  with `list_missing`), and
  inserts the snapshot import: `campaign_id`, `source_list_id`, `filename` = the list's name, `status 'processing'`, `s3_key`
  NULL. The run gets that `import_id`. Nothing is copied in the request.
  Materialise, first step: if the run's import is a `processing` snapshot, in **one transaction** taking flip lock → campaign
  `FOR NO KEY UPDATE` → run (the global order; taking the run first would deadlock with a second Send and Stop): `INSERT INTO import_rows (import_id, row_no, recipient_normalised, params) SELECT $imp,
  row_number() OVER (ORDER BY recipient_normalised), recipient_normalised, params FROM mailing_list_members WHERE list_id =
  $list`; set the import `ready` with `row_count`, `columns`, `empty_counts` copied from the list; mark the campaign's other
  imports `superseded` (one ready import per campaign stays true). A crash rolls it back and the redelivered job does it
  again. Then materialise continues exactly as today, with the list scope.
  **A snapshot is not a pending file:** `importState` (`recipients/index.ts:63-90`), `blockers.ts` and the send route's
  `pending` read skip imports with `source_list_id`, so the To section never shows a list as a file being checked.
  "Send start" means the start of sending: for a scheduled campaign, members added between scheduling and the start time are
  included.
- **Row numbers** of a list campaign are 1..n in address order. The report's Row column shows them; they mean "position in
  the snapshot", which is good enough to filter and sort.
- **Resume uses the snapshot** (the deliveries rows), re-checking the blacklist and list-scope unsubscribes like a CSV
  campaign. Members added after the start are not added by Resume, and members removed after the start are still retried.
  One rule for both target types: a campaign's recipients are fixed when it starts.
- **Will-receive and the allowlist** at send are computed over the live list with the same query as Review (so the confirm
  dialog's count matches the tiles). In `startSend`, a list campaign takes `willReceive`, `no_receiving_rows` and
  `not_allowlisted` from the members with the list scope, not from `state.ready` (which a list campaign doesn't have). One
  pass over up to 1M members under the locks, as a 1M import costs today; FE-114 times it and Review at 1M against the api's
  30 s statement timeout. The number sent can differ if the list changes before a scheduled start; the status page
  shows the run's own `recipient_count`.

## 8. Unsubscribe from a list email, and delete

- **Token.** The send job mints `scopeType` and `scopeId` from the campaign's policy row: `list → ('list', mailing_list_id)`,
  `import → ('officer', owner_user_id)`. `readToken` already accepts `'list'` (`suppression/token.ts:60`). The page, one-click,
  reason and resubscribe code take the scope from the token and need no change (`suppression/index.ts:24-75`).
- **Footer and page copy hook.** The page gets `scopeType`. Whether a list-scope unsubscribe needs different words is a
  copy question for the PM and ux-designer (Q-L1). The D-148 (2) sentence is true for both scopes as written, so it can stay.
- **Delete is blocked while in use.** `DELETE /api/lists/:listId`: in one transaction, lock the list `FOR UPDATE`, then 409
  `list_in_use { campaigns: [{ id, name, status, scheduledAt }] }` if any campaign with this `mailing_list_id` is `scheduled` or `sending`
  (and not deleted). If the lock waits past the lock timeout behind an apply (55P03), 409 `list_busy` "This list is being
  updated. Try again in a minute." Otherwise set `deleted_at`, audit `list.deleted { memberCount }`, and after commit enqueue
  `jobs:list-purge` (`jobId = list-purge-<listId>`) to delete its members in 10k batches. Suppressions of the list are kept,
  as redaction keeps them.
  Race: send and schedule lock the campaign, then the list `FOR KEY SHARE`, which conflicts with delete's `FOR UPDATE`. The
  later one waits; delete then sees the campaign `sending`, or send then sees `deleted_at`. Delete takes no campaign lock, so
  there is no cycle. (Status changes don't touch the FK column, so the FK's own lock doesn't cover this.)
- **A draft targeting a deleted list** gets the blocker `list_missing` on Review, test send and send; the officer picks
  another list or a CSV. Sent campaigns keep their `mailing_list_id` (soft delete) and their snapshot.
- **Stopped and halted campaigns** don't block delete (they are finished; Resume uses the snapshot and the list scope id,
  which stays valid after the list is deleted).

## 9. Counts at 1M members

- `memberCount` is the stored `member_count`, maintained by apply in the same transaction.
- `unsubscribedCount` = members with an active `('list', id)` suppression: `count(*)` over `suppressions` for the scope
  (the partial unique index `suppressions_active_key`) semi-joined to members on the PK. Cost follows the number of
  unsubscribes, not members, so the index page stays cheap. Computed on read, on the reader.
- `usedBy` on the index and detail: campaigns `scheduled` (with `scheduledAt`) or `sending` with this list (the new partial
  index), plus drafts targeting it (they don't block delete; the confirm names them, UX-62).
- The members page is keyset on the PK; Find is a PK lookup. The list detail never counts members live.

## 10. Audit rows (arch §8.3; details never hold an address)

`list.created { name }`, `list.renamed { name }` (new), `list.members_imported { importId, mode, added, changed, removed }`
(written by the apply route when it accepts, with the officer's IP; the counts are the diff's), `list.deleted { memberCount }`,
`campaign.target_set { type, listId }` (new). `list.member_removed` is unused (removal is a `remove` apply); delete it from the
union or leave it. `campaign.send_started` gains `listId` (null for CSV campaigns). The apply job and the purge job are system
steps and write no audit row (the officer's action is audited when the route accepts it).

## 11. Invariants for the checklist (section L)

- L1 A list upload never inserts, updates or lifts a row in `suppressions`; an unsubscribed member re-added by add or replace
  is still `skipped_unsubscribed` at the next send.
- L2 A list campaign's unsubscribe link writes `('list', mailing_list_id)`; a CSV campaign's writes `('officer', owner)`.
- L3 Review, materialise and Resume of a list campaign skip the same addresses (one `suppressionJoins` with the list scope);
  an officer-scope suppression does not skip a list member, and a list-scope one does not skip a CSV row (ADR 0003 §6).
- L4 A snapshot holds the list wholly before or wholly after any concurrent apply, and a Send during a long apply succeeds
  without waiting for it (two-connection tests). A delete waiting on an apply past the lock timeout is 409 `list_busy`.
- L5 Members changed after the start don't change who the run sends to, or who Resume retries.
- L6 Delete returns 409 while any campaign using the list is scheduled or sending; a delete racing a send never leaves a
  sending campaign on a deleted list (two-connection test).
- L7 Apply refuses a diff computed against an older list version (`list_changed`).
- L8 Another officer's list is 404 on every route, including `target` and Review.
- L9 Applying a 1M-row replace and snapshotting a 1M-member list each finish inside worker-jobs' timeouts (measured, FE-114).
- L10 The diff's `resultX` equals the member count after applying mode X.

## 12. Shared files this touches

`packages/core/src/delivery/materialise.ts` (snapshot step, scope in the run query), `packages/core/src/delivery/send.ts`
(token scope; fullstack-engineer's file: a two-line change, announced), `packages/core/src/campaigns/send.ts` (list lock,
snapshot import, `list_missing`), `packages/core/src/recipients/review.ts` (scope parameter), `packages/contracts/src/index.ts`,
`apps/api/src/app.ts`, `apps/worker/src/main.ts` (two new job handlers), `packages/core/src/db/migrations/` (`0012`).

## Questions for PM

- **Q-L1** Unsubscribe page copy for a list email: keep the D-148 (2) sentence for both scopes (my recommendation: it is
  accurate, and naming the list could show citizens an officer's internal list name), or a list-specific sentence?
- **Q-L2** A new list starts with no unsubscribes: an officer can re-upload the same addresses into a new list and reach
  people who unsubscribed from the old one. This is D-013's design (unsubscribe is per list). Accept for MVP (recommended), or
  show "N of these unsubscribed from your other lists" in the diff?
- **Q-L3** Members are fixed at the start: Resume doesn't pick up members added later, and still retries members removed
  later. Recommended as written (one rule for lists and CSVs); confirm.
- **Q-L4** Fields on add: the file's columns update an existing member's, and columns the file lacks are kept (so pasting
  addresses never blanks anyone's fields); "Replace all" makes each member exactly their row in the file. Recommended;
  confirm.

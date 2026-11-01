# PM-3: independent Envelope v4 review

Reviewed 2026-11-01 on `build/redesign`, against `b106de5..HEAD`, including the current working-tree versions of the requested surfaces. HEAD advanced during this shared-tree review (last observed `98af87d`); `UploadDialog.tsx` and `recipients/upload.ts` still had other agents' edits. This review changed only this report.

**Verdict: needs changes.** Six P2 findings below; no verified P0/P1 finding or bypass of the mass-send confirmation/acknowledgement. Findings are verified by tracing code, not by reproducing them in a browser. The suggested regression scenarios have not been run. The upload cancellation finding is an existing gap carried into v4, explicitly identified below.

Read: CLAUDE.md, the Build v4 task section, D-008/D-009/D-083–086/D-100–127, DESIGN.md, the redesign safety checklist, and the six requested mockups. Older backdrop markup in the dialog mockups was treated as illustrative under D-123, rather than as a competing campaign-page specification.

## Findings (severity order)

### 1. P2 — Lazy editor drops editing input and the first toolbar command

**Locations:** `apps/web/src/campaigns/MessageView.tsx:81–87`, `:237–269`; `apps/web/src/editor/RichTextEditor.tsx:192–196`.

The loading body's only input buffer accepts single-character keydown events without modifiers. It has no paste, composition, beforeinput, Enter or Backspace handling, and is not contenteditable. The placeholder toolbar wakes the editor but never records which command was pressed. Only the buffered string is replayed at the end.

**Scenario:** delay the editor chunk, focus the body and type `ab`, Backspace, `c`: the buffer replays `abc`, rather than `ac`. Pasting a prepared message before readiness is ignored. Clicking Image or Bold on the idle toolbar only loads/focuses the body; the requested action never runs. This affects cold/slow loads even though the fast printable-key test passes.

**Breaks:** D-121(1) and DESIGN.md “Before the editor loads”: first input and the pressed command must survive handoff.

**Fix:** preserve actual editing/paste/composition operations and the initiating toolbar command until readiness, then apply them once. A temporary editable surface with a lossless handoff is preferable to treating every interaction as an append-only character string. Add delayed-load checks for paste, Backspace/Enter and an initial toolbar action.

### 2. P2 — Editor readiness steals focus after the officer has moved away

**Locations:** `apps/web/src/campaigns/MessageView.tsx:70–74`; `apps/web/src/editor/RichTextEditor.tsx:192–196`.

Readiness always calls `typeAtEnd`, which unconditionally focuses the editor, including when there is no buffered input. Nothing checks whether focus is still in the idle editor or toolbar that initiated the load.

**Scenario:** focus the idle body with a delayed chunk, then Shift+Tab to Preview text and continue typing there. When the chunk finishes, focus jumps to the body and subsequent keystrokes go into the wrong field. The same mechanism can compete with a subsequently opened dialog's focus management; that modal interaction is **unverified**.

**Breaks:** D-108's accessibility requirement and DESIGN.md's keyboard order/handoff intent. The unconditional focus call is verified; browser/assistive-technology conformance is not certified by this review.

**Fix:** preserve buffered content separately from focus restoration. Move focus only if it still belongs to the loading surface (and no later interaction has moved it elsewhere). Test that readiness does not steal focus from Preview text.

### 3. P2 — Preview failure enables Send test instead of blocking it

**Locations:** `apps/web/src/campaigns/TestDialog.tsx:128–143`, `:164–173`, `:385–403`.

`problem` is omitted from `blockedBy`. On the initial preview failure, `loading = picking && !row && !problem` becomes false precisely because the request failed. With an otherwise ready draft, Send test therefore becomes available while the dialog says it cannot load the preview. The request can omit `rowNo`, making the server choose a row the officer has not seen. On row changes the old preview metadata is also retained while the new request is pending.

**Scenario:** open a ready campaign's Preview and test dialog and fail GET `/preview` with 503. The officer can press Send test while no row/letter has loaded; the POST proceeds with no row number.

**Breaks:** D-122(3), which explicitly includes preview load error among the states where Send test is unavailable; D-119's preview/test pairing.

**Fix:** make preview errors a described test blocker and distinguish loading/error/ready for the selected row. Only release the gate when the preview corresponding to that selection is ready. Clear or explicitly mark stale preview metadata on selection changes.

### 4. P2 — A test-blocked 409 can silently leave the same stale, enabled form

**Locations:** `apps/web/src/campaigns/TestDialog.tsx:199–202`; `apps/web/src/recipients/useRecipients.ts:32–54`; `packages/core/src/campaigns/test-send.ts:183–189`.

The new `test_blocked` handler discards the response's blockers, reloads the draft and calls `recipients.refresh()`, then returns without showing an outcome. That refresh does not reload counts when the ready import ID is unchanged. Thus even successful refresh requests need not produce the promised blocker note.

**Scenario:** another tab starts a replacement import after this dialog opens. The test POST returns `test_blocked/recipients_checking`, then the follow-up draft and recipient GETs fail. Both failures are swallowed, the server blocker is discarded, and the unchanged form offers another test with no explanation. A second code path exists when the initial preview fails (finding 3), the previously eligible rows become blacklisted, and a test without `rowNo` receives `no_receiving_rows`: refreshing the same ready import leaves its cached positive count intact even if those refresh requests succeed.

**Breaks:** D-122(4): show the returned blockers in the note and reload the draft; D-086(3): name the nobody-sendable blocker.

**Fix:** immediately retain/render the returned blockers, independently of refresh success, and explicitly refresh the review counts after this refusal. Keep the refusal visible until fresh state proves it resolved. Cover both unchanged-import counts and failed refreshes.

### 5. P2 — Cancel remains offered after import registration can no longer be cancelled

**Locations:** `apps/web/src/recipients/upload.ts:121–138`; `apps/web/src/campaigns/UploadDialog.tsx:237–240`; `apps/web/src/campaigns/CampaignLayout.tsx:185–199` and the upload leave dialog.

The store remains `uploading` during POST `/imports`, so both Cancel upload and “Leave and cancel the upload” remain available. Cancellation only sets a flag and aborts the already-completed PUT. Once registration has started, its successful response still returns `imported`, and the server can finish checking and activate that file.

**Scenario:** the PUT completes and `/imports` is delayed. Press Cancel upload (or confirm leaving and cancelling). The import still registers and can replace the previous recipient file despite the cancellation promise.

**Breaks:** the cancellation behaviour/copy in DESIGN.md Upload dialog and `campaign-v4.html`'s upload-leave state. **Existing gap, not newly introduced:** `b106de5`'s `RecipientsPanel.tsx` also kept cancellation available across registration. The added pre-POST cancelled check fixes only the earlier boundary.

**Fix:** end the cancellable phase before issuing registration and show a non-cancellable registering/checking state, with accurate leave copy. If cancellation after registration is a product requirement, it needs a server-side cancellation contract; another client-side flag check cannot undo a committed import. Test cancellation after the POST starts, not just before it.

### 6. P2 — Remembering addresses can turn a successful test into “Nothing was sent”

**Locations:** `apps/web/src/campaigns/TestDialog.tsx:185–207`, `:464`.

The successful test response is followed by an unguarded `localStorage.setItem` inside the same try/catch as the send. A storage exception skips `setLastTest` and the success result, and falls into the generic failure outcome that states “Nothing was sent.” Reading remembered addresses is already guarded; writing them is not.

**Scenario:** browser storage is full or unavailable, but the test-send POST succeeds. The email is sent and recorded by the server, yet the dialog reports failure and invites another test. This also leaves the local last-test indicator stale.

**Breaks:** D-084's accurate test result and D-110(3c)'s address-memory feature; the optional preference must not change the delivery result.

**Fix:** update the successful result independently and make address persistence best-effort in its own guarded block. Test a successful POST with `localStorage.setItem` throwing, asserting that success remains visible and no retry is suggested as an unsent test.

## Checked and sound within static-review limits

- The campaign page's live Send only opens `SendDialog`; the POST is inside that dialog. The dialog checks the acknowledgement before any request, resets it on open and server test refusal, and supplies `sendWithoutTest` only on the acknowledged path (`CampaignPage.tsx`, `SendDialog.tsx`).
- `withSavedVersion` flushes pending edits and rejects unsaved changes before versioned test/send requests. The mass-send transaction locks campaign/import state, checks already-sent before version conflict, recomputes blockers/eligibility and checks the test hash unless explicitly acknowledged (`CampaignLayout.tsx`, `useDraftSave.ts`, `packages/core/src/campaigns/send.ts`). No verified stale-message send bypass found.
- Send's timeout path retains the “we don't know” distinction; the server's one-shot status check protects a retry. Save failure has its separate nothing-sent copy. The summary contains campaign, sender, reply-to, subject, count/file and last test; irreversibility is beside the actions.
- The HTML preview uses an empty iframe sandbox and a dedicated CSP with no scripts/forms/connections. The idle body removes active elements and event attributes; saved body HTML passes the shared server sanitiser, which also rejects CSS `url(...)`. No new executable-HTML path was established in the inspected changes (`Preview.tsx`, `MessageView.tsx`, `apps/api/src/campaigns.ts`, `packages/templating/src/xss-options.ts`).
- App CSP changes match D-127: exactly the shared five image hosts, with font/connect/style policies otherwise retained. **Existing limitation:** the preview still allows `img-src https:` and server image-host enforcement is explicitly unfinished S-033 (`backlog.md:86`). This review does not claim that all preview images are confined to government hosts, or that third-party network traffic was tested.
- Remembered addresses are keyed by officer ID; clearing is wired to sign-out, timeout, 401 and sign-in. No cross-officer address lookup was found. This is code inspection, not a two-officer browser test.
- `runHasProblems` and `problemsSql` share the failed-status subset and integer 2% threshold; skipped rows remain in Failed but do not alone trigger problems (D-124). The page postmark and list badge read the server flag. The SQL parity integration test covers the relevant boundary cases, but was not executed here.
- Recipient counts, invalid-row details/download links, dedupe setting, missing/unused fields and review find remain present. Dialog headings and address/subject labels are explicit; modal containers use Radix, unavailable Send controls retain descriptions, review counts have a dialog-local status region, and list/review responsive table markup retains explicit roles. This is not a full WCAG audit; target geometry, contrast, actual focus trapping and screen-reader announcements remain **unverified**.

## Validation and limits

- PASS: `node node_modules/typescript/bin/tsc --noEmit -p apps/web/tsconfig.json`.
- PASS: `node node_modules/eslint/bin/eslint.js .`.
- PASS: `node node_modules/vitest/vitest.mjs run --project unit apps/web/src`: **20 files, 358 tests**.
- PASS: `git diff --check -- apps/web/src packages apps/api/src` on the inspected working tree.
- The requested pnpm typecheck/lint invocations produced no output and were interrupted; the installed executables above completed successfully. `apps/web/package.json` has no `test` script, so the web unit suite was run through the root Vitest project directly.
- No stack e2e, Docker changes, integration tests, deployment, AWS calls, browser screenshots or live network capture. Concurrent edits mean these results are evidence for the observed working tree, not a frozen release commit. No app fixes were made.

# FE-66: state map of the test dialog, send dialog and status page (redesign prep)

fullstack-engineer-2, 2026-10-30, branch `build/redesign`. No code changed. Sources: `apps/web/src/campaigns/TestDialog.tsx`,
`SendDialog.tsx`, `RunStatus.tsx` and their tests; `docs/rewrite/ux/mockups/campaign-page.html` (notes at lines 828-925) and
`test-send.html`.

**Scope notes.**
- The task row names 8a-8i and 9a-9e. The mockup and the code have **8a-8m** (8j-8m are D-106's) and **9a-9f** (9f is
  "nobody left", UX-36 M3). All are mapped below.
- The test dialog has no 8x/9x state. Its states are `test-send.html`'s `data-state="t-*"` (that file is reference only since
  D-090, but its states still hold). t-missing, t-norecip, t-checking and t-message are page-side: "Send a test" is unavailable on
  the campaign page and the dialog never opens (FE-64's surface).
- Tests: unit = `apps/web/src/campaigns/*.test.ts`; stack = `apps/web/e2e-stack/`. `apps/web/e2e/` (mocked) covers none of
  these three surfaces. Line numbers are as of b106de5.

## 1. Test dialog (`TestDialog.tsx`)

| State | Mockup | Trigger | Copy (exact) | Test |
|---|---|---|---|---|
| Open, one address | t-idle | "Send a test" on the page | Title "Send a test email"; description "See exactly what recipients will get. Only the addresses below get the test."; legend "Send the test to"; hint "Up to 5 email addresses."; label "Address 1" (prefilled with the officer's email, focused, body scrolled to top); buttons "Cancel", "Send test to 1 address" | stack `test-send.spec.ts:55-62` (focus, value, axe); `:203-212` at 320 (hint in view, scrollTop 0, footer stacked) |
| Several addresses | t-multi | "Add another address" | "Address N"; "Remove" (aria-label "Remove address N"); primary "Send test to N addresses" (N = distinct non-empty, min 1) | stack `test-send.spec.ts:65-66` (add, focus); Remove: no test |
| At 5 addresses | t-multi | 5th address added | Add button replaced by "You've added 5 addresses, the most for one test." | no test |
| Address invalid (client) | (UX-26) | Submit with a bad or empty field | "Enter an email address in the format name@example.com." / "Enter an email address, or remove this field." above the field, aria-invalid, focus to the first | stack `test-send.spec.ts:67-70` (format only); empty: no test |
| Address refused by server | D-102 (10) | 400 with `fields[body.to.N]` | The server's message under every field holding that address; focus to the first | unit `TestDialog.test.ts:4-10` (mapping only); no e2e |
| Row picker: loading | t-idle | Dialog opens with a ready file | "Loading the first recipient…" | no test |
| Row picker: row shown | t-idle | First receiving row loaded | "Row 2 · tan.ah.kow@example.com", then a dl of the message's fields ("(empty)" for blanks); "Previous recipient" / "Next recipient", sr-only "This is the first recipient." / "This is the last recipient." | stack `test-send.spec.ts:60-61` (Previous unavailable at first); `:175-199` (dl order, geometry, `wbr`); Next/last: no test |
| Find: matches | t-find | "Find" or Enter in "Use a different recipient" (hint "Email address or row number") | Buttons "Use row 3 · lim.mei@example.com"; status "N recipient(s) match(es) "q"." | stack `test-send.spec.ts:74-76` |
| Find: chosen | t-find | "Use row …" | Row summary focused; status "Using row 3, lim.mei@example.com." | stack `test-send.spec.ts:77-79` |
| Find: no match | t-find | Find with no receiving match | "No recipient matches "q". Check the spelling, or enter a row number."; status "No recipient matches "q"." | no test |
| No fields / no file | t-nofields | Message has no fields and no ready file | "Your message has no fields to fill, so you can send a test before adding recipients." (no row picker) | no test |
| Sending | t-sending | Submit passes validation | Primary shows spinner, "Sending test…", aria-disabled | no test |
| Sent | t-success | 2xx | Success alert: "Test sent to A and B at 10:42 am, using row 3 (lim.mei@example.com)." / "It can take a minute to arrive. If you can't find it, check your junk folder."; same sentence in the dialog's own status region; Cancel becomes "Close"; focus returns to the opener on close | stack `test-send.spec.ts:81-89`; also `send.spec.ts:41-45` (helper) |
| Sent, some failed | t-success | 2xx with `failed[]` | Adds "We couldn't send it to X. Check the address and try again." (or "the addresses") | no test |
| Hourly limit, with room | t-rate | 429 `rate_limited`, used < 20 | "You've reached the limit of 20 test emails an hour" / "You've sent U test emails in the last hour, and this test needs N. The limit is 20 an hour, and each address counts as one. Nothing was sent this time. Remove K address(es), or send this test at 11:05 am." | no web test |
| Hourly limit, none left | t-rate | 429, used = 20 | Same title / "Each address counts as one test email. Nothing was sent this time. You can send this test at 11:05 am." | no web test |
| Other error | t-server | Any other failure | "We couldn't send the test" / "Nothing was sent. Try again in a few minutes. If it keeps happening, contact us." | no test |
| Version conflict | (D-102) | 409 `version_conflict` | Dialog closes; the page's conflict banner takes over | no test |
| Out of date | t-stale | (page side) | The Test section's "Changed since your last test (10:42 am)" | stack `test-send.spec.ts:101-113` (page) |

## 2. Send dialog (`SendDialog.tsx`)

Constant in every state: title "Send this campaign now?"; summary dl Campaign / From / Subject / Recipients ("**4,812** from
flu-oct.csv") / Starts "Now"; "Once sending starts, you can't stop it or take emails back."; focus on open to "Go back"; footer
stacked full width under 640 px, primary on top. Errors render above the summary and take focus (`tabindex=-1`).

| State | Mockup | Trigger | Copy (exact) | Test |
|---|---|---|---|---|
| Confirm | 8a | Send on a ready page, current test | Buttons "Go back", "Send to 3 recipients"; Escape = Go back, focus back to Send | stack `send.spec.ts:67-77` (focus, dd values, irreversibility line, axe) |
| Test environment | 8b | `recipientAllowlist` set (non-prod) | Info alert "Test environment" / "Postman only sends to addresses on this environment's allowlist. If any recipient isn't on it, sending won't start." | stack `send.spec.ts:247-262` |
| Starting | 8c | Send pressed, request in flight | Primary spinner + "Starting…", both buttons aria-disabled, Escape ignored, checkbox aria-disabled | stack `send.spec.ts:191-205` |
| Accepted | (9a) | 202 | Dialog closes, campaign reloads, page becomes the status page, focus to `#run-h` | stack `send.spec.ts:79-85`, `:321` |
| Busy | 8d | 5xx / 429 / anything unrecognised | Danger "We couldn't start sending. Nothing was sent." / "Postman is busy or had a problem. Try again in a minute. If it keeps happening, contact us."; primary "Try again" | stack `send.spec.ts:210-218`; unit `SendDialog.test.ts:18-19,23` |
| Save failed | 8d layout | Autosave flush before send fails (D-102 (11)) | Danger "We couldn't save your latest changes, so nothing was sent." / "Check your connection, then try again." | unit `SendDialog.test.ts:22`; no e2e |
| No reply | 8e | Network error or 30 s timeout | Warning "We didn't hear back, so we don't know if sending started." / "Check your internet connection, then try again. If sending already started, we'll show you its status instead. Nobody gets the email twice."; Go back reloads and goes to status if it started | stack `send.spec.ts:221-228` (not-started path); started path: no test; unit `:20-21` |
| Changed elsewhere | 8f | 409 `version_conflict` | Danger "This campaign was changed in another tab or window. Nothing was sent." / "Load the latest version and check it before you send."; one button "Load the latest version" (and Escape): close, reload, focus h1 | stack `send.spec.ts:115-126`; unit `:10` |
| Needs fixing | 8g | 409 `send_blocked` (non-test, non-allowlist codes) | Danger "Something needs fixing before you can send. Nothing was sent.", a list in section-flag wording (`blockerLine`), "This changed after you opened this summary, for example in another tab."; one button "Go back to the campaign" (and Escape): focus first flagged section heading | stack `send.spec.ts:146-162`; unit `:11,15,27-34` (wording, unknown code) |
| Already sending | 8h | 409 `already_sent` | Info "This campaign has already started sending." / "It was started from another tab or window, or your earlier click went through. Nobody gets the email twice."; one button "See sending status" (and Escape) | stack `send.spec.ts:165-179`; unit `:9` |
| Not on allowlist | 8i | 409 `send_blocked` incl. `not_allowlisted` (shown alone) | Danger "N recipients aren't on this test environment's allowlist. Nothing was sent." ("1 recipient isn't") / "Upload a file with only test addresses, for example ones ending in @simulator.amazonses.com."; Go back only, no primary | stack `send.spec.ts:231-244`; unit `:17` |
| No test, unticked | 8j | `lastTest.status === 'none'` | Info note "No test sent yet." + checkbox "Send without a test"; primary aria-disabled, described by sr-only "Tick the box to continue."; dialog described by summary + note | stack `send.spec.ts:281-292` |
| Out of date, ticked | 8k | `lastTest.status === 'changed'`, box ticked | Note "Message changed since your last test."; primary live; unticked again on next open; posts `sendWithoutTest: true` | stack `send.spec.ts:307-320`, `:341-345` |
| Pressed unticked | 8l | Enter on the gated primary | No request; "Tick the box to continue." above the box, aria-invalid, focus to the box | stack `send.spec.ts:294-305` |
| Server test backstop | 8m | 409 `send_blocked` with only a test code | Note "Message changed since your last test. Nothing was sent." (or "No test sent yet. Nothing was sent."), box unticked, focus to the note; page reloads behind | stack `send.spec.ts:128-144` (test_changed); test_needed: unit `:14` only |

## 3. Status page (`RunStatus.tsx`)

Constant: "Back to campaigns"; h1 campaign name + badge (Starting / Sending with send icon, `progress` variant; Sent with check,
`success`); banner section with h2 `#run-h`; "What you sent" dl (To / From "… via Postman · replies to …" / Subject / Started
"Wed 28 Oct 2026, 10:56 am SGT" / Last test); Preview on the right (stacks under 1024 px). Announcements go through the page's
status region (`CampaignLayout`).

| State | Mockup | Trigger | Copy (exact) | Test |
|---|---|---|---|---|
| Loading | — | No run yet | "Loading sending status…" | no test |
| First poll failed | 9c (no numbers) | First GET fails | "Couldn't refresh at 10:57:03 am. Retrying…" + "Refresh now" | no test |
| Starting | 9a | run `materialising` | Badge "Starting"; h2 "Starting…"; "Postman has your campaign and is getting 4,812 emails ready. Sending begins in a few seconds." / "You can leave this page. Sending carries on."; no table | stack `run-status.spec.ts:67-77`; `send.spec.ts:179` |
| Starting, slow | 9a | Starting > 2 min (server `asOf`) | "This is taking longer than usual. You don't need to do anything, and nobody gets the email twice. If it's still starting at 11:11 am, contact us." | no test |
| Sending | 9b | run `running` | Badge "Sending"; h2 "Sending: 45 of 100 done"; "Started at 10:56 am SGT. You can leave this page. Sending carries on."; native progress "Sending progress"; table "What happened to each email" incl. "Not sent yet" and Total; status "Sending started." | stack `run-status.spec.ts:79-92`; unit `RunStatus.test.ts:13-20,39-40` |
| Poll failed | 9c | GET fails after a success | Warning line "Couldn't refresh at T. Showing numbers from T0. Retrying…" + "Refresh now"; numbers stay; status "Couldn't refresh. Retrying." once; back to "Updated T" on success | stack `run-status.spec.ts:135-152` |
| Sent, no problems | 9d | run `done`, bounced + failed + unconfirmed = 0 | Badge "Sent"; h2 "Sent to 3 of 3"; "Finished at 11:02 am SGT. Results from email providers can keep arriving for a few hours, so the numbers below may still change."; no "Not sent yet"; "Tell us how this went (opens a form in a new tab)"; status "Sending finished. Sent to N of M." | no e2e (unit `RunStatus.test.ts:22-24,29`) |
| Sent, some problems | 9e | run `done`, any bounced / failed / unconfirmed | As 9d plus "12 bounced, 3 failed and 2 are unconfirmed. What each means is below." and "…so these numbers may still change." | stack `run-status.spec.ts:94-104`, `send.spec.ts:97-102`; unit `:28-34,41-42` |
| Nobody left | 9f | run `done`, `recipientCount` 0 | Badge "Sent"; h2 "Nobody was left to send to"; "Between your review and the start of sending, everyone who was going to get this email either unsubscribed or had an earlier email bounce or get reported as spam. Postman didn't send any emails." / "Finished at … SGT. To send this message to other people, create a new campaign."; To "flu-oct.csv · nobody left to send to"; no table; feedback link | stack `run-status.spec.ts:111-121`; unit `:43` |
| Last test variants | — | `draft.lastTest` | "None" / "10:42 am · before the last change" / "10:42 am to A and B, using row 3" | stack `send.spec.ts:325` (None), `run-status.spec.ts:73` (changed); current: no test |
| Feedback URL unset | — | No `feedbackUrl` | Link absent | no test |
| Polling cadence | — | 5 s Starting/Sending, 60 s for 24 h after Sent, paused when hidden | — | partly `run-status.spec.ts:84-87` (no re-announce over one 5 s poll); 60 s / 24 h / visibility: no test |
| Arrival focus | — | `state.focusRun` from the dialog | Focus `#run-h` once | stack `send.spec.ts:84`, `:178` |

## 4. Tests that break on a restyle (markup, classes, structure)

Unit tests: all six (`addressErrors`, `failureOf`, `blockerLine`, `rows`, `problemSentence`, `changeSaid`) are pure functions and
don't touch markup. Everything below is in `apps/web/e2e-stack/`.

Class or attribute selectors:
- `test-send.spec.ts:207` `form > div.overflow-y-auto`: the only Tailwind-class selector. Breaks if the scroll body moves or loses the class.
- `test-send.spec.ts:85` `[data-slot="alert"]`: needs the shadcn Alert (or its `data-slot`) for the success result.
- `test-send.spec.ts:175` `dl[aria-labelledby="row-now"]` with `dt`/`dd` (`:177-188`), `:193` five `wbr` (Breakable).
- `run-status.spec.ts:34` `p[role="status"]` (element type), and `:84-87` relies on the region's first child node surviving a same-state poll (the keyed `<span>`).

Structure and roles:
- `test-send.spec.ts:44,169`, `send.spec.ts:44` `getByRole('paragraph').filter(/^Test sent/)`: the sentence must be its own `<p>`.
- `send.spec.ts:71` `getByRole('definition')` as exactly five values in order: the summary must stay a dl with those five `dd`.
- `send.spec.ts:121,135,215` `dialog.locator('[tabindex="-1"]').first()` focused: the alert or note must be the first `tabindex=-1` element. A focusable title or any earlier `tabindex=-1` breaks it.
- `send.spec.ts:157` and `:238` `getByRole('listitem')`: any other list in the dialog (summary as `ul`, a steps list) changes the count.
- `send.spec.ts:239` `dialog.getByRole('button')` equals `['Go back']` in 8i: a close (X) button or any extra button breaks it.
- `send.spec.ts:300,309` counts of "Tick the box to continue." (the sr-only `#send-gate` is one of them).
- `send.spec.ts:285` dialog description ends with the note (`aria-describedby="send-summary send-note"`, in that order).
- `run-status.spec.ts:33` banner is an h2; `send.spec.ts:83` and `run-status` rely on `#run-h`.
- `run-status.spec.ts:88,89,100,101`, `send.spec.ts:99` `getByRole('row', { name })`: the row's name is th label + sr-only meaning + count. Dropping the table, the row header or the `sm:hidden` meaning span changes it.
- `run-status.spec.ts:90` `getByLabel('Sending progress')` with `value` attribute: needs native `<progress>`; a `div role=progressbar` fails.
- `run-status.spec.ts:71` "3 from flu-oct.csv · 1 left out when you reviewed it" as one element's text (nested spans in one `dd`).
- `run-status.spec.ts:143` the 9c line's text in one element.
- `run-status.spec.ts:68,128` badge text exact ("Starting", "Sending").

Geometry: `send.spec.ts:348-351` and `test-send.spec.ts:208-211` (footer stacked, primary on top, equal widths at 320);
`test-send.spec.ts:179-191` (dt/dd side by side ≥ 640, stacked below, no sideways scroll); `run-status.spec.ts:50` (scrollWidth 320).

Every spec runs axe (WCAG 2.2 AA): new tokens that fail contrast fail there.

Cross-owner (in these specs, but FE-64's surfaces): `send.spec.ts:58` (Send's description), `:59-62` (Schedule, hidden under
D-110 (3b)), `:141,144` (`#sec-test` "Test Recommended"), `:161`; `test-send.spec.ts:28-30,47-48,215-224`
(`span.inline-flex.items-baseline`, Schedule geometry); `run-status.spec.ts:49` (`td.pw-body` in the preview).

## 5. Tests that change by design (behaviour D-110 and FE-68..70 change)

- **D-110 (3a) "Sent with problems":** `run-status.spec.ts:108` expects the list badge "Sent" after 1 bounce of 3 (33%, over 2%);
  `send.spec.ts:97-98` expects "Sent to 2 of 3" and "1 bounced. What each means is below." with a complaint present, which the
  headline must now name. `RunStatus.test.ts` `problemSentence` cases gain a complaints input; `changeSaid` wording may follow.
- **FE-69:** `send.spec.ts:71` goes from five to seven definitions ("Replies go to", "Last test").
- **FE-68 / D-110 (3c):** `test-send.spec.ts:86` clicks "Close" (becomes "Done", primary); `:59` and `send.spec.ts:43` assume
  Address 1 is the officer's email on every open (remembered addresses change later opens); "opens on the previewed row" may
  change `:60` (Row 2) if the preview isn't on row 2.
- **D-110 (3b):** `send.spec.ts:59-62`, `test-send.spec.ts:217-220` assert Schedule (FE-64).

## 6. For the PM (not ruled here)

Mockup 9e is "Sent, some bounced or failed" with the success badge. Under D-110 (3a) the badge is "Sent with problems" only above
the threshold (failed + unconfirmed > 0, bounced ≥ 2%, or any complaint); a run with, say, 1% bounced and nothing else keeps "Sent"
but still shows the problem sentence. UX-43 needs to draw both: 9e-below-threshold and 9e-"Sent with problems".

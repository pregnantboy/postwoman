# Accessibility: meeting WCAG 2.2 AA (UX-5)

Owner: ux-designer. Status: draft.
Target: **WCAG 2.2 Level AA** for every officer page and both citizen pages (unsubscribe,
protected email). Inputs: `components.md` (patterns P-1 to P-10), the three wireframes,
`legacy-screen-audit.md` §4.5.

Legacy citations are written as full paths from the repo root (`legacy/...`).

Why it matters here: officers include people using screen readers, magnification and keyboard
only, often working under time pressure. Citizen pages are reached from any email client on any
device. An accessibility failure on the send path is also a safety failure: if an officer can't
perceive the recipient count, they can't catch a wrong send.

---

## 1. Legacy failures and their fixes

| Legacy issue (file) | WCAG | Fix in Postwoman |
|---|---|---|
| Filter dropdowns are clickable `div role=listbox` with no keyboard (`legacy/frontend/src/components/dashboard/campaigns/dropdown-filter/DropdownFilter.tsx:84-107`) | 2.1.1, 4.1.2 | Native `select` (components.md §1) |
| Steps are `div role=menuitem` with `onClick`, not focusable (`legacy/frontend/src/components/common/progress-pane/ProgressPane.tsx:19-27`) | 2.1.1, 4.1.2 | CampaignStepper: `nav` > `ol` of links, `aria-current="step"` |
| Verify/delete/edit are `<i onClick>` icons with no name (`legacy/frontend/src/components/dashboard/settings/credentials/Credentials.tsx:78-95`, `legacy/frontend/src/components/dashboard/settings/custom-from-address/CustomFromAddress.tsx:72-94`) | 2.1.1, 4.1.2, 2.5.8 | Labelled buttons ("Send test from flu@moh.gov.sg"), at least 24×24 px |
| Send rate toggle is `div role=button` without key handling (`legacy/frontend/src/components/common/send-rate/SendRate.tsx:71-75`) | 2.1.1 | `details`/`summary` or a real button with `aria-expanded` |
| Report export is a `div onClick`, state only in `title` tooltip (`legacy/frontend/src/components/common/export-recipients/ExportRecipients.tsx:160-213`) | 2.1.1, 1.3.1, 1.4.13 | ReportDownload: button plus visible state text |
| Modal has no focus trap, no Escape, no dialog role (`legacy/frontend/src/components/common/modal/Modal.tsx`) | 2.1.2, 2.4.3, 4.1.2 | Pattern P-5 |
| `<li>` inside `<p>` without a list (`legacy/frontend/src/components/dashboard/create/email/EmailRecipients.tsx:168-180`) | 1.3.1 | Real `ul` |
| API key errors auto-hide after 5 s (`legacy/frontend/src/components/dashboard/settings/api-key/CreateUpdateModal.tsx:23-29`) | 2.2.1, 3.3.1 | Errors stay until fixed (P-2) |
| OTP resend enabled after an invisible 30 s wait (`legacy/frontend/src/components/login/login-input/LoginInput.tsx:41,84-86`) | 3.3.2, 2.2.1 | Visible countdown; announced once when resend becomes available |
| Sticky info banner moves to `position: fixed` on scroll (`legacy/frontend/src/components/dashboard/Dashboard.tsx:19-36`) | 2.4.11 | Non-sticky notice; any sticky header gets `scroll-padding-top` |
| Progress bar is a bare `div` with a width, no role or value (`legacy/frontend/src/components/common/progress-bar/ProgressBar.tsx:20-25`) | 1.1.1, 4.1.2 | `role="progressbar"` or `role="img"` with a numeric label, plus a sentence with the numbers next to it |

---

## 2. How the design meets each relevant criterion

Grouped by principle. "How" points to the pattern or component that carries it. Criteria not
listed (for example audio or video) don't apply to Postwoman's UI.

### Perceivable

| SC | Requirement | How |
|---|---|---|
| 1.1.1 Non-text content | Text alternatives | Icons decorative (`aria-hidden`) and always paired with text. Progress bars have an `aria-label` with the numbers. Agency logo `alt` = agency name (post-MVP, D-052). |
| 1.3.1 Info and relationships | Structure in markup | Headings per step, `fieldset`/`legend` for radio groups, table `th scope` and `caption`, `dl` in the confirm summary, labels linked to inputs. |
| 1.3.2 Meaningful sequence | Reading order | DOM order matches the visual order; the stepper comes before the step content. |
| 1.3.5 Identify input purpose | `autocomplete` | `email` on sign-in and test send, `one-time-code` on OTP. |
| 1.4.1 Use of colour | Not colour alone | Status badges carry words. Errors have text and an icon. Unknown field tokens have a text warning. |
| 1.4.3 Contrast (minimum) | 4.5:1 text, 3:1 large | Postmark tokens, measured in `visual-design.md` §4 (text and non-text pairs). Re-check the editor's text colours against the card fill. |
| 1.4.4 Resize text | 200% | Rem-based type; no fixed-height containers for text. |
| 1.4.10 Reflow | 320 px wide | Single column under 640 px. The stepper collapses to "Step 2 of 4: Recipients" with a menu. Data tables scroll horizontally inside their own region (allowed for tables). |
| 1.4.11 Non-text contrast | 3:1 for controls, focus | Input borders, focus ring, toggle states, progress bar fill. |
| 1.4.12 Text spacing | No clipping | No truncation of campaign names without a full-text alternative. |
| 1.4.13 Content on hover or focus | Dismissible, persistent | No information only in tooltips (fixes the export tooltip). Any tooltip is dismissible with Escape and hoverable. |

### Operable

| SC | Requirement | How |
|---|---|---|
| 2.1.1 Keyboard | Everything by keyboard | P-10: only real controls. Editor toolbar reachable by Tab with arrow keys inside (roving tabindex). The FieldPicker opens with Enter or `{{`, arrow keys to choose. |
| 2.1.2 No keyboard trap | Can leave | Dialog trap ends on close. The rich-text editor lets Tab leave (Tab is not captured for indentation; use the list buttons). Tables don't capture Tab either: arrow keys move between cells and Shift+Arrow selects cells for merging (TableToolbar, `components.md`). |
| 2.2.1 Timing adjustable | Warn before timeouts | 30-minute idle timeout with a warning 2 minutes before and "Stay signed in" (extends the session with one action); 12-hour absolute limit (D-034), also warned 2 minutes before, because 2.2.1 has no security exception (copy in `journeys.md` J13). The warning is a modal confirmation (native `<dialog>` now, shadcn `alert-dialog` in the restyle, D-070) with the time in its description; focus moves to "Stay signed in" so it is announced. OTP: the 10-minute validity is stated. No auto-hiding messages. |
| 2.2.2 Pause, stop, hide | Moving or auto-updating content | Live stats update in place without motion. The "Updated" time shows the last refresh. Polling continues, but announcements are throttled (P-4). |
| 2.4.1 Bypass blocks | Skip link | "Skip to main content" first in the tab order. |
| 2.4.2 Page titled | Useful titles | "Review and send · Flu jab reminder · Postman" (users see "Postman", D-092). The title changes on step change. |
| 2.4.3 Focus order | Logical | Dialog focus rules (P-5). After a step change, focus goes to the step heading. After send, focus goes to the Starting banner heading. |
| 2.4.4 Link purpose | In context | "Edit" links have visually hidden context ("Edit recipients"). |
| 2.4.6 Headings and labels | Descriptive | Step headings name the step; buttons name the action and object ("Retry 12 failed messages"). |
| 2.4.7 Focus visible | Always | 2 px+ focus ring, 3:1 against adjacent colours. |
| **2.4.11 Focus not obscured (minimum)** (new in 2.2) | Focused item not hidden by sticky content | The masthead (signed-out pages only, V-6) and the nav are not sticky. If FE makes the top nav sticky, add `scroll-padding-top` equal to its height. Dialogs never sit over the focused element behind them, because focus is inside the dialog. |
| 2.5.3 Label in name | Visible label matches accessible name | Button accessible names start with the visible text. |
| **2.5.7 Dragging movements** (new in 2.2) | A non-drag alternative | File upload always has a "Choose file" button; the drop zone isn't focusable or announced (see "Upload, checking and test send" below). No drag-to-reorder anywhere. |
| **2.5.8 Target size (minimum)** (new in 2.2) | 24×24 CSS px | All controls at least 24×24 px; primary actions 44 px high. Table row actions are text buttons, not 16 px icons (`legacy/frontend/src/components/dashboard/settings/credentials/Credentials.tsx`). |

### Understandable

| SC | Requirement | How |
|---|---|---|
| 3.1.1 Language of page | `lang` | `lang="en"`. Citizen pages also set `lang` on any agency text in another language if known. |
| 3.2.1 / 3.2.2 On focus / on input | No surprise context changes | Choosing a list or toggling duplicates updates counts in place; it never navigates. Auto-save never moves focus. |
| 3.2.3 Consistent navigation | Same order | Top nav identical on every signed-in page. |
| 3.2.4 Consistent identification | Same names | "Will receive", "Send test", "Download delivery report" use the same words everywhere. |
| **3.2.6 Consistent help** (new in 2.2) | Help in the same place | The criterion covers help that repeats across pages, and asks that it keep its place. The Guide link is in the same place in the top bar of every signed-in page. "Contact us" is on the landing page, in its bar and footer, and on no other page of the web app (D-236, D-239). Error messages that say "contact us" use the same `CONTACT_URL` (D-058); they are part of the error, so they have no fixed place. |
| 3.3.1 Error identification | Described in text | P-2: text errors linked to the field; the page-level error summary on Review. |
| 3.3.2 Labels or instructions | Clear labels | Visible labels; hints for format ("Up to 5 email addresses. Only these addresses get the test.", one field per address). The CSV requirements (the `recipient` column and one column per message field) are stated before upload. |
| 3.3.3 Error suggestion | Say how to fix | Every upload error states the fix (wireframe 02, frame 4). |
| 3.3.4 Error prevention (legal, financial, data) | Reversible, checked or confirmed | Sending to citizens can't be undone. Review step + confirm dialog with the full summary (D-009), cancel schedule, stop sending (D-022). Deletes are confirmed and named. |
| **3.3.7 Redundant entry** (new in 2.2) | Don't make people re-enter | The test send address is prefilled with the officer's email and remembered per officer. Recipients uploaded once can be saved as a mailing list and reused. Re-uploading a fixed file keeps the list name and settings. |
| **3.3.8 Accessible authentication (minimum)** (new in 2.2) | No cognitive test to sign in | Email OTP: the field allows paste and `autocomplete="one-time-code"`; no CAPTCHA puzzles. Citizen protected-email page: password field allows paste and password managers, so the citizen can paste the password they received by the separate channel (D-023) rather than retype it. |

### Robust

| SC | Requirement | How |
|---|---|---|
| 4.1.2 Name, role, value | Correct semantics | Confirmations use shadcn `alert-dialog` (`role="alertdialog"`, `aria-modal`, a title and `aria-describedby` on the summary, backdrop clicks ignored). Form dialogs use shadcn `dialog` (`role="dialog"`). Until the restyle, the built dialogs are native `<dialog>` (D-057). Native controls first. Custom widgets (stepper, field picker, editor toolbar, tabs) follow the ARIA Authoring Practices patterns. Toggle buttons use `aria-pressed`, disclosures `aria-expanded`. |
| 4.1.3 Status messages | Announced without focus | Polite live regions: save indicator (only failures and the recovery after one, so typing isn't interrupted), CSV checking progress, count changes, test send result, campaign status summary (throttled). Errors after an action use `role="alert"`. Rules for upload, checking and test send are in the next section. |

### Upload, checking and test send (UX-26, Sprint 5)

Applies to `mockups/recipients-step.html` and `mockups/test-send.html`; components in `components.md`
(RecipientUpload, CountTiles, RecipientPicker, TestSendPanel).

**One status region per step, and not chatty (4.1.3, 2.2.2).** Each step has one visually hidden
`role="status"` element that stays mounted, so new text in it is read. Visible progress text is not
itself live. The region speaks only at these moments:

| Moment | Announced (polite) |
|---|---|
| Upload starts | "Uploading flu-oct.csv." |
| Upload progress | Nothing. The `progressbar` carries the value for anyone who looks; percentages aren't announced. |
| Upload finished, checking starts | "Uploaded. Checking rows." |
| Checking still running | "Still checking. 48,000 rows checked so far." At most once every 30 seconds (the P-4 throttle), and only while the officer is on the Recipients step. |
| Checking finished | "Recipients checked. 4,812 will receive this email." |
| "Keep repeated addresses" changed | "4,860 will receive this email." |
| Find a recipient | "2 rows match "lim.mei@example.com"." or "No row in flu-oct.csv has the address …" (the result line is the status element; each row's status is a table cell, D-088) |
| Row picker search (test send) | "2 recipients match …" or "No recipient matches …" |
| Test sent | The success sentence, as shown (the alert in the dialog isn't a live region itself). |
| From saved (campaign page accordion, D-095) | "Sender saved." |

Other steps don't announce checking progress. If checking ends while the officer is on another
step, nothing is announced; the stepper meta changes ("Checking…" to "4,812") and the result is
on the step.

**Errors and focus (3.3.1, 2.4.3).**
- Errors found in the browser right after the officer picks a file (wrong type, over 200 MB, no
  `recipient` column in the first line) move focus to the error alert (`tabindex="-1"`). It's the
  direct result of their action, so the focus move doesn't surprise anyone, and no `role="alert"`
  is needed.
- Errors found by the server while the officer waits (row limit, rows with problems, no rows,
  checking failed) and the upload dropping use `role="alert"` and **don't** move focus. They
  arrive at an unpredictable time and can take the officer away from what they're reading.
- Test-send address errors: on "Send test", focus goes to the first invalid address field. The
  error sits above the field and is linked with `aria-describedby` (P-2). Rate-limit and server
  errors are `role="alert"` next to the button. Focus stays on the button.
- **Focus never drops to `body`.** When the focused control disappears in a state change (for
  example "Cancel upload" when checking starts, "Choose file" when the review replaces the upload
  card, or "Send test" during the in-flight state), focus moves to the heading of the new state
  (`tabindex="-1"`). A busy button uses `aria-disabled`, not `disabled`, so it keeps focus (J1 rule).

**Dragging is optional (2.5.7).** The drop zone is a plain `div`: no role, no tab stop, not
announced. "Choose file" is a real button that opens the native picker, so keyboard, switch and
voice users never need to drag. The native `input type="file"` stays in the DOM (visually hidden,
`tabindex="-1"`, `aria-hidden="true"`) so it isn't a second tab stop. Dropping a file and choosing
one run the same checks and show the same messages.

**Download links name what they download (2.4.4, 2.5.3).** The visible text says the count, what's
in it and the format: "Download 312 invalid rows (CSV)", "Download a sample file with your columns
(CSV)", "Download the 3 rows with problems (CSV)". Never a bare "Download" or an icon alone. The
icon is `aria-hidden`. They're links (`a` with `download`) because they fetch a file and don't
change anything.

**Tables and counts (1.3.1).** Tables have a `caption` (visible or visually hidden) that says
row numbers match the spreadsheet. Count tiles are not live regions. Each tile is the number, then
the title, then the description, in reading order, so it reads as "312 Invalid addresses. We can't
send to these…". The stepper meta is plain text inside the step link ("Recipients 4,812").

**Row picker (4.1.2).** Not a combobox: a read-only summary of the current row (a `dl` labelled by
"Row 2 · tan.ah.kow@example.com"), Previous and Next recipient buttons (`aria-disabled` at the
ends, with the reason "This is the first recipient."), and a search field with a Find button whose
matches are buttons ("Use row 3 · lim.mei@example.com"). Choosing a row moves focus to the
summary and updates the status region: "Using row 3, lim.mei@example.com."

**Campaign page (D-090, D-093..D-096; `mockups/campaign-page.html`, as built in Sprint 5).**
- One status region per page, under `main`; the To view and the test dialog use the same page region.
- Section headings (`h2`, `tabindex="-1"`) carry the status as a word ("Done", "To do", "Fix this",
  "Checking…", and "Recommended" for Test without a current test, D-106), never colour alone (1.4.1). Activating the unavailable Send (`aria-disabled`, described
  by the reason) moves focus to the first flagged or To-do section heading and opens nothing.
- Returning from the Message or To view (Done or Back) puts focus on that section's heading.
- From accordion: Edit has `aria-expanded`/`aria-controls`; opening moves focus to Sender name; a
  failed Save focuses the first invalid field; Save or Cancel returns focus to Edit.
- Test dialog: focus starts in Address 1 and returns to the opener; the body scrolls with a fixed
  footer, so the buttons are never pushed off screen at 1280×720 (2.4.11); the result appears at the
  top of the body.
- The preview's row line ("Row 2 · 1 of 4,812", Previous / Next) sits above the frame, so the
  recipient shown is named before the content. The sandboxed frame needs a `title` naming it ("Email preview for row 2"); check this in the axe run.
- Leaving the To view mid-upload asks "Leave and cancel the upload?" with "Stay on this page" first
  and focused (P-5).

### Send and status (UX-34, Sprint 6)

Applies to `mockups/campaign-page.html` states 8a-8m and 9a-9f; components SendActions,
SendConfirmDialog and RunStatus in `components.md`.

**Send and Schedule (4.1.2, 1.3.1).** Ready: Send is a normal button. Schedule stays focusable with
`aria-disabled="true"`, `aria-describedby` pointing only at "Scheduling arrives in a later release.",
and does nothing when activated, so the reason is the only thing it says.

**Confirm dialog focus (2.4.3, 3.3.1, 4.1.3).**
- Open: `role="alertdialog"`, `aria-modal`, labelled by the title, described by the summary list.
  Focus on "Go back". Focus is trapped; backdrop clicks are ignored.
- In flight: the primary reads "Starting…" with `aria-disabled` (not `disabled`), so the focus that
  pressed it stays put; "Go back" is `aria-disabled` and Escape is ignored. The label change is read
  because focus is on it; nothing else is announced.
- Error: the alert above the summary has `tabindex="-1"` and receives focus, which reads it. It has
  no `role="alert"` (the focus move is the announcement; both would read it twice). This one rule
  covers every error, including those where the primary button changes ("Try again") or goes away
  ("Load the latest version", "Go back to the campaign", "See sending status"). Tab then reaches the
  buttons in order. Error text says what did and didn't happen ("Nothing was sent", "we don't know if
  sending started").
- Close by "Go back" or Escape: focus returns to Send. When the dialog has no "Go back" (changed,
  blocked, already sending), Escape does what its one button does. Close by any other button: Send no longer
  exists or the page reloads, so focus goes to the new state's heading: RunStatus `h2` after a send
  or "See sending status", the `h1` after "Load the latest version", the first flagged section
  heading after "Go back to the campaign". Focus never drops to `body`.

**Sending without a test (D-106; 8j-8m; 1.3.1, 3.3.1, 3.3.2, 4.1.2).** The navy info note ("No test
sent yet." / "Message changed since your last test.") is in the dialog from the start, so it is not
`role="alert"`; the dialog's `aria-describedby` adds its line, so it's heard on open, while focus is
on "Go back". The acknowledgement is a native checkbox with the visible label "Send without a test",
unticked on every open. Send stays focusable with `aria-disabled="true"` and `aria-describedby` to
"Tick the box to continue." until ticked. Pressed unticked (8l): no request, "Tick the
box to continue." appears above the box, the box gets `aria-invalid="true"` and `aria-describedby`
to it, and focus moves to the box, which reads label, state and error. Ticking removes the error and
announces nothing extra. A server backstop (8m, 409 `test_needed`/`test_changed`) adds "Nothing was
sent." to the note and focuses it (`tabindex="-1"`), as every dialog error. There's no link to the test dialog from here (D-106
(5)); Go back returns focus to Send, and "Send a test" is on the page.

**Status page live region (4.1.3, 2.2.2).** The page's one hidden `role="status"` region (the same
one the checklist uses) announces **state changes only**, never counts as they change:

| Moment | Announced (polite) |
|---|---|
| Dialog closes after a successful send | Nothing: focus moves to the "Starting…" heading, which is read. |
| Starting → Sending | "Sending started." |
| Sending → Sent | "Sending finished. Sent to 4,795 of 4,812." |
| Starting → Sent with nobody left (9f) | "Finished. Nobody was left to send to, so no emails were sent." |
| First failed poll | "Couldn't refresh. Retrying." (once, not on every retry) |
| Refreshing works again | Nothing; the visible line returns to "Updated …". |
| Counts change while sending, or after Sent | Nothing. The banner, `progress` and table are not live regions. |
| Page opened on a campaign already sending or sent | Nothing. |

The heading, sentence and table update in place; focus is never moved by a poll. The `progress`
has `aria-label="Sending progress"` and its value; it isn't announced as it changes.

**Reading the counts (1.3.1, 1.4.1).** The table has a visually hidden caption, column headers and the
status name as a row header, so each count is read with its status and meaning. Zero rows stay in the
table in muted text (contrast still 4.5:1; muted foreground on card is in `visual-design.md` §4), so a
screen reader hears "Failed … 0" rather than a missing row. Badges are icon + word ("Starting",
"Sending", "Sent"). The banner's coloured left bar is decoration; the heading says the state.

**Timing (2.2.1).** Nothing on the status page expires or needs a response; leaving and coming back
restores the same state from the server. Polling pauses while the tab is hidden.

**Reduced motion (2.3.3).** The "Starting…" spinner in the dialog runs only under
`prefers-reduced-motion: no-preference`; the label carries the meaning.

**Link to a new tab (3.2.5).** "Tell us how this went" opens the FormSG form in a new tab and says so
in visible text next to the link.

**Progress bar (1.1.1, 4.1.2).** `role="progressbar"` with `aria-valuenow` and the label
"Uploading flu-oct.csv", plus the visible "60% uploaded" next to it. Checking has no bar, because
the total isn't known. The spinner is decorative and runs only under
`prefers-reduced-motion: no-preference`.

---

## 3. Citizen pages

Citizens reach these from email clients on phones, often with large text settings.

- **Unsubscribe:** one heading naming the sender and list, one button. The reason is optional and
  asked after unsubscribing (journeys.md J11). Works at 320 px and 400% zoom. No JavaScript
  needed for the core action (a form POST), so it works in locked-down browsers.
- **Protected email:** labelled password field, Show password toggle,
  errors in text ("That password didn't work. You have 3 more tries before this message is
  locked for 15 minutes."). The lockout (5 tries, 15 minutes, D-023) is stated as a clock time
  in SGT, not a countdown. A lockout isn't a limit on how long the citizen has to act, so 2.2.1
  doesn't apply, but the time must still be stated plainly.
  Decrypted content is rendered with the editor's semantic HTML (headings, lists, tables with
  headers).
- **Emails themselves** (F-24, S-034, `mockups/email.html`): the email theme uses real text (not
  images of text), `lang="en"`, `role="article"` with `aria-roledescription="email"` labelled by
  the subject, layout tables with `role="presentation"`, logical heading order, a decorative
  masthead crest (`alt=""`, because the sentence next to it carries the meaning; the agency logo
  gets the agency name as alt when it returns post-MVP, D-052), a link-styled "Unsubscribe", 16 px
  body text, and at least 4.5:1 contrast (footer muted on paper 6.0:1). The editor warns when an
  image has no alt text.

---

## 4. Content guidance (for copy in the product)

- Plain English, short sentences, active voice ("We couldn't send the test" not "Send preview
  message failed", `legacy/frontend/src/services/email.service.ts:54`).
- Say numbers, not "some": "312 invalid rows".
- Times in SGT with the day name.
- Avoid jargon: no "credentials", "params" or "template keywords" in officer copy; say "from
  address" and "fields".

---

## 5. How we will check it

| When | Check | Who |
|---|---|---|
| Design | This document; contrast checks on the Postmark tokens (`visual-design.md` §4); focus order annotated in wireframes | ux-designer, ui-designer |
| Restyle story (D-070) | axe + manual keyboard check of every shadcn component copied into `apps/web`, including forced colours for badges and pressed toolbar buttons (`visual-design.md` §8) | fullstack-engineer + ux-designer |
| Build (every PR) | Automated axe checks in component tests and end-to-end tests of the three top journeys; lint rule against click handlers on non-interactive elements | fullstack-engineer |
| Before MVP release | Manual keyboard-only run of journeys 1 to 3; screen reader runs (NVDA + Firefox or Chrome on Windows, VoiceOver + Safari on macOS and iOS), including the idle and 12-hour timeout dialogs (focus on the first button, title and text announced; jsdom can't check these); 200% and 400% zoom; 320 px reflow; Windows high-contrast mode | ux-designer + fullstack-engineer |
| Before MVP release | Usability sessions with at least 2 officers who use assistive technology, if the agency network allows | ux-designer, product-manager |
| Ongoing | Accessibility statement page and a route for reporting problems. The footer it was to be linked from is on the landing page only (D-236); where signed-in officers find it is open | product-manager |

Known risks to watch:
- **Rich-text editor:** editors are the hardest part to make accessible. TipTap (D-042) passes
  keyboard, axe and Chromium accessibility-tree checks in S-031a. The NVDA and VoiceOver pass is
  the human's (`docs/rewrite/notes/fullstack-engineer-editor-s031a-checklist.md`). If Tab-out or
  "field: name" fails there, D-020 reopens.
- **Live stats:** too many announcements during sending; keep the 30 s throttle (P-4).
- **Large tables:** recipient previews and reports must paginate, not render thousands of rows.

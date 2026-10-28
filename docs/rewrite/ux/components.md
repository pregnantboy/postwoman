# Component inventory and interaction patterns (UX-4)

Owner: ux-designer. Status: FE-3 reviewed; changes applied (review log in §4).
Inputs: `wireframes/01-create-and-send.html`, `02-choose-recipients.html`, `03-track-delivery.html`,
`journeys.md`, `legacy-screen-audit.md`.

## Visual language: Postmark on shadcn/ui

Users see the product name "Postman" everywhere; "Postwoman" is the internal codename (D-092).
SGDS is dropped (D-070). Postwoman uses **shadcn/ui (Radix base) and Tailwind v4**, styled with
the "Postmark" look the human approved (D-071, D-072). Tokens, colours, type, contrast and how
each component looks are in `visual-design.md` (owned by ui-designer). This file says what each
component does and how it behaves. The "Build with" column below follows `visual-design.md` §7.

Rule: use the shadcn component, or a native element styled with the tokens, wherever it meets the
behaviour described here. Build our own only for the product-specific pieces in §2. Each copied
shadcn component still needs an axe and keyboard pass before it ships (`accessibility.md` §5).
Keep the behaviour already built and reviewed: the native `select`s, the pagination buttons, the
FieldPicker keyboard model and the editor toolbar's roving tabindex.

Legacy references: the legacy visual tokens (`legacy/frontend/src/styles/base/_colours.scss`) are
not carried over. Legacy components are listed so FE can see what each replaces.

---

## 1. Base components

| Component | Build with (`visual-design.md` §7) | Used in | Replaces legacy | Notes |
|---|---|---|---|---|
| Masthead | Native (custom); "How to identify" is a `button` with `aria-expanded` and `aria-controls` for the panel | **signed-out pages only**: sign-in, unsubscribe, protected email (V-6, D-071) | `components/landing/banner/Banner.tsx` | Follows one.gov.sg (D-077). A deliberate departure from the gov.sg convention of a masthead on every page; the human's reason is in D-071. Signed-in pages have none. Bar: red crest (`#DB0000`, as one.gov.sg; `aria-hidden`), "A Singapore Government Agency Website", then the "How to identify" button. Only "How to identify" toggles, so its name stays short. This is a deliberate difference from one.gov.sg, whose button wraps the whole line. Open content, as one.gov.sg (checked live 2026-10-19; same words as legacy `Banner.tsx:39-69`): (1) **"Official website links end with .gov.sg"** / "Government agencies communicate via **.gov.sg** websites (e.g. go.gov.sg/open). Trusted websites". "Trusted websites" links to `https://www.gov.sg/trusted-sites#govsites`, opens in a new tab with hidden "(opens in a new tab)" text, and has an external-link icon. (2) **"Secure websites use HTTPS"** / "Look for a lock or **https://** as an added precaution. Share sensitive information only on official, secure websites." Closed by default, not sticky, and Escape doesn't close it (it's a disclosure, not a popup). |
| Top navigation | Native `nav` + links; `aria-current="page"` styles the underline | every signed-in page | `common/nav-bar/NavBar.tsx` | Items: Campaigns, Mailing lists, Settings, Guide, account menu. "Contact us" is in the footer (D-058). "Create" moves to a button on Campaigns. **Built (Sprint 3):** a "Main" nav with Campaigns (`aria-current="page"` only on the list itself, shown bold with a thick underline), the officer's address and one "Sign out" button ("Sign out everywhere" removed, D-076). Mailing lists, Settings and Guide come with their stories. |
| Footer | Native `footer` (contentinfo) with `nav aria-label="Footer"` > `ul` of links | every page, signed in or out, the same in every place (D-058, 3.2.6) | `landing/Landing.tsx:315-381` footer | Follows one.gov.sg (D-077, checked live 2026-10-19); layout in `visual-design.md` §6. "Postman" first (D-077 keeps the product name, D-092 makes it "Postman"; one.gov.sg shows none), then the links in order: **Contact us** (`CONTACT_URL`), **Terms of Use** (`TERMS_URL`, default `https://go.gov.sg/postman-legal-tnc`), **Privacy Policy** (`PRIVACY_URL`, default `https://go.gov.sg/postman-privacy`; legacy `messages.po:259-268`), **Report Vulnerability** (`https://www.tech.gov.sg/report-vulnerability/`), then "Built by" plus the OGP logo, linking to `https://open.gov.sg` with `alt="Open Government Products"`. No copyright line and no social icons (one.gov.sg has no copyright; Postwoman has no social accounts; team-lead ruling). Links open in the same tab, because drafts auto-save. Legacy's Guide and Contribute links aren't carried over. |
| Button | shadcn `button` (default, outline, ghost, destructive, link; sizes default, `lg`, `sm`, `icon`) plus a busy state | everywhere | `common/primary-button`, `text-button`, `next-button`, `action-button` | Min target 44×44 px for primary actions, 24×24 px minimum anywhere (WCAG 2.5.8). Loading state: label changes ("Sending…") and `aria-disabled`. |
| Text input, textarea | shadcn `input`, `textarea`, `field` (move `FieldError` above the control) | forms | `common/text-input`, `text-area` | Visible label above, hint below label, error text above the field, linked with `aria-describedby`. |
| Select | shadcn `native-select` | campaign list filters (from-address picker is post-MVP, D-052) | `common/dropdown/Dropdown.tsx` | Native `select` unless search is needed. Not for the test-send row picker: a file can have 1,000,000 rows (RecipientPicker). |
| Checkbox, radio | shadcn `checkbox`, `radio-group`, `field` (`FieldSet`, `FieldLegend`) | forms | `common/checkbox`, `Radio/SimpleRadioButton.tsx` | Grouped in `fieldset` with `legend`. |
| Toggle | shadcn `switch` | none in MVP (agency logo toggle is post-MVP, D-052) | `common/toggle-switch` | Only for instant on/off settings. |
| Alert (inline) | shadcn `alert` with info, success, warning and danger variants | everywhere | `common/error-block`, `warning-block`, `info-block`, `message-block` | Never auto-dismiss errors. `role="alert"` only for errors that appear after an action. |
| Modal dialog | shadcn `dialog` for forms (create, schedule; the editor's Link, Image and Table dialogs stay its own, styled to match, D-074); `alert-dialog` for confirmations (send, stop, retry, delete, "Leave without saving?", timeout warnings) | confirm, schedule, create | `common/modal/Modal.tsx`, `common/confirm-modal/ConfirmModal.tsx` | See pattern P-5. `alert-dialog` gives `role="alertdialog"` and ignores backdrop clicks. The native `<dialog>` built so far (D-057) is replaced in the restyle story. |
| Description list | Native `dl` | confirm summary | none | Holds the D-009 summary. |
| System banner | shadcn `alert` | downtime notices (F-91) | `common/info-banner/InfoBanner.tsx` | Not sticky (WCAG 2.4.11). |
| Table | shadcn `table` | lists, breakdowns | `campaigns/Campaigns.tsx` table | `th scope`, caption, numeric columns right-aligned. |
| Pagination | shadcn `button` (outline, `sm`); not shadcn `pagination`, which uses links | lists | `common/pagination/Pagination.tsx` | Built for the campaign list as `nav` "Pages of campaigns": "Previous page", "Page 1 of 3", "Next page". The ends are `aria-disabled`, and focus goes to the summary line after paging (wireframe 04). |
| Tabs | shadcn `tabs` | list detail (Recipients / Unsubscribed) | `common/CampaignHeaderTabs` | Arrow-key navigation (Radix). |
| Badge | shadcn `badge` with the six status variants (`visual-design.md` §2) | status, campaign type | `classes/Campaign.ts` status text | Never colour alone; always a word. |
| Progress bar | shadcn `progress`, plus the sentence with numbers | upload | `common/progress-bar` | `role="progressbar"` with value and the label "Uploading <file>"; the visible "60% uploaded" sits next to it. Not live (`accessibility.md`, "Upload, checking and test send"). |
| Skeleton | shadcn `skeleton` | loading | spinners (`bx-loader-alt`) | `aria-busy="true"` on the region. |
| Date and time input | Native `input type="date"` and `type="time"`, styled as `input` (no calendar popover) | schedule | `scheduling-modal/SchedulingModal.tsx` | Labels must say SGT. Store UTC, show SGT. |
| File upload | Native file input behind a `button`, plus a drop zone | recipients | `common/file-input/FileInput.tsx` | Must have a button; drag-drop is optional (WCAG 2.5.7). The drop zone is a plain `div` with no role or tab stop; the native input is visually hidden with `tabindex="-1"` and `aria-hidden="true"`, so "Choose file" is the only tab stop. `accept=".csv,text/csv"`. |
| Side navigation | Native `nav`, styled like the stepper links | settings | `common/side-nav/SideNav.tsx` | |
| Toast | shadcn `sonner` | sign-out notice only | `login/OneGovSgLogoutToast.tsx` | Avoid toasts for anything the officer must act on. |

## 2. Postwoman components (build on Postmark tokens; "Build with" per `visual-design.md` §7)

| Component | What it does | States | Wireframe | Replaces legacy |
|---|---|---|---|---|
| **CampaignChecklist** (replaces CampaignStepper, D-090) | The campaign page's list of sections: To, From, Message, Test (D-095; `mockups/campaign-page.html`). Each row: status icon (decorative) + `h2` with the section name and a status word ("Done", "To do", "Fix this", "Checking…"; never colour alone), a one-line summary, an optional detail line, and one button (named, e.g. "Edit recipients", "Edit sender", "Edit message", "Send a test"). Message's summary is the subject plus the first line; subject blockers flag Message. **From is an accordion** (D-095): "Edit" (`aria-expanded`, `aria-controls`) expands the row in place into Sender name (live "Recipients see: … via Postman" hint) and Replies go to, label left of the input (stacked under 640 px), with Save (primary) and Cancel. Focus moves to Sender name. Save validates (errors above the field per P-2, focus to the first invalid field), saves, collapses, returns focus to Edit and announces "Sender saved." through the page status region. Cancel (or Escape) discards, collapses, returns focus to Edit. It's the only explicit Save on the page; while it's open with changes, Send is unavailable and leaving uses the LeaveDialog. "Fix this" rows get the danger fill and 4 px red bar and list each blocker as a link worded as the fix; red is only for something wrong, unfinished work is "To do" with a grey dashed circle (D-093). Each `h2` is `tabindex="-1"` so returning from a section view, a blocker link or the unavailable Send (D-093) can focus it. | done, to do, fix this, checking | campaign-page | `common/progress-pane/ProgressPane.tsx` |
| **SendActions** | Schedule and Send at the top right of the campaign page. Unavailable (`aria-disabled`, `aria-describedby` the reason) until every section is Done, with a reason naming what's left; activating them then moves focus to the first flagged or To-do section heading and opens nothing (D-093, D-095). With the From accordion open and changed, the reason is "Save or cancel your changes to From first." Ready: "Send to 4,812 recipients", which opens SendConfirmDialog; Schedule stays `aria-disabled`, described only by "Scheduling arrives in a later release." until S-054 (D-098), and activating it does nothing. | unavailable with reason, ready (Send live, Schedule unavailable) | campaign-page | `email/EmailSend.tsx` |
| **SaveIndicator** | Shows auto-save state next to the campaign title. Saves go to a draft PATCH with a version check (FE-3). Announces only a failure (`role="alert"`) and the first save after it (polite); copy in J2. | saving, saved (time), failed + Try again, changed elsewhere (409) + Load the latest version | 01 f2 | `save-draft-modal/SaveDraftModal.tsx` |
| **FieldPicker** | "Insert field" menu in the editor (and later the subject, not built yet). Typing `{{` opens it with focus on the first field (S-031b, D-069). Enter inserts the field in place of the braces. Escape returns to the text with `{{` kept. Any printable key, Space included, closes it and goes into the text, so `{{name}}` can be typed straight through. Backspace closes it and deletes one brace. A whole typed `{{name}}` always becomes a token. Lists recipient columns. With no columns yet, the button is `aria-disabled` with "Choose recipients to see their fields, or type {{field}}". | no recipients yet, columns listed, unknown field flagged | 01 f2 | none (keywords typed by hand) |
| **FieldToken** | Highlighted `{{field}}` in editor and preview. Unknown is flagged only once recipient columns are known. In S-031a the unknown state is a dashed red border plus screen-reader text; the visible text warning comes with the Message-step field check (S-032). | known, unknown (error style + text) | 01 f2 | `rich-text-editor/decorators/VariableDecorator.tsx` |
| **RichTextEditor** | Email body editor (F-21): **TipTap 3, storing HTML, with our own toolbar** (D-020). Toolbar buttons are real buttons with names. Acceptance criteria in `editor-survey.md` §5. **Toolbar:** one `role="toolbar" aria-label="Message formatting"` before the editor, one Tab stop, roving tabindex: Left/Right move and wrap, Home/End go to first/last, and it remembers the last button. Other groups (Table, S-031b) are `role="group"` inside it, never a nested toolbar. Order and names: "Text style" menu button showing the current style (Normal text = `p`, Large heading = `h1`, Medium heading = `h2`, Small heading = `h4`, legacy `RichTextEditor.tsx:68`; "Mixed" when the selection spans styles); Bold, Italic, Underline (`aria-pressed`, `aria-keyshortcuts`); "Text colour: <name>" menu, with Default plus 10 named swatches (a loaded colour not in the list shows as "Custom"); Align left, Align centre, Align right, Justify (`aria-pressed`, one on; react-draft-wysiwyg's default options, `controls/TextAlignControl.tsx`); Bulleted list, Numbered list (`aria-pressed`); Increase indent, Decrease indent; Link (Ctrl/Cmd+K) and Image, both `aria-haspopup="dialog"`, not toggles; Insert field (FieldPicker). Icons are `aria-hidden`. Each button has a visible CSS tooltip with its name and shortcut, shown on hover and on keyboard focus and hidden with Escape (1.4.13). There's no `title`, so the name isn't read twice. While the pointer is inside the toolbar, only the hovered button's tooltip shows, so a keyboard-focus tooltip can't cover the button being reached for (FE-27). Hovering onto a tip keeps it open. In Windows forced colours, pressed buttons get a thicker border and an inner outline. Unavailable buttons use `aria-disabled` with a reason, as in TableToolbar (indent outside a list: "Put the cursor in a list to indent it"). Buttons are at least 32 px. Palette: legacy colours (`RichTextEditor.tsx:73-86`) except light grey `rgb(193,199,205)` (1.7:1 on white) and red `rgb(231,87,96)` (3.5:1), which fail 4.5:1; loaded content keeps whatever colour it has. **Focus:** mouse clicks on the toolbar don't take focus from the editor. Formatting keeps focus on the button. Inserting (field, link, image) returns focus to the editor after the inserted item. Escape or Cancel returns focus to the opening button. Link and Image open a dialog (P-5; the editor keeps its own native `<dialog>`, menus, tooltips and toolbar, styled with Postmark tokens to match the app's shadcn dialogs, D-057, D-074). The Link dialog has "Link text" (only when nothing is selected) and "Web address" (fields allowed; bare hosts get `https://`, D-057), with the buttons "Insert link" / "Save link", "Remove link" and Cancel. The Image dialog has "Image address" (an allowed host or a field), "Alt text" and "The image is decorative (no alt text)", with "Insert image". Errors end with a full stop, and focus moves to the field. **Tab:** one handler lets Tab and Shift+Tab leave from anywhere, including lists and tables (D-057). The indent buttons replace list Tab. **Editable area:** `role="textbox"`, `aria-multiline="true"`, labelled by the "Message" label. **Field token:** in the editor view (not the saved HTML, so D-042 re-save stability holds) a screen reader reads "field: name", or "field: nmae, not in your recipients" when unknown. After Insert field, a polite live region says "Field name inserted.", every time. **Saved HTML:** a trailing empty `<p>` is dropped, and alignment is stored on `li`/`td` (D-057). **Built in S-031b** (D-057, D-069): FieldPicker on `{{`; the image "Link to (optional)" field, hint "Where the image goes when clicked: a web address or a field" (legacy `controls/ImageControl.tsx:150`); and the legacy list depth limit: 5 levels (draft-js depth 0-4, legacy `RichTextEditor.tsx:47, 213-221`). At the fifth level, Increase indent is `aria-disabled` with "Lists can have up to 5 levels". For the Message step (S-030): a `describedBy`/`invalid` pair for the editable area, a `focus()` handle for Review's blocker links, and an `onBlur` that fires only when focus leaves the whole editor, toolbar and dialogs included (built in 3de4a67). Also a `readOnly` mode for the version-conflict state (J2): `aria-readonly`, not editable, toolbar hidden. **Not built:** Undo/Redo buttons (Ctrl/Cmd+Z works) and "Bold on/off" announcements. Screen-reader pass: `notes/fullstack-engineer-editor-s031a-checklist.md` (human). | default, focus, read-only preview | 01 f2 | `common/rich-text-editor/**` (draft-js) |
| **TableToolbar** | Appears in the editor toolbar as a "Table" group while the caret or a cell selection is inside a table (S-031b, D-047). Labelled buttons: Add row above, Add row below, Add column left, Add column right, Delete row, Delete column, Header row (toggle, `aria-pressed`), **Merge cells**, **Split cell**, Delete table. Built on TipTap's table commands. Each button's enabled state comes from the command's `can()` check, so the UI never offers what the editor would refuse. **Merge cells** needs 2 or more cells selected that form a rectangle. Their text is kept, joined into one cell in reading order. **Split cell** needs the caret or selection in a merged cell. Text stays in the top-left cell and the new cells are empty. No text is ever removed (D-039). Unavailable buttons use `aria-disabled="true"`, not `disabled`, so they stay in the toolbar's arrow-key order and the reason is read out through `aria-describedby`: "Select 2 or more cells next to each other to merge" / "Put the cursor in a merged cell to split it". **Keyboard:** arrow keys move between cells; **Shift+Arrow** extends the selection cell by cell (ProseMirror cell selection); Tab is not captured, so it leaves the editor as everywhere else (`accessibility.md` 2.1.2). TipTap's default Tab-to-next-cell binding, which adds a row in the last cell, is removed. **Screen reader:** a polite live region announces the selection ("3 cells selected, row 2, columns 1 to 3") and each result ("Cells merged" / "Cell split into 3"). The exported HTML uses `colspan`/`rowspan` on `td` and `th`. Header cells merge like any other (D-048 widens our sanitiser to allow spans on `th`; legacy allowed them on `td` only, `legacy/shared/src/templating/xss-options.ts:68-69`). **As built (S-031b):** a "Table" button after Image opens "Add table" (Rows and Columns, 1 to 20, default 3; "First row is a header row"; "Insert table"; error "Enter a number from 1 to 20."). The caret then goes to the first cell. Inside a table the button is `aria-disabled` with "Tables can't go inside tables". Delete row and Delete column on the only row or column give "Use Delete table to remove the only row" / "…only column". Merged text keeps one line per cell (`<br>`, not paragraphs, because of email `p` margins), and the merge announcement is "Cells merged. Their text is now in one cell." **Delete table** has no confirm: Ctrl/Cmd+Z restores it and the live region says "Table deleted. Press Ctrl+Z to undo." | no table (group hidden), caret in a cell, cells selected, merge available, split available, header row on/off, at 20×20 limit (add row/column disabled with reason "Tables can have up to 20 rows and 20 columns") | 01 f8 | `controls/TableControl.tsx` (insert-by-grid only; no row, column, merge or split editing) |
| **FallbackPopover** | Set text used when a field is empty for a recipient. **P1** (D-025), after the templating parity port; the editor's field node carries the fallback from day one. Pattern from useSend `packages/email-editor/src/nodes/variable.tsx:169-240`, studied only (D-021). | no fallback, fallback set | 01 f2 | none |
| **TestSendPanel** | A form dialog "Send a test email" (shadcn `dialog`, D-090; opened from "Send a test" above the preview and from the Test section; focus starts in Address 1, returns to the opener; the page's one status region announces the result) holding the content of `mockups/test-send.html`. As built (UX-31 M3): the body scrolls inside the dialog with a fixed footer for Cancel and "Send test to N addresses", the result shows at the top of the body under the description, and Cancel becomes Close after a send. **Addresses:** a `fieldset` "Send the test to" with one `type="email"` field per address ("Address 1"…"Address 5", `autocomplete="email"` on the first), the first prefilled with the officer's address; "Add another address" until 5, then "You've added 5 addresses, the most for one test."; extra fields have "Remove" (name "Remove address 2"); duplicates dropped silently; errors above the field (P-2), focus to the first invalid field on send. Outside production, an address not on the recipient allowlist gets the server's field error "This test environment can't send to this address. Use an address on its allowlist." under that address (matched by address, since duplicates are dropped), with focus to the first (D-101 (6), D-102 (10)). **Fill fields using:** RecipientPicker. **Button:** "Send test to 3 addresses" (`lg`), busy "Sending test…" with `aria-disabled` (keeps focus). **Result** next to the button: success is the polite status sentence (J4); rate limit and server errors are `role="alert"` and say "Nothing was sent". Needs a checked recipients file when the message has fields; otherwise the card shows only an info alert with "Go to Recipients". With no file and no fields, the test sends without the row picker (D-084, D-086). Message blockers, and a field missing from the file (D-083), show as the same links as Review's summary. Limit: 20 test emails per officer per rolling hour, each address counts as one, all or nothing; the error gives the time this test can be sent (D-084). A message changed since the last test shows the warning "You changed the message after your last test" above the card. | idle, several addresses, address error, sending, sent, rate limited, server error, out of date, no recipients, no recipients and no fields (no picker), recipients checking, message not ready, field not in the file (blocked) | 01 f3 | `email/EmailCredentials.tsx`, `EmailValidationInput.tsx` |
| **RecipientPicker** | Picks the row that fills the test's fields. Not a `select` or combobox: a file can have 1,000,000 rows. A summary of the current row ("Row 2 · tan.ah.kow@example.com", spreadsheet numbering) with a `dl` of each message field's value; "Previous recipient" / "Next recipient" (`aria-disabled` at the ends, with the reason); "Use a different recipient" search (email address or row number) + Find, whose matches are buttons "Use row 3 · lim.mei@example.com" (up to 20). Choosing moves focus to the summary and announces "Using row 3, lim.mei@example.com." Default: the first recipient who will receive the email. Uses the import-rows API (FE-32). Searches only rows that will receive the email. | current row, searching, matches, no match, field empty or missing | 01 f3 | none (legacy always used row 1, unlabelled) |
| **SourceChooser** | Radio cards: mailing list or one-off file. | lists exist, no lists | 02 f1 | none |
| **ListPicker** | Searchable radio table of mailing lists. | loading, populated, no match, empty, error | 02 f2 | none (M-01) |
| **RecipientUpload** | Card "Upload a file" (`mockups/recipients-step.html`): the columns needed (from the message's fields), drop zone + "Choose file" (File upload, 2.5.7), "Download a sample file with your columns (CSV)", and a "How to save a spreadsheet as a CSV file" `details`. "Save as list" waits for S-042 (D-079). Uploading: file name and size, progress bar, "Cancel upload", "Keep this page open until the upload finishes"; leaving the To view mid-upload asks "Leave and cancel the upload?" ("Your file hasn't finished uploading. If you leave now, the upload stops and you'll need to choose the file again.", buttons "Stay on this page" first, then "Leave and cancel the upload"; as built in FE-43). It lives in the To view of the campaign page (D-090), which has Done at the top and at the end of a long review. Checking: "Checking rows… N checked so far" (no bar, total unknown), "You can leave this page"; no cancel. Errors sit inside the card above the drop zone, so another file can be picked at once. Browser-found errors take focus; server-found ones are `role="alert"` without a focus move. When the focused control disappears, focus goes to the new state's heading. Status announcements per `accessibility.md` "Upload, checking and test send". With a checked file, "Upload a different file" reopens the card with "This campaign keeps using <file> until your new file is checked". | idle, uploading (%), checking (rows), the nine errors, replacing (old file still in use) | 02 f3, f4 | `common/csv-upload/CsvUpload.tsx`, `sample-csv/SampleCsv.tsx` |
| **CountTiles** | Will receive (navy left bar, first) / Invalid addresses / Repeated addresses removed (or kept) / Unsubscribed / Bounced or reported as spam before. Each tile reads number, title, description, then its action: a named download ("Download 48 repeated rows (CSV)") or, for Invalid, "View 312 invalid addresses" (`aria-expanded`, opens the InvalidRowsTable below the tiles). **Zero tiles stay visible** ("0", muted, "None in your file.", no action), so officers can see the check ran (changed in UX-23; was hidden). Not live regions; a "Keep repeated addresses" change is announced once through the step's status region. Line under the tiles: each row counted once; unsubscribes and bounces are checked again at send. | values, zero, duplicates kept | 02 f5 | `CsvUpload.tsx` summary |
| **FieldCheck** | List of message fields: found / missing / empty in N rows. | all found, some missing | 02 f5 | none |
| **InvalidRowsTable** | Row, value, plain-language reason; download; continue without. | rows, skipped | 02 f6 | none |
| ~~ReviewChecklist~~ | **Removed (D-090):** there's no separate Review page; CampaignChecklist and SendActions on the campaign page do its job, and blockers are section flags instead of an error summary. | | | |
| **RecipientPreview** | The campaign page's right column (D-090). Themed email rendered on the server for recipient N and shown in a script-free sandboxed iframe (FE-3), fixed at 24 rem with internal scroll (it can't size to content). The row line "Row 2 · 1 of 4,812" with Previous / Next sits **above** the frame, so officers always see which recipient they're looking at (UX-31 M1). Before recipients: fields show as blue tokens and a note says so; before a subject and message: an empty-state sentence. Under 1024 px it stacks below the checklist. | empty, fields as tokens, recipient N | campaign-page | `common/preview-block`, `email-preview-block` |
| **SendConfirmDialog** (was ConfirmSummaryDialog) | `alertdialog` (P-5) titled "Send this campaign now?", described by a definition list (Campaign, From, Subject, Recipients "4,812 from flu-oct.csv", Starts "Now"), the line "Once sending starts, you can't stop it or take emails back." (no Stop this sprint, D-098), and "Go back" + "Send to 4,812 recipients". **Open:** focus on Go back; backdrop clicks ignored; Escape closes. **In flight:** primary reads "Starting…", both buttons `aria-disabled` (focus stays on the primary), Escape ignored. **Success:** closes; the page becomes RunStatus Starting and focus goes to its heading. **Errors** sit in an alert above the summary (`tabindex="-1"`, focused, not `role="alert"`), each saying what did and didn't happen: busy ("We couldn't start sending. Nothing was sent." + Try again), no reply ("We didn't hear back, so we don't know if sending started." + Try again, safe because the route is one-shot), changed in another tab (only "Load the latest version"), something needs fixing (the blockers in section-flag wording, only "Go back to the campaign"), already sending (only "See sending status"), not on the allowlist (non-production, D-101: "312 recipients aren't on this test environment's allowlist. Nothing was sent.", Go back only). Non-production always shows a "Test environment" allowlist notice. Copy and the route-answer mapping: `mockups/campaign-page.html` states 8a-8i and notes. Schedule reuses it later with "Starts: <date> SGT". | default, test environment, in flight, busy, no reply, changed, blocked, already sending, not on the allowlist | campaign-page 8a-8i | `common/confirm-modal/ConfirmModal.tsx`, `email/EmailSend.tsx:58-78` (generic confirm, errors swallowed) |
| **RunStatus** | Sprint 6's read-only status page after Send (D-093 (4), D-098 (2)): header badge, a banner (`section` labelled by its `h2`, `tabindex="-1"`) with the state heading, one or two sentences and "Updated hh:mm:ss am"; a table "What happened to each email" (Status as row header, What it means, Emails; zero rows muted, not hidden; Total last); "What you sent" (`dl`) and the preview. Starting has no table; Sending adds a native `progress` and "Not sent yet"; Sent adds "Tell us how this went" (F-93). Heading arithmetic and polling intervals in the mockup notes. Not a live region itself: state changes go through the page's one status region (`accessibility.md` "Send and status"). Poll failure keeps the numbers and shows "Couldn't refresh at …" with Refresh now. S-061 grows it into StatusBanner + DeliveryBreakdown + LiveUpdateNote. | starting, sending, couldn't refresh, sent, sent with bounces/failures/unconfirmed, sent with nobody left (D-101 (5), no table) | campaign-page 9a-9f | `common/progress-details/ProgressDetails.tsx` |
| **SchedulePicker** | Date + time (SGT), live sentence "Sends on … in N days", past-time error. | default, error | 01 f7 | `scheduling-modal/SchedulingModal.tsx` |
| **StatusBanner** | Campaign state heading, sentence, actions. One per state in J7. | scheduled, queued, starting, sending, stopping, stopped, sent, sent with failures, halted | 03 f1–f8 | `*Detail.tsx` headers, `CampaignScheduledInfo.tsx` |
| **DeliveryBreakdown** | Table of status, meaning, count. | loading, live, final | 03 f4 | `ProgressDetails.tsx` stats table |
| **LiveUpdateNote** | "Updated 10:52:05", stale warning, Refresh now. | fresh, stale, failed | 03 f4, f9 | `ProgressDetails.tsx` "Stats last retrieved" |
| **ReportDownload** | Report button with text state and expiry date. | unavailable, preparing, ready, downloading, failed, expired | 03 f10 | `common/export-recipients/ExportRecipients.tsx` |
| **SecretOnceField** | Shows an API key once, Copy, "I've saved this key" tick before closing. | shown, copied | (J12) | `settings/api-key/CopyModal.tsx` |
| **PasteRecipients** | Text box for short lists, one address per line, optional header row; goes through the same review as upload. Pattern from useSend `contacts/[contactBookId]/bulk-upload-contacts.tsx:429-459`, studied only. | empty, parsed (counts), error | (J10) | none |
| **ListSummary** | Mailing list detail header: totals, unsubscribed, columns, recent campaigns. Pattern from useSend `contacts/[contactBookId]/page.tsx:279-426`. | loading, ready | (J10) | none |
| **EmptyState** | Short sentence, why it matters, one primary action. | per page | 02 f1, f2 | various "There's nothing to show yet!" |

---

## 3. Interaction patterns

### P-1 Saving
- Drafts auto-save 1 s after typing stops and on blur (F-14). One save model for every field
  (fixes legacy #11, BCC me).
- Failed saves keep retrying with backoff and show "Couldn't save" + Retry until they succeed.
  Leaving the page with unsaved changes asks for confirmation.
- Saves are raw draft saves with a version number. If the draft changed in another tab, the save
  is rejected (409) and the officer sees "This draft was changed in another tab" with Reload; the
  unsaved text is kept on screen to copy. Template checks (fields, sanitising) run separately and
  never delete recipients (FE-3; legacy did, `legacy/backend/src/email/services/email-template.service.ts:96-163`).
- Exception: protected-email Message B is never saved (J6). Its step shows a permanent notice and
  the leave-page confirmation is always on while it has text.

### P-2 Validation and errors
- Validate on blur and on submit, not on every keystroke. Never block typing.
- Field errors: text above the field, red border plus an icon (not colour alone), field gets
  `aria-invalid="true"` and `aria-describedby` to the message.
- Page-level blockers: an error summary at the top, focused on arrival, each item a link to the
  field (Review step).
- Error copy always has: what happened, why if known, what to do. No raw server messages without
  a sentence around them. Errors never auto-hide (legacy `CreateUpdateModal.tsx:23-29` hides them
  after 5 s).

### P-3 Loading
- Under 300 ms: show nothing. Over 300 ms: skeletons for content regions, button label change for
  actions ("Sending…", "Starting…").
- Long server work (CSV checking, sending): show progress in numbers, say the officer can leave,
  and restore the same state on return.

### P-4 Live data (polling)
- Campaign stats and CSV checking are polled (F-30, F-50). The frontend never infers a status the
  backend didn't return (fixes #13, #18).
- On poll failure, keep last values, show "Couldn't refresh at hh:mm:ss", keep retrying, offer
  Refresh now. The "Updated" time is the server's `updated_at`, not the browser clock (FE-3).
- Progress with an unknown total (CSV checking while streaming) shows a running count ("7,100
  rows checked"), never a made-up percentage.
- Screen readers: one polite live region with a summary sentence, throttled to one announcement
  per 30 s and on state changes (Sending → Sent). Tables are not live regions.

### P-5 Dialogs
- Forms use shadcn `dialog` (`role="dialog"`). Confirmations use shadcn `alert-dialog`
  (`role="alertdialog"`), which also ignores backdrop clicks. Both are `aria-modal`, labelled by
  the title and described by the summary (`aria-describedby`). This replaces the FE-3 workaround
  for SGDS, which had no `alertdialog` (D-070).
- Focus moves into the dialog on open, is trapped while open, and returns to the trigger on close.
- Escape closes, except while a request is in flight.
- Clicking the backdrop does nothing for confirmations (prevents accidental cancel or confirm).
- Initial focus: the first field for forms; the safe button ("Go back", "Keep sending") for
  confirmations.

### P-6 Consequential actions (send, schedule, stop, retry, delete, cancel schedule)
- The confirm names the object and the size: "Send to 4,812 recipients", "Retry 12", "Delete 'Oct
  flu list' (5,202 recipients)".
- Not offered when unsafe: Delete is not shown for Scheduled or Sending campaigns or lists in use.
- Errors stay in the dialog, with a statement of what did and didn't happen ("Nothing was sent").
- Destructive buttons use the danger style plus a verb label; never "Yes" / "OK".

### P-7 Time
- Every time shown to officers is SGT and says so where it can be ambiguous (schedule, stopped
  at, report expiry). Format: "Tue 20 Oct 2026, 9:00 am SGT". Relative time alongside ("in 4
  days") where it helps.

### P-8 Numbers
- Thousands separators, tabular figures in tables, right-aligned numeric columns.
- The "Will receive" number is computed once on the server and reused everywhere (review, confirm,
  campaign page) so the officer never sees two different counts.

### P-9 Empty states
- One sentence of what goes here, one of why it's useful, one primary action. No illustrations
  required (legacy used large images, e.g. `Campaigns.tsx:559-563`).

### P-10 Focus and navigation
- Every interactive element is a real `button`, `a` or form control. No clickable `div`/`i`
  (legacy `DropdownFilter.tsx`, `ProgressPane.tsx`, `Credentials.tsx`, UX-1 §4.5).
- Visible focus indicator on everything, at least 2 px, 3:1 contrast.
- Sticky elements (masthead, info banner, top nav) must not cover the focused element (WCAG
  2.4.11). Legacy's sticky info banner (`Dashboard.tsx:19-36`) is replaced by a non-sticky notice.
- Opening a section view (Message, To) puts focus on its `h1`, or in the field its Edit names; "Done" or
  Back returns to the campaign page with focus on that section's heading (D-090).

---

## 4. Review log (UX-6)

Outcomes of fullstack-engineer's FE-3 buildability review. Their side is recorded in
`docs/rewrite/notes/fullstack-engineer-reviews.md`.

FE-3 verdict: all three wireframes **buildable with changes** (2026-10-15). Rows 1-4 and 17 were
about SGDS and are superseded by D-070 (shadcn/ui); they're kept as a record.

| # | Issue raised (FE-3) | Decision | Changed in |
|---|---|---|---|
| 1 | SGDS package and element mapping | Adopted `@govtechsg/sgds-web-component` 3.30.0 and the element names | components.md §1 |
| 2 | `sgds-modal` has no `alertdialog` role | Accepted: `role="dialog"` + `aria-describedby`; block backdrop/Escape with cancelable `sgds-close` | components.md P-5, §1; wireframes 01 f6, 03 f1/f5/f7; accessibility.md 4.1.2 |
| 3 | `sgds-datepicker` is date-only | Native time input with SGDS styling, labelled SGT | components.md §1; 01 f7 |
| 4 | `sgds-stepper` can't show per-step badges | Build CampaignStepper ourselves | components.md §2 |
| 5 | Auto-save must not re-run the legacy template save that deletes recipients; two tabs can collide | Draft PATCH with version check; new "changed in another tab" state; checks run separately | components.md P-1, SaveIndicator; 01 f2 |
| 6 | Field fallback `{{name\|there}}` is new syntax | Agreed: **P1** (D-025), as a pre-pass after the parity port; field node carries a fallback attribute from the start | journeys.md J2; components.md FallbackPopover; 01 f2 |
| 7 | Keep-duplicates toggle conflicts with a DB unique constraint (FE-2 C1) | Kept in the design (D-008 requires the opt-out); C1 fixed in `architecture.md` v3 §5.1 | 02 f5 (comment) |
| 8 | Unsubscribed/bounced tiles must be recomputed at view time | Agreed; no UX change (tiles already say "will receive" now) | 02 f5 (comment) |
| 9 | Row-cap error can't state the exact total | Copy changed to "more than 1,000,000 rows" | 02 f4; journeys.md J3 |
| 10 | CSV checking total unknown while streaming | Copy changed to a running count; pattern added | 02 f3; components.md P-4 |
| 11 | Report all row errors, not only the first | Error lists rows and offers a download of all problem rows | 02 f4 |
| 12 | Retry excludes "unconfirmed" messages | Added an Unconfirmed row to the breakdown and a line in the retry confirm | 03 f4, f7; journeys.md J7 |
| 13 | "Minutes left" needs a rate | Based on the last 30 s, hidden when the rate is 0 | 03 f4 |
| 14 | Stop/resume needs the FE-2 A2 queue fix | Kept as designed (D-022); A2 fixed in `architecture.md` v3 §6.2, §6.5 | 03 f5 (comment) |
| 15 | Preview rendered server-side in a sandboxed iframe | Agreed | components.md RecipientPreview |
| 16 | Stale test enforced server-side (content hash) | Agreed; no UX change | — |
| 17 | Element a11y not yet verified | Sprint 1 axe + keyboard pass per SGDS element | components.md §1; accessibility.md §5 |

All 17 outcomes are also recorded on fullstack-engineer's side (`notes/fullstack-engineer-reviews.md`,
FE-3 outcomes), with 01, 02 and 03 confirmed buildable. UX-6 closed 2026-10-15.

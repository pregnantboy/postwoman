---
name: Postman, Envelope
description: The officer app for emailing citizens. Each campaign is an envelope on warm, rough paper.
colors:
  paper: "#f6f1e7"
  card: "#fffcf6"
  paper-deep: "#efe8da"
  ink: "#221d17"
  ink-soft: "#3a3229"
  muted: "#645a4c"
  rule: "#e2d8c6"
  rule-strong: "#8a7e6b"
  navy: "#1f2f5c"
  navy-deep: "#142045"
  navy-soft: "#e8ecf5"
  kraft: "#ead9bc"
  kraft-rule: "#dfc9a4"
  stamp-red: "#c8402a"
  warning: "#854d0e"
  warning-soft: "#fdf2d8"
  warning-rule: "#f0d58f"
  danger: "#a12a1c"
  danger-soft: "#fbe9e6"
  danger-rule: "#f1bfb6"
  success: "#1d5b34"
  success-soft: "#e6f2e8"
typography:
  title:
    fontFamily: "Bricolage Grotesque Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.074rem"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-0.025em"
  section:
    fontFamily: "Bricolage Grotesque Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.2rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.015em"
  count:
    fontFamily: "Bricolage Grotesque Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3.583rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.04em"
  body:
    fontFamily: "Bricolage Grotesque Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0em"
  label:
    fontFamily: "Bricolage Grotesque Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
rounded:
  field: "4px"
  card: "6px"
  pill: "999px"
spacing:
  3xs: "2px"
  2xs: "4px"
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "40px"
  2xl: "64px"
components:
  button-primary:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    height: "48px"
    padding: "0 24px"
  button-primary-hover:
    backgroundColor: "{colors.navy-deep}"
  button-primary-unavailable:
    backgroundColor: "{colors.paper-deep}"
    textColor: "{colors.muted}"
  button-secondary:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "40px"
    padding: "0 16px"
  button-secondary-hover:
    backgroundColor: "{colors.paper-deep}"
  button-small:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "32px"
    padding: "0 12px"
  envelope:
    backgroundColor: "{colors.kraft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "24px 40px 40px"
  letter:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
  stamp:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    width: "96px"
    height: "112px"
  postmark-problems:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.warning}"
    size: "132px"
  postmark-sending:
    backgroundColor: "{colors.navy-soft}"
    textColor: "{colors.navy}"
    size: "132px"
  tag-recommended:
    backgroundColor: "{colors.navy-soft}"
    textColor: "{colors.navy}"
    rounded: "{rounded.pill}"
  field-chip:
    backgroundColor: "{colors.navy-soft}"
    textColor: "{colors.navy}"
    rounded: "{rounded.field}"
  note-info:
    backgroundColor: "{colors.navy-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
  note-error:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
---

# Design System: Postman, Envelope

Status: **approved direction** (D-114, human 2026-10-30), replacing the interim file and the Postmark composition
(D-071). The colours are Postmark's, unchanged. Product truth: `PRODUCT.md`. Decisions: `docs/rewrite/decisions.md`.
Reference screens: `docs/rewrite/ux/redesign/round-3/envelope/` (the round-3 record) and the full state set in
`docs/rewrite/ux/redesign/envelope/` (UX-43). Critique: `.impeccable/critique/2026-10-30T07-28-40Z__envelope.md`
(34/40, up from 26/40).

## Overview

**North star: a letter you post with care, laid out like a form you already know** (D-118). The campaign page is a
plain, predictable column of parts in order: To, From, Message and Test. Each part has the same anatomy and one
button in the same place, and Send sits top right. The Envelope theme lives in materials, never in the layout:

| Material | Is |
|---|---|
| Rough warm paper, the Postmark palette, Bricolage | the ground and voice of every screen |
| The perforated stamp beside the title | the campaign's status (Draft); read-only |
| The email preview as a folded sheet of paper | what citizens will read, for a named row |
| The envelope in the send sheet | the summary of who it's from and who it goes to, with the count set largest |
| The postmark, after sending | the outcome (Sending, Sent, Sent with problems) with date and SGT time |

Nothing interactive lives inside an illustration (D-118).

It is an Operate surface: the world lends palette, type, density and one signature object (the envelope). The
navigation, controls, dialogs and tables are standard ones. Warm, rough paper is the ground. The type is one friendly
grotesk. Navy is the one action colour.

**Key characteristics:** the count is the loudest thing on every screen that leads to sending. Send is the only
filled button (D-108). Every irreversible step names its object and size. Every time says SGT. Status is never colour
alone: it is always a word, and an icon where it warns.

## Colors

Postmark's palette, unchanged (`apps/web/src/styles/globals.css` today). Strategy: restrained, plus the kraft
envelope as a committed surface.

### Primary
- **Navy** `#1f2f5c` (hover `#142045`): the one filled button (Send), links, the focus ring, field chips, the
  Recommended tag, the info note and the Sending postmark. Never used for decoration.

### Neutral
- **Paper** `#f6f1e7`: the page ground, under the rough-paper texture.
- **Card** `#fffcf6`: the letter, tables, dialogs, inputs and secondary buttons.
- **Paper deep** `#efe8da`: table heads, unavailable buttons, the progress track's ground.
- **Kraft** `#ead9bc` with **kraft rule** `#dfc9a4`: the envelope only. Kraft rule draws the decorative lines between
  the address block's lines (it is not a UI boundary, so it is exempt from 1.4.11).
- **Ink** `#221d17`, **ink soft** `#3a3229`, **muted** `#645a4c`: text. Muted is for labels and help, never for a
  fact the officer must check.
- **Rule** `#e2d8c6`: dividers. **Rule strong** `#8a7e6b`: input and secondary button borders (3:1 or better).
- **Stamp red** `#c8402a`: the logo mark only. Never a status, never an error.

### State
- **Warning** `#854d0e` on `#fdf2d8` (rule `#f0d58f`): "Sent with problems", problem rows, the warning icon.
- **Danger** `#a12a1c` on `#fbe9e6` (rule `#f1bfb6`): errors that block, such as "We couldn't start sending. Nothing was
  sent." and the couldn't-refresh line.
- **Success** `#1d5b34` on `#e6f2e8`: the list's "Sent" chip and a clean Sent postmark (9d).

### Contrast pairs (WCAG 2.x, computed)

| Pair | Ratio | Use |
|---|---|---|
| ink on paper / card / kraft | 14.85 / 16.33 / 12.06 | all text |
| muted on paper / card / kraft / paper deep | 6.00 / 6.60 / 4.87 / 5.54 | labels, help |
| muted on the darkest textured paper (rendered, 1st percentile `#e6dfd3`) | 5.10 | worst case under the texture |
| card on navy | 12.66 | Send label |
| navy on paper / navy soft / kraft | 11.52 / 10.96 / 9.36 | links, chips, focus ring |
| warning on warning soft / paper | 6.16 / 6.09 | problems |
| danger on danger soft / paper | 6.25 / 6.51 | errors |
| success on success soft | 7.02 | Sent chip |
| rule strong on card / paper | 3.89 / 3.53 | field and button edges (1.4.11) |
| muted on paper deep (unavailable button) | 5.54 | unavailable Send is still readable |

### Named rules
- **One action colour.** Navy fills exactly one button per screen: Send, or the step that stands in its place
  (Try again, Send test, Done). Everything else is outlined on card.
- **Kraft is the envelope.** No other surface uses kraft, so the envelope always reads as the campaign.

### Tailwind v4 variables

Keep the shadcn names the code already uses and change only values and additions (FE-61). In `globals.css`, `:root`
holds the colours and texture opacities. Radius, shadows, motion and type live in `@theme` as literal values, with no
`:root` copies under the same names:

```css
:root {
  --background: #f6f1e7; --foreground: #221d17;
  --card: #fffcf6; --card-foreground: #221d17; --popover: #fffcf6; --popover-foreground: #221d17;
  --primary: #1f2f5c; --primary-hover: #142045; --primary-foreground: #fffcf6;
  --secondary: #efe8da; --secondary-foreground: #221d17;
  --muted: #efe8da; --muted-foreground: #645a4c;
  --accent: #e8ecf5; --accent-foreground: #1f2f5c;
  --destructive: #a12a1c; --destructive-foreground: #fffcf6;
  --border: #e2d8c6; --input: #8a7e6b; --ring: #1f2f5c;
  --success: #1d5b34; --success-muted: #e6f2e8; --success-border: #b9dcc2;
  --warning: #854d0e; --warning-muted: #fdf2d8; --warning-border: #f0d58f;
  --danger: #a12a1c;  --danger-muted: #fbe9e6;  --danger-border: #f1bfb6;
  --brand-kraft: #ead9bc; --brand-kraft-rule: #dfc9a4; --brand-stamp: #c8402a;
  --ink-soft: #3a3229;
  --texture-fibre: 0.12; --texture-speck: 0.08;
}
@theme inline {
  --font-sans: "Bricolage Grotesque Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-display: var(--font-sans);
  --font-mono: ui-monospace, SFMono-Regular, Menlo, monospace;  /* system only, no font file (IE-31) */
  --color-brand-kraft: var(--brand-kraft); --color-brand-kraft-rule: var(--brand-kraft-rule);
  --color-ink-soft: var(--ink-soft);
  --text-count: 3.583rem; --text-count--line-height: 1; --text-count--letter-spacing: -0.04em;
  /* Radius: explicit values replace the --radius multipliers. Pills (buttons, tags) use rounded-full. */
  --radius-sm: 4px;   /* fields, field chips */
  --radius-lg: 6px;   /* cards, envelope, letter, notes, dialogs */
  /* Shadows: literal here only */
  --shadow-envelope: 0 18px 40px -18px rgb(34 29 23 / 0.16), 0 2px 4px -2px rgb(34 29 23 / 0.16);
  --shadow-letter: 0 2px 6px -3px rgb(34 29 23 / 0.16);
  --shadow-sheet: 0 30px 60px -20px rgb(34 29 23 / 0.16);
  /* Motion: our own easing name, so Tailwind's built-in ease-out stays as it is */
  --ease-paper: cubic-bezier(0.16, 1, 0.3, 1);
  --dur-micro: 120ms; --dur-short: 220ms;
  /* the existing --color-* mappings stay as they are */
}
```

## Typography

**Bricolage Grotesque** (OFL), one variable family for everything, from `@fontsource-variable/bricolage-grotesque`.
It replaces Inter and Fraunces (D-114 keeps it unless the human says otherwise).

- **Import (D-115 (1)):** `@fontsource-variable/bricolage-grotesque/opsz.css` (the opsz and wght axes) is the only
  font import in `globals.css`. The family name it registers is **"Bricolage Grotesque Variable"**, which is what
  `--font-sans` names. Never port the mockups' Google Fonts links. The mockups name the font differently to load it
  from Google, so copying their stack as-is would fall back to the system face without any error.
- **Subsets (D-115 (2)):** the family keeps its extended subsets, so recipient names render. The Latin-only rule
  for a display family (D-111 (2)) is dormant, because there is no separate display family.
- **Licence (D-115 (3)):** ship the OFL text as `apps/web/public/assets/bricolage-grotesque-OFL.txt`, beside the
  existing licence files. Remove the Inter and Fraunces licences when those fonts go.
- **Fallback (D-115 (6)):** the system UI stack. It is not yet proven that it is close enough in metrics that the
  send sheet's title and buttons don't clip with web fonts blocked. That stays open until the fonts-blocked e2e runs
  (IE-31 §4, FE-62).
- **Weights:** 400, 600 and 700 only. 600 for headings, labels that carry facts, and buttons. 700 for the count and
  the stamp. No italics.
- **Mono:** none. Counts use the family's tabular figures (`font-variant-numeric: tabular-nums` on `body`).

### Hierarchy

| Role | Size | Weight | Use |
|---|---|---|---|
| Count | 3.583rem (2.488rem in the sheet, 2.986rem on status) | 700, -0.04em | the To count on the envelope, "4,812 recipients" |
| Title | 2.074rem | 600, -0.025em | the page h1 (campaign name), the status headline |
| Sheet title | 1.728rem | 600 | "Send this campaign now?" |
| Section | 1.2rem | 600 | Test, Send, the letter's subject line |
| Body | 1rem / 1.55 | 400 | everything else, never smaller in running text |
| Label | 0.875rem | 400, muted | dt labels (From, To, Subject), help, "Saved at 10:51 am SGT" |
| Small | 0.75rem | 400 | the stamp's second line, the Recommended tag |

Labels are sentence case, never tracked capitals. The scale is fixed (ratio 1.2) with no fluid type.

## Layout

- **Container:** max 1440 px, gutter 48 px (24 px under 60rem, 16 px under 40rem).
- **Campaign page (D-118):** a header row: back link; the title, stamp badge, saved time and Rename on the left; Send and
  its reason or hint on the right (the only fixed place for Send). Below it, two columns, `minmax(0, 1fr)
  minmax(0, 26rem)`, gap 64 px: the parts card on the left, "What citizens will read" (the preview sheet) on the
  right. Under 60rem the preview moves below the parts. Under 40rem the header stacks and Send goes full width under
  the title, with its reason under it.
- **Candidate v4 (UX-43f, D-119):** `ux/redesign/envelope/campaign-v4.html` draws the campaign page as a compose
  window on one sheet. The title bar holds the name, the stamp, "Preview and test" with its one-line test status ("Test
  recommended" or "Tested 10:53 am SGT, row 2"), and Send at the top right: the one primary button, with its reason as
  one line under it when unavailable (`#send-why`). Below are the header fields (From, To, Subject, each with its label
  left and actions right), the formatting toolbar and the body. There is no footer bar and no side preview.
  **Preview and test** (`preview-test.html`, hash `#preview`) is a dialog: the letter preview of one row with the row
  picker (Previous, Next, "Row 2 of 4,812", find by row or address) on the left, and "Send a test to me" (up to 5
  remembered addresses, "Send test of row 2", inline result or error) on the right. They stack at 320. Gating is
  shown inside: no file and no fields (picker hidden, test allowed), a missing field, nobody to send to, and no file
  with fields block the test with their reasons. **Focus:** it opens on the "Row 2 of 4,812" line (`#row-now`, the
  live region for row changes). The result note takes focus after a send. Escape and Close return focus to "Preview
  and test". **Delivery:** if v4 is chosen, the rich-text editor loads with the campaign page rather than in the
  separate Message view. It stays out of `/`, which is what D-075 measures, but `/campaigns/:id` grows by the
  editor's chunk. FE-62 should report the new route size.
- **Upload dialog:** max 34rem, centred, with a max height, a scrolling body and a pinned footer.
- **Review panel:** a right-hand drawer, max 50rem wide and full height at 1280, full screen under 40rem, with a
  scrolling body and a pinned footer holding Done.
- **Send sheet:** max 50rem, centred, with internal scroll. The footer stacks under 40rem: the irreversibility line, then
  Send (full width), then Go back (D-117 (6)). Send is the top button. The title wraps rather than clips. The test
  dialog keeps its max height at every width: its body scrolls and its footer stays pinned.
- **Status page:** `minmax(0, 1fr) 300px`. Left: the postmarked envelope (from, to and postmark in one row), the
  headline, the counts and "What you sent" (the email for a named row). One sr-only `role="status"` paragraph carries
  the live announcements. Right: Subject, Last test and the times. Under 60rem the postmark moves under the address
  block. Under 40rem the counts table stacks each row (status and count on one line, meaning below).
- **320 px:** nothing scrolls sideways. Every button label stays on one line. The count may drop to 2.488rem.
- **Rhythm:** more space above a heading than below it. Parts of the envelope are separated by 24 px.

## Elevation & Depth

Depth is paper on paper:

| Level | Surface | Shadow |
|---|---|---|
| 0 | the textured page | none |
| 1 | the letter, tables, cards | `--shadow-letter` or a 1px `--border` (never both) |
| 2 | the envelope | `--shadow-envelope`, plus the transparent forced-colours border |
| 3 | the send sheet and dialogs over `rgb(34 29 23 / 0.45)` | `--shadow-sheet`, plus the transparent forced-colours border |

**Rough paper (texture, CSS only).** Two fixed, full-screen pseudo-elements on `body`, `pointer-events: none`,
`z-index: -1`, never animated:
- a fibre mottle: an SVG `feTurbulence` (fractalNoise, `baseFrequency 0.011 0.05`, 4 octaves) tinted warm brown, as a
  420 px tile at `--texture-fibre` (0.12);
- fine specks: `feTurbulence` at `0.85` with an alpha cut, as a 200 px tile at `--texture-speck` (0.08).

Both are `data:` URIs in `globals.css` (about 0.6 kB together). `img-src 'self' data:` already allows them, so there
is no request and no CSP change. The texture lives only on the page ground. Cards, the letter, dialogs and tables
are smooth, so running text never sits on grain. Exact code: the `body::before` and `body::after` rules in
`docs/rewrite/ux/redesign/envelope/app.css` and nothing else from the mockups (D-115 (5)); their tokens, fonts and
links are not for porting. Under `forced-colors: active` both layers are hidden.

**Forced colours (FE-61 (7)).** The envelope, the letter and both dialogs (send sheet, test dialog) carry
`border: 1px solid transparent`. It is invisible normally, and in forced-colors mode it becomes a system-colour
edge, so these surfaces don't vanish when their shadows and fills are dropped.

## Shapes

- Cards, envelope, letter, notes, dialogs: 6 px (`rounded-lg`). Fields and field chips: 4 px (`rounded-sm`). Buttons and
  tags: pill (`rounded-full`).
- **Stamp:** 96×112 px, card paper with a perforated edge (a 6 px dotted border in the stamp's own colour, background
  clipped to the padding box) and a 1 px inner frame in rule strong. It is rotated 2°. Read-only.
- **Postmark:** a 132 px circle with a 3 px double border, rotated -8°, with three wavy cancellation lines to its left
  (inline SVG, `aria-hidden`). Read-only.
- **Logo mark:** the existing stamp mark (`shell.tsx` `Mark`), 34×24 px in the top bar.

## Components

Every interactive component has eight states: default, hover, `:focus-visible` (2 px navy ring, 2 px offset,
instant), active (1 px down), unavailable, loading, error and success where they apply.

### Shell, masthead and footer
- **Top bar:** on the paper, 56 px, 1 px rule below. The mark and "Postman", the "Campaigns" link (current page: a
  2 px navy underline, also on `/campaigns/:id`, V-7), and at the right the officer's email and "Sign out". Under
  40rem the email hides and Sign out stays.
- **Masthead:** the gov.sg masthead appears only on signed-out and citizen-facing pages, above everything (V-6,
  D-077). It is never on the officer's signed-in screens.
- **Footer:** on the paper below the content, 1 px rule above, muted 0.875rem: Contact us, Terms of Use, Privacy
  Policy, Report Vulnerability, and "Built by" the OGP logo (D-077, `Footer.tsx`). Links are underlined in muted and
  turn navy on hover.

### Buttons
- **Primary** (navy, pill, 48 px on the page and in the sheet): Send ("Send to 4,812 recipients"), Try again, Send
  test, Done. One per screen. **Unavailable:** paper deep with muted text, `aria-disabled="true"`, still focusable, a
  ring on `:focus` (not only `:focus-visible`), described by its reason ("To send: add recipients, a sender name and a
  message." or "Tick the box to continue."). **Loading:** a spinner plus "Starting…" or "Sending test…", both buttons
  `aria-disabled`.
- **Secondary** (card, 1 px rule strong, 40 px): Go back, Refresh now, Choose file.
- **Row** (secondary, 40 px, 12 rem wide, full width under 40rem): every part's one action (Upload recipients,
  Review recipients, Upload a different file, Cancel upload, Add sender, Edit sender, Write message, Edit message, Send
  a test, Send another test, Send another). **Next:** the leading part's row button gets a 2 px navy outline and navy
  text, never a fill.
- **Small** (32 px with a 44 px hit area): the pager arrows, Close on the review panel, Copy subject, and "Tell us how
  this went".
- **Quiet** (text only, muted): Rename.
- An `<a>` styled as a button never shows an underline.

### Campaign parts (D-118)
One card on card paper, one row per part, in this order: **To, From, Message, Test**. Every row has the same
anatomy:
- a 2 rem **marker**: the number in a muted circle (To do); the number on navy (Next); a tick on success soft (Done);
  "!" on danger soft (Fix this); or the number on navy soft (Uploading, Checking, Editing);
- the **label** (h2) and a **status word**: Done, Next, To do, Fix this, Uploading…, Checking… or Editing. Test shows
  the Recommended tag instead;
- a one-line **summary** under the label;
- **one button** of the same size (12 rem, 40 px) in the same right-hand spot. Under 40rem it goes full width under
  the summary.

The **next part** gets the navy marker, "Next" and a 2 px navy-outlined button. Only one part leads at a time: To,
then From, then Test (Message is drawn To do while To leads). Done parts get the tick. Send is never in a row.

| Part | Empty | Done | Other states |
|---|---|---|---|
| To | "Nobody yet. Upload a CSV file with a column named recipient. We check every address before anything is sent." with Upload recipients (opens the upload dialog) | "4,812 recipients from flu-oct.csv. 390 rows left out: …" with Review recipients (opens the review panel) | Uploading (file, size, 60%, progress bar, the keep-open hint, Cancel upload); Checking ("Checking rows… N checked so far. You can keep working.", with Upload a different file: there is no cancel, and a newer import supersedes the checking one); Fix this (a server-side file error, an upload that stopped, or a blocker, with Upload a different file or Review recipients); a newer file checking or failed while the old one is kept (D-087) |
| From | "Add the sender name citizens will see, as "Name via Postman"." with Add sender | "Ministry of Health via Postman. Replies go to …" with Edit sender | Editing: the row grows into Sender name (live "Recipients see: …") and Replies go to, with Save (filled, the only explicit Save, D-095) and Cancel; errors above the field; leaving with unsaved changes asks "Leave without saving?" |
| Message | "Write the subject and the email. Type {{ to add a field…" with Write message | the subject, with fields as chips, with Edit message | Write and Edit message open the full-width editor view (unchanged, D-118 (4)) |
| Test | "No test sent yet. It goes to officer@example.gov.sg, filled in with row 2." with Send a test | "Sent at 10:53 am SGT to …, using row 2. It matches the message as it is now." with Send another | Stale: "Changed since your last test (10:42 am SGT)." with Send another test. **Blocked** (D-117, A7): Send a test is `aria-disabled`, described by its reason in `testReason()`'s wording, and the "It goes to …" line is hidden |

**Also:** while a conflict banner shows, the page is read-only: every part button and Send are `aria-disabled`,
described by "Load the latest version first." An autosave failure replaces the saved line with "We couldn't save your
changes. Check your connection." and Try again. Leaving during an upload asks "Leave and cancel the upload?". A newer
file that failed shows its own error on the To row with two buttons: Keep flu-oct.csv (dismisses the note) and Upload a
different file. Every To flag note has an id and `tabindex="-1"` so 8g can focus it.

**Send** (header, right): the primary button, "Send to 4,812 recipients" with "You'll see a summary before anything is
sent." under it. When unavailable, it is described by `#send-why`, one paragraph holding the current reason.

**Focus landings (D-117, A1):** each part (`#sec-to`, `#sec-from`, `#sec-message`, `#sec-test`) is `tabindex="-1"`
with a 2 px navy ring on focus. Pressing an unavailable Send moves focus to the first part that needs work.

### Upload dialog (`/campaigns/:id#upload`)
Opened by Upload recipients or Upload a different file. A `role="dialog"` sheet titled "Upload recipients" (or
"Upload a different file", with the note that the current file stays until the new one is checked). It holds the
columns line, the drag-and-drop zone with Choose file, the limits line, the sample-file link, "Choosing a file starts the upload and closes this. The To row shows its progress." and Cancel. Errors the browser finds before uploading (an Excel file, not a CSV, over 200 MB, no recipient column in the first
line) show as a danger note at the top of the body and take focus. Everything found after the file is chosen (too many
rows, unreadable, not UTF-8, no rows, our side) and an upload that stops on the network show on the To row instead,
with "Upload a different file". The row's error is `role="alert"`, so it is announced, and it takes focus only if
focus is still in the To row (FE-61 part 3). **Focus:** opens on Choose file; Escape and Cancel
close it and return focus to the button that opened it; choosing a file starts the upload, closes the dialog and moves
focus to the To row (`#sec-to`), whose status line announces the progress.

### Review panel (`/campaigns/:id#review`)
Opened by Review recipients. A `role="dialog"` right-hand drawer titled "Recipients", with Close at the top and Done
pinned at the bottom. Its body holds the whole review: the count block (with Upload a different file), Left out with
the four counts and the opened invalid-rows table (Row, recipient, Why we can't send), zero categories ("None in your
file."), Keep repeated addresses with its save error, Fields in your message (found, empty rows, missing), "Other
columns in your file, not used in the message", and "Check a few recipients" with Find a recipient and the first 5.
At 320 the counts come first, and the long tables (invalid rows, the first 5) are collapsed behind their View
buttons. **Focus:** opens on the panel's heading; Tab stays inside; Escape, Close and Done close it and return focus to Review
recipients; Back in the browser closes it (the hash is history).

### Stamp (status)
A small perforated badge beside the title: Draft. It never takes focus or hover, and has `cursor: default`. Screen readers get a "Status: "
prefix. In the campaign list the same statuses are **chips**: Draft (paper deep, ink), Sending (navy soft, navy),
Sent (success soft, success, check icon), Sent with problems (warning soft, warning, warning icon). The chip is one
shared component (FE-70).

### Postmark (outcome)
Sending (navy) "Sending, 30 Oct 2026, from 10:56 am SGT". Sent with problems (warning) "Sent with problems, 30 Oct
2026, 11:04 am SGT". Sent (success) for 9d and for 9e below the D-110 (3a) threshold (D-111 (6)). Starting (navy)
"Starting". Nobody left (9f) uses Sent.

### Preview sheet ("What citizens will read")
The email preview drawn as a sheet of paper: card paper, a 1 px rule, a slight shadow, one fold crease at 38%. Its
head says "As row 2 of 4,812 will see it, tan.ah.kow@example.com" with Previous and Next (unavailable at the ends, with
an sr-only "This is the first recipient."). Below are the sender, the subject and the email (the sandboxed frame,
titled "Email preview for row 2"). With no recipients, fields show as chips with "Fields show as {{name}} until you add
recipients…". With no message, it is a blank ruled sheet saying "Your email will appear here as citizens will see it,
once you write a subject and message."

### Send sheet (dialog)
An alert dialog, `role="alertdialog"`, focus on Go back when it opens, backdrop clicks ignored. Order: title, error
(if any, `tabindex="-1"`, takes focus), the envelope (From, Replies go to, To with the count and file, a "Starts now"
stamp), then a dl of Campaign, Subject and Last test, then the D-106 note and checkbox when there's no current test,
then a footer with Go back, "Once sending starts, you can't stop it or take emails back." (600, ink) and Send. The
summary is described with `aria-describedby` on the list and the note, never inside `AlertDialogDescription` (Known
issue 1). Every 8a-8m state keeps the copy in `docs/rewrite/notes/fullstack-engineer-2-redesign-states.md` §2.

### Test dialog
Same sheet shape: card, `--shadow-sheet`, fixed footer. After success the primary becomes **Done** and Cancel goes
away (FE-68). It opens on the previewed row and remembers addresses per browser (D-110 (3c)).

### Notes and errors
- **Info note:** navy soft, 1 px navy, info icon. Examples: "No test sent yet." and "Test environment".
- **Danger note:** danger soft, 1 px danger rule, warning icon. Examples: 8d, 8f, 8g, 8i and the couldn't-refresh
  line. Errors are always shown (D-009) above the facts they concern, and they take focus.
- **Warning:** only for outcomes (Sent with problems, problem rows), never for "you haven't tested" (D-106 (5)).

### Tables (counts, list)
Card with 1 px rule rows. The head row sits on paper deep in muted 400. Row headers are 600. Counts are 600 and
right-aligned in tabular figures. Problem rows (bounced, reported as spam, failed, unconfirmed, when non-zero) have a
warning-soft background and a warning icon before the status word. Zero rows stay, in muted. Total comes last.
"What it means" sits in every row. Under 40rem rows stack.

### Inputs
Card fill, 1 px rule strong, 4 px radius, 40 px high (the same height as the button beside it). Focus: navy ring,
the border width never changes. Invalid: danger border plus the message above the field (`aria-invalid`,
`aria-describedby`). Unavailable: paper deep plus `aria-disabled`.

### Progress
Native `<progress>` labelled "Sending progress", 8 px, rule track, navy value, rounded. No animation of the value
beyond the browser's.

### Motion
CSS only: `transform` and `opacity`, plus colour transitions (background, border and text colour) on controls
(D-115 (4)). `--dur-micro` 120 ms for hover and press, `--dur-short` 220 ms for the sheet entering (opacity plus 8 px
rise), `--ease-paper`. Under `prefers-reduced-motion: reduce` every transition is 0.01 ms
at the token level. Counts and progress never animate. No transition delays a focus move the tests pin (Go back on
open, the alert on failure, `#run-h` after Send). No blur and no animated texture.

## Known issues ledger

Every issue from the 2026-10-30 critique (`.impeccable/critique/2026-10-30T03-33-09Z__src-campaigns.md`):

| # | Issue | Fixed (how) or ruled out |
|---|---|---|
| 1 | Send summary in hint colour; no Replies go to or Last test; weightless irreversibility line | Fixed: the sheet's facts in ink, described by `aria-describedby`; the envelope's count largest; Replies go to and Last test present; the line in 600 beside Send (FE-69) |
| 2 | "Sent" looks like success with problems | Fixed: the warning "Sent with problems" postmark and list chip per D-110 (3a); below the threshold "Sent" with the problem sentence (D-111 (6)); complaints named (FE-70) |
| 3 | Unbuilt "Password-protected email" selectable | Ruled out: hidden until J6 (D-110 (3b)) |
| 4 | Two "Send a test", dead Schedule, pencil on the Draft badge | Fixed: one Send a test in the Test part; Schedule hidden until S-054 (D-110 (3b)); the stamp has no pencil |
| 5 | Preview and test don't share a row; "Send test" stays primary after success | Fixed: the Test part names the previewed row and the dialog opens on it; Done becomes primary after success (FE-68) |
| m | No SGT on Saved and Draft created | Fixed: every time says SGT |
| m | Nav underline lost on `/campaigns/:id` | Fixed: navy underline on Campaigns everywhere |
| m | Raw `{{clinic}}` in What you sent | Fixed: field chips |
| m | Dangling middot | Fixed: no middot-joined strings anywhere |
| m | Feedback link low weight | Fixed: a small button |
| m | List Status off-screen at 390 px; send title clipped at 390 px | Fixed in the UX-43 mockups at 320 px: list rows stack, the sheet title wraps |
| m | Preview crest from localhost:3000 | Not design: local config, engineers |
| 7 | Test addresses re-typed | Fixed: remembered per browser (D-110 (3c)) |
| 7 | No duplicate campaign | Ruled out this phase (D-110 (3d)) |
| 7 | No outcome column in the list | Fixed: the status chip shows Sent with problems |
| 10 | No help link | Ruled out this phase (D-110 (3d), S-103); inline help for CSV columns and fields instead |
| — | Nothing says when sending finishes | Open: S-058 (completion email) |

## Do's and Don'ts

### Do:
- **Do** set the receiving count as the largest type in the send sheet and on the status page, and in bold in the To row.
- **Do** give every part row the same anatomy and its one button in the same right-hand spot.
- **Do** show the stamp and postmark as text with a "Status: " prefix for screen readers.
- **Do** keep running text on smooth card paper. The rough texture is for the page ground only.
- **Do** say "SGT" after every time and name the file with every count.

### Don't:
- **Don't** fill any button but the one primary with navy, and never make Test look like a warning (D-106 (5)).
- **Don't** make the stamp or postmark interactive, dashed or hoverable. They are statuses.
- **Don't** put controls inside an illustration, and don't use kraft outside the envelope (send sheet, status page) or stamp red outside the logo mark.
- **Don't** add a second font family or any mono font file. Use system mono if code ever needs one.
- **Don't** animate counts or the texture. Animate only `transform` and `opacity`, plus colour on controls.
- **Don't** show the gov.sg masthead on signed-in officer screens.

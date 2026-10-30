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

**North star: the campaign is an envelope.** An officer addresses it, puts the letter in, checks the stamp and posts
it. Each part of the envelope is a send fact, never decoration:

| On the envelope | Is | Edited with |
|---|---|---|
| Return address, top left | From ("Ministry of Health via Postman") and Replies go to | Edit sender (Add sender when empty) |
| Address block, centre | To: the receiving count, set largest, with its file and the rows left out | Review recipients (Upload recipients when empty) |
| Stamp, top right | The campaign's status (Draft); read-only | nothing, it is a status |
| Letter, tucked under | The subject and the email as one recipient will see it | Edit message (Write message when empty) |
| Postmark, after sending | The outcome: Sending, Sent, Sent with problems, with date and SGT time | nothing |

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
- **Campaign page:** two columns, `minmax(0, 1fr) 320px`, gap 64 px. Left: the envelope, with the letter tucked under
  it (overlapping its foot by 16 px, inset 40 px each side). Right: Test, then Send. Under 60rem the right column
  stacks below the envelope and letter, with Send last. Under 40rem the envelope is one column with the stamp at the
  top right.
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
- **Secondary** (card, 1 px rule strong, 40 px): Send a test, Go back, Refresh now.
- **Small** (32 px with a 44 px hit area): the envelope's part actions (Edit sender, Review recipients, Edit
  message, Add sender, Upload recipients, Write message), Send another, the pager arrows, and "Tell us how this
  went".
- **Quiet** (text only, muted): Rename.
- An `<a>` styled as a button never shows an underline.

### The envelope (signature)
Kraft, `--shadow-envelope`, padding 24/40/40 px, laid out as the Overview table. **Empty draft:** each part says what
goes there and offers its own button:
- From: "No sender name yet. Citizens see it as "Name via Postman"." with Add sender.
- To: "Nobody yet" at the title size, then "Upload a CSV file with a column named recipient. We check every address
  before anything is sent." with Upload recipients.
- The letter: "No subject or message yet. Type {{ in either to add a field from your file, like {{name}}." with
  Write message.

Upload recipients is the visually first action on a fresh draft: a secondary button at full size (40 px) with an
upload icon, while Add sender and Write message stay small. There is no "Start here" marker (PM default after
UX-41c). The empty parts and their buttons already give the order.

**Checking or uploading:** the To block shows the progress line ("Checking rows… 7,100 checked so far") in place of
the count. **Flagged:** the part gets a danger note above its button with the fix wording from the To and From
views. **On the send sheet** the envelope repeats, with no part buttons. Its "Starts now" stamp is decorative
(`aria-hidden`, hidden under 40rem) because Starts is a row in the facts. The sheet never shows the email itself: it
stays the D-009 facts list (PM default).

### Stamp (status)
Draft ("Draft, not sent"). It never takes focus or hover, and has `cursor: default`. Screen readers get a "Status: "
prefix. In the campaign list the same statuses are **chips**: Draft (paper deep, ink), Sending (navy soft, navy),
Sent (success soft, success, check icon), Sent with problems (warning soft, warning, warning icon). The chip is one
shared component (FE-70).

### Postmark (outcome)
Sending (navy) "Sending, 30 Oct 2026, from 10:56 am SGT". Sent with problems (warning) "Sent with problems, 30 Oct
2026, 11:04 am SGT". Sent (success) for 9d and for 9e below the D-110 (3a) threshold (D-111 (6)). Starting (navy)
"Starting". Nobody left (9f) uses Sent.

### Letter
Card, `--shadow-letter`. The head holds the labelled Subject (fields as chips) and Edit message, then "As row 2 of
4,812 will see it, tan.ah.kow@example.com" with Previous and Next (unavailable at the ends, with an sr-only "This is
the first recipient."). Below is the email preview (the sandboxed frame, titled "Email preview for row 2").

### Test part and Send part
- **Test:** heading "Test" plus a **Recommended** tag (navy soft pill, never red, D-106) while there is no current
  test. The body says where it goes ("It goes to officer@example.gov.sg, filled in with row 2."), then Send a test.
  Stale: "Changed since your last test (10:42 am SGT)." with Send another test. Done: "Sent at 10:53 am SGT to …,
  using row 2. It matches the message as it is now." with Send another. **Blocked** (D-117, A7): wherever the server would refuse a
  test, "Send a test" is `aria-disabled`, described by `#test-why`, and the "It goes to …" line is hidden. The reason
  is `testReason()`'s wording, e.g. "Fix the To section first.", "Add a sender name first.", "Wait for your
  recipients to be checked first.", "Write a subject and message first.", "Add recipients first. Your message uses
  fields, so the test fills them from a recipient.", or, while From has unsaved edits, "Save or cancel your changes to
  From first."
- **Send:** "Starts now, when you send.", the primary button, then "You'll see a summary before anything is sent."
  When unavailable, it is described by `#send-why`, one paragraph holding the current reason.
- **Focus landings (D-117, A1):** each part (`#sec-to`, `#sec-from`, `#sec-message`, `#sec-test`) is `tabindex="-1"`
  with a 2 px navy ring on focus. Pressing an unavailable Send moves focus to the first part that needs work.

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
- **Do** set the receiving count as the largest type on the envelope, in the sheet and on the status page.
- **Do** keep each envelope part's button directly under the part it changes, in the small button style.
- **Do** show the stamp and postmark as text with a "Status: " prefix for screen readers.
- **Do** keep running text on smooth card paper. The rough texture is for the page ground only.
- **Do** say "SGT" after every time and name the file with every count.

### Don't:
- **Don't** fill any button but the one primary with navy, and never make Test look like a warning (D-106 (5)).
- **Don't** make the stamp or postmark interactive, dashed or hoverable. They are statuses.
- **Don't** use kraft outside the envelope, or stamp red outside the logo mark.
- **Don't** add a second font family or any mono font file. Use system mono if code ever needs one.
- **Don't** animate counts or the texture. Animate only `transform` and `opacity`, plus colour on controls.
- **Don't** show the gov.sg masthead on signed-in officer screens.

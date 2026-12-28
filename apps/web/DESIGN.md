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
  kraft-deep: "#c8b48e"
  bark: "#7a5a3c"
  blush: "#e7a487"
  cream: "#f4ead6"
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
  small:
    fontFamily: "Bricolage Grotesque Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0em"
  sheet-title:
    fontFamily: "Bricolage Grotesque Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.728rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.025em"
  wordmark:
    fontFamily: "Bricolage Grotesque Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.44rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.03em"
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
`docs/rewrite/ux/redesign/envelope/` (UX-43; sign-in, editor, errors and the citizen email added in S-132, UX-52/53). Critique: `.impeccable/critique/2026-10-30T07-28-40Z__envelope.md`
(34/40, up from 26/40).

## Overview

**North star: a letter you post with care, laid out like a form you already know** (D-118, D-120). The campaign page
is a compose window on one sheet of letter paper: the title bar with "Preview and test" and Send at the top right,
then the header fields From, To, Subject and Preview text, then the toolbar and the message itself. Every header field
has its label on the left and its actions on the right. The Envelope theme lives in materials, never in the layout:

| Material | Is |
|---|---|
| Rough warm paper, the Postmark palette, Bricolage | the ground and voice of every screen |
| The perforated stamp beside the title | the campaign's status (Draft); read-only |
| The compose window as one sheet of card paper, with a kraft edge | the campaign being written |
| The email preview as a sheet of paper (in Preview and test) | what citizens will read, for a named row |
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

### Mascot and landing art (D-175, D-176)
The pop-up postie (`docs/rewrite/ux/redesign/envelope/mascot/round-2/c/`) and the landing scenes around it
(`.../landing/round-4/`) are decoration: they never carry text, state or a control, so these colours have no contrast
duty.
- **Kraft deep** `#c8b48e`: the shaded face of kraft. The postie's shorts and satchel flap, the scenes' ground.
- **Bark** `#7a5a3c`: the satchel strap.
- **Blush** `#e7a487`: cheeks and tongue.
- **Cream** `#f4ead6`: the landing world's page only. Not in the pose files, and not an app surface.
- The art also uses ink, ink soft, kraft, kraft rule, card, navy, navy deep and stamp red.

**Cut-face rule.** A piece of paper's visible thickness (its cut face) is 70 % of its own colour, per channel, drawn
offset `1.3, 1.7` under the piece. For example, kraft `#ead9bc` has the cut face `#a39783`. These faces are derived, not
tokens: the generator computes them, and a landing scene writes them out where it needs one
(`box-shadow: 1.3px 1.7px 0 <cut face>`).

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
- **Kraft is the envelope.** No other surface uses kraft, so the envelope always reads as the campaign. The mascot and
  the landing scenes are paper art, not surfaces, and are the one exception (D-176). Their kraft never holds a control
  or app content.
- **Stamp red stays a stamp.** In the art it marks stamps on letters and the satchel's button only.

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
  /* mascot and landing art only (D-176): never a surface, text or state */
  --brand-kraft-deep: #c8b48e; --brand-bark: #7a5a3c; --brand-blush: #e7a487; --brand-cream: #f4ead6;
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
| Sheet title | 1.728rem | 600 | "Send this campaign?", every dialog title, the sign-in card's h1 |
| Section | 1.2rem | 600 | Test, Send, the letter's subject line |
| Body | 1rem / 1.55 | 400 | everything else, never smaller in running text |
| Label | 0.875rem | 400, muted | dt labels (From, To, Subject), help, "Saved at 10:51 am SGT" |
| Small | 0.75rem | 400 | the stamp's second line, the Recommended tag, toolbar tooltips, "Loading editor…" |
| Wordmark | 1.44rem (signed-out pages; 1.2rem in the top bar) | 700, -0.03em | "Postman" beside the mark |

Labels are sentence case, never tracked capitals. The scale is fixed (ratio 1.2) with no fluid type.

## Layout

- **Container:** max 1440 px, gutter 48 px (24 px under 60rem, 16 px under 40rem).
- **Campaign page (D-119, D-120; `ux/redesign/envelope/campaign-v4.html`, every state):** one sheet, max 60rem,
  centred, on the textured page; a 6 px kraft strip along its top edge. Back link above it. Inside, top to bottom:
  - **Title bar:** a two-column grid. Left: the title and the stamp badge (row 1), then the saved line and Rename
    (row 2). Right, spanning both rows: "Preview and test" then Send, side by side; under them Send's reason in ink 600
    when Send is unavailable (`#send-why`, first because it blocks, D-130), then the test line (D-123: "No test sent
    yet. Recommended.", "Changed since your last test (10:42 am SGT)", or "Tested 10:53 am SGT, row 2" in success;
    `#test-line`).
  - **Header fields:** From, To, Subject, Preview text. Each row is `7rem minmax(0, 1fr) auto`: the label in muted
    0.875rem, the value, the actions (small buttons, right-aligned). 1 px rules between rows.
  - **Toolbar** on paper, then the **message body** on card paper, min 18rem high, then "Changes save as you type."
  - Banners that concern the whole draft (load error, conflict and its "Your unsaved changes" card) sit above the
    sheet at the same width.
  - Under 40rem: the title bar stacks (title, stamp, saved line and Rename, then the two buttons, then the lines);
    each header field stacks label, value, actions; the toolbar wraps; nothing scrolls sideways.
- **Preview and test** (`preview-test.html`, hash `#preview`, D-119): a dialog, the letter preview of one row with
  the row picker (Previous, Next, "Row 2, tan.ah.kow@example.com", find by row or address; no "of N", the total is the
  subtitle line "4,812 recipients", D-122 (1)) on the left, and "Send a test to me" (up
  to 5 remembered addresses, "Send test of row 2", inline result or error) on the right. They stack at 320. Gating is
  shown inside: no file and no fields (picker hidden, test allowed), a missing field, nobody to send to, and no file
  with fields block the test with their reasons; so does any other blocker (`blocked`, D-122 (3)): "Send test" is
  `aria-disabled` and the `blockersFor()` text is one info note. Opening flushes the draft first (`saving`: "Saving
  your changes…" on the row line); a failed flush (`save-failed`) shows D-102 (11)'s "We couldn't save your latest
  changes, so nothing was sent." with Try again, blocks the test, and the preview shows the saved version. After a
  successful test, Close stays in the header and "Send another test" is secondary (D-122 (5)); editing an address or
  the row brings back the primary "Send test of row N". Info notes are plain text, never `role="alert"`. Under 52rem
  the order is the row picker, then "Send a test to me", then the letter (D-123 R4): the DOM is in that order and the
  wide layout places the test column on the right with grid areas. **Focus:** it opens on the row line (`#row-now`, the
  live region for row changes), or on the title when the picker is hidden (D-122 (6)). The result note takes focus
  after a send. Escape and Close return focus to "Preview and test".
- **Delivery (D-121):** the rich-text editor (143 kB gzip) loads on the first focus, click or keypress in the message
  area or toolbar, and preloads on hover or idle. Until then the message is drawn from the saved HTML (see "Message on
  the sheet").
- **Upload dialog:** max 34rem, centred, with a max height, a scrolling body and a pinned footer.
- **Review panel:** a right-hand drawer, max 50rem wide and full height at 1280, full screen under 40rem, with a
  scrolling body and a pinned footer holding Done.
- **Send sheet:** max 50rem, centred, with internal scroll. The footer stacks under 40rem: the irreversibility line, then
  Send (full width), then Go back (D-117 (6)). Send is the top button. The title wraps rather than clips. The test
  dialog keeps its max height at every width: its body scrolls and its footer stays pinned.
- **Status page:** `minmax(0, 1fr) 300px`. Left: the postmarked envelope (from, to and postmark in one row), the
  headline, the counts, "Not sent to", "What each status means" and "What you sent" (the email for a named row). One
  sr-only `role="status"` paragraph carries the live announcements. Right: the times only (Started, Stopped or Halted,
  and Updated while the run is live; UX-68). Under 60rem the postmark moves under the address block. Under 40rem the
  counts table keeps status and count on one line.
- **320 px:** nothing scrolls sideways. Button labels stay on one line, except a full-width sheet button whose label
  is longer than the sheet (Schedule for 4,812 recipients), which wraps inside it (FE-111). The count may drop to
  2.488rem. Every sheet stays inside the window and its body scrolls (FE-117).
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
- **Top bar:** on the paper, 56 px, 1 px rule below. The mark and "Postman", the links Campaigns, Mailing lists and
  API keys (current page: a 2 px navy bottom border on that link only, also on `/campaigns/:id`, V-7; a border, not a
  shadow, so forced colours keep it, FE-121), and at the right **Guide**, the officer's email and "Sign out". Under
  40rem the email hides, the mark, Guide and Sign out share row 1 and the links move to row 2.
- **Guide link (S-101, D-207):** ink-2 600, underlined, a 14 px external-link icon and hidden "(opens in a new tab)".
  It opens a new tab in the top bar and the footer (first link), the one footer link that does. It is a link, never a
  nav tab. The landing's Guide link stays same-tab.
- **Masthead:** the gov.sg masthead appears only on signed-out and citizen-facing pages, above everything (V-6,
  D-077). It is never on the officer's signed-in screens. Its greys (`#f0f0f0`, `#333`, `#555`) and 0.8125rem text are
  gov.sg's spec, not ours (`shell.tsx`), and stay outside the palette.
- **Footer:** on the paper below the content, 1 px rule above, muted 0.875rem: Contact us, Terms of Use, Privacy
  Policy, Report Vulnerability, and "Built by" the OGP logo (D-077, `Footer.tsx`). Links are underlined in muted and
  turn navy on hover.

### Buttons
- **Primary** (navy, pill): on the campaign page, Send, 40 px, labelled "Send" with the paper-plane icon and no
  count (D-120; the count is in the confirm dialog, D-009). In the sheets, 48 px: "Send to 4,812 recipients", Send
  test, Done. One per screen (From's Save while editing is the one exception, D-095). **Unavailable:** paper deep with muted text, `aria-disabled="true"`, still focusable, a
  ring on `:focus` (not only `:focus-visible`), described by its reason ("To send: add recipients, a sender name and a
  message." or "Tick the box to continue."). **Loading:** a spinner plus "Starting…" or "Sending test…", both buttons
  `aria-disabled`.
- **Secondary** (card, 1 px rule strong, 40 px): Go back, Refresh now, Choose file.
- **Header field actions** (small, 32 px with a 44 px hit area, right-aligned, left-aligned under 40rem): Upload
  recipients, Review, Upload a different file, Cancel upload, Keep flu-oct.csv, Add sender, Edit sender. **Next:** the
  leading field's button gets a 2 px navy outline and navy text, never a fill, and its label turns navy 600 with "Next"
  under it at 0.875rem (D-130). No row tint.
- **Small** (32 px with a 44 px hit area): the pager arrows, Close on the review panel, Copy subject, and "Tell us how
  this went".
- **Quiet** (text only, muted): Rename.
- An `<a>` styled as a button never shows an underline.
- **Forced colours (D-138):** an unavailable button draws its text and border in `GrayText`, so it doesn't look
  pressable; the link variant has no border (`border-0`), so it doesn't draw a box. Busy buttons keep the ordinary
  focus ring.

### Compose window (D-119, D-120; UX-46)
Every state below is drawn in `campaign-v4.html#<state>` with renders in `shots/campaign-v4-<state>-{1280,320}.jpg`.

**Header fields.** One state per look; copy is the app's unless the README lists it as new.

| Field | Empty | Done | Other states |
|---|---|---|---|
| From | "No sender yet." with Add sender (Next once To is done) | "**Ministry of Health via Postman** Replies go to …" with Edit sender | Editing in place (`from-edit`): Sender name with the live "Recipients see: …", Replies go to, Save (filled, the only explicit Save, D-095) and Cancel; the row's actions hide while it edits. Error above the field (`from-error`). Leaving with unsaved changes asks "Leave without saving?" (`leave`) |
| To | "Nobody yet." with Choose recipients (Next) | the kraft pill "**4,812 recipients** from flu-oct.csv" or "**4,782 recipients** from the list Flu jab reminders" (`list-ready`, S-043), with Review and Change recipients | `uploading` (file, size, 60%, progress, "Keep this page open until the upload finishes.", Cancel upload); `checking` ("Checking rows… N checked so far." as `role="status"`, with Upload a different file); the six `to-error-*` (the error as `role="alert"` with id `to-flag-<state>`, `tabindex="-1"`, with Upload a different file outlined); `flagged` (pill plus "Message uses {{clinic}}, which isn't in your recipients."); `nobody`; `newer-checking`; `newer-failed` (Keep flu-oct.csv and Upload a different file) |
| Subject | empty input | the subject as plain text, fields typed as `{{name}}` | `message-malformed`: the field error above the input, `aria-invalid`, focus landing `#msg-flag-subject` |
| Preview text | "(optional)" under the label; empty input with its hint | the text | none of its own; a malformed field here uses the same error as Subject with "(in the preview text)" |

**Title bar.** The saved line is empty for a draft never edited, then "Saving…", "Saved" with a success tick, or "We
couldn't save. Check your connection." with Try again (UX-68: no time). Rename is a quiet button after it. "Preview and test" is always
available except during a conflict. Send is the filled primary only when nothing blocks it; otherwise it is
`aria-disabled`, described by `#send-why`, whose text is `sendReason()` verbatim (for example "To send: add
recipients, a sender name and a message.", "Wait for your recipients to be checked.", "Fix the flagged section first:
To.", "Save or cancel your changes to From first.", "Load the latest version first."). A live Send is described by an
sr-only "You'll see a summary before anything is sent." (`#send-hint`).

**Whole-page states.** `loading`: "Loading campaign…" (`role="status"`), the sheet with the title, both buttons, three
field rows, the toolbar and three body lines on skeletons; Send never shows live or unavailable until the draft and its
blockers are known. `load-error`: the error note with Try again above where the sheet goes, no sheet. `conflict`: the
warning banner and "Your unsaved changes" above the sheet; the sheet is read-only: every action and both header
buttons are `aria-disabled`, described by "Load the latest version first." (`#ro-why`), the inputs are `readonly`, the
toolbar is gone and the body is `aria-readonly`. **Sent** (D-123): a sent campaign never shows the compose
window; `/campaigns/:id` becomes the status page (`CampaignPage.tsx:43`, `status.html`), where the subject and body are
read-only text, and an edit stored from an earlier visit is dropped (`CampaignLayout.tsx:129`). `timeout` and `upload-leave` are alert dialogs over the page.

**Focus landings (D-117, A1):** `#sec-from`, `#sec-to` and `#sec-message` (a `role="group"` named "Message" holding
Subject, Preview text, the toolbar and the body) are `tabindex="-1"` with a 2 px navy ring. Pressing an unavailable
Send moves focus to the first one that needs work. There is no Test part and no `#sec-test`: a test never blocks Send
(D-106), and the test line sits under "Preview and test". Every flag note (`to-flag-*`, `msg-flag-subject`,
`msg-flag-body`) has an id and `tabindex="-1"` so 8g can focus it.

### Message on the sheet (D-120 (1); UX-47)
The message is written on the campaign page itself: there is no Message view and no "Write message" button. It is the
existing `RichTextEditor` and `useDraftSave`, restyled; their behaviour is unchanged unless written here.

- **Toolbar** (`role="toolbar"`, "Message formatting"; one Tab stop, arrow keys inside, roving tabindex): Text style
  menu ("Normal text", Large, Medium and Small heading), | Bold, Italic, Underline, Text colour menu, | Align left,
  centre, right, Justify, | Bulleted list, Numbered list, Increase indent, Decrease indent, | Link, Image, Table, and
  **Insert field** pushed to the right end (small outlined button, braces icon, navy text). Buttons are 32 px with a
  44 px hit area; pressed toggles are navy soft with navy icons; unavailable ones are muted with `aria-disabled` and
  their reason (`rte-why-*`). The visible tooltip shows the label and shortcut, and **when the button is unavailable it
  shows the reason too** (today the reason is screen-reader only). The table group appears as a second toolbar row
  when the caret is in a table, labelled "Table:", with Merge and Split unavailable with their reasons until they
  apply. Icons are lucide at 16 px, labels 400 (D-135 (2)); the idle and live toolbars share every size. Menus (Text
  style, Text colour with the officer palette as swatches, Insert field) are card paper, a 1 px rule-strong edge, 6 px
  radius and the letter shadow; the checked item is navy 600 with a tick. Tooltips are ink on card at 0.75rem 400 with a
  4 px radius. Link, Image and Table open the editor dialogs (below).
- **Fields.** Typing `{{` or pressing Insert field opens a menu of the file's columns (`field-menu`), with the
  hint "Arrow keys to choose, Enter to insert, Escape to close." The chosen field becomes a chip (navy soft, navy
  600, 4 px radius) and "Field name inserted." is announced. With no checked file, Insert field is unavailable with
  "Choose recipients to see their fields, or type {{field}}" (`field-unavailable`), and no chip is flagged. In
  Subject and Preview text fields are typed as plain `{{name}}` text (they stay plain inputs).
- **Unknown field** (`flagged`): once a file is checked, a chip whose name isn't a column turns danger: danger text on
  danger soft with a 1 px dashed danger outline, and an sr-only ", not in your recipients". The fix is named on the To
  row ("Message uses {{clinic}}, which isn't in your recipients."), as D-083 rules, and in Send's reason.
- **Field that doesn't parse** (`message-malformed`): the error "Fix a field in your message: write each field with
  two curly brackets on both sides, like {{name}} (in the subject)" sits above the field it names (Subject, Preview
  text, or above the toolbar for the message), in danger 600 with the warning icon, and the field is `aria-invalid`.
  Send: "Fix the flagged section first: Message."
- **No text** (`body-empty`): a body with only an image or blank lines shows "Your message has no text we can send. Add
  some text." above the body (`#msg-flag-body`, the body's `aria-describedby`). Send: "To send: add a message."
- **Headings in the body** match the citizen email's sizes (D-143): Large, Medium and Small heading are 1.75rem,
  1.4375rem and 1.1875rem (28, 23 and 19 px) at 600, in the app family; Preview and test shows the email's own face.
- **Image from outside the allow-list** (`image-flagged`, S-033, D-134, D-139): saving never refuses it. The image is
  drawn in the body as a dashed danger box (danger text on danger soft, 1.5 px dashed danger edge, circle-alert icon),
  "Image from evil.example", or "Image without a web address" for `data:` and relative sources, so the browser never
  fetches it. The flag above the toolbar (`#msg-flag-message`, the body's `aria-describedby`) is D-134 (4)'s sentence:
  "Replace the image from <host>. Images can only come from file.go.gov.sg, file.for.sg, file.for.edu.sg,
  postman.gov.sg or api.postman.gov.sg, at an address starting with https://." The saved line stays ordinary. Send:
  "Fix the flagged section first: Message." The check is the shared `isAllowedImageSrc`.
- **Empty draft** (`new`): Subject empty; body placeholder "Write your email. Type {{ to add a field from your file,
  like {{name}}."
- **Saving.** Every field autosaves (D-067); there is no Save for the message. The title bar shows "Saving…" then
  "Saved at 10:51 am SGT"; routine saves aren't announced. **Autosave failure** (`autosave-failed`): the saved line
  becomes the danger line "We couldn't save your changes. Check your connection." with Try again (`role="alert"`); the
  first save after it is announced politely ("Saved at …"). Typing continues; nothing is lost while the tab is open.
- **Read-only** (`conflict`): no toolbar, inputs `readonly`, body `aria-readonly` on paper.
- **Before the editor loads** (`editor-idle`, D-121): the body is the saved, server-sanitised HTML, drawn exactly as
  the editor will draw it (same padding, chips and type), so nothing moves when it wakes. It is a focusable
  `role="textbox"` named "Message" (`tabindex="0"`, not `aria-readonly`: it becomes editable on use). The toolbar is
  drawn in full and in place, with its roving Tab stop, but **inert**: every button in ink soft, no pressed states (the
  caret isn't anywhere yet), no hover fill, no `aria-pressed` and no `aria-disabled`, so nothing flashes from grey to
  live. **Insert field is the exception (D-141):** its availability depends on the file, not the caret, so it shows its
  real state from the start, navy with the file's columns, or the unavailable look with its reason and tooltip when
  there's no checked file.
  The first focus, click or keypress in the body or toolbar loads the editor; the input isn't lost (focus lands in the
  editor at the same caret point, or at the end, and a typed key or pressed command applies once it's ready).
- **Loading editor** (`editor-loading`): the same quiet look plus one muted 0.75rem line, "Loading editor…", just
  below the toolbar's edge at the right (at the body's foot under 40rem, where the wrapped toolbar would cover it), in a
  `role="status"`. Show it only if the load takes over 300 ms. No spinner, no
  skeleton and no overlay on the letter; the body stays as it is.
- **Page loading:** the toolbar and body are skeletons only while the draft itself loads (`loading`).
- **Keyboard order:** Skip link, top bar, Back to campaigns, Rename, Preview and test, Send, From's action, To's
  actions, Subject, Preview text, the toolbar (one stop), the body. Tab and Shift+Tab always leave the body (lists
  nest with the indent buttons, accessibility.md 2.1.2). In toolbar menus, choosing a field returns focus to the text; choosing a style or colour, or Escape, returns it to the menu's button (Escape from a menu opened by typing `{{` returns to the text).
- **Focus on arrival:** none is moved on page load (the page opens on its title as any route does). A link that names
  a message field (for example from the review panel's "edit the message") focuses that field.

### Editor dialogs: Link, Image, Table (UX-52, FE-85; `ux/redesign/envelope/editor.html`)
A native `<dialog>` opened with `showModal()` (never `close()`d, so the caret returns where it was,
`RichTextEditor.tsx`), drawn as the app's sheet: max 34rem, 6 px radius, `--shadow-sheet`, the transparent
forced-colours border, the sheet-in motion. Title at sheet-title size; the body on paper with the fields; the footer on
card with Cancel then the primary (Insert link, Save link, Insert image, Insert table). Under 40rem the footer stacks
with the primary on top. Fields: label 600, hint muted, the error above the input with the circle-alert icon,
`aria-describedby` hint then error. Checkboxes are 20 px navy in a 44 px row.
- **Link:** Link text (only with no selection) and Web address ("Or a field, such as {{link}}"); Edit link adds Remove
  link (small secondary). Empty address: "Enter a web address or a field."
- **Image:** Image address ("Upload the image to file.go.gov.sg and paste its link here"), Alt text, "The image is
  decorative (no alt text)", Link to (optional). A host outside the allow-list: "This image is on <host>. Images can
  only come from …, at an address starting with https://."; an allowed host on `http:` or no address: "Enter the full
  image address, starting with https://."; no alt: "Describe the image, or tick "The image is decorative"." Ticking
  decorative clears the alt error and shows the alt input as unavailable (paper deep, `aria-disabled`, readonly,
  `GrayText` in forced colours, D-140).
- **Table:** Rows and Columns (1 to 20, "Enter a number from 1 to 20."), "First row is a header row".

### Sign-in (`/login`; UX-52, FE-84; `ux/redesign/envelope/signin.html`)
The signed-out shell: masthead, the wordmark (1.44rem) over one 28rem column, the compact footer. The card is card
paper, a 1 px rule, no shadow, with the compose sheet's 6 px kraft strip along its top (D-133 (1)); kraft is otherwise
the envelope's. The h1 ("Sign in", "Check your email") is sheet-title size. One primary at a time, full width at 48 px:
Get code, then Sign in; busy it stays navy with a spinner and "Sending code…" or "Signing in…", `aria-disabled`.
Errors sit above the input (`role="alert"`, focus moves to the field) and are cleared when the next request starts
(D-138). The code input is 600, spaced 0.2em, never forced to capitals. Under the primary: "Resend code" (small
secondary; unavailable with "You can ask for a new code in 23 s" during the wait) and "Use a different email" (link).
The resent and already-sent lines show visibly above the field, through one live region (D-135 (1)). Times say SGT.
The four signed-out notices are the info note above the card, focused on arrival. The tagline sits under the card in
muted.

### Officer guide (`apps/docs`; S-103, UX-73, UX-74; `ux/redesign/envelope/docs/`)
The target once the UX-74 fixes are in:
- Fumadocs' stock layout in Envelope: the kraft desk, each page a card-paper leaf with the book's stacked edge, the
  title "Postman | Guide". The home is the open book: title on the left, the numbered contents on the right. Two pages
  from 64rem; stacked below (UX-74).
- The phone drawer (`#nd-sidebar-mobile`) takes every sidebar rule: the current page is ink 700 with a 2 px navy rule.
- Reduced motion: Fumadocs' in-animations off, its out-animations 1 ms (it hides the drawer on `animationend`).

### Error and not-found pages (UX-52, FE-84; `ux/redesign/envelope/errors.html`)
- **Not found:** h1 "Page not found", "Check the address, or go to the home page." A signed-in officer gets the
  signed-in shell (soft session check, no redirect on 401, D-135 (3)); anyone else gets the signed-out shell with the
  sign-in card.
- **Something went wrong** (a route crash): the signed-out card with the danger note and a primary Try again.
- **Campaign not found:** signed-in shell, Back to campaigns, the h1, the sentence and a secondary "Go to campaigns".
- **Campaign load error:** Back to campaigns, then the danger note with a small Try again (as `campaign-v4.html#load-error`);
  the h1 "Campaign" is visually hidden.
- **Session check failed:** the signed-out card with no masthead (the session is unknown), the danger note and a
  primary Try again; the compact footer.

### Citizen unsubscribe page (`/unsubscribe?t=`; S-070, UX-57, FE-104, D-147, D-148; `ux/redesign/envelope/unsubscribe.html`)
Plain HTML from the api, no JS, one stylesheet and the paper texture as same-origin files under `/unsubscribe/`, system
fonts (no web font). The signed-out shell: the gov.sg masthead with "How to identify" as a `<details>`, the wordmark as
text (not a link), one 28rem card with the kraft edge, the tagline "Postman is how Singapore government agencies email
the public.", the footer. GET never unsubscribes; every action is a form POST with a hidden `action`, answered by the
next state as a full page with its own `<title>`. States: landing (one primary Unsubscribe), unsubscribed and already
(tick and h1, the scope sentence, the optional reason form with Send reason as the primary, then "Unsubscribed by
mistake?" and Subscribe me back), the reason errors and thanks, subscribed, back-failed, error (failed POST), load-failed
(failed GET, Try again only reloads), invalid, rate-limited and the fixed `/unsubscribe/test`. "Tell us more" shows once
"Another reason" is checked (`:has()`; older browsers always show it). The citizen's address is never shown; a blank
sender name drops out of the sentences. Notes in the card stretch to its width.

### Choose recipients dialog (`/campaigns/:id#upload`; S-043, UX-62, FE-116)
Opened by Choose recipients (empty To) or Change recipients. A `role="dialog"` sheet, 50rem, inside the window with a
scrolling body. Two radio cards: "A mailing list" and "A CSV file, for this campaign only"; the mailing list is chosen
when the officer has any lists (D-155), otherwise "None yet. Create a list". Unselected cards are card paper with a
1 px rule; the selected one is navy soft with a 2 px navy border (UX-66).
- **A mailing list:** Search your lists, then a table of List, Recipients and Columns with a radio per row. A list that
  lacks a field the message uses shows a warning line, "No name, clinic or date column", and can still be chosen. The
  primary is "Use <list>". Loading is skeleton rows; a failed load is a danger note with Try again.
- **A CSV file:** "Columns needed:" with the message's field chips, the drop zone with Choose file and "CSV, up to
  1,000,000 rows and 200 MB", and "Download a sample file". With Change recipients on a CSV campaign, the note "<file>
  stays in use until the new file is checked." Errors the browser finds (Excel, not a CSV, over 200 MB, no recipient
  column) are a danger note at the top with a title and a one-sentence fix, and take focus. Errors found after the
  file is chosen show on the To row with "Upload a different file" (one sentence each, UX-68).
- **Focus:** opens on the selected card; Escape and Cancel return focus to the button that opened it; choosing a file
  starts the upload, closes the dialog and moves focus to `#sec-to`.

### Review panel (`/campaigns/:id#review`)
Opened by Review. A `role="dialog"` right-hand drawer titled "Recipients", with Close at the top and Done pinned at the
bottom. Its body (UX-68: label and number, meanings on demand):
- The count block: "Will receive", the count, "from <file>" or "from the mailing list <list>", and Change recipients.
- "Left out (N)": rows of label, action and number (Invalid addresses with View; Repeated, Unsubscribed and Bounced or
  spam before with Download (CSV)); zero rows show 0. A list campaign shows only Unsubscribed from this list and
  Bounced or spam before, and the info line "Sends to whoever is on the list when sending starts." beside them
  (SA-65). The meanings are one "What these mean" disclosure under the table.
- Keep repeated addresses (CSV only): a card with a 20 px navy checkbox, "One email per row. Only when each row is a
  different message.", and its save error.
- "Fields in your message": a chip per field with a success check, a warning triangle ("41 rows empty. Download (CSV)")
  or a danger circle-alert ("not in your file. Add the column and upload again, or edit the message."), so they differ
  by shape.
- "Check a few recipients": Find a recipient and the first 5, captioned "First 5 of N. Row 1 is your header."
Table rows stack under 40rem with visible prefixes; a sideways-scrolling table card is a labelled, focusable region.
**Focus:** opens on the heading; Tab stays inside; Escape, Close and Done return focus to Review; Back closes it.

### Stamp (status)
A small perforated badge beside the title: Draft. It never takes focus or hover, and has `cursor: default`. Screen readers get a "Status: "
prefix. In the campaign list the same statuses are **chips**: Draft (paper deep, ink), Sending (navy soft, navy),
Scheduled (navy soft, navy, no icon; its Sent cell reads "Starts <date, time> SGT"), Sent (success soft, success,
check icon), Sent with problems (warning soft, warning, warning icon). The chip is one shared component (FE-70). The
list's status filter offers Scheduled (S-054).

### Postmark (outcome)
Sending (navy) "Sending, 30 Oct 2026, from 10:56 am SGT". Sent with problems (warning) "Sent with problems, 30 Oct
2026, 11:04 am SGT". Sent (success) for 9d and for 9e below the D-110 (3a) threshold (D-111 (6)). Starting (navy)
"Starting". Scheduled (navy) "Scheduled, <date>, <time> SGT" (S-054). Nobody left (9f) uses Sent. Stopping (navy) "Stopping, <date>, <time>"; Stopped and Halted (warning)
"Stopped" or "Halted" with the stop time (UX-58, FE-98).

### Stop, Resume, Halted and the report (S-055, S-057, S-062; UX-58, FE-98; `ux/redesign/envelope/status.html`)
- **Stop sending:** a secondary button with the square icon under the progress line, only while Sending (never while
  Starting). It opens an alertdialog sheet: "Stop sending?", the campaign and "Sent so far", what Stop holds and that
  Resume exists; Keep sending, then the primary Stop sending. Then Stopping (no Resume), then Stopped: "Stopped: sent
  to N of M" (the same sent count as "Sent to"), Resume sending as the primary, Download report secondary.
- **Resume:** the send sheet's envelope with the count of everyone not sent yet and emails that failed; Left out
  (already sent, unconfirmed) and Skipped (unsubscribed, bounced or reported spam since sending started) as facts;
  "Emails already sent can't be taken back. You can stop again."
- **Halted:** shown at once; "Halted: too many emails bounced", the reason with the run's numbers, and a warning note
  "What to do next" with two ordered steps: download the report and filter for Bounced; resume to the rest if the file
  is right, "If not, leave this campaign stopped and send a new campaign with a corrected file." Download report is
  the primary, Resume secondary; while the stop job runs (halting) Resume is unavailable with "You can resume in a few seconds, once the last emails finish."
- **Errors:** a real error answer keeps the sheet open with the danger note ("Sending carries on." / "Nothing was
  sent."). No reply closes the sheet, refetches, and focuses an info note "We didn't hear back. Check the status below
  before trying again." A 409 race closes and refetches with no error.
- **Report:** Download report is a plain `<a download>` on Sent, Stopped and Halted, with "Available until <date>"
  under it (the latest run's finish plus 30 days; SA-65). After deletion: "The report and recipient details were
  deleted on <date>, 30 days after sending. The counts below stay." The preview's row line goes.
- **Counts table (S-061):** Status and Emails only; the queued row is "Waiting to send" (as the report CSV), a "Not
  sent" row holds what Stop held. Failed counts only emails Postman tried to send; Total and "of M" exclude people
  skipped at the start (D-102 (7) as amended, D-155). Under it, "Not sent to" (Invalid address, Unsubscribed or
  bounced before; hidden when both are 0, and Invalid hidden for a list campaign), then one "What each status means"
  disclosure with every row's meaning, including "Resume tries these again." for Failed. Never a number before the
  first run response (L17).

### Scheduled campaign (S-054; UX-63, FE-110; `status.html` scheduled states)
- **Scheduling** is the send sheet's "When to send": Now (default) or At a time I choose, with native Date and "Time
  (SGT)" inputs (step 60, default the next whole hour) read as SGT and sent with +08:00. Under them, "Starts <date,
  time> SGT, in N hours." (`role="status"`). For a list campaign with a chosen time only: "Sends to whoever is on the
  list when sending starts." (D-156 second addendum). The stamp reads "Starts 20 Nov 9:00 am"; the primary "Schedule
  for 4,812 recipients" (no icon); the footer line "You can change the time or cancel until it starts." A past time:
  "Choose a time after <now> SGT today." above the inputs. No reply: "We didn't hear back, so we don't know if it was
  scheduled." / "Try again. It won't be scheduled twice."
- **Scheduled page:** the status page with a Scheduled postmark, "Scheduled for <date, time> SGT", "To edit the email,
  cancel the schedule first.", Change time and Cancel schedule (both secondary), and "What you're sending". No run, no
  counts, no side Starts row (the headline has it, UX-66). At the time it shows Starting by itself and polls every 5 s.
- **Change time:** an alertdialog sheet (as Stop), Go back focused; Date and Time (SGT), the Starts line, Save new time.
- **Cancel schedule:** "Cancel the schedule?", "It won't send on <time>. It goes back to draft.", Keep the schedule and
  the primary Cancel schedule. Afterwards the compose window, announcing "Schedule cancelled. This campaign is a draft
  again."
- **Races:** a 409 already_started closes the sheet onto Starting with a focused note ("Sending started before your
  cancel reached us…" or "…your new time reached us…"); 409 not_scheduled reloads onto the draft with "This schedule
  was already cancelled, so the campaign is a draft again."

### Mailing lists (`/lists`, `/lists/:id`; S-042, UX-62, FE-116; `lists.html`)
- **Index:** the campaign list's anatomy: h1 and "Create a list", Search by list name, a table of Name, Recipients,
  Unsubscribed, Last updated and Used by ("Scheduled: <campaign>", "Sending: <campaign>", "1 draft", "Not in use").
  Empty: the blank envelope, "Save people you email often as a list" and Create a list. Create asks only for the name.
- **A list:** h1 with Rename; Add recipients (primary), Replace all recipients (upload icon) and Remove recipients
  (minus icon). The envelope's To block: "On this list", the count, "27 unsubscribed". Tabs Recipients and
  Unsubscribed (the second with "Campaigns to this list skip them, even if a later upload includes them."), Find a
  recipient (exact address), Previous and Next pages (keyset, no page numbers). The side: Columns (chips), Used by,
  Recent campaigns, Created, Updated, and a quiet danger "Delete list". Under 1024 px the side comes before the members.
- **Add, Replace, Remove:** one 50rem sheet. Upload a CSV file or Paste email addresses ("One per line. Pasted
  recipients have no fields."). Checking shows "N rows checked so far". Then a counted summary that adds up to the
  file's rows; for Replace, "On the list but not in your file" is its own group with "Removed from the list"; for
  Remove, an unsubscribed person is a line inside "On the list" (UX-66). Rows: label, short line, number; amber for
  removed and invalid. "After this, the list has N recipients." and any column change. The primary states the change
  ("Add 120 recipients", "Remove 192 and add 350", "Remove 3 recipients"); Replace adds "192 people will be removed
  from the list." beside it (SA-65). Nothing changes until Save.
- **Applying:** the sheet closes and the list shows "Saving your changes to this list… A large list can take a minute."
  with the three change buttons hidden, also after a reload. list_changed: "This list changed after your file was
  checked. Nothing was saved." with Check the file again.
- **Delete:** an alertdialog: "This deletes the list and its N recipients. You can't undo this." and the draft line;
  Keep the list and a danger Delete list. Blocked by a scheduled or sending campaign: "You can't delete this list yet",
  the campaign and its time, "Cancel its schedule first, or wait until it has sent.", and Go to <campaign>. list_busy:
  "This list is being updated, so it wasn't deleted."

### API keys (`/settings/api-keys`; S-080, UX-64, FE-121; `api-keys.html`)
- **Page:** h1 and "Create an API key"; "Keys let your agency's systems send email through Postman. Each works for 6
  months."; a warning note naming any key that expires within 30 days with the rotation steps; a table of Label, Key
  (`pw_…` and the last 5, mono), Expiry (chip: plain "Expires <date>", warning "Expires in N days", danger "Expired
  <date>"), Last used ("Never", minute-grained), Contacts, and Edit with a quiet Delete that turns danger on hover and
  focus (UX-66). Empty: the blank envelope, "No API keys yet" and the button.
- **Create:** Label ("Name the system and where it runs.", max 255) and Contacts ("Who looks after the system. One per
  line, up to 10.").
- **The key, shown once:** an alertdialog with no close; Escape and the backdrop do nothing. "This is the only time
  you'll see this key." note, the whole key in a read-only mono box that grows to fit (spellcheck, autocomplete and
  autocorrect off; no form), Copy key ("Copied" and a status line, or "Couldn't copy. The key is selected: press Ctrl+C
  (⌘C on a Mac)."), and "I've saved this key somewhere safe". Done is unavailable until it's ticked; pressed unticked
  it shows "Tick the box to show you've saved the key." and focuses the box. The key lives only in the dialog's state.
- **Delete:** names the key and its last use; "A system using this key stops being able to send email as soon as you
  delete it. You can't undo this." (SA-65); Keep the key and a danger Delete key.


### Preview sheet (in Preview and test)
The email preview drawn as a sheet of paper inside the Preview and test dialog: card paper, a 1 px rule, a slight
shadow. Below the row picker are the sender, the subject and the email (the sandboxed frame, titled "Email preview for
row 2"). With no recipients, fields show as chips with "Fields show as {{name}} until you add recipients…". There is
no preview beside the compose window (D-119).

### Send sheet (dialog)
An alert dialog, `role="alertdialog"`, focus on Go back when it opens, backdrop clicks ignored. Order: title, error
(if any, `tabindex="-1"`, takes focus), the envelope (From, Replies go to, To with the count and the file or list, a
"Starts now" or "Starts <date> <time>" stamp), "When to send" (see Scheduled campaign), then a dl of Campaign, Subject
and Last test (the time only, UX-68), then the D-106 note and checkbox when there's no current test,
then a footer with Go back, "Emails already sent can't be taken back. You can stop the rest." (D-148) (600, ink) and Send. The
summary is described with `aria-describedby` on the list and the note, never inside `AlertDialogDescription` (Known
issue 1). Every 8a-8m state keeps the copy in `docs/rewrite/notes/fullstack-engineer-2-redesign-states.md` §2.

### Preview and test dialog
Replaces the test dialog (D-119). Same sheet shape: card, `--shadow-sheet`, body scrolls; there is no pinned footer
(D-123 R4, replacing D-117 (8)). It remembers addresses per browser (D-110 (3c)) and tests the row being previewed.
Its states are in `preview-test.html`, including `max` (Add hidden; the "Up to 5" hint says why), `partial` (an amber
warning note: "Test sent to <addresses>." then "Not sent to <address>. Check the address and try again.") and `refused` (D-102 (10)'s text under the address). Layout and behaviour: Layout, "Preview and test".

### Notes and errors
- **Info note:** navy soft, 1 px navy, info icon. Examples: "No test sent yet." and "Test environment".
- **Danger note:** danger soft, 1 px danger rule, circle-alert icon (the triangle is the warning tone's, so the two differ
  by shape as well as colour). Examples: 8d, 8f, 8g, 8i and the couldn't-refresh
  line. Errors are always shown (D-009) above the facts they concern, and they take focus.
- **Warning:** only for outcomes (Sent with problems, problem rows), never for "you haven't tested" (D-106 (5)).

### Tables (counts, list)
Card with 1 px rule rows. The head row sits on paper deep in muted 400. Row headers are 600. Counts are 600 and
right-aligned in tabular figures. Problem rows (bounced, reported as spam, failed, unconfirmed, when non-zero) have a
warning-soft background and a warning icon before the status word. Zero rows stay, in muted. Total comes last.
Meanings are never a column: one "What each status means" or "What these mean" disclosure under the table (UX-68).
Under 40rem rows stack.

### Inputs
Card fill, 1 px rule strong, 4 px radius, 40 px high (the same height as the button beside it). Focus: navy ring,
the border width never changes. Invalid: danger border plus the message above the field (`aria-invalid`,
`aria-describedby`). Unavailable: paper deep plus `aria-disabled`.

### Skeletons
Fill rule (`--border`, `#e2d8c6`), 4 px radius, no shimmer. Paper deep is too close to the page ground to read.

### Progress
Native `<progress>` labelled "Sending progress", 8 px, rule track, navy value, rounded. No animation of the value
beyond the browser's.

### Motion
CSS only: `transform` and `opacity`, plus colour transitions (background, border and text colour) on controls
(D-115 (4)). `--dur-micro` 120 ms for hover and press, `--dur-short` 220 ms for the sheet entering (opacity plus 8 px
rise), `--ease-paper`. Under `prefers-reduced-motion: reduce` every transition is 0.01 ms
at the token level. Counts and progress never animate. No transition delays a focus move the tests pin (Go back on
open, the alert on failure, `#run-h` after Send). No blur and no animated texture.

## Citizen email (S-034, UX-53, D-136; `packages/templating/src/theme/index.ts`)

Option A, Quiet, as built (FE-92). Table-layout email HTML with inline styles, one `<style>` block and an Outlook
(`mso`) 600 px wrapper; not `app.css`. Paper ground `#f6f1e7`; the letter is card `#fffcf6` with a 1 px `#e2d8c6`
rule and a 6 px radius (square in Outlook desktop). Top to bottom: the hidden preheader (the officer's preview text, or
the body's first 200 characters cut at a space, D-091) and its zero-width spacer; the gov.sg masthead row (crest from
`/email/sg-crest-red-32.png`, "Singapore Government emails are sent from .gov.sg addresses", on gov.sg grey); the
body; then, outside the card, the footer in muted 13 px centred ("Sent by <sender> via Postman, …", the confidentiality
sentence, Unsubscribe in navy 600, "Built by Open Government Products"). No logos, no letterhead, no web fonts.
- **Fonts (D-115 (4), unchanged):** body `Inter, -apple-system, … Arial` at 16/24; headings `Fraunces, Georgia, …`
  at 600, 28/34, 23/30 and 19/26 px with 28 px above and 12 below. Neither web font loads, so citizens see the system
  sans and Georgia headings; Outlook desktop forces Arial.
- **Tables:** stored tables keep their inline legacy blue (`#b5c4ff`); the theme's `<style>` sets every body table's
  border colour to `#e2d8c6 !important`, header cells on paper deep at 600, cell paragraphs without margins, and a
  default 1 px border so pasted tables without borders keep their grid. Where a client drops `<style>`, the blue shows.
- `color-scheme: light`; Gmail apps and Outlook.com still recolour in dark mode. Size: about 6 kB around any body,
  about 95 kB left before Gmail's 102 kB clip (S-133 will warn on Review).
- The hand checklist for real clients is in `docs/rewrite/ux/redesign/envelope/README.md` (UX-53).

## Known issues ledger

Every issue from the 2026-10-30 critique (`.impeccable/critique/2026-10-30T03-33-09Z__src-campaigns.md`):

| # | Issue | Fixed (how) or ruled out |
|---|---|---|
| 1 | Send summary in hint colour; no Replies go to or Last test; weightless irreversibility line | Fixed: the sheet's facts in ink, described by `aria-describedby`; the envelope's count largest; Replies go to and Last test present; the line in 600 beside Send (FE-69) |
| 2 | "Sent" looks like success with problems | Fixed: the warning "Sent with problems" postmark and list chip per D-110 (3a); below the threshold "Sent" with the problem sentence (D-111 (6)); complaints named (FE-70) |
| 3 | Unbuilt "Password-protected email" selectable | Ruled out: hidden (D-110 (3b)), then dropped (D-241) |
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
- **Do** give every header field the same anatomy: label left, value, actions in the same right-hand spot.
- **Do** show the stamp and postmark as text with a "Status: " prefix for screen readers.
- **Do** keep running text on smooth card paper. The rough texture is for the page ground only.
- **Do** say "SGT" after every time and name the file or list with every count.
- **Do** say each fact once per screen, numbers as label and value, errors in one sentence with the fix, and empty
  states as one line and the button (D-156, UX-68). Keep visible only short format hints and the sentences that guard
  an irreversible action, a legal duty or data loss (SA-65).

### Don't:
- **Don't** fill any button but the one primary with navy, and never make Test look like a warning (D-106 (5)).
- **Don't** make the stamp or postmark interactive, dashed or hoverable. They are statuses.
- **Don't** put controls inside an illustration, and don't use kraft outside the envelope (send sheet, status page) or stamp red outside the logo mark.
- **Don't** add a second font family or any mono font file. Use system mono if code ever needs one.
- **Don't** animate counts or the texture. Animate only `transform` and `opacity`, plus colour on controls.
- **Don't** show the gov.sg masthead on signed-in officer screens.

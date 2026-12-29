---
name: Postman, Colour-block post office
description: The officer app for emailing citizens. Flat warm paper, one field of coloured card per area, illustrated stamps and a paper postie.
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
  field-marigold: "#f0b13a"
  field-leaf: "#9dbb66"
  field-sky: "#9cc5dc"
  field-coral: "#ee8a66"
  field-green: "#1c5a3d"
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
  button-primary-active:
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
  field:
    backgroundColor: "{colors.field-marigold}"
    textColor: "{colors.ink}"
  field-sent:
    backgroundColor: "{colors.field-green}"
    textColor: "{colors.card}"
  tab-current:
    backgroundColor: "{colors.field-marigold}"
    textColor: "{colors.ink}"
    padding: "12px 24px 16px 16px"
  letter:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
  stamp:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    width: "84px"
    height: "92px"
  postmark-problems:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.warning}"
    size: "132px"
  postmark-sending:
    backgroundColor: "{colors.card}"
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

# Design System: Postman, Colour-block post office

Status: **the owner's pick, built** (D-230, 2026-12-24), on top of Envelope (D-114). Product truth: `PRODUCT.md`.
Decisions: `docs/rewrite/decisions.md`. Build contract: `docs/rewrite/ux/redesign/flourish/BUILD.md` (its last section
wins). Mockups: `flourish/c/` for every screen, `flourish/b/` for the stamps, `flourish/a/notfound.html`. The full state
set and its copy are still `docs/rewrite/ux/redesign/envelope/`; only its look is out of date. Points marked (Q-036) wait
for the owner.

**Not in the new look:** citizen emails and the unsubscribe page stay as built (Q-035), except the email headings' font
(D-232) and the logo on the unsubscribe page (D-238).

## Overview

**North star: a letter you post with care, laid out like a form you already know** (D-118, D-120). Each area of the app
is a field of coloured card, the campaign is a letter lying on it, and the postie stands at its edge. The campaign page
is a compose window on one sheet of letter paper: the title bar with "Preview and test" and Send at the top right,
then the header fields From, To, Subject and Preview text, then the toolbar and the message itself. Every header field
has its label on the left and its actions on the right.

| Material | Is |
|---|---|
| Flat warm paper, Bricolage | the ground and voice of every screen |
| A field of coloured card with a cut edge | the area, or a run's stage: marigold campaigns, leaf mailing lists, sky API keys, coral sending, green sent |
| The folded tab in the bar | the current page, cut from the field's card |
| The illustrated stamp | the campaign's own picture, the same one everywhere; postmarked once it has finished sending |
| The Draft badge beside the title | the campaign's status; read-only |
| Card paper | whatever the officer reads or fills in: the compose window, tables, the held letter |
| The postmark | the outcome (Sending, Sent, Sent with problems) with date and SGT time |
| The postie | company, never information |

Nothing interactive lives inside an illustration (D-118), and art never sits under text.

It is an Operate surface: the colour, stamps and postie sit around the work. The navigation, controls, dialogs and tables
are standard ones. The type is one friendly grotesk. Navy is the one action colour.

**Key characteristics:** the count is the loudest thing on every screen that leads to sending. Send is the only
filled button (D-108). Every irreversible step names its object and size. Every time says SGT. Status is never colour
alone: it is always a word, and an icon where it warns.

## Colors

Values live in `apps/web/src/styles/globals.css`. Strategy: neutral paper and card, one navy for actions, and one
committed field colour per screen.

### Fields

| Field | Hex | Cut edge | Ink / card / navy on it | Screens |
|---|---|---|---|---|
| **Marigold** | `#f0b13a` | `#a87c29` | 8.80 / 1.85 / 6.83 | the landing page's bar and hero, campaign list, compose, campaign not found and load error, Sent with problems (Q-036), Nobody left to send to, a run's page before its first answer |
| **Leaf** | `#9dbb66` | `#6e8347` | 7.75 / 2.11 / 6.01 | mailing lists, one list; also the To pill |
| **Sky** | `#9cc5dc` | `#6d8a9a` | 9.10 / 1.79 / 7.06 | API keys, Something went wrong (Q-036), session check failed |
| **Coral** | `#ee8a66` | `#a76147` | 6.74 / 2.42 / 5.23 | the top of the send, Stop, Resume, Retry, Change time, Cancel and Review sheets; Scheduled, Starting, Sending, Stopping, Stopped, Halted (Q-036) |
| **Green** | `#1c5a3d` | `#143f2b` | 2.05 / 7.95 / 1.59 | Sent |

- Text on a field is ink, on green it is card. Muted text and input borders take the same colour (`--field-ink`); there is
  no grey on a field. `.paper` on card inside a field restores the ordinary colours.
- **No navy on green** (1.59): use an outline button there. The focus ring on green is card.
- **No danger or warning text on a field** (danger is 3.99 at best): put it in a note.
- The colour never carries the status alone. The heading and postmark say it.

### Primary
- **Navy** `#1f2f5c` (`#142045` when darkened: pressed, busy, link hover; `#101b40` for the edge under a raised button): the one filled button (Send), links, the focus ring, field chips, the
  Recommended tag, the info note and the Sending postmark. Art may use navy; controls have no other action colour.

### Neutral
- **Paper** `#f6f1e7`: the page ground, flat.
- **Card** `#fffcf6`: the letter, tables, dialogs, inputs, secondary buttons and the progress track (dark green on Sent).
- **Paper deep** `#efe8da`: table heads and unavailable buttons.
- **Kraft** `#ead9bc` with **kraft rule** `#dfc9a4`: art, and the held letter's thin edge. No app surface is
  kraft; the unsubscribe page and the officer guide still have theirs.
- **Ink** `#221d17`, **ink soft** `#3a3229`, **muted** `#645a4c`: text. Muted is for labels and help, never for a
  fact the officer must check.
- **Rule** `#e2d8c6`: dividers. **Rule strong** `#8a7e6b`: input and secondary button borders (3:1 or better).
- **Stamp red** `#c8402a`: art only, so it has no token in `globals.css`. Never a status, never an error.

### State
- **Warning** `#854d0e` on `#fdf2d8` (rule `#f0d58f`): "Sent with problems", problem rows, the warning icon.
- **Danger** `#a12a1c` on `#fbe9e6` (rule `#f1bfb6`): errors that block, such as "We couldn't start sending. Nothing was
  sent." and the couldn't-refresh line.
- **Success** `#1d5b34` on `#e6f2e8`: the list's "Sent" chip and a clean Sent postmark (9d).

### Mascot and landing art (D-175, D-176)
The postie, the stamps, the page-not-found scene and the landing scenes are decoration: they never carry text, state or a
control, so their colours have no contrast duty and stay in the SVG files. The postie's own (D-176):
- **Kraft deep** `#c8b48e`: the shaded face of kraft. The postie's shorts and satchel flap, the scenes' ground.
- **Bark** `#7a5a3c`: the satchel strap.
- **Blush** `#e7a487`: cheeks and tongue.
- **Cream** `#f4ead6`: the casing of the old computer on API keys. Not an app surface.

**Cut-face rule.** A piece of paper's visible thickness (its cut face) is 70 % of its own colour, per channel, drawn
offset `1.3, 1.7` under the piece. For example, kraft `#ead9bc` has the cut face `#a39783`. These faces are derived, not
tokens. A field's cut edge is the same rule: `--cut`, 70 % of the field, as a 4 px hard shadow along its foot.

### Contrast pairs (WCAG 2.x, computed)

| Pair | Ratio | Use |
|---|---|---|
| ink on paper / card / kraft | 14.85 / 16.33 / 12.06 | all text |
| muted on paper / card / kraft / paper deep | 6.00 / 6.60 / 4.87 / 5.54 | labels, help |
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
- **One field per screen.** It sits at the top and content climbs onto it. The coral top of a sheet is the one second
  field, because the sheet covers the page.
- **One stamp per campaign.** Same picture everywhere, never used for anything but a campaign, the
  sign-in sheet and the letter in the landing page's hero (Q-036).

### Tokens in code

`globals.css` is the source: `:root` holds the colours (`--stock-*` are the fields), `@theme` holds type, radius, shadows
and easing. Keep the shadcn names (FE-61). `[data-field]` on the page root sets `--field`, `--field-ink` and `--cut`.
Campaign and run styles are in `campaigns/campaign.css`, lists and API keys in `lists/rows.css`, each loaded with its lazy
pages. Art loads as files, never inlined into JS or CSS; on the home page it is a CSS background, so its file names stay out
of the home JS.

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
| Hero | `clamp(2.6rem, 6vw, 4.75rem)`, line height 1 | 700, -0.045em | the h1 on a field (Campaigns, a list's name, Page not found), "Sent to 4,812 of 4,812", the sign-in h1 (smaller in a short window) |
| Run count | `clamp(4rem, 9vw, 7rem)`; `clamp(3.4rem, 7vw, 5.5rem)` on the held letter | 700, -0.055em | the To count on a run's page |
| Send count | 4.4rem, 3.4rem under 64rem | 700 | the To count in the send, Resume and Retry sheets, "Will receive" in Review |
| Count | 3.583rem | 700, -0.04em | one list's count |
| Title | 2.074rem | 600, -0.025em | the campaign's name, the line under the h1 on an empty page |
| Sheet title | 1.728rem | 600 | every dialog title, a run's headline until it has finished |
| Section | 1.2rem | 600 | Test, Send, the letter's subject line |
| Body | 1rem / 1.55 | 400 | everything else, never smaller in running text |
| Label | 0.875rem | 400, muted | dt labels (From, To, Subject), help, "Saved at 10:51 am SGT" |
| Small | 0.75rem | 400 | the stamp's second line, the Recommended tag, toolbar tooltips, "Loading editor…" |

Labels are sentence case, never tracked capitals. Only the hero, the run
count and the landing page's headings are fluid. Everything from Count down is fixed (ratio 1.2).

## Layout

- **Container:** max 1440 px, gutter 48 px (24 px under 60rem, 16 px under 40rem). A field runs the window's full width and
  its content keeps to the container.
- **Page on a field** (`Page` in `shell.tsx`): the h1 with the page's action beside it, then tools (search, filters), then
  the note line, all on the field. The content below climbs onto it by `--over` (2.5rem; 15rem on the campaign page, 1.5rem
  on a run's page). The postie stands on the content's top edge at the right, 16.5rem wide, 11rem under 76rem, 9rem under
  52rem; tools and note keep clear of him.
- **Back link:** underlined text above the h1 ("Back to campaigns", "Back to mailing lists"), with no icon.
- **Empty and error page:** the field fills the screen, words at the left, a big postie at the right with his foot on the cut
  edge. Under 40rem he goes below the words.
- **List rows:** 64 px. The campaign list has the stamp left of the name (40 px wide). Under 64rem each row stacks and the
  head row goes; the row's actions stay at its right until 40rem.
- **Campaign page (D-119, D-120; `ux/redesign/envelope/campaign-v4.html`, every state):** one sheet, max 60rem,
  centred, climbing onto the marigold field, with the back link above it. From 80rem the campaign's stamp (7rem) sits off the
  sheet's top right corner and the postie peeks from behind its right edge; narrower, both go (Q-036). Inside, top to bottom:
  - **Title bar:** a two-column grid. Left: the title and the Draft badge (row 1), then the saved line and Rename
    (row 2). Right, spanning both rows: "Preview and test" then Send, side by side; under them Send's reason in ink 600
    when Send is unavailable (`#send-why`, first because it blocks, D-130), then the test line (D-123: "No test sent
    yet. Recommended.", "Changed since your last test (10:42 am SGT)", or "Tested 10:53 am SGT, row 2" in success;
    `#test-line`).
  - **Header fields:** From, To, Subject, Preview text. Each row is `7rem minmax(0, 1fr) auto`: the label in muted
    0.875rem, the value, the actions (small buttons, right-aligned). 1 px rules between rows.
  - **Toolbar** on paper, then the **message body** on card paper, min 18rem high, then "Changes save as you type."
  - Banners that concern the whole draft (load error, conflict and its "Your unsaved changes" card) sit above the
    sheet at the same width.
  - Under 40rem: the title bar stacks (title, badge, saved line and Rename, then the two buttons, then the lines);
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
- **Send sheet:** max 50rem, centred, with internal scroll. Its look is under Components. The footer stacks under 40rem: the irreversibility line, then
  Send (full width), then Go back (D-117 (6)). Send is the top button. The title wraps rather than clips. The test
  dialog keeps its max height at every width: its body scrolls and its footer stays pinned.
- **Run page, moving or paused** (Scheduled to Halted): a coral field with the back link, the name and Rename, then To with
  the run count, From, and the postmark with the stamp; then the headline (`#run-h`), any note and its actions. The field's
  foot is the road: see Progress. Under 40rem all of it is one column.
- **Run page, finished** (Sent, Sent with problems, Nobody left): the outcome in hero type at the left, and at the right a
  letter of card paper, tilted -1.5°, that the postie holds up, with To, From, the postmark and the cancelled stamp. His
  head and hands show at the letter's top edge and nothing shows below it (D-233). Under
  64rem the outcome comes first, then the letter. On Sent the first results row shows at 1280x800.
- **Below the field**, on paper: `minmax(0, 1fr) 300px`. Left: "You can leave this page", Stop sending and the update line,
  the counts, "Not sent to", "What each status means" and "What you sent" (the email for a named row). Right: the times only
  (UX-68). One column under 64rem. One sr-only `role="status"` paragraph carries the live announcements.
- **320 px:** nothing scrolls sideways. Button labels stay on one line, except a full-width sheet button whose label
  is longer than the sheet (Schedule for 4,812 recipients), which wraps inside it (FE-111). Every sheet stays inside the window and its body scrolls (FE-117).
- **Rhythm:** more space above a heading than below it.

## Elevation & Depth

Depth is cut paper on paper:

| Level | Surface | Shadow |
|---|---|---|
| 0 | the page; a field | none; a 4 px hard shadow in `--cut` along its foot |
| 1 | the letter, tables, cards | `--shadow-letter` or a 1px `--border` (never both) |
| 2 | the held letter | a hard kraft-rule edge plus a soft drop |
| 3 | the send sheet and dialogs over `rgb(34 29 23 / 0.45)` | `--shadow-sheet`, plus the transparent forced-colours border |

The page and the fields are flat: no texture. A field's only pattern is a faint postmark at its right (`field.svg`), hidden
under 52rem.

**Forced colours (FE-61 (7)).** Every dialog and sheet carries `border: 1px solid transparent`. It is invisible normally, and in forced-colors mode it becomes a system-colour
edge, so these surfaces don't vanish when their shadows and fills are dropped. The held letter gets a 1 px line. The
field's pattern and the button's cut edge are off, the current tab gets a 2 px underline, and the progress bar uses system colours.

## Shapes

- Cards, compose window, notes, dialogs: 6 px (`rounded-lg`). The held letter: 2 px. Fields and field chips: 4 px (`rounded-sm`). Buttons and
  tags: pill (`rounded-full`).
- **Tab:** square, with a 14 px corner cut off the top right and folded down in `--cut`.
- **Illustrated stamp** (`CampaignStamp`, `.stamp`): 122:142, every size from its width, tilted -4°, -1° or 2° by the id.
- **"Starts" stamp** (`Stamp` in `Envelope.tsx`): 84×92 px, a 6 px dotted edge and a 1 px inner frame, tilted 2°, card,
  on the send, Resume and Retry sheets. Hidden under 40rem.
- **Postmark:** a 132 px circle with a 3 px double border, rotated -8°, beside the campaign's stamp. Once the run has
  finished, its wavy lines run on across the stamp. Read-only.
- **Logo (D-238):** the word "Postman", its o in the postie's cap, in ink and navy. One image, `Wordmark` in `shell.tsx`;
  `logo-white.svg` replaces it only in forced colours with a dark page. Heights: 28 px in the top bar (24 under 22rem);
  36 px on the landing page (28 under 26rem, 24 under 23rem); 44 px on sign-in and the signed-out error pages; 32 px on the
  citizen pages; 28 px in the guide (24 in its phone header, 20 there under 22rem).
- **Favicon (D-238):** the mark alone, the postie looking out of a marigold card. `public/favicon.svg` and a 32 px PNG; the
  citizen pages use the same files, the guide has its own copies.

## Components

Every interactive component has eight states: default, hover, `:focus-visible` (2 px navy ring, 2 px offset,
instant), active (1 px below rest), unavailable, loading, error and success where they apply.

### Shell, masthead and footer
- **Top bar:** on the paper, 56 px, with a 1 px rule below only when no field follows. The logo, the tabs
  Campaigns, Mailing lists and API keys, and at the right **Guide**, the officer's email and "Sign out". Under 64rem the
  email hides. Under 40rem the logo, Guide and Sign out share row 1 and the tabs move to row 2; the bar also wraps to two rows a
  little above that. Items sit 16 px apart, 40 px from 80rem. There is no Contact us link in it (D-239).
- **Folded tab:** the current page's link (also on `/campaigns/:id`) is a tab in the field's colour, 600, its corner folded
  down, running into the field below. A run's page recolours it to coral or green. The others are muted text, underlined on
  hover. Page not found has no current tab.
- **Guide link (S-101, D-207):** ink-2 600, underlined, a 14 px external-link icon and hidden "(opens in a new tab)".
  It opens a new tab in the signed-in top bar and the landing page's footer (first link), the one footer link that does. It
  is a link, never a nav tab. The Guide link in the landing page's bar stays same-tab. Sign-in and the signed-out error pages
  have none.
- **Masthead:** the gov.sg masthead appears only on signed-out and citizen-facing pages, above everything (V-6,
  D-077). It is never on the officer's signed-in screens. Its greys (`#f0f0f0`, `#333`, `#555`) and 0.8125rem text are
  gov.sg's spec, not ours (`shell.tsx`), and stay outside the palette.
- **Footer:** on the landing page and no other page of the web app, signed in or out (D-236, `Footer.tsx`). On the paper,
  muted 0.875rem: Guide, Contact us, Terms of Use, Privacy Policy, Report Vulnerability, and "Built by" the OGP logo (D-077).
  Links are underlined in muted and turn navy on hover. Citizen pages and emails keep their own footers.
- **Contact us** elsewhere: only inside the error texts that name it, always to `CONTACT_URL`.

### Buttons
- **Primary** (navy, pill): on the campaign page, Send, 40 px, labelled "Send" with the paper-plane icon and no
  count (D-120; the count is in the confirm dialog, D-009). In the sheets, 48 px: "Send to 4,812 recipients", Send
  test, Done. One per screen (From's Save while editing is the one exception, D-095). **Unavailable:** paper deep with muted text, `aria-disabled="true"`, still focusable, a
  ring on `:focus` (not only `:focus-visible`), described by its reason ("To send: add recipients, a sender name and a
  message." or "Tick the box to continue."). **Loading:** a spinner plus "Starting…" or "Sending test…", both buttons
  `aria-disabled`.
- **Cut-card hover (D-237, `.btn-cut` in `globals.css`):** an available primary rises 2 px like a piece of card and shows a
  crisp 4 px edge in `#101b40` with a small soft shadow (150 ms, ease-out). Pressed, it sinks to 1 px below rest and darkens
  to navy-deep (60 ms). The Send plane moves 1.5 px up and right and a plus makes a quarter turn; other icons stay still.
  Keyboard focus shows only the ring, with no lift; if the pointer is over it too, it darkens. Unavailable and loading
  buttons don't move. Reduced motion: nothing moves, a 3 px edge shows on hover and the press darkens.
- **Secondary** (card, 1 px rule strong, field ink on a field, 40 px): Go back, Refresh now, Choose file.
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

### Stamps and posties
- **Stamps:** chess, ferry, hdb, hornbill, kite, kopi, kueh, mrt, orchid, otter, raintree, tiffin (`src/assets/stamps/`).
  `stampFor(id)` picks one from the campaign's id; nothing is stored, and stamps repeat. It shows in the list, on the compose
  page, on every coral sheet and on every run page.
- **Cancelled** (postmark lines across it) only when the run has finished: Sent, Sent with problems, Nobody left. Never for
  Scheduled, Sending, Stopped or Halted.
- **Postie poses** (`src/assets/postie/`), the same character throughout (D-171, D-175):

| Pose | Where |
|---|---|
| lean | campaign list, one list, Sent with problems, Nobody left |
| computer | API keys (rows and empty): he types at an old CRT computer (D-234) |
| parcel; index | no campaigns yet; mailing lists (rows and empty) |
| peek; sit | behind the compose window; on the send sheet's top edge |
| ride-loop, and its still twin | Sending; every run that isn't moving |
| hold | Sent, and only when all is well: he laughs; head and hands only |
| hero; lost; puzzled | the sign-in stamp; Something went wrong and session check failed; Page not found |

- All of it is decorative: `alt=""` or `aria-hidden`, no pointer events. Only ride-loop loops in the app (D-198 to D-200), with
  Pause and a still twin through `<picture>`. The landing page's own art is under Landing page. When room runs out the art shrinks or goes before the words or controls do.
- **Poses on a tab** (lean, parcel, index, computer) change from one to the next (Motion). Draw a new one on the shared
  figure: the same body, head and arm joints, in the same units. `move.test.ts` checks this.

### Compose window (D-119, D-120; UX-46)
Every state below is drawn in `campaign-v4.html#<state>` with renders in `shots/campaign-v4-<state>-{1280,320}.jpg`.

**Header fields.** One state per look; copy is the app's unless the README lists it as new.

| Field | Empty | Done | Other states |
|---|---|---|---|
| From | "No sender yet." with Add sender (Next once To is done) | "**Ministry of Health via Postman** Replies go to …" with Edit sender | Editing in place (`from-edit`): Sender name with the live "Recipients see: …", Replies go to, Save (filled, the only explicit Save, D-095) and Cancel; the row's actions hide while it edits. Error above the field (`from-error`). Leaving with unsaved changes asks "Leave without saving?" (`leave`) |
| To | "Nobody yet." with Choose recipients (Next) | the leaf pill "**4,812 recipients** from flu-oct.csv" or "**4,782 recipients** from the list Flu jab reminders" (`list-ready`, S-043), with Review and Change recipients | `uploading` (file, size, 60%, progress, "Keep this page open until the upload finishes.", Cancel upload); `checking` ("Checking rows… N checked so far." as `role="status"`, with Upload a different file); the six `to-error-*` (the error as `role="alert"` with id `to-flag-<state>`, `tabindex="-1"`, with Upload a different file outlined); `flagged` (pill plus "Message uses {{clinic}}, which isn't in your recipients."); `nobody`; `newer-checking`; `newer-failed` (Keep flu-oct.csv and Upload a different file) |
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
  1.4375rem and 1.1875rem (28, 23 and 19 px) at 700 (D-232), in the app family; Preview and test shows the email's own face.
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
Two halves under the masthead (none in the demo). Left, on bare paper: one 28rem column, centred, with the logo, the h1
in hero type ("Sign in", "Check your email") and the form. Right: a sheet of the 12 stamps tilted -7°, with the postie in one
large stamp on top. Under 60rem the sheet is a 13rem band above the form. The art has no size of its own, so the form sets the
height and nothing scrolls at the D-080 sizes; the h1 shrinks in a short window. One primary at a time, full width at 48 px:
Get code, then Sign in; busy it stays navy with a spinner and "Sending code…" or "Signing in…", `aria-disabled`.
Errors sit above the input (`role="alert"`, focus moves to the field) and are cleared when the next request starts
(D-138). The code input is 600, spaced 0.2em, never forced to capitals. Under the primary: "Resend code" (small
secondary; unavailable with "You can ask for a new code in 23 s" during the wait) and "Use a different email" (link).
The resent and already-sent lines show visibly above the field, through one live region (D-135 (1)). Times say SGT.
The four signed-out notices are the info note above the h1, focused on arrival. There is no tagline (D-156), no Guide link
and no footer (D-236).

### Landing page (`/`, signed out; S-171, D-235; `ux/redesign/flourish/c/landing.html`)
Full-width bands of coloured card, one capability and one big object each (`landing/Landing.tsx`, `landing.css`, art in
`assets/landing/`). The copy is the owner's approved text. A signed-in officer at `/` goes to Campaigns.
- **Bar:** marigold, at least 64 px, under the masthead: the logo, then Guide and Contact us, underlined, 600.
- **Hero:** marigold, filling the window below the bar up to 52rem. The h1 is `clamp(2.8rem, 7.2vw, 6.2rem)`, 700, -0.055em, at
  most 8ch wide; then one line, the email input and Get code, the page's one primary. The email goes on to `/login`, which
  sends the code. The error sits above the input on a small card-paper label, because danger on marigold is under 4.5:1.
- **Waving postie:** at the hero's right foot, holding a letter with the kite stamp (Q-036). He waves twice, then stands
  still. Reduced motion gets `hero-still.svg` through `<picture>`.
- **Bands:** sky (two sample letters), leaf (sorting rack), coral (the postie on his bicycle), green (letter boxes). Each h2 is
  `clamp(2.4rem, 5vw, 4.4rem)`, 700. The sky band's foot folds down to a point over the leaf band. The art and the letters
  are decoration.
- **Under 60rem:** one column, words before art, the postie below the form, the button under the input.
- **Foot:** the footer, on paper. The styles and script load with the landing chunk only.

### Officer guide (`apps/docs`; S-103, UX-73, UX-74; `ux/redesign/envelope/docs/`)
The target once the UX-74 fixes are in:
- Fumadocs' stock layout in Envelope: the kraft desk, each page a card-paper leaf with the book's stacked edge, the
  title "Postman | Guide". The home is the open book: title on the left, the numbered contents on the right. Two pages
  from 64rem; stacked below (UX-74).
- The phone drawer (`#nd-sidebar-mobile`) takes every sidebar rule: the current page is ink 700 with a 2 px navy rule.
- Reduced motion: Fumadocs' in-animations off, its out-animations 1 ms (it hides the drawer on `animationend`).

### Error and not-found pages (UX-52, FE-84; `ux/redesign/envelope/errors.html`)
- **Not found:** h1 "Page not found", "Check the address, or go to the home page." A signed-in officer gets the
  signed-in shell (soft session check, no redirect on 401, D-135 (3)); anyone else gets the logo, under the masthead
  except in the demo. The words sit on plain sky at the top left; along the foot is the town with a signpost and the puzzled
  postie, down to the window's foot. Its sky and grass (`#a9d9e8`, `#cfe0a4`) are this scene's only.
- **Something went wrong** (a route crash): the full sky field, the danger note, a primary Try again and the lost postie
  (Q-036).
- **Campaign not found:** the marigold field without art (Q-036), Back to campaigns, the h1, the sentence and a secondary "Go to campaigns".
- **Campaign load error:** the marigold field, Back to campaigns, then the danger note with a small Try again (as `campaign-v4.html#load-error`);
  the h1 "Campaign" is visually hidden.
- **Session check failed:** the same look as Something went wrong (sky field, lost postie), with no masthead or top bar
  (the session is unknown). The logo, the danger note and a primary Try again, focused; the h1 "Postman" is visually
  hidden.
- None of these pages has a footer (D-236).

### Citizen unsubscribe page (`/unsubscribe?t=`; S-070, UX-57, FE-104, D-147, D-148; `ux/redesign/envelope/unsubscribe.html`)
Plain HTML from the api, no JS, one stylesheet and the paper texture (kept here only, Q-035) as
same-origin files under `/unsubscribe/`, system
fonts (no web font). The signed-out shell: the gov.sg masthead with "How to identify" as a `<details>`, the logo
(not a link, 32 px, D-238), one 28rem card with the kraft edge, the tagline "Postman is how Singapore government agencies email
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
- The count block, coral and running on from the coral title bar: the campaign's stamp, "Will receive", the count, "from <file>" or "from the mailing list <list>", and Change recipients.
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

### Draft badge and status chips
A small framed badge beside the title: Draft. It never takes focus or hover, and has `cursor: default`. Screen readers get a "Status: "
prefix. In the campaign list the same statuses are **chips**: Draft (paper deep, ink), Sending (navy soft, navy),
Scheduled (navy soft, navy, no icon; its Sent cell reads "Starts <date, time> SGT"), Sent (success soft, success,
check icon), Sent with problems (warning soft, warning, warning icon). The chip is one shared component (FE-70). The
list's status filter offers Scheduled (S-054).

### Postmark (outcome)
Sending (navy) "Sending, 30 Oct 2026, from 10:56 am SGT". Sent with problems (warning) "Sent with problems, 30 Oct
2026, 11:04 am SGT". Sent (success) for 9d and for 9e below the D-110 (3a) threshold (D-111 (6)). Starting (navy)
"Starting". Scheduled (navy) "Scheduled, <date>, <time> SGT" (S-054). Nobody left (9f) uses Sent, on the marigold field. Stopping (navy) "Stopping, <date>, <time>"; Stopped and Halted (warning)
"Stopped" or "Halted" with the stop time (UX-58, FE-98).

### Stop, Resume, Halted and the report (S-055, S-057, S-062; UX-58, FE-98; `ux/redesign/envelope/status.html`)
- **Stop sending:** a secondary button with the square icon on the paper under the field, only while Sending (never while
  Starting). It opens an alertdialog sheet: "Stop sending?", the campaign and "Sent so far", what Stop holds and that
  Resume exists; Keep sending, then the primary Stop sending. Then Stopping (no Resume), then Stopped: "Stopped: sent
  to N of M" (the same sent count as "Sent to"), Resume sending as the primary, Download report secondary.
- **Resume:** the send sheet's coral top with the count of everyone not sent yet and emails that failed; Left out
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
  Empty: the full leaf field and the card-index postie, "Save people you email often as a list" and Create a list. Create asks only for the name.
- **A list:** h1 with Rename; Add recipients (primary), Replace all recipients (upload icon) and Remove recipients
  (minus icon). On the field: "On this list", the count, "27 unsubscribed" (no postie under 40rem). On two cards below: Tabs Recipients and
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
  with the three change buttons hidden, also after a reload. list_changed, as a danger note: "This list changed after your file was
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
  focus (UX-66). The postie types at an old CRT
  computer, beside the rows and on the empty page (D-234). Empty: the full sky field and the postie, "No API keys yet" and the button.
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
(if any, `tabindex="-1"`, takes focus), the summary (From, Replies go to, To with the count and the file or list, a
"Starts now" or "Starts <date> <time>" stamp, the campaign's stamp), "When to send" (see Scheduled campaign), then a dl of Campaign, Subject
and Last test (the time only, UX-68), then the D-106 note and checkbox when there's no current test,
then a footer with Go back, "Emails already sent can't be taken back. You can stop the rest." (D-148) (600, ink) and Send. The
summary is described with `aria-describedby` on the list and the note, never inside `AlertDialogDescription` (Known
issue 1). Title, error and summary are one coral block
that folds down to a point over the paper below, like an envelope's flap. The postie sits on the sheet's top edge only in the
plain "now" state and from 640x768. Under 40rem the campaign's stamp moves beside the title. Every 8a-8m state keeps the copy in `docs/rewrite/notes/fullstack-engineer-2-redesign-states.md` §2.

**The same look on the other sheets** (`.send` in `campaign.css`): Resume and Retry have the full coral block with From, To
and both stamps. Stop, Change time and Cancel schedule have no From and To, so the coral ends under the title and any error,
and the campaign's stamp stays beside the title at every width. Review is described above. No postie on any of them.
Preview and test and Choose recipients stay plain card.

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
List rows stack under 64rem (see Layout); other tables under 40rem. In a list's recipients table ordinary words stay
whole; only an address, or a value with 25 or more characters and no space, may break.

### Inputs
Card fill, 1 px rule strong, 4 px radius, 40 px high (the same height as the button beside it). Focus: navy ring,
the border width never changes. Invalid: danger border plus the message above the field (`aria-invalid`,
`aria-describedby`). Unavailable: paper deep plus `aria-disabled`.

### Skeletons
Fill rule (`--border`, `#e2d8c6`), 4 px radius, no shimmer. Paper deep is too close to the page ground to read.

### Progress
Native `<progress>` labelled "Sending progress", 14 px, square, card track, navy value, sitting on the field's cut edge across
the container. While sending, the postie rides at the value's leading edge; he decorates the bar and never replaces it. The
bar shows only for Sending and a clean Sent; Starting has the rider alone, and Scheduled, Stopping, Stopped and Halted
park him at the right. On Sent the full bar is card inside a
dark green track (`--cut`, 3 px all round), because navy does not show on green and the track shows where full is.

### Motion
CSS only, except the postie's change of pose (below): `transform` and `opacity`, plus colour transitions (background, border and text colour) on controls
(D-115 (4)), and the primary button's edge, a `box-shadow` with its own 150 ms and 60 ms (D-237). `--dur-micro` 120 ms for hover and press, `--dur-short` 220 ms for the sheet entering (opacity plus 8 px
rise), `--ease-paper`. Under `prefers-reduced-motion: reduce` every transition is 0.01 ms
at the token level. Counts and progress never animate. No transition delays a focus move the tests pin (Go back on
open, the alert on failure, `#run-h` after Send). No blur.
Four additions: the primary button's cut-card hover (D-237, Buttons), the rider, whose `left` eases over `--dur-short` as the
value changes (D-230), the landing page's waving postie (D-235), and the postie's change of pose between tabs.

**Change of pose** (`src/postie/`). Between Campaigns, Mailing lists and API keys the postie moves to the next tab's
drawing in one continuous move of 500 ms, whatever the two places. This is longer than `--dur-short` and driven by script, because the parts of two drawings slide
into each other.
- He goes straight there. His size, head and arms change on the way. He is never hidden or cut off half way.
- Furniture shrinks into his foot or grows from it. Between the parcel and the drawer, the box itself changes shape and
  colour, the lid folds in and the folders come up from inside.
- Clicked back half way, he turns round where he is. Wanted at a third place, he finishes three times faster and goes on.
  If a slow answer changes the page between its full and usual layout, he goes on to his new place.
- Reduced motion: he doesn't move. He is simply there in the new pose.
- It never holds up the page. If the drawings aren't ready he is simply there, and a tab waits no longer than the
  400 ms cap in `warm.ts`.

## Citizen email (S-034, UX-53, D-136; `packages/templating/src/theme/index.ts`)

Option A, Quiet, as built (FE-92). Table-layout email HTML with inline styles, one `<style>` block and an Outlook
(`mso`) 600 px wrapper; not `app.css`. Paper ground `#f6f1e7`; the letter is card `#fffcf6` with a 1 px `#e2d8c6`
rule and a 6 px radius (square in Outlook desktop). Top to bottom: the hidden preheader (the officer's preview text, or
the body's first 200 characters cut at a space, D-091) and its zero-width spacer; the gov.sg masthead row (crest from
`/email/sg-crest-red-32.png`, "Singapore Government emails are sent from .gov.sg addresses", on gov.sg grey); the
body; then, outside the card, the footer in muted 13 px centred ("Sent by <sender> via Postman, …", the confidentiality
sentence, Unsubscribe in navy 600, "Built by Open Government Products"). No logos, no letterhead, no web fonts.
- **Fonts (D-115 (4), headings D-232):** one stack, `Inter, -apple-system, … Arial, sans-serif`. Body at 16/24; headings at
  700, 28/34, 23/30 and 19/26 px with 28 px above and 12 below. No web font loads, so citizens see their system sans; Outlook
  desktop forces Arial. The editor shows headings at 700 and the same sizes in the app's font (`editor.css`).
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
| m | Nav underline lost on `/campaigns/:id` | Fixed: the folded tab marks Campaigns on every campaign page |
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
- **Do** show the Draft badge and postmark as text with a "Status: " prefix for screen readers.
- **Do** keep forms, tables and long text on card or paper. A field holds the heading, tools, short facts and actions.
- **Do** give each campaign its one stamp, and cancel it only when the run has finished.
- **Do** say "SGT" after every time and name the file or list with every count.
- **Do** say each fact once per screen, numbers as label and value, errors in one sentence with the fix, and empty
  states as one line and the button (D-156, UX-68). Keep visible only short format hints and the sentences that guard
  an irreversible action, a legal duty or data loss (SA-65).

### Don't:
- **Don't** fill any button but the one primary with navy, and never make Test look like a warning (D-106 (5)).
- **Don't** make a stamp, the Draft badge or the postmark interactive, dashed or hoverable. They are statuses.
- **Don't** put controls inside an illustration, put text over art, or use kraft as a new surface.
- **Don't** put navy on green, or red or amber text straight on a field.
- **Don't** let the postie laugh at a problem, or let art push a control out of view.
- **Don't** add a second font family or any mono font file. Use system mono if code ever needs one.
- **Don't** animate counts. Animate only `transform` and `opacity`, plus colour on controls and the primary button's edge
  (and the rider's `left`, and the postie's shapes and colours as he changes pose).
- **Don't** show the gov.sg masthead on signed-in officer screens.

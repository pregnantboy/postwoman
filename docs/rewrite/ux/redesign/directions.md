# Redesign directions (UX-40)

Owner: ux-designer. Status: **for the human's pick** (PM-2). Phase: D-108 redesign, plan D-110.
Inputs: `apps/web/PRODUCT.md`; `apps/web/DESIGN.md` (Known issues, 26/40);
`apps/web/.impeccable/critique/2026-10-30T03-33-09Z__src-campaigns.md`; `ux/visual-design.md` (Postmark, the look being
replaced: evidence and anti-reference); `ux/mockups/campaign-page.html` (states 3-9f) and `ux/mockups/campaign-list.html`;
screenshots `apps/web/ux-review/fe59-4-1280x720.png`, `fe59-8k-1280x720.png`, `fe56-*-1280x720.png`.

Three whole-screen directions, each shown on the same three screens with the same fictional content, so the human
compares worlds, not data. Images are rendered by PM-1 from the prompts in §7 into
`docs/rewrite/ux/redesign/directions/<letter>-{campaign-page,send-dialog,status-page}.png` and checked in UX-41.

## 0. Method (Impeccable new-work, Operate mode)

- The officer app is an **Operate** surface: the world lends type, palette, density and **one named signature move**;
  layout, navigation and controls stay standard web controls (Impeccable `reference/mode-operate.md`). Ambition shows
  as precision. Every direction below is buildable from Tailwind v4 + shadcn primitives.
- Rut named and kept out: the category default (white SaaS screen, grey cards, one blue accent, shadcn alert dialog
  with a grey summary box, which is what the critique called "generic in composition") and its predictable opposites
  (cream paper + serif, which is Postmark; near-black with a neon accent). The product name's literal reading (post,
  stamps, letters) was spent by Postmark, so no direction uses it.
- `impeccable concept-seed --scope direction --mode operate` ran from `apps/web` (SEED REFERENCE `seed:491624fbda2f878f`).
  It assigned **candidate 5** of the grounded list in §1 as the lead direction and dealt six catalog challengers;
  verdicts in §1.
- **Substitution, disclosed:** Impeccable's decision page (`serve-question`) is not used. In this team the PM renders
  the images (PM-1) and puts the choice to the human (PM-2). The telemetry ping runs after the human picks.

### Physical scene (decides light or dark)

An officer at a desk in a bright open-plan office, daytime, on a government laptop, often with Excel and Outlook open
beside the browser, sometimes at 5:45 pm against a deadline. All three directions are **light**.

## 1. Derivation

**Mechanism (one sentence):** Postman says exactly what will happen before it happens, the campaign, the count and
the file, lets the officer confirm it once, then shows what really happened to every email.

**Seven grounded candidates** from the officer's own world (Singapore, not the tools they operate), ordered by
resonance:

| # | Candidate | Why it carries the mechanism | How it looks |
|---|---|---|---|
| 1 | MRT wayfinding and the strip maps above train doors | A known route with named stops, where you are, and the terminus; nobody misreads it at rush hour | Thick line colour, white station circles, current stop lit, line-colour pills, plain humanist sans |
| 2 | HDB block numerals and estate repaint schemes | One huge number on a facade tells you where you are; estates own a colour scheme | Giant painted numerals, pastel-plus-one-strong-colour schemes, flat paint |
| 3 | Budget statement and annual-report data graphics | Real numbers stated plainly with their source | White page, bold figures, one colour per series, footnoted sources |
| 4 | Passport and portrait-series banknote security print | Official, can't be faked, each denomination its own colour | Guilloché bands, microprint, denomination colours |
| 5 | **Hawker centre stall signboards and queue-number boards** | The board states one number before it's your turn; the signboard says who and what in one bold line | White lightbox, one saturated band colour, wide bold grotesk, dark number panel with bright numerals |
| 6 | NParks and Botanic Gardens trail signage | Calm, outdoor, plain directions | Deep green panels, cream-white type, routed-wood feel |
| 7 | Void-deck notice boards and town council circulars | Notices the public is meant to trust and act on | A4 sheets, agency logos, bold headings, pinned to a board |

Families: transit, housing architecture, government publication, security print, food ritual, parks, community
notices (seven families, no near-duplicates).

**Assigned (the roll): 5, hawker signboards and queue-number boards → Direction A "Lightbox".**
**Impeccable's pick (my top-ranked, not the assigned): 1, MRT wayfinding → Direction B "Line".**
**Competitive challenger, carded: Crouwel grid specimen → Direction C "Specimen".**

### Challenger verdicts (weighed against A on audience identification and product clarity)

| Challenger (catalog SOURCE ID) | Verdict | Why | Discipline kept (raise on A) |
|---|---|---|---|
| Crouwel gridded type specimen (`crouwel-grid-specimen`) | **Competitive** (holds product clarity) | A strict grid with monumental numerals makes the count and the outcome the loudest things on every screen; Singapore officers don't know Crouwel, so it loses audience identification | Carded as Direction C |
| Orienteering map and legend (`notation-diagram-systems-orienteering-map`) | Competitive (holds product clarity), **not carded** | Its "one colour reserved for the active leg; controls punch off" overlaps B's route-with-stops move, and the brief caps the hand at three. Waits in the re-roll pool | Reserved colour: in A, signboard blue is used only for the band, links, focus and the primary action, never for status |
| Monochrome product marketing (`digital-design-canon-monochrome-product-marketing`) | Declined (loses both) | Generic to the category, and a grey ground with one accent fails the Operate colour rule | **Claim paired with proof:** every summary claim in A carries its source on the same line (count with file, From with reply-to, test with time) |
| Zoo and gardens guide map (`aww2-zoo-gardens-guide-map`) | Declined | Lobes and overshoot motion obscure a working screen | **Flat colour at region scale:** A's band and ground are flat fields; no gradients, no scattered tints |
| Streaming title-card wall (`pop-culture-shelf-streaming-title-card-wall`) | Declined | Poster rows don't fit a checklist | **The focused thing grows, the rest steps back:** A's send dialog uses a 60% ink scrim and the board is the largest object on screen |
| Split-flap concourse board (`signals-instruments-split-flap-concourse`) | Declined | A dark board is a costume on a light working screen | **Rows are live entities, the grid never moves:** A's counts table updates in place with fixed columns and tabular figures, no reflow when a number changes |

Standing exit (the user's door, not a recommendation): the category standard played straight, a gov.sg digital-service
look in the manner of the Singapore Government Design System. Available on request; no images prepared.

## 2. What every direction keeps

**Behaviour and copy.** Every state, rule and string in `ux/mockups/campaign-page.html` (8a-8m, 9a-9f) and
`campaign-list.html` stays, except where D-110 changes it. Send is the primary button (D-108). Safety rules D-008,
D-009, D-086, D-100, D-101, D-102, D-106 unchanged. Changes every direction carries, from D-110 and the FE-63/64/68-70
definitions of done:

- Schedule hidden until S-054, and its sentence "Scheduling arrives in a later release." goes (D-110 (3b)).
- One "Send a test", in the Test section; none above the preview (critique #4).
- No pencil on the Draft badge; Rename keeps its own button (critique #4).
- Preview pager names its row: "Row 2 · tan.ah.kow@example.com" (critique #2, #5).
- Times carry "SGT": "Saved at 10:42 am SGT", "Draft created at 10:30 am SGT", "Updated 11:20:12 am SGT".
- "Sent with problems" (warning tone, triangle icon) on the status page and in the list when failed + unconfirmed > 0,
  bounced ≥ 2% or any complaint; otherwise "Sent" (D-110 (3a)). The headline sentence names complaints.
- Send dialog gains "Replies go to" and "Last test" rows; the summary is body colour; the count is the largest text
  in the dialog; the irreversibility line sits beside the buttons at body size and weight 600 (critique P1).
- "What you sent" shows fields as chips (`{{clinic}}` styled as a field token), never raw braces in plain text.

**Content shown in every image (fictional, from the mockups).** Campaign "Flu jab reminder, Oct 2026"; file
`flu-oct.csv`; 4,812 will receive; 390 left out (312 invalid, 48 repeated, 27 unsubscribed, 3 bounced or reported as
spam); sender "Ministry of Health via Postman"; subject "Your free flu jab is ready, {{name}}"; preview row 2,
Tan Ah Kow, `tan.ah.kow@example.com`, Bukit Batok Polyclinic, 24 Oct 2026, 10:00 am. **Substitution:** the mockups use a
real officer address for the signed-in user and reply-to; every prompt uses the fictional `officer@example.gov.sg`
(nav) and `flu-team@example.gov.sg` (reply-to) instead.

**States shown.** Campaign page: 3b "Ready, no test" (Test is "Recommended"). Send dialog: 8j with the box **ticked**
(note "No test sent yet.", Send live), so the D-106 checkbox shows without a dimmed Send. Status page: 9e at or over the
D-110 (3a) threshold: 1 complaint, so "Sent with problems". 9e has a second version (PM ruling): under the threshold
the badge is "Sent" and the sentence still names the bounces, failures and complaints (for example 12 bounced of
4,812, nothing else: "Sent to 4,800 of 4,812" / "12 bounced. What each means is below."). Each direction draws it as its
clean Sent look plus the sentence; UX-43 draws both. Other states (8a-8m, 9a-9f, and FE-66's extra states) are
described per direction in text and drawn in UX-43.

**Masthead (V-6, D-077).** The gov.sg masthead appears only on signed-out pages (sign-in) and citizen pages
(unsubscribe, protected email). None of the three screens here has it. Each direction's signed-out pages put the
one.gov.sg masthead (grey `#f0f0f0` bar, red crest, "A Singapore Government Agency Website", "How to identify")
above its own world unchanged; the footer (D-077) is restyled in the direction's type, same links and OGP logo.
The citizen email in the preview keeps its own theme (F-24), not the direction's.

**Logo.** The existing stamp mark stays (it is the brand, not Postmark's chrome), placed on white or a white tile only,
as `visual-design.md` §1 rules; the "Postman" wordmark is set in the direction's face. A new mark is out of scope
unless the human asks.

**WCAG 2.2 AA, every direction.** One 2 px solid focus ring with 2 px offset, ≥3:1 against whatever it sits on (white
ring on coloured bands); `:focus` (not only `:focus-visible`) styles an `aria-disabled` Send that receives a mouse click
(critique persona Sam); status is icon + word, never colour alone; targets ≥24 px (controls 40-48 px); text sizes in rem
for 200% zoom; reflow at 320 px without sideways scroll; motion only under `prefers-reduced-motion: no-preference`;
forced colours keep borders on badges, cells and the board. Muted greys around 3.1-3.4:1 (`#8A8F94`, `#8A93A0`,
`#868C94`) are **input borders only, never text**. Ratios below are WCAG 2.x relative luminance, computed.

**Fonts and delivery (IE-31, `infra.md` §1.2; D-111).** Self-hosted from Fontsource, CSP `font-src 'self'`, no
italics. Each direction uses **one** variable family for display and body, so a campaign name with extended-Latin
letters never mixes faces: the family's basic Latin file is the budgeted one and its latin-ext file loads on demand
(the gap IE-31 (3) names). Measured basic-Latin woff2 (Fontsource 5.3.0) against the 150 kB budget, which covers the
campaign page and the send dialog: A Archivo with width and weight axes 90.1 kB (34.9 kB if A drops the width axis);
B Atkinson Hyperlegible Next 34.0 kB; C Lexend 39.7 kB. All fit, replacing Inter and Fraunces (112.9 kB today). Icons
stay lucide named imports; motion is CSS transform and opacity only, no library (JS headroom about 5 kB); counts are
never delayed by animation and their space is reserved so polling doesn't shift layout.

**Layout limits tests enforce (FE-60).** The header and the whole checklist fit in 1280×720 (D-095): A's band is
capped at 152 px and its rows at about 108 px to keep this; dialog and header buttons stack full width under 640 px
with the primary on top; no sideways scroll at 320. No "Email" channel line in the send dialog (D-111).

## 3. Direction A: Lightbox (assigned)

**World.** The hawker centre stall: a white lightbox signboard with one bold band of colour saying who and what, and
above the counter, the number board that states one number before it's your turn. Translated into four things only:

| | |
|---|---|
| Type | **Archivo Variable** (OFL, `@fontsource-variable/archivo`; width axis 62-125 needs its full-axes file, weight 100-900; size checked at UX-42). One file does the wide signboard voice and the normal-width UI voice. Campaign name: wdth 115, 700, 36/40. H2: wdth 100, 700, 24/32. Body 16/24 400, labels 600, small 14/20. Board numerals: wdth 112, 800, tabular, 72/72 in the dialog, 56/56 on the status page, 28/32 in the To section. No caps-tracked labels. |
| Colour (Committed) | Signboard blue `#1438B8` owns the campaign band (full width) and is the primary action, links and focus; reserved, never a status (raise from Orienteering). Ground "tile" `#F3F4F0` (cool, not cream). Lightbox white `#FFFFFF` cards and dialog. Ink `#16181A`, muted ink `#565B60`, band text muted `#C9D3F5`. Board: ink `#16181A` panel, white numerals. Status: success `#146C3A` on `#E3F3E8`; warning `#8A4B00` on `#FFF1D6`, border `#B26A00`; danger `#B3261E` on `#FDE8E6`; info uses signboard blue on `#E8EDFB`. Input border `#8A8F94`. |
| Density | Comfortable: 16 px body, 40 px controls, 48 px Send and dialog actions, 56 px table rows. |
| Radius, depth | Controls 6 px; cards 10 px; board 4 px (a hard-edged object); badges are 6 px rounded rectangles, not pills. Flat: 1 px `#DCDED8` borders do the work; only the dialog has a shadow (`0 24px 48px rgb(22 24 26 / 0.24)`). |
| Motion | Board digits roll to a new value (each changed digit slides up 8 px and fades, 200 ms, staggered 30 ms right to left) when counts update; 150 ms colour transitions; dialog fades in 120 ms. Reduced motion: values swap instantly, no fades. |

**Signature move: the number board.** A dark, hard-edged panel that holds the one number the officer must check,
with its source as a caption. One per screen, never decorative: the To section's will-receive count, the dialog's
recipient count, the status page's sent count.

**Raises (from declined challengers):**
- *From Monochrome product marketing:* claim paired with proof: every board caption names its source ("from
  flu-oct.csv"), From always shows the reply-to, Last test always shows its time.
- *From Zoo guide map:* flat colour at region scale: the band and the ground are flat fields; no gradients, no tints
  sprinkled on cards.
- *From Streaming wall:* the focused thing grows: the dialog scrim is ink at 60%, and the board is the largest object
  in the dialog.
- *From Split-flap board:* rows are live entities: the counts table keeps fixed columns and tabular figures; a changed
  number rolls in place, nothing reflows.
- *From Orienteering:* reserved colour: signboard blue never means a status.

### (a) Campaign page (state 3b)

- **App bar** 56 px, white, 1 px bottom border: stamp mark + "Postman" (Archivo wdth 112, 700, 20 px); nav "Campaigns"
  (current: ink 700 with a 3 px signboard-blue underline, so it's not colour alone; restored on `/campaigns/:id`);
  right: `officer@example.gov.sg` (muted), "Sign out".
- **Signboard band**, full width, signboard blue, 152 px: "Back to campaigns" (white, underlined) top-left; the campaign
  name in white at wdth 115; beside it a "Draft" badge (white 1.5 px outline, white text, no icon); under the name
  "Saved at 10:42 am SGT" in `#C9D3F5` with a check icon; "Rename" as a white ghost button. Right side: **Send**,
  inverted for the band: white fill, signboard-blue text, 48 px, send icon, "Send to 4,812 recipients"; under it in
  `#C9D3F5`: "You'll see a summary before anything is sent." No Schedule.
- **Body** on the tile ground, 12-column grid, 24 px gutters, max 1232 px. Left 7 columns: the checklist card (white,
  10 px radius). Four rows, 20 px padding, divided by 1 px rules; each row: status icon (24 px), H3 section name + status
  word in its colour, summary line, detail line, action button right (outline, 40 px).
  - To · Done: "flu-oct.csv" then a **mini number board** (ink panel, 4 px radius, "4,812" white 28 px tabular, caption
    "will receive" white 14 px); detail "390 left out: 312 invalid, 48 repeated, 27 unsubscribed, 3 bounced or reported
    as spam."; button "Edit".
  - From · Done: "Ministry of Health via Postman · replies to flu-team@example.gov.sg"; "Edit".
  - Message · Done: subject bold with `{{name}}` as a blue-wash chip; detail "Dear {{name}}, Your free flu jab is
    ready… · uses 3 fields: name, clinic, date"; "Edit message".
  - Test · Recommended (signboard-blue info icon and word, no red): "No test sent yet"; button "Send a test". The only
    "Send a test" on the page.
- Right 5 columns, sticky: "Preview" H2; pager "Previous · Row 2 · tan.ah.kow@example.com · Next" (outline `sm`
  buttons); the citizen email in a white frame with 1 px border.
- **Loading (critique #1):** until the campaign loads, the band shows the name and a board-shaped skeleton where Send
  goes (same 48 px box, `#2A4CC8` shimmer, static under reduced motion); Send never renders as unavailable while loading.
- Other states: not ready keeps Send in the band at 60% white with the reason sentence under it in `#C9D3F5`; "Fix this"
  rows get a danger icon and word plus a 1 px danger border around the row (no side stripe).

### (b) Send dialog (8j, box ticked) — the signature moment

- Scrim ink at 60%. Dialog 640 px, white, 10 px radius, 32 px padding.
- Title "Send this campaign now?" Archivo wdth 100, 700, 28/36, ink.
- **The board**, full dialog width, 120 px tall: "4,812" white, wdth 112, 800, 72 px, tabular; to its right, two lines
  in white 18 px: "recipients" / "from flu-oct.csv". It is the loudest thing on screen.
- Summary `dl`, body ink 16/24 (not muted), labels 600 in a 9 rem column: Campaign "Flu jab reminder, Oct 2026";
  From "Ministry of Health via Postman"; Subject "Your free flu jab is ready, {{name}}" (field chip); Replies go to
  "flu-team@example.gov.sg"; Last test "None"; Starts "Now". The `dl` is the dialog's `aria-describedby`.
- D-106 note: info box `#E8EDFB`, 1 px signboard-blue border, 6 px radius: info icon + "No test sent yet."; below it the
  native checkbox, ticked, "Send without a test" (600).
- **Footer strip**, full width, tile `#F3F4F0`, top rule, 20 px padding: left, a stop-hand icon and **"Once sending
  starts, you can't stop it or take emails back."** in ink 16/24 600; right, "Go back" (outline, 48 px, initial focus)
  then "Send to 4,812 recipients" (signboard-blue fill, white text, send icon, 48 px).
- Other states: unticked, Send is 60% with "Tick the box to continue." (8j, 8l error above the box in danger, focus to
  the box); Starting… both buttons aria-disabled; errors 8d-8i sit between the title and the board as alerts (icon,
  bold first line, tinted fill, 1 px border); the test-environment notice (8b) is an info box under the board. The
  title never clips: it wraps above the board at 320 px.

### (c) Status page (9e, "Sent with problems")

- Same app bar and band as (a), but the band holds only Back, the name and the badge: **"Sent with problems"** (warning
  badge on white: `#FFF1D6` fill, `#B26A00` border, `#8A4B00` text, triangle icon). No Rename, no Send.
- **Outcome panel** (white card, 1 px `#B26A00` border because the outcome is a problem; `#DCDED8` when clean): left,
  the board, "4,795" 56 px with caption "of 4,812 sent"; right, H2 "Sent to 4,795 of 4,812", the sentence "12 bounced,
  1 was reported as spam, 3 failed and 2 are unconfirmed. What each means is below.", "Finished at 11:04 am SGT.
  Results from email providers can keep arriving for a few hours, so these numbers may still change.", "Updated
  11:20:12 am SGT" (muted), "Tell us how this went" link with "(opens a form in a new tab)".
- **"What happened to each email"** table (white card, header row tile ground, 56 px rows, numbers right-aligned
  tabular): Delivered 4,770; Waiting for a result 24; Bounced 12; Reported as spam 1; Failed 3; Unconfirmed 2; Total
  4,812; each with its meaning from the mockup. Problem rows with a non-zero count carry a small warning triangle before
  the status word.
- Below: "What you sent" `dl` and the preview (as the mockup).
- Sending (9b): badge "Sending" (signboard-blue outline, send icon); board "1,250" caption "of 4,812 done"; H2
  "Sending: 1,250 of 4,812 done"; a 8 px native progress bar in signboard blue on `#DCDED8` under the sentence; the
  table includes "Not sent yet 3,562". Sent clean (9d): badge "Sent" (success, check), panel border `#DCDED8`. Starting
  (9a): board shows "4,812" caption "getting ready", no table. Couldn't refresh (9c): the Updated line turns warning
  with "Refresh now".

### Known issues: A's specifics

The shared fixes (§2, §6) apply. A's own answers: P1 count loudest = the board; irreversibility weighted = the footer
strip. P2 = warning badge plus the outcome panel's amber border; the band stays blue. Nav underline in blue on white.
Critique's side-tab stripe on the status card goes; the border carries the state with the badge.

### Contrast (A)

| Pair | Ratio |
|---|---|
| White on signboard blue `#1438B8` (band text, Send in dialog) | 9.18 |
| Signboard blue on white (inverted Send, links) | 9.18 |
| Signboard blue on tile `#F3F4F0` | 8.31 |
| Band muted `#C9D3F5` on signboard blue | 6.17 |
| Ink `#16181A` on white / tile | 17.80 / 16.11 |
| Muted `#565B60` on white / tile | 6.86 / 6.21 |
| White on board ink `#16181A` | 17.80 |
| Success `#146C3A` on `#E3F3E8` | 5.64 |
| Warning `#8A4B00` on `#FFF1D6` / tile | 6.09 / 6.16 |
| Danger `#B3261E` on `#FDE8E6` | 5.56 |
| Non-text: input border `#8A8F94` on white; warning border `#B26A00` on white; white focus ring on band | 3.26; 4.24; 9.18 |

Don't: signboard-blue text on the board (1.94).

**Honest risk.** Hawker associations are informal for an official channel; the board must stay one per screen or it
becomes a gimmick. Wide Archivo makes long campaign names wrap to two lines in the band (allowed; the band grows).

## 4. Direction B: Line (Impeccable's pick)

**World.** The MRT: the strip map above the train doors, a thick line through named stations with the current one
lit, ending at the terminus; line-colour pills; plain, legible signage type. Four things only:

| | |
|---|---|
| Type | **Atkinson Hyperlegible Next Variable** (OFL, Braille Institute, Fontsource; weights 200-800). Chosen for legibility like signage: it separates 1/l/I and 0/O, which matters for counts and addresses. H1 32/40 700; H2 22/28 700; station names 18/24 700; body 16/24 400; small 14/20. Dialog count 64/68 800. Tabular figures to be confirmed at UX-42; fallback for counts: Atkinson Hyperlegible Mono. |
| Colour (Committed) | Line purple `#7B2A9C` (deep, NEL-like): the line, primary action, links, focus on light; hover `#5E1F79`. Shell: ink header bar `#121417` with white text. Ground "platform grey" `#EEF1F4`; cards white. Ink `#121417`; muted `#5A6270`; header muted `#B8BEC8`. Status as A: success `#146C3A`/`#E3F3E8`, warning `#8A4B00`/`#FFF1D6` border `#B26A00`, danger `#B3261E`/`#FDE8E6`; info purple on `#F3E9F8`. Input border `#8A93A0`. |
| Density | Signage-generous: 44 px controls, 48 px Send, 24 px between stations' text blocks. |
| Radius, depth | Pills for badges and the terminus marker; buttons 8 px; cards 12 px with 1 px `#D9DEE4` border and no shadow; dialog shadow `0 24px 48px rgb(18 20 23 / 0.28)`. |
| Motion | While Sending, the "you are here" marker on the status line pulses its ring (opacity 1 → 0.4, 2 s); a station fills (150 ms) when its section becomes Done. Reduced motion: static marker, instant fill. |

**Signature move: the strip map.** Progress is drawn as a line with stations. On the campaign page the four checklist
sections are stations on one vertical purple line ending at a terminus marker "Ready to send"; on the status page
the run is a horizontal line Started → Sending → Sent; in the dialog the summary rows hang off a short line ending at
"Starts · Now". The line is decoration on top of real structure (`ol` of sections, native `progress`), never the only
carrier of state.

### (a) Campaign page (state 3b)

- **Header bar** 56 px, ink `#121417`: stamp mark on a 32 px white rounded tile, "Postman" white 700 20 px; "Campaigns"
  white 700 with a 3 px white underline (current); right: `officer@example.gov.sg` in `#B8BEC8`, "Sign out" white.
- **Page header** on platform grey: "Back to campaigns" (purple, underlined); H1 "Flu jab reminder, Oct 2026"; "Draft"
  pill (ink outline, no icon); "Rename" (ghost); "Saved at 10:42 am SGT" (muted, check icon). Right: **Send**, purple
  fill, white text, 48 px, "Send to 4,812 recipients", under it "You'll see a summary before anything is sent."
  (muted). No Schedule.
- **Left 7 columns: the strip-map checklist** (white card). A 6 px purple line runs down the card's left at x = 40 px.
  Each section is a station: a 20 px circle on the line, filled purple with a white check when Done; a white circle with
  a 3 px purple ring and an "i" when Recommended; grey dashed ring for To do; danger ring with "!" for Fix this. Beside
  each: station name (18/24 700) + status word, summary, detail, action button right (outline, 44 px). Rows: To ·
  Done "flu-oct.csv · **4,812** will receive" / "390 left out: 312 invalid, 48 repeated, 27 unsubscribed, 3 bounced or
  reported as spam." / "Edit"; From · Done "Ministry of Health via Postman · replies to flu-team@example.gov.sg" /
  "Edit"; Message · Done subject with `{{name}}` chip, detail line / "Edit message"; Test · Recommended "No test sent
  yet" / "Send a test". The line ends below Test at a **terminus pill** (purple fill, white text) "Ready to send": a
  label, not a button (Send stays in the header, one control).
- Right 5 columns: Preview, pager "Previous · Row 2 · tan.ah.kow@example.com · Next", citizen email.
- Loading: the stations render as grey rings and Send's 48 px box is a skeleton; no unavailable flash. Not ready: the
  terminus pill reads "Not ready yet" (grey) and Send is 60% with the reason under it.

### (b) Send dialog (8j, box ticked)

- Scrim ink at 55%. Dialog 640 px, white, 12 px radius.
- **Destination band** across the top of the dialog, ink `#121417`, 24 px padding: title "Send this campaign now?"
  white 22/28 700; under it "4,812" white 64 px 800 tabular and "recipients from flu-oct.csv" in `#B8BEC8`, 18 px.
- Summary as a short route: a 4 px purple line on the left with a small station dot per row; rows in body ink:
  Campaign, From, Subject (chip), Replies go to "flu-team@example.gov.sg", Last test "None", and the last dot, a
  terminus pill, "Starts · Now". `dl` semantics; the dots are decoration.
- D-106 note: `#F3E9F8` box, 1 px purple border: info icon "No test sent yet."; ticked checkbox "Send without a test".
- Footer, top rule: left **"Once sending starts, you can't stop it or take emails back."** ink 16/24 700 with a
  stop-hand icon; right "Go back" (outline 48 px, initial focus) and "Send to 4,812 recipients" (purple, 48 px).
- Other states as A; errors sit under the band, above the route.

### (c) Status page (9e, "Sent with problems")

- Header bar and page header as (a), with the badge **"Sent with problems"** (warning pill, triangle icon) beside the
  name. No Rename, no Send.
- **Run line card** (white): a horizontal 6 px line across the card with three stations: "Started · 10:56 am SGT"
  (filled purple), "Sending" (filled purple), and the terminus "Sent with problems · 11:04 am SGT" drawn as a warning
  ring (`#B26A00`, 4 px) with a triangle. Under the line: H2 "Sent to 4,795 of 4,812", the sentence "12 bounced, 1 was
  reported as spam, 3 failed and 2 are unconfirmed. What each means is below.", the finished/results sentence,
  "Updated 11:20:12 am SGT", "Tell us how this went (opens a form in a new tab)".
- "What happened to each email" table as A (white card, 52 px rows, tabular, warning triangle on non-zero problem rows).
- Sending (9b): the line is the native `progress` styled: purple filled to 26% (1,250 / 4,812), a "you are here" ring at
  the fill's end, terminus "Sent" grey; H2 "Sending: 1,250 of 4,812 done". Sent clean (9d): terminus filled success
  green with check, "Sent · 11:04 am SGT". Starting (9a): only the first station lit, "Starting…".

### Known issues: B's specifics

Shared fixes apply. P1: count in the destination band; irreversibility line bold in the footer. P2: the terminus
station and the badge turn warning; nothing on the page is green. The critique's side stripe is replaced by the line,
which carries progress, not state colour alone (state words sit on every station).

### Contrast (B)

| Pair | Ratio |
|---|---|
| White on line purple `#7B2A9C` | 7.91 |
| Purple on white / platform grey `#EEF1F4` | 7.91 / 6.98 |
| White on header ink `#121417` | 18.45 |
| Header muted `#B8BEC8` on ink | 9.87 |
| Ink on white / platform grey | 18.45 / 16.28 |
| Muted `#5A6270` on white / platform grey | 6.15 / 5.42 |
| Success / warning / danger text on their fills | 5.64 / 6.09 / 5.56 |
| Warning, success, danger text on platform grey | 6.00 / 5.72 / 5.77 |
| Non-text: input border `#8A93A0` on white; purple line on white; white focus ring on header | 3.11; 7.91; 18.45 |

Don't: purple on the ink header (2.33); the header's current-nav marker and focus ring are white.

**Honest risk.** Familiar: the "progress as a route with stops" is how most steppers already look, and this is where
many runs in this category land. Purple is close to some agencies' own colours. The vertical line costs 48 px of
checklist width.

## 5. Direction C: Specimen (challenger, Crouwel grid specimen fused)

**World.** Wim Crouwel's gridded specimens: the grid is the armature and stays visible as cell borders; numbers are
monumental and built to the grid; one stark colour plane is earned by the headline. Fused with Postman: the grid is
the checklist and the counts, and the plane is earned only by the number the officer must confirm.

| | |
|---|---|
| Type | **Lexend Variable** (OFL, Fontsource; weights 100-900). Geometric, constructed shapes suit the specimen; designed for reading fluency, with wide spacing that keeps 14 px meta readable. Monumental numerals 96/96 600, −0.02em, tabular; cell numbers 48/52 600; H1 32/40 600; H2 20/28 600; body 16/24 400; small 14/20 400. |
| Colour (Committed, one plane) | Plane teal `#00606B`: the headline plane in the dialog and status page, the primary action, links, focus; hover `#004750`. Ground white `#FFFFFF`; cells white with 1 px `#D5D9DE` grid borders; page ground band behind the grid `#F2F5F6`. Ink `#0F1115`; muted `#50565E`; plane caption `#CFE6E8`. Status as A. Input border `#868C94`. |
| Density | Dense and exact: 40 px controls, 48 px Send, 16 px cell padding, 14 px meta. |
| Radius, depth | Square: cells, cards and dialog 0 px; buttons 2 px; badges 2 px. No shadows except the dialog's (`0 24px 48px rgb(15 17 21 / 0.24)`). |
| Motion | Numbers update with a 150 ms cross-fade, nothing moves. Reduced motion: instant. |

**Signature move: the specimen grid.** The screen is a visible grid of cells, and the figure that matters is set
monumental inside its cell: the will-receive count, the dialog's recipient count on the teal plane, and one cell per
delivery outcome on the status page.

### (a) Campaign page (state 3b)

- **App bar** 56 px white, 1 px `#D5D9DE` bottom: stamp mark + "Postman" (Lexend 600); "Campaigns" ink 600 with a 3 px
  teal underline; right `officer@example.gov.sg` (muted), "Sign out".
- **Header** on white: "Back to campaigns" (teal, underlined); H1 "Flu jab reminder, Oct 2026"; "Draft" badge (2 px
  radius, ink outline); "Rename" (ghost); "Saved at 10:42 am SGT". Right: **Send**, teal fill, white, 48 px, "Send to
  4,812 recipients", "You'll see a summary before anything is sent." under it. No Schedule.
- **Grid** on the `#F2F5F6` band: left 8 columns as a 2×2 block of cells (reading order To, From, Message, Test), each
  cell: section name + status word top-left, the key fact large, detail, action button bottom-left.
  - To · Done: "4,812" at 48 px with "will receive · flu-oct.csv"; "390 left out: 312 invalid, 48 repeated, 27
    unsubscribed, 3 bounced or reported as spam."; "Edit".
  - From · Done: "Ministry of Health via Postman" 20 px; "replies to flu-team@example.gov.sg"; "Edit".
  - Message · Done: subject 20 px with `{{name}}` chip; "uses 3 fields: name, clinic, date"; "Edit message".
  - Test · Recommended (teal info icon): "No test sent yet" 20 px; "Send a test".
  Right 4 columns: one tall cell "Preview" with the pager "Previous · Row 2 · tan.ah.kow@example.com · Next" and the
  citizen email.
- Loading: cells render with their borders and labels, figures as skeleton bars; Send's box is a skeleton. Not ready:
  To-do cells show a dashed inner border; Fix this cells a 2 px danger border with icon and word.

### (b) Send dialog (8j, box ticked)

- Scrim ink at 55%. Dialog 640 px, square, white.
- **Teal plane** cell across the top: "Send this campaign now?" white 20/28 600; "4,812" white 96 px 600 tabular;
  "recipients from flu-oct.csv" in `#CFE6E8` 18 px.
- Summary as a grid of bordered cells, label (small 600 muted) over value (body ink): Campaign | From; Subject (full
  width, chip); Replies go to | Last test "None"; Starts "Now". `dl` semantics.
- D-106 note cell (full width, `#E6F1F2` fill, teal 1 px border): info icon "No test sent yet."; ticked "Send without a
  test".
- Footer row of two cells: left (7 of 12) **"Once sending starts, you can't stop it or take emails back."** ink 16/24
  600 with a stop-hand icon; right (5 of 12) "Go back" (outline, initial focus) and "Send to 4,812 recipients" (teal).
- Other states as A; errors take a full-width cell under the plane.

### (c) Status page (9e, "Sent with problems")

- App bar and header as (a); badge **"Sent with problems"** (warning, triangle icon).
- **Headline cell** full width: for a problem outcome, `#FFF1D6` fill with a 2 px `#B26A00` border (the teal plane is
  for clean or in-progress runs): H2 "Sent to 4,795 of 4,812"; the sentence "12 bounced, 1 was reported as spam, 3
  failed and 2 are unconfirmed. What each means is below."; the finished/results sentence; "Updated 11:20:12 am SGT";
  "Tell us how this went".
- **Outcome cells**, a row of six equal cells then Total: Delivered 4,770; Waiting for a result 24; Bounced 12;
  Reported as spam 1; Failed 3; Unconfirmed 2; Total 4,812. Each: status word (600) with icon, the number at 48 px, the
  meaning in 14 px muted. Non-zero problem cells take a 2 px `#B26A00` border and a triangle. Built as a list of cells
  (`ul`, each an `h3` and text), Total last; at 320 px they stack one per row.
- Sending (9b): headline cell is the teal plane, "Sending: 1,250 of 4,812 done", a white-on-teal progress bar; a
  "Not sent yet 3,562" cell. Sent clean (9d): headline cell white with success badge.

### Known issues: C's specifics

Shared fixes apply. P1: the plane makes the count unmissable; the irreversibility line has its own cell beside the
buttons. P2: the headline cell turns warning-toned and problem cells are outlined; the teal plane is withheld.

### Contrast (C)

| Pair | Ratio |
|---|---|
| White on plane teal `#00606B` | 7.28 |
| Teal on white / `#F2F5F6` | 7.28 / 6.64 |
| Plane caption `#CFE6E8` on teal | 5.59 |
| Ink `#0F1115` on white / `#F2F5F6` | 18.90 / 17.25 |
| Muted `#50565E` on white / `#F2F5F6` | 7.41 / 6.76 |
| Status text on fills | 5.64 / 6.09 / 5.56 |
| Non-text: input border `#868C94` on white; warning border `#B26A00`; teal focus ring on white | 3.39; 4.24; 7.28 |

Decorative: grid borders `#D5D9DE` (1.42) are not controls. Cells that are controls don't exist; every action is a
button.

**Honest risk.** Least Singapore-specific; Crouwel means nothing to the audience. Square cells read as severe and use
more space; the status counts as cells instead of a table is a semantic change SA-39 must accept (or C keeps a table
styled as cells).

## 6. Known issues, all directions

Every row is fixed the same way in all three directions unless §3-5 says otherwise. "Ruled out" per D-110 (3d).

| # | Issue (critique 2026-10-30) | Fix |
|---|---|---|
| H1 | Send flashes unavailable before the count loads | Send's slot is a skeleton of the same size until the campaign loads; it renders once, ready or not ready |
| H2 | "Row 2 · 1 of 3" mixes numbering | Pager reads "Row 2 · tan.ah.kow@example.com" |
| H3 | No stop; dead Schedule; stale test has no "send a test now" path | Schedule hidden (D-110 (3b)); the Test section's own button is the path; Stop ruled out (S-055, D-110 (3d)) |
| H4 | Two "Send a test"; pencils; nav underline lost; same green Sent | One "Send a test"; no pencil on Draft; current-nav marker on `/campaigns/:id`; "Sent with problems" in warning tone |
| H5 | Error prevention (strongest) | Kept: every gate and state unchanged |
| H6 | Preview row and test row independent | Test dialog opens on the previewed row (D-110 (3c)) |
| H7 | Test addresses reset; no duplicate; no outcome column | Addresses remembered per browser, cleared on sign-out (D-110 (3c)); list's status badge shows "Sent with problems"; duplicate ruled out |
| H8 | Dead Schedule; "Type: Email" column | Schedule hidden; Type column dropped (FE-63) |
| H9 | "What each means is below" leads nowhere | Meanings stay in the table rows; a fuller bounce guide is ruled out |
| H10 | No help link | Ruled out (S-103) |
| P1 | Send summary in hint colour; no reply-to or test; weightless irreversibility line | Body-colour `dl`; the dialog's `aria-describedby` names the headline count element and the `dl`, so the size is heard (D-009); count is the loudest element; "Replies go to" and "Last test" rows; the line at 16 px 600-700 beside the buttons |
| P2 | Green "Sent" for problem runs | D-110 (3a) "Sent with problems" on page and list; complaints in the sentence |
| P3 | Protected email selectable | Hidden in the create dialog (D-110 (3b)) |
| P4 | Duplicate and dead header controls | As H3/H4; Send stays primary (D-108) |
| P5 | Preview and test don't share a recipient; Send test stays primary after success | Shared row; "Done" primary after success |
| Minor | SGT labels; raw `{{clinic}}`; dangling middot; feedback link weight; side stripe; cream ground | SGT on every time; field chips; middot kept with its following word (non-breaking); link set apart on its own line; stripe replaced per direction; no cream ground anywhere |

## 7. Image prompts (for PM-1)

Shared rules for every prompt: 1280×720 desktop web app UI screenshot, flat and crisp, straight-on, no device frame,
no browser chrome, no people, no photography, no lorem ipsum, all text legible and spelled exactly as given, English
only. Product name "Postman". No gov.sg masthead bar. Fictional data only.

### A1. Lightbox · campaign page

> 1280×720 desktop web app UI screenshot of "Postman", a government email tool, campaign page. Flat, crisp, light
> theme. Font: Archivo (a bold grotesk; wide for the campaign name). Top app bar 56 px, white #FFFFFF, thin bottom
> border #DCDED8: at left a small red postage-stamp logo and the word "Postman" in bold ink #16181A; a nav link
> "Campaigns" in bold with a 3 px blue #1438B8 underline; at right "officer@example.gov.sg" in grey #565B60 and
> "Sign out". Below it a full-width flat blue band #1438B8, 152 px tall: small white underlined link "← Back to
> campaigns"; large white wide bold heading "Flu jab reminder, Oct 2026"; next to it a small rectangular badge with
> white outline reading "Draft"; under the heading, pale blue #C9D3F5 text with a check icon "Saved at 10:42 am SGT"
> and a white text button "Rename". At the band's right a large white button with blue #1438B8 bold text and a
> paper-plane icon "Send to 4,812 recipients", and under it pale blue small text "You'll see a summary before anything
> is sent." Page ground below is cool off-white #F3F4F0. Left 60%: a white card with 10 px radius holding four rows
> separated by thin lines. Row 1: green check icon, "To" bold and green word "Done"; text "flu-oct.csv" followed by a
> small dark #16181A rectangular panel with white bold numerals "4,812" and white small text "will receive"; grey
> line "390 left out: 312 invalid, 48 repeated, 27 unsubscribed, 3 bounced or reported as spam."; outline button
> "Edit" at right. Row 2: green check, "From Done", "Ministry of Health via Postman · replies to
> flu-team@example.gov.sg", button "Edit". Row 3: green check, "Message Done", bold "Your free flu jab is ready,
> {{name}}" with {{name}} as a small pale-blue chip, grey line "Dear {{name}}, Your free flu jab is ready… · uses 3
> fields: name, clinic, date", button "Edit message". Row 4: blue circled "i" icon, "Test" and blue word
> "Recommended", text "No test sent yet", outline button "Send a test". Right 40%: heading "Preview"; a row of small
> outline buttons "Previous", text "Row 2 · tan.ah.kow@example.com", "Next"; below, a white email card with thin grey
> border: grey top strip "Singapore Government emails are sent from .gov.sg addresses", small line "Ministry of
> Health via Postman · Your free flu jab is ready, Tan Ah Kow", then "Dear Tan Ah Kow," and "Your free flu jab is
> ready. Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am." No other buttons, no Schedule
> button, no gradients, no drop shadows.

### A2. Lightbox · send dialog

> 1280×720 desktop web app UI screenshot of "Postman", a confirmation dialog over a dimmed campaign page, darkened
> by a 60% near-black overlay. Behind the dialog is exactly the Lightbox campaign page: a white top bar with a small
> red stamp logo, "Postman", one nav link "Campaigns" and at right "officer@example.gov.sg" and "Sign out"; a
> full-width blue #1438B8 band with the white heading "Flu jab reminder, Oct 2026", a "Draft" badge and a white
> "Send to 4,812 recipients" button; a #F3F4F0 ground with a white checklist card (To, From, Message, Test) and a
> preview at right. The background contains only what that campaign page shows: no sidebar, no Templates, Contacts, Reports or Settings links, no avatar or gear icon, no Edit campaign, Send test or Send now buttons, no Ready to send badge. Font:
> Archivo. Centred white dialog 640 px wide, 10 px radius, soft shadow. Title in bold ink #16181A, 28 px: "Send this
> campaign now?". Under it a full-width dark #16181A rectangular panel 120 px tall with 4 px corners: huge white bold
> numerals "4,812" (72 px, the largest thing on screen) and beside them two white lines "recipients" / "from
> flu-oct.csv". Below, a two-column list in dark ink 16 px, labels bold in the left column: "Campaign" — "Flu jab
> reminder, Oct 2026"; "From" — "Ministry of Health via Postman"; "Subject" — "Your free flu jab is ready, {{name}}"
> with {{name}} as a small pale-blue chip; "Replies go to" — "flu-team@example.gov.sg"; "Last test" — "None"; "Starts"
> — "Now". Then a pale blue #E8EDFB box with a thin blue #1438B8 border and 6 px radius: blue info icon and "No test
> sent yet."; inside the same box, below that line, a ticked checkbox with bold label "Send without a test". At the bottom a full-width light grey
> #F3F4F0 strip with a thin top line: on the left a dark ink outline hand icon (not red, not an octagon) and bold dark text "Once sending starts, you can't
> stop it or take emails back."; on the right an outline button "Go back" and a solid blue #1438B8 button with white
> bold text and a paper-plane icon "Send to 4,812 recipients". All summary text in dark ink, not grey.

### A3. Lightbox · status page

> 1280×720 desktop web app UI screenshot of "Postman", a campaign's sending results page. Font: Archivo. White top
> app bar with small red stamp logo, "Postman", nav "Campaigns" with a 3 px blue #1438B8 underline, right
> "officer@example.gov.sg" and "Sign out". Full-width flat blue #1438B8 band, 120 px: white underlined "← Back to
> campaigns", large white wide bold heading "Flu jab reminder, Oct 2026", and next to it a badge with pale amber
> #FFF1D6 fill, amber-brown #B26A00 border, brown #8A4B00 bold text and a warning-triangle icon: "Sent with problems".
> Ground below #F3F4F0. A white card with a 1 px amber #B26A00 border: at left a dark #16181A rectangular panel with
> huge white numerals "4,795" and white caption "of 4,812 sent"; at right a bold heading "Sent to 4,795 of 4,812", then
> "12 bounced, 1 was reported as spam, 3 failed and 2 are unconfirmed. What each means is below.", then "Finished at
> 11:04 am SGT. Results from email providers can keep arriving for a few hours, so these numbers may still change.",
> grey "Updated 11:20:12 am SGT", and a blue underlined link "Tell us how this went" with grey "(opens a form in a new
> tab)". Below, a white card titled "What happened to each email": a table with columns "Status", "What it means",
> "Emails" (numbers right-aligned): "Delivered — The recipient's email provider accepted it. — 4,770"; "Waiting for a
> result — Handed over for delivery. The recipient's email provider hasn't replied yet. — 24"; "Bounced" with a small
> amber triangle "— The address doesn't exist or the mailbox refused it. Postman won't email this address again. —
> 12"; "Reported as spam" with a small amber triangle "— Delivered, then the recipient marked it as spam. Postman won't
> email them again. — 1"; (rows below may be cut off by the bottom edge). No green anywhere.

### B1. Line · campaign page

> 1280×720 desktop web app UI screenshot of "Postman", a government email tool, campaign page. Light theme, flat,
> crisp. Font: Atkinson Hyperlegible (a clear humanist sans). Top bar 56 px, near-black #121417: at left a red
> postage-stamp logo on a small white rounded tile and "Postman" in white bold; nav "Campaigns" in white bold with a 3 px
> white underline; at right "officer@example.gov.sg" in light grey #B8BEC8 and white "Sign out". Page ground light
> grey #EEF1F4. Header: purple #7B2A9C underlined link "← Back to campaigns"; large bold ink heading "Flu jab reminder,
> Oct 2026", an outlined pill "Draft", a text button "Rename", grey "Saved at 10:42 am SGT" with a check icon. At right
> a solid purple #7B2A9C button 48 px tall, white bold text with paper-plane icon "Send to 4,812 recipients", and under
> it grey small text "You'll see a summary before anything is sent." Left 60%: a white card with 12 px radius and a
> thick 6 px purple #7B2A9C vertical line running down its left side like a metro strip map, with a station circle on
> the line for each row. Row 1 station: purple filled circle with white check; "To" bold and green word "Done";
> "flu-oct.csv · 4,812 will receive" with 4,812 bold; grey "390 left out: 312 invalid, 48 repeated, 27 unsubscribed, 3
> bounced or reported as spam."; outline button "Edit". Row 2: filled station; "From Done"; "Ministry of Health via
> Postman · replies to flu-team@example.gov.sg"; "Edit". Row 3: filled station; "Message Done"; bold "Your free flu jab
> is ready, {{name}}" with {{name}} as a pale purple chip; grey "Dear {{name}}, Your free flu jab is ready… · uses 3
> fields: name, clinic, date"; "Edit message". Row 4: white station with purple ring and "i"; "Test" and purple word
> "Recommended"; "No test sent yet"; outline button "Send a test". The line ends below Test in a terminus: a 20 px solid
> purple circle on the line with plain purple text "Ready to send" beside it, 16 px, no fill, no border, no button
> shape (it must not look clickable; the only Send is the header button). Right 40%: heading "Preview"; small outline buttons "Previous",
> text "Row 2 · tan.ah.kow@example.com", "Next"; a white email card: grey strip "Singapore Government emails are sent
> from .gov.sg addresses", "Ministry of Health via Postman · Your free flu jab is ready, Tan Ah Kow", "Dear Tan Ah
> Kow,", "Your free flu jab is ready. Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am." No
> Schedule button.

### B2. Line · send dialog

> 1280×720 desktop web app UI screenshot of "Postman", a confirmation dialog over a dimmed campaign page, darkened
> by a 55% black overlay. Behind the dialog is exactly the Line campaign page: a near-black #121417 top bar with a red
> stamp logo on a white tile, "Postman", one nav link "Campaigns", "officer@example.gov.sg" and "Sign out"; a light
> grey #EEF1F4 ground with the heading "Flu jab reminder, Oct 2026", a "Draft" pill and a purple "Send to 4,812
> recipients" button; a white checklist card with a purple vertical line (To, From, Message, Test) and a preview at
> right. The background contains only what that campaign page shows: no sidebar, no Templates, Contacts, Reports or Settings links, no avatar or gear icon, no Edit campaign, Send test or Send now buttons, no Ready to send badge.
> Font: Atkinson Hyperlegible. Centred white dialog 640 px wide, 12 px radius. Across its top, a near-black #121417
> band: white bold title "Send this campaign now?", and under it huge white bold numerals "4,812" (64 px, the largest
> thing on screen) followed by light grey #B8BEC8 text "recipients from flu-oct.csv". Below the band, a list in dark
> ink with a thin 4 px purple #7B2A9C vertical line on its left and a small purple dot beside each row, labels bold:
> "Campaign  Flu jab reminder, Oct 2026"; "From  Ministry of Health via Postman"; "Subject  Your free flu jab is
> ready, {{name}}" ({{name}} as a pale purple chip); "Replies go to  flu-team@example.gov.sg"; "Last test  None"; and the
> last row, at the end of the line, has the bold label "Starts" and as its value a small solid purple pill with white
> text "Now" (the word "Starts" appears once only). Then a pale lilac #F3E9F8 box with thin purple border:
> purple info icon "No test sent yet." and a ticked checkbox with bold label "Send without a test". Footer with a thin
> top line: left, a dark ink outline hand icon (not red, not an octagon) and bold dark text "Once sending starts, you can't stop it or take emails back.";
> right, outline button "Go back" and solid purple #7B2A9C button with white bold text and paper-plane icon "Send to
> 4,812 recipients".

### B3. Line · status page

> 1280×720 desktop web app UI screenshot of "Postman", a campaign's sending results page. Font: Atkinson
> Hyperlegible. Near-black #121417 top bar with red stamp logo on a white tile, white "Postman", white "Campaigns"
> with a white underline, grey "officer@example.gov.sg", white "Sign out". Light grey #EEF1F4 ground. Header: purple
> underlined "← Back to campaigns"; large bold heading "Flu jab reminder, Oct 2026" and a pill badge with pale amber
> #FFF1D6 fill, amber #B26A00 border, brown #8A4B00 text and warning-triangle icon "Sent with problems". A white card:
> across its top a horizontal 6 px purple #7B2A9C line like a metro strip map with three stations: left "Started ·
> 10:56 am SGT" (filled purple), middle "Sending" (filled purple), right end a large amber #B26A00 ring with a
> warning triangle labelled "Sent with problems · 11:04 am SGT". Under the line: bold heading "Sent to 4,795 of 4,812";
> text "12 bounced, 1 was reported as spam, 3 failed and 2 are unconfirmed. What each means is below."; "Finished at
> 11:04 am SGT. Results from email providers can keep arriving for a few hours, so these numbers may still change.";
> grey "Updated 11:20:12 am SGT"; purple underlined link "Tell us how this went". Below, a white card "What happened to
> each email" with a table: columns "Status", "What it means", "Emails" (right-aligned): "Delivered — The recipient's
> email provider accepted it. — 4,770"; "Waiting for a result — Handed over for delivery. The recipient's email
> provider hasn't replied yet. — 24"; "Bounced" with amber triangle "— The address doesn't exist or the mailbox refused
> it. Postman won't email this address again. — 12"; "Reported as spam" with amber triangle "— Delivered, then the
> recipient marked it as spam. Postman won't email them again. — 1" (further rows cut off). No green anywhere.

### C1. Specimen · campaign page

> 1280×720 desktop web app UI screenshot of "Postman", a government email tool, campaign page. Light, flat, crisp,
> Swiss grid style with square corners. Font: Lexend (geometric sans). White top bar 56 px with thin #D5D9DE bottom
> line: red postage-stamp logo, "Postman" in ink #0F1115, nav "Campaigns" with a 3 px teal #00606B underline, right
> "officer@example.gov.sg" grey and "Sign out". Header on white: teal underlined "← Back to campaigns"; large heading
> "Flu jab reminder, Oct 2026"; a square-cornered outlined badge "Draft"; text button "Rename"; grey "Saved at 10:42 am
> SGT". Right: solid teal #00606B button with white text and paper-plane icon "Send to 4,812 recipients", grey small
> "You'll see a summary before anything is sent." Below, on a very light grey #F2F5F6 band, a strict grid of white
> square cells with 1 px #D5D9DE borders. Left two-thirds: a 2×2 block. Cell "To" with green check and "Done": huge
> numerals "4,812" (48 px) and "will receive · flu-oct.csv", grey "390 left out: 312 invalid, 48 repeated, 27
> unsubscribed, 3 bounced or reported as spam.", outline button "Edit". Cell "From Done": "Ministry of Health via
> Postman", grey "replies to flu-team@example.gov.sg", "Edit". Cell "Message Done": "Your free flu jab is ready,
> {{name}}" with {{name}} as a pale teal chip, grey "uses 3 fields: name, clinic, date", "Edit message". Cell "Test"
> with teal info icon and teal word "Recommended": "No test sent yet", outline button "Send a test". Right third: one
> tall cell "Preview" with small outline buttons "Previous", text "Row 2 · tan.ah.kow@example.com", "Next", and a
> white email card: grey strip "Singapore Government emails are sent from .gov.sg addresses", "Dear Tan Ah Kow,",
> "Your free flu jab is ready. Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am." No Schedule
> button. No rounded corners, no shadows.

### C2. Specimen · send dialog

> 1280×720 desktop web app UI screenshot of "Postman", a confirmation dialog over a dimmed campaign page (55% black
> overlay). Behind the dialog is exactly the Specimen campaign page: a white top bar with a red stamp logo (a postage
> stamp, not a paper plane), "Postman", one nav link "Campaigns", "officer@example.gov.sg" and "Sign out"; the heading
> "Flu jab reminder, Oct 2026" with a square "Draft" badge and a teal "Send to 4,812 recipients" button; a grid of four
> white cells (To, From, Message, Test) and a tall Preview cell at right. The background contains only what that campaign page shows: no sidebar, no Templates, Contacts, Reports or Settings links, no avatar or gear icon, no Edit campaign, Send test or Send now buttons, no Ready to send badge. Font: Lexend. Centred white dialog 640 px wide with square corners. Top: a full-width solid teal
> #00606B block: white title "Send this campaign now?" and enormous white numerals "4,812" (96 px, by far the largest
> thing on screen) and pale teal #CFE6E8 text "recipients from flu-oct.csv". Below, a grid of square white cells with
> 1 px #D5D9DE borders, each with a small bold grey label above dark ink value: "Campaign / Flu jab reminder, Oct 2026"
> next to "From / Ministry of Health via Postman"; full-width "Subject / Your free flu jab is ready, {{name}}"
> ({{name}} as a pale teal chip); "Replies go to / flu-team@example.gov.sg" next to "Last test / None"; "Starts / Now".
> Then a full-width cell with pale teal #E6F1F2 fill and a thin teal border: teal info icon "No test sent yet." and a
> ticked checkbox "Send without a test". Bottom row: left cell with a dark ink outline hand icon (not red, not an octagon) and bold dark text "Once sending
> starts, you can't stop it or take emails back."; right cell with outline button "Go back" and solid teal button with
> white text and paper-plane icon "Send to 4,812 recipients".

### C3. Specimen · status page

> 1280×720 desktop web app UI screenshot of "Postman", a campaign's sending results page, Swiss grid style, square
> corners. Font: Lexend. White top bar: red stamp logo, "Postman", "Campaigns" with 3 px teal #00606B underline,
> "officer@example.gov.sg", "Sign out". Header: teal underlined "← Back to campaigns", large heading "Flu jab reminder,
> Oct 2026", square badge with pale amber #FFF1D6 fill, amber #B26A00 border, brown #8A4B00 text and warning triangle
> "Sent with problems". A full-width cell with pale amber #FFF1D6 fill and 2 px amber #B26A00 border: heading "Sent to
> 4,795 of 4,812"; "12 bounced, 1 was reported as spam, 3 failed and 2 are unconfirmed. What each means is below.";
> "Finished at 11:04 am SGT. Results from email providers can keep arriving for a few hours, so these numbers may
> still change."; grey "Updated 11:20:12 am SGT"; teal underlined "Tell us how this went". Below, a row of seven equal
> square white cells with 1 px #D5D9DE borders, each with a bold status word, a large number (48 px) and a small grey
> meaning: "Delivered 4,770 The recipient's email provider accepted it."; "Waiting for a result 24 Handed over for
> delivery."; "Bounced 12" (2 px amber border, triangle) "The address doesn't exist or the mailbox refused it.";
> "Reported as spam 1" (amber border, triangle) "Delivered, then marked as spam."; "Failed 3" (amber border, triangle)
> "Postman couldn't send it."; "Unconfirmed 2" (amber border, triangle) "No result came back."; "Total 4,812". No
> green anywhere.

Note for UX-41: C3's cell meanings are shortened to fit the image; the build keeps the full mockup meanings.

## 8. Open questions for the PM

**Ruled (PM, 2026-10-30):** (1) yes, "12 bounced, 1 was reported as spam, 3 failed and 2 are unconfirmed."; (2) yes,
"Updated … SGT", every time shown is labelled; (3) C's cells may replace the table in the image; if C is picked each
cell keeps label, number and meaning and the cells are a semantic list (SA-39 checks); (4) the stamp logo stays in
all three images, the human is asked separately; (5) the new strings are allowed in the images as proposals, final
copy is ruled at UX-43. Font check for D-111: each direction is one family, so at most two is met; the basic-Latin
file sizes in §2 are what `/login` and the campaign page with the send dialog open load, and each is under 150 kB.

1. **Complaint wording** (D-110 (3a) says the sentence names complaints, not how): proposed "12 bounced, 1 was reported
   as spam, 3 failed and 2 are unconfirmed." (order: bounced, spam, failed, unconfirmed; "were reported" for more than one).
2. **"Updated … SGT"**: the SGT label is added to the status page's Updated time too, for consistency with the other
   times; confirm.
3. **C's outcome cells** replace the counts table with a list of cells; needs SA-39's view before C could be chosen
   (or C keeps a table styled as cells).
4. **Logo**: the stamp mark is kept in all three; say if the human wants a new mark with the new world.
5. **New strings not in the mockups** (need a ruling before they ship; images may show them): A's board captions
   "will receive", "of 4,812 sent", "of 4,812 done", "getting ready"; B's terminus labels "Ready to send", "Not ready
   yet", "Starts · Now" and station labels "Started · 10:56 am SGT", "Sending", "Sent with problems · 11:04 am SGT".
   All three dialogs fold the mockup's "Recipients: 4,812 from flu-oct.csv" row into the headline count ("4,812
   recipients from flu-oct.csv"), so the count is the loudest thing; the row's facts are all kept.

## 9. UX-41 notes

Images: `directions/{A1-lightbox-campaign-page,A2-lightbox-send-dialog,A3-lightbox-status-page,B1-line-campaign-page,
B2-line-send-dialog,B3-line-status-page,C1-specimen-campaign-page,C2-specimen-send-dialog,C3-specimen-status-page}.png`,
1672×941 (the tool's nearest 16:9; read as 1280×720). Checked for: Send primary, copy and product truth, contrast,
buildability. Verdict: **pass** (keep), **pass with notes** (keep; notes go to UX-43, not the image), **regenerate**
(prompt changed in §7).

| Image | Verdict | Notes |
|---|---|---|
| A1 | Pass | Brief met: band, inverted Send primary, mini board in To, one "Send a test", pager names the row, no Schedule, SGT. The logo is a generic red mark rather than the stamp (all images; the human is asked separately about the logo). |
| A2 | **Regenerate** | Dialog itself is right (board is the loudest thing, body-colour summary, footer strip with the line beside the buttons). The dimmed background invents a product that doesn't exist: sidebar with Drafts/Scheduled/Sent/Archived, nav Templates/Contacts/Reports, gear and avatar, "Edit campaign". Also the checkbox sits outside the note box. Prompt now describes the background exactly and puts the checkbox in the box. |
| A3 | Pass | Badge, amber-bordered outcome panel, board, complaint sentence as ruled, table with triangles, "Updated … SGT". No green. |
| B1 | **Regenerate** | Everything else matches, but the "Ready to send" terminus is a big filled purple pill that reads as a second Send button (the image worker saw it too). Prompt now makes it a station dot with plain text, no button shape. |
| B2 | **Regenerate** | Invented background (sidebar, Templates/Contacts/Reports/Settings, "Edit campaign", a second summary list). "Starts" appears twice (label and pill). The stop icon is a red octagon: red is reserved for errors and reads as alarm (principle 5). Prompt fixes all three. |
| B3 | Pass with notes | Run line, amber terminus, ruled sentence, table correct. Notes: a stray underline under "3" in the sentence (an image artefact, not a link); "(opens a form in a new tab)" missing after the feedback link; the build keeps it. |
| C1 | Pass with notes | Grid, 48 px count, teal Send primary, one "Send a test". Notes: "No test sent yet." has a full stop the copy doesn't; preview cell slightly wider than a third. Neither matters for the choice. |
| C2 | **Regenerate** | Dialog is right, but the background invents a different product: sidebar with Templates/Contacts/Settings, "Campaign details", a "Ready to send" badge, and "Send test" and "Send now" header buttons, which contradicts one Send and one "Send a test"; logo is a paper plane. Red octagon stop icon as B2. Prompt fixes both. |
| C3 | Pass | Warning headline cell, outcome cells with label, number and meaning, problem cells outlined, Total last, no green. Meanings shortened as the prompt said; the build keeps the full meanings (PM ruling 3). |

Nothing shown is unbuildable: every element maps to standard controls (buttons, checkbox, `dl`, table or list,
native `progress`) and CSS. Contrast looks plausible in all nine, consistent with the computed pairs in §3-5.


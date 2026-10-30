# Redesign directions, round 2 (UX-40b)

Owner: ux-designer. Status: **for the human's pick** (PM-2). Brief: D-112. The human rejected round 1
(`directions.md`, A Lightbox, B Line, C Specimen) as "too corporate and boring" and asked for "something like from a
modern startup, something slicker and bolder". `directions.md` stays as the record of round 1.

Three new directions on the same three screens, with the same fictional content and states as round 1, so the only
thing that changes is the look. Images: `docs/rewrite/ux/redesign/directions-2/<id>-{campaign-page,send-dialog,status-page}.png`
from the prompts in §5, checked in UX-41 as before.

## 0. Method and what stays

**Impeccable.** The human named the products to sit beside (Linear, Resend, Vercel, Raycast, Loops, Stripe
Dashboard), which is the "safer" re-roll register: convention becomes the commitment, executed at those products'
craft level, without irony. `concept-seed --from seed:491624fbda2f878f --reroll 1 --register safer` ran from `apps/web`;
round 1's cards are all eliminated, the assigned index is suspended, and the human picks. Telemetry for round 1
("re-roll") is sent. The `bolder` playbook was read; its sense here is the brief's: real contrast in scale and colour,
one decisive move per screen, everything around it quieter, no ornament. Civic metaphors are dropped.
Suggested for the PM: record in `PRODUCT.md` Brand Commitments that Postmark is superseded and the bar is current
startup product software (Linear, Resend, Vercel, Raycast, Loops, Stripe Dashboard), per D-112.

**Refused (the generic AI look):** purple-to-blue gradients, glassmorphism and backdrop blur, glow, emoji, centred
everything, one large radius on everything, decorative illustrations. Depth is 1 px borders and at most one shadow.

**Unchanged from round 1** (`directions.md` §2 and §6, still binding): every state and copy line from
`ux/mockups/campaign-page.html` and FE-66 except where D-110 to D-112 change it; Send is the primary button (D-108);
the count is the loudest thing in the send dialog; "Sent with problems" in a warning tone at or above the D-110 (3a)
threshold, "Sent" below it with the sentence naming the problems; every time labelled SGT; one "Send a test"; no
Schedule; preview pager "Row 2 · tan.ah.kow@example.com"; no "Email" line in the dialog (D-111); the Known-issues
fixes in `directions.md` §6. Fictional data only: `officer@example.gov.sg`, `flu-team@example.gov.sg`, the flu
campaign. Masthead: none on these signed-in screens; signed-out and citizen pages keep the one.gov.sg masthead above
the direction's world (V-6, D-077). Logo: the existing stamp mark, always on white (a 20-24 px white tile on dark).

**Keyboard hints, honestly.** The startup products show keycaps. Postman shows one only where the key works today:
"Esc" beside "Go back" in the send dialog (Escape closes it, except while Starting…). No ⌘K, no invented shortcuts:
a command menu would be new behaviour and new JS (about 5 kB headroom), so it is out unless the PM scopes it.

**Delivery (D-111, IE-31).** At most two self-hosted variable families, basic-Latin file measured (Fontsource 5.3.x)
against the 150 kB budget; numbers use the family's tabular figures; keycaps use the system mono stack (no third
family). CSS-only motion on transform and opacity, under `prefers-reduced-motion: no-preference`; no blur. Counts
never animate in a way that delays them.

**WCAG 2.2 AA in every theme.** Ratios below are computed (WCAG 2.x). Each direction lists its pairs; greys near 3:1
are input borders only, never text. Focus: 2 px solid ring, 2 px offset, ≥3:1 on whatever it sits on, shown on
`:focus` for an `aria-disabled` Send. Status is icon + word. Targets ≥24 px. Reflow at 320 px. Forced colours keep
borders on chips and bars. The dark theme in D is the only theme for D (not a toggle), so it is checked as shipped.

## 1. Direction D: Ink (dark-first)

**Borrows from.** Linear: the left sidebar shell, compact 14 px UI scale, hairline borders on near-black panels,
small precise status chips (dot + word). Raycast: white primary button on dark, keycaps, crisp 8-10 px radii.
Resend (dark): monochrome restraint, so the one bright thing on screen is the action or the number.

| | |
|---|---|
| Type | **Mona Sans Variable** (OFL, GitHub; `@fontsource-variable/mona-sans`, latin wght 39.8 kB). A grotesk with real weight range for tight, confident headings; tabular figures. Name 28/34 600 −0.02em; dialog count 88/88 600 −0.03em; status headline 40/44 600; UI 14/20 400-500; meta 13/18; chips 12/16 500. |
| Colour (dark-first) | Ground `#0E0F11`; panels `#16181C`; raised `#1D2025`; hairline `#2A2E35` (decorative); input border `#6E7580`. Text `#EDEEF0`; muted `#9BA1AB`. Primary: white `#FFFFFF` with `#0E0F11` text. Links and focus `#8AB4FF`. Chips: success `#4ADE80` on `#0F2A1A`; warning `#F5B83D` on `#2E2210`; danger `#FF7A6B` on `#2E1412`; info `#8AB4FF` on `#1A2333`. |
| Density | Compact: 36 px rows in the sidebar, 32 px secondary buttons, 40 px Send, 16 px panel padding. |
| Radius, depth | 6 px controls, 10 px panels, 12 px dialog; chips 6 px. Depth from tone steps (ground → panel → raised) and hairlines; one shadow on the dialog. |
| Motion | Bar segments grow from 0 on first paint (200 ms, transform) and resize in place on poll; chips cross-fade 120 ms. Reduced motion: none. |

**Signature move: the outcome bar.** One thin segmented bar that shows where every email goes, with its legend in
words and numbers (the legend carries the meaning; the bar is decoration). On the campaign page it splits the file:
4,812 will receive, 390 left out. In the dialog it sits under the count. On the status page it splits the run:
Delivered, Waiting for a result, Bounced, Reported as spam, Failed, Unconfirmed; any non-zero segment is at least 4 px
so a 1 still shows.

### Screens

- **Campaign page (3b).** Sidebar 224 px on the ground: stamp on a white tile + "Postman"; "Campaigns" current (raised
  fill, white 500; `aria-current`); at the bottom `officer@example.gov.sg` and "Sign out". Main area: "← Back to
  campaigns" (muted 13); name; "Draft" chip (neutral: raised fill, muted text, hollow-circle icon); "Rename" ghost;
  "Saved at 10:42 am SGT" (muted 13). Right: **Send**, white, 40 px, "Send to 4,812 recipients", caption "You'll see a
  summary before anything is sent." Below, two panels: checklist (7 of 12 columns) and Preview (5). Checklist rows:
  icon, name 14 600, chip, summary 14, detail 13 muted, action 32 px outline. To carries the outcome bar (white
  segment 4,812, grey segment 390) with legend "4,812 will receive · 390 left out" and the full breakdown line.
- **Send dialog (8j ticked).** Scrim `#000` at 60%, no blur. Panel `#16181C`, 1 px `#2A2E35`, 12 px radius, 600 px.
  Title "Send this campaign now?" 16 600 muted-white; **"4,812" at 88 px white**, then "recipients from flu-oct.csv"
  15 muted; the outcome bar with "390 left out" in the legend. `dl` rows (label 13 muted, value 14 `#EDEEF0`):
  Campaign, From, Subject (field chip), Replies go to, Last test "None", Starts "Now". Info row on `#1A2333`: "No test
  sent yet." and the ticked checkbox "Send without a test". Footer: hand icon + **"Once sending starts, you can't stop
  it or take emails back."** 14 600 `#EDEEF0`; "Go back" (outline) with an "Esc" keycap; **Send** white, 40 px.
- **Status page (9e).** Same shell. Header: name + chip **"Sent with problems"** (warning, triangle). Headline
  "Sent to 4,795 of 4,812" 40 px; the ruled sentence "12 bounced, 1 was reported as spam, 3 failed and 2 are
  unconfirmed. What each means is below."; finished line; "Updated 11:20:12 am SGT"; "Tell us how this went". Full-width
  outcome bar (10 px) with a six-item legend; then the compact table (40 px rows, tabular numbers, triangle on
  non-zero problem rows). Sending: headline "Sending: 1,250 of 4,812 done", the bar is the native `progress` (white
  fill) plus "Not sent yet 3,562". Sent below the threshold: success chip "Sent", same bar.

### Contrast (D)

| Pair | Ratio |
|---|---|
| Text `#EDEEF0` on ground / panel / raised | 16.52 / 15.31 / 14.07 |
| Muted `#9BA1AB` on ground / panel / raised | 7.38 / 6.84 / 6.28 |
| `#0E0F11` on white (Send) | 19.18 |
| Link/focus `#8AB4FF` on ground / panel | 9.18 / 8.51 |
| Chips: success / warning / danger text on their fills | 8.82 / 8.73 / 6.73 |
| Non-text: input border `#6E7580` on panel / ground | 3.82 / 4.13 |

Hairline `#2A2E35` (1.30) is decorative only; panels aren't controls.

**Honest risk for a government tool.** Dark-first is the least expected look for officers on bright office screens;
some will read it as a developer tool. Long reading (the review tables, the editor) is harder on dark for some
people, and the citizen email preview is a bright white block on a dark page. A light theme would be a second
system to keep in step.

## 2. Direction E: Headline (light, type-led)

**Borrows from.** Stripe Dashboard: crisp white surfaces, one saturated accent, exact tables and definition lists,
small chips. Loops: big confident type that says what's happening in a sentence. Resend (light): black-on-white
discipline, nothing grey that should be black.

| | |
|---|---|
| Type | Two families: **Bricolage Grotesque Variable** for display (OFL; latin wght 41.3 kB; basic Latin only per D-111; extended-Latin characters in a campaign name fall back to the body face, accepted by the PM) and **Onest Variable** for UI (OFL; latin wght 33.8 kB). Total 75.1 kB. Name 40/44 700 −0.025em; plan sentence 26/34 500 with facts at 700; dialog count 96/96 700 −0.04em; status headline 44/48 700; UI 15/22; meta 13/18; chips 12/16 600. |
| Colour (light, one accent) | White `#FFFFFF`; subtle `#F7F7F8`; hairline `#E6E6EA`; input border `#8A8A93`. Ink `#0B0B0F`; muted `#5D5D66`. Accent electric blue `#0A5CFF` (Send, links, focus, current nav); tint `#EAF0FF`. Chips: success `#085C2F` on `#E7F6EC`; warning `#8A4B00` on `#FFF3D6`, border `#C77700`; danger `#C4231A` on `#FDECEA`. |
| Density | Airy headings, tight UI: 36 px secondary buttons, 44 px Send, 48 px table rows. |
| Radius, depth | 8 px controls, 12 px cards and dialog, 6 px chips. White cards on white with hairlines; one soft shadow on the dialog (`0 24px 64px rgb(11 11 15 / 0.18)`). |
| Motion | None beyond 120 ms colour and opacity; the plan sentence's numbers swap in place. |

**Signature move: the plan sentence.** The page states the send in one large sentence before any detail, in display
type, with the facts heavier than the words between them: "Ministry of Health via Postman will email **4,812 people**
from **flu-oct.csv**: **Your free flu jab is ready, {{name}}**." It is a read-only summary (not links, so each fact
keeps one edit path, in its section). The dialog repeats it in short form under the count; the status page states the
outcome the same way. This is principle 1 ("say exactly what will happen") as the layout. The sentence is new copy;
final wording is ruled at UX-43.

### Screens

- **Campaign page (3b).** Top bar 56 px white, hairline: stamp + "Postman" (Bricolage 700); "Campaigns" current (ink
  600, 2 px blue underline); right email, "Sign out". "← Back to campaigns" (blue). Title row: name 40 px; "Draft" chip
  (neutral, `#F7F7F8`, hairline, hollow-circle icon); "Rename"; "Saved at 10:42 am SGT". Right: **Send**, blue, 44 px,
  "Send to 4,812 recipients" + caption. Then the plan sentence at 26 px across 8 columns. Then the checklist (7
  columns) as a Stripe-style list: hairline rows, name 15 600 + chip, summary, detail muted, action button; Preview
  (5 columns) with the pager.
- **Send dialog (8j ticked).** Scrim ink at 45%, no blur. White, 12 px, 600 px. "Send this campaign now?" 20 600;
  **"4,812" at 96 px**, "recipients from flu-oct.csv" 17 muted. `dl` with hairline rows: Campaign, From, Subject (chip),
  Replies go to, Last test "None", Starts "Now". Note on `#EAF0FF` with blue border: "No test sent yet." and the ticked
  checkbox. Footer on `#F7F7F8`: hand icon + **the irreversibility line** 15 600 ink; "Go back" with "Esc" keycap;
  **Send** blue 44 px.
- **Status page (9e).** Header: name + chip **"Sent with problems"** (warning fill, border, triangle). Headline
  "Sent to 4,795 of 4,812" at 44 px display; the ruled sentence at 18 px; finished line; "Updated 11:20:12 am SGT";
  "Tell us how this went". Then "What happened to each email" as a Stripe table (48 px rows, right-aligned tabular
  numbers, triangle on non-zero problem rows). Sending: headline "Sending: 1,250 of 4,812 done" with a 6 px blue
  `progress`. Below threshold: success chip "Sent".

### Contrast (E)

| Pair | Ratio |
|---|---|
| Ink on white / subtle | 19.64 / 18.35 |
| Muted `#5D5D66` on white / subtle | 6.52 / 6.09 |
| White on blue `#0A5CFF` (Send); blue on white (links) | 5.27 / 5.27 |
| Blue on tint `#EAF0FF` / subtle | 4.62 / 4.92 |
| Chips: success / warning / danger | 7.28 / 6.17 / 5.10 |
| Non-text: input border `#8A8A93`; warning border `#C77700` | 3.42; 3.46 |

**Honest risk.** Closest to what every SaaS dashboard looks like; its distinction rests on the type scale and the
sentence, and if the build softens either it becomes generic. Two families spend half the font budget. The plan
sentence repeats the checklist's facts; officers may read it as one more thing to check.

## 3. Direction F: Blackout (dark chrome, light canvas)

**Borrows from.** Vercel: black chrome over a light working canvas, Geist, the deployment page's stage-by-stage
status. Raycast: one hot accent and keycaps. Linear: chip precision. The accent is our own: signal yellow, used only
on black.

| | |
|---|---|
| Type | **Geist Variable** (OFL, Vercel; latin wght 29.4 kB). Precise, slightly technical sans; tabular figures. Name 32/36 600 −0.02em; dialog count 96/96 600 −0.04em; status headline 40/44 600; UI 14/20; meta 13/18; chips 12/16 500. |
| Colour (dark chrome) | Chrome `#0A0A0A`; chrome raised `#18181B`; chrome border `#3F3F46`; chrome text `#FFFFFF`, muted `#A1A1AA`. Canvas `#FAFAFA`; cards white; hairline `#E4E4E7`; input border `#8E8E96`. Ink `#09090B`; muted `#52525B`. Accent signal yellow `#FFD60A` with `#0A0A0A` text, **only on black** (it fails on light, 1.35). Light-side links and focus in ink `#09090B` with underline. Chips on light as E; on black: warning `#F5B83D` on `#2E2210`, success `#4ADE80` on `#0F2A1A`. |
| Density | Medium: 36 px controls, 40 px Send, 20 px card padding. |
| Radius, depth | 6 px controls, 8 px cards, 12 px dialog; flat cards with hairlines; the dark sheet is the depth. |
| Motion | The dialog's dark sheet rises 8 px and fades in 160 ms; nothing else moves. Reduced motion: appears. |

**Signature move: the consequence goes dark.** Everything that commits or reports the send lives on black, and only
there does yellow appear: the page header holding Send, the send dialog as a full black sheet over the light app,
and the status page's header band with the outcome. Editing and reading stay on the light canvas. The shift in
ground marks the one moment that can't be undone.

### Screens

- **Campaign page (3b).** Top bar 48 px black: stamp on a white tile, "Postman" white; "Campaigns" white 500 with a
  2 px white underline; right `officer@example.gov.sg` (muted), "Sign out". Header band, black, 128 px: "← Back to
  campaigns" (muted, underlined); name white 32 px; "Draft" chip (chrome raised, muted text, hollow circle); "Rename"
  (ghost, white); "Saved at 10:42 am SGT" (muted). Right: **Send**, yellow, black text, 40 px, "Send to 4,812
  recipients", caption muted. Canvas below: the four sections as **four cards in a row** (To, From, Message, Test),
  each with chip, key fact (To: "4,812 will receive" with "flu-oct.csv" and the 390 breakdown), action button. Under
  them, the Preview full width in a white frame with the pager on its top edge.
- **Send dialog (8j ticked).** Scrim `#000` at 50% over the light page. Black sheet `#0A0A0A`, 1 px `#3F3F46`, 12 px,
  600 px. "Send this campaign now?" 15 500 muted; **"4,812" 96 px white**; "recipients from flu-oct.csv" muted. `dl`
  (label muted, value white): Campaign, From, Subject (chip on `#18181B`), Replies go to, Last test "None", Starts
  "Now". Note on `#18181B` with a white info icon: "No test sent yet." and the ticked checkbox (yellow check box,
  black tick). Footer: hand icon + **the irreversibility line** white 14 600; "Go back" (outline `#3F3F46`, white)
  with "Esc" keycap; **Send** yellow 40 px.
- **Status page (9e).** Black header band: Back, name, chip **"Sent with problems"** (`#2E2210`, `#F5B83D`, triangle);
  "Sent to 4,795 of 4,812" 40 px white; the ruled sentence white 15; finished line, "Updated 11:20:12 am SGT" and
  "Tell us how this went" muted/white. Canvas: a stages card in Vercel's manner, three rows with icons: "Started ·
  10:56 am SGT", "Sending", "Finished · 11:04 am SGT" (the last with a warning triangle); then the table on white.
  Sending: band headline "Sending: 1,250 of 4,812 done" with a yellow-on-`#3F3F46` `progress`. Below threshold: the
  band chip is "Sent" (success on black).

### Contrast (F)

| Pair | Ratio |
|---|---|
| White on chrome `#0A0A0A` / raised `#18181B` | 19.80 / 17.72 |
| Chrome muted `#A1A1AA` on chrome | 7.72 |
| `#0A0A0A` on yellow (Send); yellow on chrome (focus ring, check box) | 14.02 / 14.02 |
| Ink on canvas / white | 19.06 / 19.90 |
| Muted `#52525B` on white / canvas | 7.73 / 7.41 |
| Warning chip on black `#F5B83D` on `#2E2210`; light chips as E | 8.73 |
| Non-text: input border `#8E8E96` on white; warning `#B26A00` on black | 3.25; 4.67 |

Don't: yellow on light (1.35), chrome border `#3F3F46` as a control boundary on black (1.90; the outline button's
white label identifies it).

**Honest risk.** Yellow on black reads as hazard tape to some people: right for the moment, but the header carries it
on every visit, so it must stay one button. The look is close to Vercel's and could feel borrowed. Four cards in a row
leave the preview mostly below the fold at 1280×720 (the D-095 rule is the header and checklist fitting, which they
do).

## 4. How they differ

| | D Ink | E Headline | F Blackout |
|---|---|---|---|
| Theme | Dark-first | Light | Dark chrome, light canvas |
| Shell | Left sidebar | Top bar | Black top bar + black header band |
| Leads with | The outcome bar | The plan sentence | The dark consequence band |
| Accent | White (primary), pale blue (links) | Electric blue | Signal yellow, black only |
| Fonts | Mona Sans 39.8 kB | Bricolage + Onest 75.1 kB | Geist 29.4 kB |

## 5. Image prompts (for PM-1)

Shared rules for every prompt: 1280×720 desktop web app UI screenshot in the style of current startup product
software (Linear, Vercel, Stripe level of polish), flat and crisp, straight-on, no device frame, no browser chrome, no
people, no photography, no gradients, no glow, no blur, no emoji, all text legible and spelled exactly as given,
English only. Product name "Postman". No government masthead bar. Every prompt ends with the no-invented-UI line.

**No-invented-UI line (in every prompt):** "Show only the elements listed. No other navigation items (no Templates,
Contacts, Reports, Settings, Drafts, Scheduled or Archived), no search bar, no command menu, no avatar or gear icon,
no Schedule, Edit campaign, Send test or Send now buttons, no extra badges, no illustrations or marketing artwork in
the email preview."

### D1. Ink · campaign page

> 1280×720 desktop web app UI screenshot of "Postman", dark theme, Linear-style polish. Font: Mona Sans, compact 14 px
> UI. Left sidebar 224 px, background #0E0F11: at top a small red postage-stamp logo on a white rounded tile and
> "Postman" in white; one nav item "Campaigns" highlighted with a #1D2025 fill and white text; at the bottom grey
> #9BA1AB "officer@example.gov.sg" and "Sign out". Main area background #0E0F11. Small grey "← Back to campaigns";
> heading "Flu jab reminder, Oct 2026" white 28 px semibold; a small chip "Draft" (dark grey fill #1D2025, grey text,
> hollow circle icon); a ghost button "Rename"; grey 13 px "Saved at 10:42 am SGT". At top right a solid white button
> with black text and paper-plane icon "Send to 4,812 recipients", and under it grey 13 px "You'll see a summary before
> anything is sent." Below, left 58%: a panel #16181C with 1 px #2A2E35 border and 10 px radius, four rows separated by
> hairlines. Row "To" with a green chip "Done" (green dot): "flu-oct.csv"; a thin 6 px horizontal bar, mostly white with
> a short grey end segment, and legend "4,812 will receive · 390 left out"; grey 13 px "312 invalid, 48 repeated, 27
> unsubscribed, 3 bounced or reported as spam"; small outline button "Edit". Row "From" chip "Done": "Ministry of Health
> via Postman · replies to flu-team@example.gov.sg", "Edit". Row "Message" chip "Done": "Your free flu jab is ready,
> {{name}}" ({{name}} as a small blue-grey chip), grey "uses 3 fields: name, clinic, date", "Edit message". Row "Test"
> with a pale blue chip "Recommended" (info icon): "No test sent yet", outline button "Send a test". Right 42%: a panel
> titled "Preview" with small buttons "Previous" and "Next" around "Row 2 · tan.ah.kow@example.com", and inside a white
> email card: grey strip "Singapore Government emails are sent from .gov.sg addresses", "Ministry of Health via Postman
> · Your free flu jab is ready, Tan Ah Kow", "Dear Tan Ah Kow,", "Your free flu jab is ready. Your appointment is at
> Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am." Show only the elements listed. No other navigation items (no
> Templates, Contacts, Reports, Settings, Drafts, Scheduled or Archived), no search bar, no command menu, no avatar or
> gear icon, no Schedule, Edit campaign, Send test or Send now buttons, no extra badges, no illustrations or marketing
> artwork in the email preview.

### D2. Ink · send dialog

> 1280×720 desktop web app UI screenshot of "Postman", dark theme, a confirmation dialog over the dimmed campaign page
> (60% black overlay, no blur). Behind it, dimmed: the dark sidebar with "Postman" and one item "Campaigns", the heading
> "Flu jab reminder, Oct 2026", a white "Send to 4,812 recipients" button, a checklist panel and a preview panel. Font:
> Mona Sans. Centred dialog 600 px, background #16181C, 1 px #2A2E35 border, 12 px radius. Small semibold text "Send
> this campaign now?" in light grey; then huge white numerals "4,812" (88 px, by far the largest thing on screen);
> beside or under them grey "recipients from flu-oct.csv"; a thin 6 px bar, mostly white with a short grey end, legend
> "4,812 will receive · 390 left out". A definition list with grey 13 px labels and light 14 px values: "Campaign — Flu
> jab reminder, Oct 2026"; "From — Ministry of Health via Postman"; "Subject — Your free flu jab is ready, {{name}}"
> ({{name}} as a small chip); "Replies go to — flu-team@example.gov.sg"; "Last test — None"; "Starts — Now". A row with
> a dark blue #1A2333 fill and pale blue info icon: "No test sent yet." and below it a ticked checkbox "Send without a
> test". Footer separated by a hairline: left, an outline hand icon and semibold light text "Once sending starts, you
> can't stop it or take emails back."; right, an outline button "Go back" with a small keycap "Esc", and a solid white
> button with black text and paper-plane icon "Send to 4,812 recipients". Show only the elements listed. No other
> navigation items (no Templates, Contacts, Reports, Settings, Drafts, Scheduled or Archived), no search bar, no command
> menu, no avatar or gear icon, no Schedule, Edit campaign, Send test or Send now buttons, no extra badges, no
> illustrations or marketing artwork in the email preview.

### D3. Ink · status page

> 1280×720 desktop web app UI screenshot of "Postman", dark theme, a campaign's sending results. Font: Mona Sans. Left
> sidebar #0E0F11 with red stamp logo on a white tile, "Postman", one highlighted item "Campaigns", and at the bottom
> "officer@example.gov.sg" and "Sign out". Main area #0E0F11: grey "← Back to campaigns"; heading "Flu jab reminder,
> Oct 2026" white and a chip with dark amber fill #2E2210, amber text #F5B83D and a warning triangle "Sent with
> problems". Large white headline 40 px "Sent to 4,795 of 4,812"; light text "12 bounced, 1 was reported as spam, 3
> failed and 2 are unconfirmed. What each means is below."; grey "Finished at 11:04 am SGT. Results from email
> providers can keep arriving for a few hours, so these numbers may still change."; grey "Updated 11:20:12 am SGT";
> pale blue underlined link "Tell us how this went". A full-width 10 px segmented bar: almost all green, then tiny
> slivers of blue, amber, orange, red and grey; under it a legend with coloured dots: "Delivered 4,770", "Waiting for a
> result 24", "Bounced 12", "Reported as spam 1", "Failed 3", "Unconfirmed 2". Below, a panel #16181C "What happened to
> each email" with a compact table, columns "Status", "What it means", "Emails" (right-aligned): "Delivered — The
> recipient's email provider accepted it. — 4,770"; "Waiting for a result — Handed over for delivery. The recipient's
> email provider hasn't replied yet. — 24"; "Bounced" with amber triangle "— The address doesn't exist or the mailbox
> refused it. Postman won't email this address again. — 12" (further rows cut off). Show only the elements listed. No
> other navigation items (no Templates, Contacts, Reports, Settings, Drafts, Scheduled or Archived), no search bar, no
> command menu, no avatar or gear icon, no Schedule, Edit campaign, Send test or Send now buttons, no extra badges, no
> illustrations or marketing artwork in the email preview.

### E1. Headline · campaign page

> 1280×720 desktop web app UI screenshot of "Postman", light theme, Stripe Dashboard polish with big confident type.
> Fonts: Bricolage Grotesque for headings and the large sentence, Onest for UI text. White top bar 56 px with hairline
> #E6E6EA: red postage-stamp logo, "Postman" bold; nav "Campaigns" in black semibold with a 2 px electric blue #0A5CFF
> underline; right "officer@example.gov.sg" grey and "Sign out". Blue link "← Back to campaigns". Heading "Flu jab
> reminder, Oct 2026" 40 px bold tight; chip "Draft" (light grey fill, hairline, hollow circle); text button "Rename";
> grey "Saved at 10:42 am SGT". Right: solid electric blue #0A5CFF button with white text and paper-plane icon "Send to
> 4,812 recipients", grey caption "You'll see a summary before anything is sent." Under the header, one large 26 px
> sentence across two-thirds of the width, regular weight with the facts in bold black: "Ministry of Health via Postman
> will email **4,812 people** from **flu-oct.csv**: **Your free flu jab is ready, {{name}}**." Below, left 58%: a white
> card with hairline rows. "To" with green chip "Done": "flu-oct.csv · 4,812 will receive", grey "390 left out: 312
> invalid, 48 repeated, 27 unsubscribed, 3 bounced or reported as spam.", button "Edit". "From" "Done": "Ministry of
> Health via Postman · replies to flu-team@example.gov.sg", "Edit". "Message" "Done": "Your free flu jab is ready,
> {{name}}" ({{name}} as a pale blue chip), grey "uses 3 fields: name, clinic, date", "Edit message". "Test" with blue
> chip "Recommended" (info icon): "No test sent yet", button "Send a test". Right 42%: "Preview", buttons "Previous" and
> "Next" around "Row 2 · tan.ah.kow@example.com", a white email card: grey strip "Singapore Government emails are sent
> from .gov.sg addresses", "Dear Tan Ah Kow,", "Your free flu jab is ready. Your appointment is at Bukit Batok
> Polyclinic on 24 Oct 2026, 10:00 am." Show only the elements listed. No other navigation items (no Templates,
> Contacts, Reports, Settings, Drafts, Scheduled or Archived), no search bar, no command menu, no avatar or gear icon,
> no Schedule, Edit campaign, Send test or Send now buttons, no extra badges, no illustrations or marketing artwork in
> the email preview.

### E2. Headline · send dialog

> 1280×720 desktop web app UI screenshot of "Postman", light theme, a confirmation dialog over the dimmed campaign page
> (45% dark overlay, no blur). Behind it, dimmed: white top bar with "Postman" and one nav item "Campaigns", the heading
> "Flu jab reminder, Oct 2026", a blue "Send to 4,812 recipients" button, a large sentence, a checklist card and a
> preview. Fonts: Bricolage Grotesque (title and number), Onest (text). Centred white dialog 600 px, 12 px radius, soft
> shadow, hairline border. Title "Send this campaign now?" 20 px semibold; huge black numerals "4,812" (96 px bold,
> tight, the largest thing on screen); grey 17 px "recipients from flu-oct.csv". A definition list with hairline rows,
> grey labels and black values: "Campaign — Flu jab reminder, Oct 2026"; "From — Ministry of Health via Postman";
> "Subject — Your free flu jab is ready, {{name}}" ({{name}} as pale blue chip); "Replies go to —
> flu-team@example.gov.sg"; "Last test — None"; "Starts — Now". A pale blue #EAF0FF box with a blue border: blue info
> icon "No test sent yet." and a ticked checkbox "Send without a test". Footer on very light grey #F7F7F8: left, an
> outline hand icon and semibold black "Once sending starts, you can't stop it or take emails back."; right, outline
> button "Go back" with a small keycap "Esc", and a solid electric blue #0A5CFF button with white text and paper-plane
> icon "Send to 4,812 recipients". Show only the elements listed. No other navigation items (no Templates, Contacts,
> Reports, Settings, Drafts, Scheduled or Archived), no search bar, no command menu, no avatar or gear icon, no
> Schedule, Edit campaign, Send test or Send now buttons, no extra badges, no illustrations or marketing artwork in the
> email preview.

### E3. Headline · status page

> 1280×720 desktop web app UI screenshot of "Postman", light theme, a campaign's sending results, Stripe-level polish
> with big type. Fonts: Bricolage Grotesque headings, Onest text. White top bar: red stamp logo, "Postman", "Campaigns"
> with a 2 px blue underline, "officer@example.gov.sg", "Sign out". Blue "← Back to campaigns"; heading "Flu jab
> reminder, Oct 2026" bold and a chip with pale amber #FFF3D6 fill, amber #C77700 border, brown #8A4B00 text and a
> warning triangle "Sent with problems". A very large 44 px bold headline "Sent to 4,795 of 4,812"; 18 px "12 bounced,
> 1 was reported as spam, 3 failed and 2 are unconfirmed. What each means is below."; grey "Finished at 11:04 am SGT.
> Results from email providers can keep arriving for a few hours, so these numbers may still change."; grey "Updated
> 11:20:12 am SGT"; blue link "Tell us how this went". Below, a white card "What happened to each email", a crisp table
> with hairline rows, columns "Status", "What it means", "Emails" (right-aligned): "Delivered — The recipient's email
> provider accepted it. — 4,770"; "Waiting for a result — Handed over for delivery. The recipient's email provider
> hasn't replied yet. — 24"; "Bounced" with amber triangle "— The address doesn't exist or the mailbox refused it.
> Postman won't email this address again. — 12"; "Reported as spam" with amber triangle "— Delivered, then the
> recipient marked it as spam. Postman won't email them again. — 1" (further rows cut off). No green anywhere. Show only
> the elements listed. No other navigation items (no Templates, Contacts, Reports, Settings, Drafts, Scheduled or
> Archived), no search bar, no command menu, no avatar or gear icon, no Schedule, Edit campaign, Send test or Send now
> buttons, no extra badges, no illustrations or marketing artwork in the email preview.

### F1. Blackout · campaign page

> 1280×720 desktop web app UI screenshot of "Postman", Vercel-style: black chrome over a light canvas. Font: Geist. Top
> bar 48 px black #0A0A0A: red postage-stamp logo on a small white tile, "Postman" white; nav "Campaigns" white with a
> 2 px white underline; right grey "officer@example.gov.sg" and white "Sign out". Under it a black header band 128 px
> (same black, separated by a 1 px #3F3F46 line): grey underlined "← Back to campaigns"; heading "Flu jab reminder, Oct
> 2026" white 32 px semibold; chip "Draft" (dark grey #18181B fill, grey text, hollow circle); white ghost button
> "Rename"; grey "Saved at 10:42 am SGT". At the band's right a solid signal-yellow #FFD60A button with black text and
> paper-plane icon "Send to 4,812 recipients", grey caption "You'll see a summary before anything is sent." Below, light
> canvas #FAFAFA with four white cards in one row, 8 px radius, hairline #E4E4E7 borders: "To" green chip "Done", large
> "4,812 will receive", "flu-oct.csv", grey "390 left out: 312 invalid, 48 repeated, 27 unsubscribed, 3 bounced or
> reported as spam.", outline button "Edit"; "From" "Done", "Ministry of Health via Postman", grey "replies to
> flu-team@example.gov.sg", "Edit"; "Message" "Done", "Your free flu jab is ready, {{name}}" ({{name}} as a grey chip),
> grey "uses 3 fields: name, clinic, date", "Edit message"; "Test" with a grey-blue chip "Recommended" (info icon), "No
> test sent yet", outline button "Send a test". Below the cards a full-width white frame titled "Preview" with small
> buttons "Previous" and "Next" around "Row 2 · tan.ah.kow@example.com" on its top edge, showing the top of a white
> email: grey strip "Singapore Government emails are sent from .gov.sg addresses", "Dear Tan Ah Kow,", "Your free flu jab
> is ready. Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am." Show only the elements listed. No
> other navigation items (no Templates, Contacts, Reports, Settings, Drafts, Scheduled or Archived), no search bar, no
> command menu, no avatar or gear icon, no Schedule, Edit campaign, Send test or Send now buttons, no extra badges, no
> illustrations or marketing artwork in the email preview.

### F2. Blackout · send dialog

> 1280×720 desktop web app UI screenshot of "Postman", a black confirmation sheet over the dimmed light campaign page
> (50% black overlay, no blur). Behind it, dimmed: black top bar and black header band with "Flu jab reminder, Oct 2026"
> and a yellow "Send to 4,812 recipients" button, and four white cards on a light canvas. Font: Geist. Centred dialog
> 600 px, background #0A0A0A, 1 px #3F3F46 border, 12 px radius. Small grey "Send this campaign now?"; huge white
> numerals "4,812" (96 px, by far the largest thing on screen); grey "recipients from flu-oct.csv". Definition list with
> grey labels and white values: "Campaign — Flu jab reminder, Oct 2026"; "From — Ministry of Health via Postman";
> "Subject — Your free flu jab is ready, {{name}}" ({{name}} as a dark grey chip); "Replies go to —
> flu-team@example.gov.sg"; "Last test — None"; "Starts — Now". A dark grey #18181B row with a white info icon: "No test
> sent yet." and a ticked checkbox in yellow with a black tick, label "Send without a test". Footer with a hairline:
> left, an outline hand icon and semibold white "Once sending starts, you can't stop it or take emails back."; right, an
> outline button "Go back" (grey border, white text) with a small keycap "Esc", and a solid signal-yellow #FFD60A button
> with black text and paper-plane icon "Send to 4,812 recipients". Show only the elements listed. No other navigation
> items (no Templates, Contacts, Reports, Settings, Drafts, Scheduled or Archived), no search bar, no command menu, no
> avatar or gear icon, no Schedule, Edit campaign, Send test or Send now buttons, no extra badges, no illustrations or
> marketing artwork in the email preview.

### F3. Blackout · status page

> 1280×720 desktop web app UI screenshot of "Postman", Vercel-style results page: black header over a light canvas.
> Font: Geist. Black top bar: red stamp logo on a white tile, "Postman", "Campaigns" with a white underline,
> "officer@example.gov.sg", "Sign out". Black header band: grey underlined "← Back to campaigns"; white heading "Flu jab
> reminder, Oct 2026" and a chip with dark amber fill #2E2210, amber text #F5B83D and warning triangle "Sent with
> problems"; white 40 px headline "Sent to 4,795 of 4,812"; white text "12 bounced, 1 was reported as spam, 3 failed and
> 2 are unconfirmed. What each means is below."; grey "Finished at 11:04 am SGT. Results from email providers can keep
> arriving for a few hours, so these numbers may still change."; grey "Updated 11:20:12 am SGT"; white underlined
> "Tell us how this went". Light canvas #FAFAFA below: a white card with three stage rows and small icons: "Started ·
> 10:56 am SGT" (check), "Sending" (check), "Finished · 11:04 am SGT" (amber warning triangle). Then a white card "What
> happened to each email" with a table: columns "Status", "What it means", "Emails" (right-aligned): "Delivered — The
> recipient's email provider accepted it. — 4,770"; "Waiting for a result — Handed over for delivery. The recipient's
> email provider hasn't replied yet. — 24"; "Bounced" with amber triangle "— The address doesn't exist or the mailbox
> refused it. Postman won't email this address again. — 12" (further rows cut off). No yellow anywhere on this page. Show
> only the elements listed. No other navigation items (no Templates, Contacts, Reports, Settings, Drafts, Scheduled or
> Archived), no search bar, no command menu, no avatar or gear icon, no Schedule, Edit campaign, Send test or Send now
> buttons, no extra badges, no illustrations or marketing artwork in the email preview.

## 6. For the PM

**Ruled (PM, UX-40b accepted):** the only keycap is "Esc" on "Go back", no ⌘K or other shortcuts this phase; the new
strings stand as proposals until UX-43; the PM updates `PRODUCT.md` Brand Commitments after the human picks.

1. **New strings to rule at UX-43 if chosen:** D's bar legend ("4,812 will receive · 390 left out"); E's plan
   sentence; F's stage rows ("Started · 10:56 am SGT", "Sending", "Finished · 11:04 am SGT"); the "Esc" keycap.
2. **PRODUCT.md:** "Visual direction Postmark is approved and binding" is out of date after D-108/D-112; suggested
   replacement in §0.
3. **D's dark theme** is the only theme in that direction; if the human wants a light option too, that is a second
   token set to build and test (scope, not just colour).

## 7. UX-41b notes

Images: `directions-2/{D1-ink-campaign-page,D2-ink-send-dialog,D3-ink-status-page,E1-headline-campaign-page,
E2-headline-send-dialog,E3-headline-status-page,F1-blackout-campaign-page,F2-blackout-send-dialog,
F3-blackout-status-page}.png`. Checked for: Send primary and the only Send, copy and product truth, count loudest in
the dialog, "Sent with problems" in warning tone, contrast, nothing invented, buildability. **No regenerations
needed.** Notes below go to UX-42/UX-43, not back to the images.

| Image | Verdict | Notes |
|---|---|---|
| D1 | Pass | Sidebar with one item, white Send, outcome bar with legend in To, one "Send a test", pager names the row. |
| D2 | Pass with notes | Count dominant, bar and legend under it, "Esc" keycap, irreversibility line beside the buttons. The dimmed background is simplified to skeleton rows (accepted). The checkbox sits under the note rather than inside it; UX-43 puts it inside, as the D-106 mockup does. |
| D3 | Pass with notes | Headline, ruled sentence, segmented bar with a six-item legend, table. The current-nav item shows a red left stripe: the build uses the raised fill only (no side stripe, and red is reserved for errors). |
| E1 | Pass | Plan sentence reads as intended; blue Send is the only filled button. |
| E2 | Pass | Centred 96 px count, hairline `dl`, note with the checkbox inside, "Esc" keycap. Background simplified (accepted). |
| E3 | Pass with notes | Headline scale is the point. "Tell us how this went" is blue without an underline: in the build, links in running text are underlined (WCAG 1.4.1). |
| F1 | Pass | Black band with the yellow Send as the only yellow; four cards; preview below. |
| F2 | Pass with notes | Black sheet, count dominant, yellow Send and checkbox, "Esc" keycap. The dimmed background shows a different card layout from F1 (Recipients, From, Subject, Replies go to): nothing invented, but not the real page; accepted as dimmed. |
| F3 | Pass with notes | Band with chip, headline and sentence; stage rows; table; no yellow. The warning triangles on white are a bright amber that would be under 3:1; the build uses `#B26A00` on light (4.24). |

Contrast in all nine is consistent with the computed pairs in §1-3.

# Landing page, round 2 (UX-69, S-100, PM-17)

The human found round 1 (`../`) "hella boring": a tagline and a button on paper, and nothing that shows what Postman does.
Round 2 was made with the impeccable new-work flow (Persuade, surface scope inside the Envelope world) and critiqued before
sending. Each first viewport shows the product doing its job and holds the sign-in form itself.

| Direction | File | The idea |
|---|---|---|
| A. Cancelled | `a-cancelled.html` | One giant postmark stamps the page and its cancellation lines run under the headline: the mark every send ends with, at the scale of a national send. |
| B. Departures | `b-departures.html` | A split-flap board of the day's sends, where one row turns from Sending to Sent and keeps its light until you've seen it. |
| C. Sorting run | `c-sorting-run.html` | A recipients file runs along a kraft belt into citizens' inboxes, and the invalid and repeated rows stay behind on the sheet. |

Shots in `shots/`, full pages at 1280 and 320, states `count` and `nocount`. Open a file to see its motion (CSS only, off
under `prefers-reduced-motion`):
- A: the postmark lands, then the cancelling machine runs the lines.
- B: the rows flip in, then 9:30 am turns to Sent and stays lit.
- C: letters run the belt twice and rest, all within 5 seconds (WCAG 2.2.2).

**All data is example data** and says so on the page (the "Example" tags). That covers campaigns, names, counts and 61,482,309.

## Kept from round 1 and the rulings

- The approved tagline. The gov.sg masthead. A header with Guide and Contact us. The standard footer.
- No logos and no testimonials.
- No "no .gov.sg email?" line (main's ruling).
- Sign-in in working form (the LoginPage email step) in the first viewport: A and C at both widths, B at 1280. At 320, B
  shows two board rows and then the form, just under the first screen.
- The counter stays optional. Its zero-start question is with the human.

## Where each direction stretches DESIGN.md

- A: display type at 6rem, against DESIGN.md's largest of 3.583rem. The postmark is used as a 600 px graphic, not a status.
- B: navy deep as a ground (DESIGN.md keeps navy for actions). Split-flap lettering for the headline, with a real h1 in a
  visually-hidden twin. Board tokens `--board-ink`, `--board-dim` and `--cell`, tinted from navy.
- C: kraft as a full-bleed band (DESIGN.md keeps kraft for the envelope).
- All three: motion beyond DESIGN.md's transform and opacity (A's stroke-dashoffset, B's rotateX flip), and one orchestrated
  moment per page.

## How the directions were chosen (impeccable, seed:81829b576b53a361)

Seven structures for this page, inside the Envelope world, in resonance order:
1. The journey as one run: a recipients file becoming delivered mail.
2. A live status page as the hero.
3. A sorting-office cutaway: rows sorted into labelled bins.
4. The citizen's inbox: trust from the receiving side.
5. A departures board of the day's sends.
6. The letter itself, with fields filling in live.
7. One giant postmark: the scale of a national send.

The roll dealt 7, 5 and 1, with 7 leading, so they became A, B and C. Catalog challengers:
- Busytown cutaway: declined. C keeps its discipline: every object wears its own label ("Invalid, not sent", "Repeated, sent once").
- Boarding pass and gate board: declined as a world. B keeps its rule that a changed row holds its light until seen.
- Oscilloscope, ebru, moon-shadow bazaar, chromatophore skin: declined, not from the officer's world.

Substitutions:
- No decision page: I'm a teammate session and can't hold its wait. The human picks through the lead at PM-17.
- Code-led: there's no image generation here, so the whole pages are the sketches.
- The critique ran in one context (no sub-agent tool). Snapshot: `apps/web/.impeccable/critique/2026-11-23T07-08-49Z__landing-round-2.md`,
  27/32 with 7 and 10 n/a. Its two P1s and one P2 are fixed.

Checks:
- `impeccable detect`: 8 warnings. The kraft edge (DESIGN.md D-133) is kept, and the postmark "cramped padding" is a false positive.
- sloplint static: 0 FAIL, 0 REFLEX, 0 WARN.

## Notes for fullstack-engineer-4

- Lazy landing chunk as FE-142 planned. No JS for motion. Inline CSS per page, including the shared signed-out shell, is
  about 2.2 kB (A), 2.4 kB (B) and 2.5 kB (C) gzip. The landing-only part is roughly 1.5 to 2 kB each, above round 1's 1 kB.
- A: the ring text is SVG `textPath` with `textLength`. The count and nocount rings switch by state.
- B: the board is a real table with a caption; at 320 rows stack and only the first two show. The flip uses
  `animation-fill-mode: backwards`, so finished cells keep no transform.
- C: the belt uses container query units (`cqw`) to run the full track. At 320 the track turns vertical and still.
- Every section with off-edge geometry has `overflow-x: clip` (A's hero, B's board, C's belt).
- Generator: `python3 _gen/landing2.py`. Shots: `FULL=1 node _gen/shoot2.mjs <abs path>`.

## After FE-142 (fullstack-engineer-4)

- A: the count is also real text under the sign-in row (state `count`). The ring is `aria-hidden` and is clipped at 320.
- B: the flap cells are 0.9em wide, so every letter sits inside its cell.
- C: the belt runs twice in under 5 seconds and then rests, instead of looping for ever (WCAG 2.2.2 Pause, Stop, Hide).
- Landing CSS goes in its own `landing.css` with the lazy chunk (infra.md §1.2 (16)), so home CSS is unchanged.

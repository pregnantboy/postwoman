# Build contract: C, with B's stamps and A's page not found

The owner's pick, 2026-12-24: "I like C with B's stamps. especially with at the Campaign list page and the login side
panel. I also like A's page not found design." Then: hand off to an agent team to implement the screens.

Sources: `c/` is the base for every screen. `b/` supplies the stamps. `a/notfound.html` supplies page not found. Each
folder has the HTML, CSS and `art/`. The mix has no mockup of its own, so this file decides how the parts fit.
The owner has not seen the mix yet. Points marked (proposed) are the coordinator's choices and go to the owner with the
first screenshots.

## Rules that hold on every screen
- The rules under "Fixed in every direction" in `.hallmark/flourish-handoff/designer-brief.md` still apply: contrast,
  320 px, reduced motion, one filled primary, art decorative and never under text.
- Real app behaviour, copy, focus handling, roles and every existing state stay. The mockups lack things the app has
  (demo banner, Guide link, Singpass rows, error notes, loading): keep them all and give them a sensible place.
- From C: flat paper ground with no texture; one coloured field per area with its cut edge (`.stock`); the tab cut from
  the field colour in the bar; the big postie; the button flap on hover. Not from B: the navy bar, the airmail stripes,
  the pale blue ground, the album holes.
- Field colours: campaigns marigold, lists leaf, API keys sky, sending coral, sent green (C's `--stock-*` values).

## Stamps
- 12 stamps: chess, ferry, hdb, hornbill, kite, kopi, kueh, mrt, orchid, otter, raintree, tiffin (`b/art/stamp-*.svg`).
- One campaign keeps one stamp everywhere: list row, campaign page, send sheet, sending, sent. It is picked from the
  campaign id by a small pure function with a test. Nothing is stored and there is no API change. Stamps repeat.
- A stamp is cancelled (postmark lines over it, `b/art/cancel.svg` or `waves.svg`) only when the campaign has finished
  sending, with or without problems. Status is still always said in words. Stamps are decorative: `alt=""`.
- `Envelope.tsx` already exports `Stamp` (the "Starts now" one). Call the illustrated one `CampaignStamp`.

## Screens
| Screen | Build |
|---|---|
| Campaign list | C's list: marigold field, tools inside it, leaning postie. B's stamp in each row, left of the name, about 40 px wide, slightly rotated, cancelled when sent. Rows about 64 px, so at least 6 full rows show at 1280x800. Fix C's fault at 768: no clipped row menu, no sideways scroll. At 320 the stamp stays, left of the stacked text |
| Campaign list, empty | C (postie in the parcel) |
| Mailing lists, empty | C (postie at the card index) |
| Mailing lists with rows, one list | Not drawn. C's list layout on the leaf field, no stamps, no new art: use a postie already in `c/art` |
| API keys | Not drawn. C's list layout on the sky field, same rules |
| Sign in, email and code steps | C's layout: form on paper at the left, art panel at the right. The panel is B's: the tilted sheet of stamps with the postie in one large stamp on top (`b/signin.html` `.pane`), without the striped edge. Under 60rem the panel is a short band above the form |
| Campaign page (compose) | C. The campaign's stamp sits off the letter's top right corner, above the peeking postie, clear of every control. Under 1280 px, where the postie goes, the stamp may go too (proposed) |
| Send sheet | C, with the campaign's stamp beside the "Starts now" mark, not yet cancelled. Actions stay reachable at 1280x720 |
| Sending | C: coral field, rider on the field's edge as the progress bar. The stamp sits beside the "Sending" postmark, not cancelled. Scheduled, stopping and stopped use the same layout (proposed), with the still rider or none, as today's rules say |
| Sent | C: green field, postie holding the letter. The stamp is on the letter with the "Sent" postmark's lines across it. Tighten it so the results table's first row shows at 1280x800. "Sent with problems" uses a calm pose such as `c/art/lean.svg`, not the laughing one (proposed) |
| Page not found | A: `a/notfound.html` with `a/art/lost.svg` and the puzzled postie. Signed in under the app bar; signed out under the masthead, same scene |
| Something went wrong | Not drawn. C's `notfound.html` layout on the sky field with `c/art/lost.svg`, keeping today's text and button (proposed) |
| Landing | C, with its copy. The hero letter carries a real stamp from the set (proposed). The owner approved the copy on 2026-12-24. No cycling arrival |

Left out: citizen emails, the unsubscribe and unlock pages, and the demo inbox. They must look unchanged or, where they
share the shell, still look right.

## Budgets (measured by `apps/web/e2e/editor.spec.ts`, never the vite log)
Home JS 144.7 of 150 kB, home CSS 10.7 of 15 kB, landing chunk 15 kB at most. Art must load as files, never inlined
into JS or CSS. Landing styles stay in the landing chunk.

## Clarifications after the D-230 record

These settle clashes with decisions that still stand. Where they differ from the text above, follow these. Items marked **(proposed)** still need the owner's view.

- **Sent with problems (proposed, Q-036 f):** marigold field, not green, because D-110 (3a) wants a warning tone. Calm pose, no celebration. The stamp is still cancelled.
- **Starting (proposed, Q-036 g):** same coral layout as Sending, before any progress shows.
- **Halted (proposed, Q-036 g):** same layout as Sending, rider standing still, existing warning message unchanged and prominent. The stamp is not cancelled.
- **Campaign not found, load errors, failed session check (proposed, Q-036 h):** keep today's text and actions. Use the shared look only; no new scene.
- **Progress:** the native, labelled progress element stays. The rider decorates it and never replaces it.
- **Sign in:** no page scroll at the four sizes in D-080 (2). Shrink the field and art before the form.
- **Page not found, signed out:** the demo has no masthead (D-220 (2)), so the scene must also work without one.
- **Sent (D-233):** the postie holds the letter with head and hands only. No legs below it.
- **API keys (D-234):** new art, `computer.svg`: the postie at an old CRT computer, in the empty and rows states.
- **Nobody was left to send to (proposed, Q-036 i):** marigold field, calm pose. **Back links (proposed, Q-036 j):** no icon.
- **Buttons (D-237):** no envelope flap. The primary button lifts on a cut edge.
- **Footer (D-236):** landing page only. **Logo (D-238):** option A, the o wears the postie's cap.

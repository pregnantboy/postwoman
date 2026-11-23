# Landing page, round 4: the pop-up postie's world (D-170, D-175)

Three new directions in which the pop-up postie (mascot round 2, direction c, picked in D-175) and its world are the page.
The headline and sign-in sit inside the scene. Rounds 1 to 3's layouts are retired as bases (D-170). This round lives
beside the earlier landing rounds (`../round-3/`) rather than in `redesign/round-4/`, so the paths to `app.css` and the
pose files stay short.

- Pages: `a-pop-up-book.html`, `b-void-deck.html`, `c-storyboard.html`, and `compare.html` (all three side by side).
- Generator: `../../_gen/landing4.py`.
- Shots: `shots/<page>-{count,nocount}-{1280,320}.jpg` and `shots/compare-{1280,320}.jpg`. They were taken in Orca's
  browser and show the end of each motion; animated poses are swapped for their still twins.

| | Direction | The idea | Motion (all CSS, finite) |
|---|---|---|---|
| A | Pop-up book | An open pop-up book on a kraft desk. The left page holds the headline and sign-in. On the right page, the street folds up out of the gutter (four blocks, a letterbox bank, the road) and the postie pops up on a tab and waves. | The flats fold up in turn, then the postie (done at 1.7 s). The wave ends at 2.7 s. |
| B | Void deck | A full-width HDB letterbox bank cut from navy card. The sign-in is the door of one big letterbox in the middle (#01-POSTMAN). The postie stands on the deck and posts letters into the boxes beside it. | Three letters leave the satchel and land in three slots (done at 3.0 s). The postie walks on the spot until 3.2 s. |
| C | Storyboard | A storyboard pinned to kraft board. The title card holds the headline, the sign-in and the postie. Below it, four pop-up panels tell one send: write it once, check the list, send a test, send and track. Each shows the postie in a working pose. | The panels fold up one after another (done at 2.55 s). The wave ends at 2.7 s, and the orbiting letters in panel 4 at 3.7 s. |

Every motion ends within 3.7 s. Under `prefers-reduced-motion`, nothing moves:
- the CSS animations sit inside `@media (prefers-reduced-motion: no-preference)`
- the poses swap to their still twins through `<picture>` (FE-142)

End times were read from `document.getAnimations()` at 1280 px. B's flying letters only run above 75rem; below that the
letters already sit in their slots.

**Kept from every landing round:**
- the tagline
- sign-in in the first screen
- the gov.sg masthead
- Guide and Contact us
- the footer
- the optional counter, as states `count` and `nocount` (F-90). The number is an example and is tagged on the page.

Legacy: `legacy/frontend/src/components/landing/Landing.tsx`.

## Build notes

- **The postie is the shipped pose file in `<img alt="">`**, never inline: `../../mascot/round-2/c/poses/*.svg`. In the build
  it's a hashed `/assets` file, as D-174 says. So the landing adds no JS for the art, and the app reuses the same cached
  files.
  - The landing hero loads eagerly with width and height set.
  - C's panel art uses `loading="lazy"`.
- **The scenes are HTML and CSS layers.** The cut-paper look matches the postie:
  - a darker cut face for thickness: `box-shadow: 1.3px 1.7px 0 <70 % of the paper>`
  - a long soft shadow: `3px 5px 7px`
- **No SVG filters in the scenes, and no images other than the poses.**

**Weight.** Each page's own markup and CSS, gzip -9, on top of the shared `app.css`. Once built, the markup part counts toward the 15 kB landing chunk and the CSS goes in a route-level `landing.css` (see Buildability):

| | Scene markup and CSS | Pose files it loads (gzip) |
|---|---|---|
| A | 2.6 kB | wave 2.4 kB (wave-still 2.3 kB under reduced motion) |
| B | 3.3 kB | carry 2.6 kB (carry-still 2.4 kB) |
| C | 2.8 kB | wave 2.4, hero 2.6, puzzled 2.4, send 3.0 kB (stills 2.3 and 2.7 kB); the panel poses load lazily |

None of the three needs JavaScript of its own beyond the sign-in form the landing already ships. The design harness's
state switch (`SWITCH`) is only for these mock pages.

## Accessibility

- **Headline:** the `<h1>` is the tagline in every direction. In C, the panel titles are `<h2>`s in an ordered list, with
  "One send, start to finish" as the list's heading.
- **Decoration:** every pose image is `alt=""`. All scenery (blocks, letterboxes, flying letters, unit numbers) is
  `aria-hidden`.
- **The counter** is real text with its "Example" tag.
- **Contrast:** the headline and form sit on paper (`#fffcf6`) in ink, so text contrast is the same as the existing sign-in.
  Nothing sits on the navy card except decoration.
- **Order:** on phones each direction is a single column, with the headline and form first and the scene below.

## Recommendation

**A, Pop-up book.** It is the one where the picked mascot's own idea (a pop-up card) becomes the whole page. The first
screen stays calm: the form is on a plain page, and the street rises next to it once and stops.
- **C** is the strongest at explaining the product to a first-time officer. Its four panels could also follow A as a
  second section.
- **B** is the most local, but it is the busiest first screen and the closest to round 3's letterbox scene.

## Rejected, and why

- **Paper-cut storyboard as the whole first screen** (four panels with no title card): sign-in has to be in the first
  screen, and on a phone the panels push the form below the fold.
- **Postie inline as SVG so the scene and the pose share one timeline:** D-174 ships the poses as cached `<img>` assets. The
  scenes are timed to the files instead (each pose's motion starts when its image loads).
- **SVG filters on scene flats:** box-shadow gives the same cut face and cast shadow, and costs nothing to rasterise per
  frame.

## Buildability (fullstack-engineer)

**Verdict (2026-11-24, on 0a145ce):** A, B and C can all be built as designed.

1. **JavaScript: all three fit the 15 kB landing chunk cap.**
   - None needs JavaScript beyond the sign-in form; each page's `<script>` is only the mock harness.
   - Built, the scene markup becomes JSX inside the landing chunk, so the markup part of the 2.6 to 3.3 kB counts toward
     the cap. The CSS part doesn't. Both together are far under it.
   - There's no landing chunk yet (FE-144), so nothing to measure against today.
2. **CSS: a route-level stylesheet.** `landing.css` is imported by the landing module, and `@source not` keeps
   `src/landing` out of `globals.css` (infra.md). It counts only against the signed-out first load, never the shared
   `index-*.css`, which has 4.3 kB of headroom. FE-144 reports the figure.
3. **Compositing: no concerns, and no `will-change` or `contain` needed.**
   - Every keyframe animates only `transform` and `opacity`.
   - The box-shadows and B's letter `drop-shadow` sit on elements that don't change during the animation, so they're
     painted once and then moved.
   - A permanent `will-change` would hold layers in memory after the motion ends.
   - The real per-frame cost is the animated pose `<img>`, which D-174 and S-064 already cover. If a phone shows jank at
     build time, add `contain: paint` on the scene first.
4. **Separate timelines (scene and pose): acceptable.** Both motions are short, decorative and finite, and they don't hand
   off to each other.
   - On a slow connection the pose may start after the scene has settled. That still reads fine.
   - No `loading="lazy"` on a pose that animates in the first screen. A's wave and B's carry are eager.
   - In C, panels 3 (wave) and 4 (send) are animated and lazy, so each plays its finite motion when it scrolls into view.
     The engineer accepted that as fine. The other two panels are stills.

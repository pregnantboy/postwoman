# Mascot round 2: the letter carrier as real cut paper (UX-69, D-172, D-173)

**Status: the human picked c, Pop-up (D-175).** Only c is maintained from here: its animated files carry baked shadows
(see Shadow recipe) and every root `<svg>` has a width and height. a and b stay as committed at e2d0b8f, for history; the
generator no longer writes them.

`compare.html` shows option 0 (the current flat carrier, b97bba6) beside three paper-cut directions. Each direction has a
hero pose, the four working poses at large size and at 64 px, a landing crop, an empty state and a sending sketch. Every
figure on the page is the real pose file in an `<img>`.

- Art: `../../_gen/mascot_r2.py`. Page: `../../_gen/mascot_r2_page.py`.
- Shots: `shots/compare-1280.jpg`, plus `shots/compare-320-part1.jpg` (options 0 and 1) and `-part2.jpg` (options 2 and 3).
  The phone page is too tall for one capture, so it is shot in two halves. Shots were taken in Orca's browser with the
  `<source>` elements removed, so they show the still twins (what reduced motion shows), which are the end of each motion.
- Pose files: `<direction>/poses/{hero,wave,carry,puzzled,rest,send}.svg`, plus `wave-still`, `carry-still` and
  `send-still`. Each file is self-contained, with its own filters, motion and reduced-motion stop.

## The three directions

1. **Kraft cut (`a/`):** warm and chunky. A big-headed child-proportioned postie cut from smooth kraft, cream and slate papers.
   Each piece casts a soft shadow on the piece below, and there is a fleck of grain in the paper. Short-sleeved shirt,
   shorts, a torn kraft scrap underfoot.
2. **Torn collage (`b/`):** playful and handmade. Taller, with a smaller oval head. The big pieces are torn, with a white
   fibre core along every tear. The uniform is cut from printed papers: a pinstripe tunic with a pinking-shear hem, dotted
   trousers with a cream turn-up, and an airmail-stripe satchel. Flat torn cap with a wide visor.
3. **Pop-up (`c/`):** solid and sculptural. A folded-card postie in navy: an A-line body with a crease down the middle,
   the far half of the face and each limb in shade, visible card thickness under every piece, a long strong shadow. Stands
   on a pop-up tab.

All three keep the carrier's identity from round 1: a peaked cap with an envelope badge, a uniform, a satchel on a
cross-body strap. The face and hands stay kraft paper, not a skin tone, as in round 1, so nobody is singled out.

## Layers (back to front)

Shared rig: arms turn on pins at the shoulders, legs on pins at the hips (as `mascot.py`), so poses and motion carry over.

| Layer | a Kraft cut | b Torn collage | c Pop-up |
|---|---|---|---|
| Ground | torn kraft scrap with fibre edge | none | pop-up tab |
| Prop (rest) | parcel with a tape stripe | same | same |
| Legs (each its own piece) | kraft leg, knee patch, cream sock, bark shoe | dotted trouser leg, cream turn-up, sock, shoe | kraft leg, knee patch, sock, ink shoe, shaded half |
| Back arm | sleeve, forearm with elbow patch, round hand | pinstripe sleeve, forearm, hand | sleeve, forearm, hand, shaded half |
| Lower body | bark shorts | dotted trousers (torn) | kraft shorts |
| Torso | slate shirt, cream collar, pocket | pinstripe tunic, pinking hem, fibre core, collar | navy folded card, shaded half, crease, collar |
| Strap, satchel, flap, stamp button | kraft deep strap, kraft satchel | kraft strap, airmail satchel (torn) | bark strap, kraft satchel |
| Head | two ears, face, two hair tufts, eyes with highlights, blush, mouth (open smile, "o", or closed) | same, torn face | same, squarer face with a fold |
| Cap | crown, band, visor, envelope badge | torn flat cap, band, badge | crown, band, visor, badge |
| Front arm | as back arm, holding letters in carry | same | same |
| Extras | letters (hero, send), question mark (puzzled), "z" (rest) | same | same |

## Palette

The Envelope tokens are kraft `#ead9bc`, kraft rule `#dfc9a4`, navy `#1f2f5c`, navy deep `#142045`, ink `#221d17`,
ink 2 `#3a3229`, paper `#fffcf6` and stamp red `#c8402a`. Proposed new tokens, for the PM and the design system to accept
or not:

- **kraft deep** `#c8b48e` (already used in round 1 art; the shaded face of kraft)
- **cream** `#f4ead6` (the second paper in the torn strips)
- **bark** `#7a5a3c` and **bark deep** `#5b4130` (shorts, hair, shoes, shadow colour in a)
- **slate** `#5d7186` and **slate deep** `#465a6f` (the one cool accent, the uniform in a and b)
- **blush** `#e7a487` (cheeks and tongue)

Option c swaps slate for navy, so it adds no cool colour; it still uses kraft deep, bark (the strap) and blush.

### Colours c actually uses (D-175, for the PM to accept)

Read from the nine files in `c/poses/` and c's landing world.

| Name | Hex | Status | Where |
|---|---|---|---|
| ink | `#221d17` | Envelope token | eyes, shadows, shading on the far half of face, body and limbs |
| ink 2 | `#3a3229` | Envelope token | hair, shoes, mouth |
| kraft | `#ead9bc` | Envelope token | face, ears, hands, legs |
| kraft rule | `#dfc9a4` | Envelope token | satchel, envelope flaps, knee and elbow patches, the pop-up tab, parcel |
| paper | `#fffcf6` | Envelope token | collar, socks, letters, badge, question mark, "z" |
| navy | `#1f2f5c` | Envelope token | jacket, sleeves, cap crown |
| navy deep | `#142045` | Envelope token | cap band and visor, the crease |
| stamp red | `#c8402a` | Envelope token | satchel button, stamps on letters |
| kraft deep | `#c8b48e` | proposed | shorts, satchel flap, the street's ground |
| bark | `#7a5a3c` | proposed | satchel strap |
| blush | `#e7a487` | proposed | cheeks, tongue |
| cream | `#f4ead6` | proposed | the landing world's page (not in the pose files) |

The card's cut faces are not tokens. Each one is 70 % of its face colour, computed by the generator (`darker()`):
- `#a39783` (kraft)
- `#9c8c72` (kraft rule)
- `#8c7d63` (kraft deep)
- `#b2b0ac` (paper)
- `#152040` (navy)
- `#0e1630` (navy deep)
- `#28231c` (ink 2)
- `#553e2a` (bark)

I'd keep that as a rule ("a cut face is 70 % of its paper") rather than add eight tokens.

## Shadow and texture recipe

- **Light:** one light source, top-left, so every shadow falls down and to the right.
- **Per-piece shadow:** each cut piece carries one `feDropShadow`. In an `<img>`, every file has its own copy of the filter.
  The filter region is a share of each piece's own box, so there are two copies of the same shadow: `s` (25 % margin) for
  the big pieces and `t` (120 % margin) for pieces under 22 units across (shoes, hands, letters, the question mark's dot).
  One region for everything either clips the small pieces' shadows square or, as a whole-canvas `userSpaceOnUse` region,
  costs 3 to 5 times the render time.
  - a: `dx 1.2, dy 1.8, blur 1.3`, bark deep at 38 %
  - b: `dx .8, dy 1.3, blur .8`, ink at 33 %. Tighter, like paper glued flat.
  - c: `dx 3, dy 4.5, blur 2.2`, ink at 32 %. Long, so the card stands off the page.
- **Baked shadows in c's animated files (`wave`, `carry`, `send`):** an animated SVG in `<img>` re-rasterises whole every
  frame, so these three files carry no filters at all. Each piece's shadow is the same cut again, offset `3, 4.5` like the
  blurred one, unblurred, in ink at 20 %. Their `-still` twins and the still poses keep the blurred `feDropShadow`, since
  they rasterise once. Side by side the baked shadow reads a touch crisper and is otherwise the same.
- **Hand-cut edges:** no perfect vector curves. Each shape is a smooth curve through the midpoints of a jittered polygon,
  seeded so a rerun is byte-identical. Coordinates are rounded to half a unit in a 160 × 200 box.
- **Torn edges (b, a's scrap and the landing strips):** the outline is walked in 3.4-unit steps with sideways noise and
  drawn as straight segments, because tears are jagged. A cream copy torn with a different seed sits under the colour and
  about 1.5 units larger; that is the white fibre core. No displacement filter.
- **Card thickness (c):** the same shape nudged `1.3, 1.7`, in a 70 % darker shade of its own colour, under the piece.
- **Grain (a only):** one `feTurbulence` pass, turned into sparse bark specks, inside the figure's alpha. It is applied once
  to the whole figure, never to a moving part. In `wave.svg` the waving arm is drawn outside the filtered group. In
  `carry.svg` the whole body bobs, so the moving file has no grain and its still twin does. At app sizes you can't see the
  difference.
- **Printed papers (b):** three tiny SVG patterns: pinstripe, dots, and airmail stripes.

## Sizes (gzip -9, per file, filters included)

| | hero | wave | carry | puzzled | rest | send | stills (wave, carry, send) | filters and papers |
|---|---|---|---|---|---|---|---|---|
| 0 Current | 1.2 to 1.5 kB a pose | | | | | | | |
| a Kraft cut | 3.0 | 2.8 | 3.0 | 2.8 | 2.4 | 3.4 | 2.7, 2.8, 3.1 | 345 B |
| b Torn collage | 3.2 | 3.1 | 3.3 | 3.1 | 3.0 | 3.7 | 3.0, 3.1, 3.4 | 400 B |
| c Pop-up | 2.5 | 2.4 (baked) | 2.6 (baked) | 2.4 | 2.3 | 3.0 (baked) | 2.3, 2.4, 2.7 | 188 B (stills only) |

A screen loads one pose at a time, so a screen's cost is one file, 2.3 to 3.7 kB. The whole set for one direction, with its
stills, is about 23 kB (c), 26 kB (a) or 29 kB (b), loaded only by the screens that use each pose.

The landing worlds are inline SVG in the page, not pose files:
- **a, torn strips:** 5.2 kB gzip
- **b, collage strips:** 5.4 kB gzip
- **c, pop-up flats:** 0.6 kB gzip

Rounding to half a unit (instead of 0.1) took about a quarter off every pose and is invisible at these sizes.

**What I'd cut if 3 kB is a hard cap:**
- **b:** tear in 4-unit steps instead of 3.4, and cut the face plain (keep the tears and fibre on the uniform and cap).
  Measured: 2.8 to 3.1 kB a pose.
- **The sending sketch, all directions:** draw the six orbiting letters as `<use>` of one letter instead of six copies.
- **The 64 px slots:** a separate small file without knee and elbow patches, eye highlights or tongue, which can't be seen
  at 64 px anyway.

## Render cost

Measured in Orca's browser on a desktop Mac, with the committed and the current files run side by side because other
work on the machine moved absolute numbers by up to 5 times between runs. Each file was rasterised 60 times to a canvas at 200 to 260 px wide, at a new
size each time so nothing came from the raster cache, then again with the filters stripped.

| | with filters | without |
|---|---|---|
| 0 Current | 1.7 to 2.0 ms | 0.16 ms |
| a | 1.3 to 2.3 ms | 0.23 ms |
| b | 1.1 to 1.3 ms | 0.38 ms |
| c | 1.5 to 1.8 ms | 0.33 ms |
| c animated, baked shadows (no filters) | 0.45 to 0.8 ms | |

All three cost about what the current carrier already costs. The filters are most of it, roughly 1 to 1.6 ms a raster on
desktop. A still pose rasterises once per size. An animated `<img>` SVG re-rasterises while it moves, for 2.4 to 3.8 s. A
mid-range phone will be several times slower than these desktop figures; that is for fullstack-engineer to check on a
device.

c's animated files, with baked shadows, cost 0.45 to 0.8 ms a raster on the same desktop, against 1.7 to 2.0 ms for their
filtered stills. That makes the per-frame cost about 3 to 4 times lower.

## Motion

Motion is CSS inside each file. It is finite, done within 3.7 s, and has a `prefers-reduced-motion` stop inside the file.
- **wave:** the arm waves twice.
- **carry:** the legs swing in turn for four steps, starting and ending at rest, and the body rises 4 units with each step.
- **send:** six letters orbit in from small and settle in an arc over the postie's head (after Headway's orbiting cards),
  while the postie walks.

Each animated file has a `-still` twin. The page picks between them with
`<picture><source srcset="x.svg" media="(prefers-reduced-motion: no-preference)"><img src="x-still.svg" alt=""></picture>`,
because Chromium doesn't apply reduced motion inside an SVG shown as `<img>` (FE-142).

## Research

- **Technique,** from the PM's brief (not reopened here):
  - separate pieces, each with its own shadow, from one light source
  - torn edges with an off-white core, torn at angles
  - imperfect cut edges
  - grain kept cheap
  - a warm limited palette

  Artists named in the brief were studied for technique only. No character is modelled on any of them.
- **Layouts,** also from the brief:
  - **Town:** character as hero, headline beside it, tilted tape labels. This is the landing crop's structure.
  - **Headway:** cards orbiting a mascot. This became the sending sketch.
  - **Gusto, Air, Typeform:** small mascots in working screens. These set the 64 px and empty-state checks.
- **Not used:**
  - The Mobbin tools and web search weren't available in this session, so I didn't open the Mobbin links and found
    nothing beyond the brief.
  - The stock reference isn't in the repo and wasn't looked for.

## Rejected, and why

- **Copying the reference's figure:** spiky hair, a striped cream-and-kraft shirt, brown shorts and a mid-jump over a
  puddle together would resemble the stock image (D-172). Kept its technique and palette; kept our own cap, uniform and
  satchel. Hair is two soft tufts under the cap; the hero strides with letters, not a jump.
- **A skin tone for face and hands:** round 1's rule stands (kraft paper, nobody singled out). Kraft sits naturally in this
  palette.
- **`feDisplacementMap` torn edges** (used in round 1's "tall" variation): drawn tears cost bytes once and nothing at render
  time; displacement costs render time on every raster.
- **Grain on every piece, or on moving parts:** a filter on a moving part, or on any ancestor of one, runs again every
  frame. Grain is one pass on the still figure, in a only.
- **One builder with a settings table:** that is how round 1's variations came out looking alike. The rig is shared; the
  silhouette, edges, shadows and papers differ per direction.

## The arrival on a bicycle (D-195, D-196, D-197)

`c/poses/arrive.svg` and `arrive-still.svg` are the landing entrance. The postie cycles in on a cut-card bicycle and stays
on it. Envelopes stream from the satchel while it rides, stop when it stops, and fade away in the air. Everything ends by 3.65 s.
- **arrive.svg:** 4.8 kB gzip, no filters (baked shadows).
- **arrive-still.svg:** 3.7 kB gzip, the postie stopped on the bicycle with no envelopes, with filters.
- **Size:** 380 × 214.
- **The riding pose** (`POSES['ride']`) exists only inside this file. Details are in `../../landing/round-5/README.md`.
- **Pedalling (D-198):** the riding legs are two-segment (thigh and shin) with the feet on a turning crank, from inverse
  kinematics (`leg_ik()`, `ride_leg()`, `crank_svg()`).
- **Legs on both sides of the frame (D-199):** the far leg and far crank arm are drawn behind the frame, a shade darker
  (`far_side()`). The near leg and near arm are in front, with a chainring between.
- **Envelopes trail behind (D-200):** every arc goes back, away from the direction of travel, each a little different.
- **Sizes now:** `arrive.svg` is 6.0 kB and its still 4.1 kB.

## The sending loop (D-198, UX-75)

`c/poses/ride-loop.svg` is the status page's sending animation. The postie rides in place, pedalling, with envelopes
streaming from the satchel and fading. It loops while the run sends, and the page swaps to `ride-loop-still.svg` to stop it.
- **ride-loop.svg:** 5.1 kB gzip, no filters, 290 × 200 (D-199 layering included). Its envelopes trail behind the rider on
  uneven arcs and timings (D-200).
- **ride-loop-still.svg:** 4.1 kB, with filters.
- Details are in `../../README.md`, section UX-75.

## Buildability (fullstack-engineer, 2026-11-24, on 10cd6cc)

**Verdict:** a, b and c are all buildable, on condition that the animated files drop their filters. Measured with node
zlib's default gzip level:
- a: 2.33 to 3.28 kB
- b: 2.85 to 3.57 kB
- c: 2.15 to 2.86 kB, about 20 kB for the set

`filter="url(#s)"` is applied 22 to 32 times per file.

1. **Bytes: yes.** Each pose ships as a hashed asset: `import url from './x.svg?url'` into `<img>`, under `/assets/*` with
   immutable caching (infra.md's illustration rule). That adds nothing to home JS or to the 15 kB landing chunk, so the
   editor.spec gate isn't touched. Don't inline them.
   - All files are over Vite's 4 kB raw inline limit. Any future 64 px file under 4 kB raw needs excluding, or Vite turns
     it into a data URI.
   - The landing hero loads eagerly with width and height. Empty states, 404 and sending use `loading="lazy"`.
2. **Filter cost: conditional.** An animated `<img>` SVG re-rasterises the whole image every frame, so all the shadow
   passes run each frame for 2.4 to 3.8 s. Keeping filters off the moving group only helps inline SVG. The phone isn't
   measured; the engineer's estimate is 5 to 10 ms a frame on a mid-range phone, against a 16 ms frame. Required change:
   animated files carry no filters. **Done for c:** baked shadows, see the recipe. They measure 0.45 to 0.8 ms a raster on
   desktop. The phone check happens at build (D-174).
3. **`<picture>` swap: yes,** as shipped here:
   `<picture><source media="(prefers-reduced-motion: no-preference)" srcset="x.svg"><img src="x-still.svg" alt="" width=".." height=".."></picture>`.
   - `alt=""` already hides the image from assistive tech. `aria-hidden` on the `<img>` is redundant; use one or the
     other.
   - Keep the in-file `@media` stop as a backup. Chromium ignores it in `<img>` (FE-142); Firefox and WebKit are untested.

**Also requested:**
- **No grain on a/wave.svg.** Moot, because a is no longer maintained (D-175). The engineer also asked whether
  a/send-still.svg having no grain was intended: it wasn't. `send_svg()` never applied the grain pass. That is moot now too.
- **Width and height on the root `<svg>`.** Done for c: 160 × 200, and 220 × 208 for send.

**For build, not checked here:**
- feDropShadow and in-file CSS animation in Safari, on a device.
- Whether Chromium replays an `<img>` SVG's animation when the same URL mounts again. If it shows the end frame instead, add
  a per-mount query string.
- SVGO settings that keep the filter ids and the `<style>`.
- CSP is fine (`img-src 'self'`), and the app is light-only, so there is no dark mode to handle.

# The Postman mascot (UX-69 round 3)

`model-sheet.html` (construction, views, poses, sizes) and `in-app.html` (preview: the sending progress bar, the empty campaign
list, the 404, the Sent moment). Artwork: `_gen/mascot.py`. Pages: `_gen/mascot_pages.py`. Shots in `shots/`.

- **Character:** a letter carrier in a navy cap and jacket with a kraft satchel. The face and hands are kraft paper, not a
  skin tone, so nobody is singled out. Short hair sits under the cap, with no gendered cues. Original: navy rather than
  SingPost's red, no logo, not based on an existing mascot or a real person.
- **Construction:** flat cut shapes joined at five paper fasteners (shoulders, hips, neck), like a paper automaton. Layers
  from back to front: props behind, legs, back arm, jacket, strap and satchel, head, cap, front arm, props in hand. Every
  part carries one filter for the grain and a soft cast shadow.
- **Poses:**
  - stand
  - wave (landing)
  - walk with the satchel (sending)
  - post a letter (Sent)
  - sit on a parcel (empty states)
  - puzzled (errors, 404)
  - hold a locked letter (protected email and the citizen's password page)

  Each reads at 64 px.
- **Size:** the shared symbol sheet is about 1.5 kB gzip once; each pose adds about 0.3 to 0.4 kB. Poses share the one sheet.
- **Decorative:** every figure is `aria-hidden` and never the only carrier of information.
- **Palette:** only Envelope tokens: kraft, kraft rule, navy, navy deep, ink, ink 2, paper, stamp red.
- **Still twins:** `poses/{wave,walk,post}-still.svg` are the end pose without the motion. The page picks between the moving
  file and its still twin with `<picture><source media="(prefers-reduced-motion: no-preference)">`, because reduced motion
  inside an SVG shown as `<img>` doesn't apply in Chromium (FE-142).
- **Pose files:** `poses/*.svg`, one self-contained file per pose for `<img alt="">` (fullstack-engineer-4's delivery). Each
  carries its own finite motion and reduced-motion stop, and is 1.2 to 1.5 kB gzip. Written by `mascot.write_poses()`.

## Alternatives (human, 2026-11-23): `alternatives.html`

Five characters for the human to pick from, all on the same paper, palette and filter. Each is shown in its hero pose, in the
four working poses (waving hello, carrying letters, puzzled, resting) at large and at 64 px, and in a landing sketch set in a
small world of its own. Artwork: `_gen/mascots_alt.py`. Page: `_gen/mascots_alt_page.py`.

1. **Letter carrier:** the current mascot, for comparison. Its world is the letterbox wall.
2. **Otter postie:** a local otter in a postie's cap. It rests floating on its back with a letter on its belly; its world is
   the river.
3. **Kingfisher courier:** a collared kingfisher that flies the letter in its beak; its world is the rooftops.
4. **Envelope:** the letter itself, with a flap that opens like a smile; its world is the desk and the stack.
5. **Paper plane:** an origami plane with no person or animal to read anything into; its world is the block skyline.

No national symbols, no other organisation's marks, nothing modelled on an existing mascot. Gzip per pose, on top of the
shared 0.3 kB filter:
- **Letter carrier:** 0.3 to 0.4 kB (it also shares its 1.5 kB parts sheet)
- **Otter postie:** 0.5 to 0.8 kB
- **Kingfisher courier:** 0.5 to 0.6 kB
- **Envelope:** 0.4 to 0.6 kB
- **Paper plane:** 0.4 to 0.5 kB

Whichever is picked is rebuilt as a parts sheet with fasteners, like option 1, before the landing directions.

## Variations of the postie (human, 2026-11-23): `variations.html`

The human wants the letter carrier, not animals, so `alternatives.html` is superseded. Five takes on the same postie, each in
its hero pose, the four working poses at large and at 64 px, and a landing sketch. Artwork: `_gen/variations.py` (one builder,
a settings table per take). Page: `_gen/variations_page.py`.

1. **Current:** calm and dependable. Clean flat cut paper, cap and satchel. 0.3 to 0.4 kB a pose on its 1.5 kB parts sheet.
2. **Chibi:** cheerful. A big head on a small body, the clearest at 64 px. 0.8 to 0.9 kB.
3. **Tall, sun hat:** quietly proud. Slender, in a sun hat, a short-sleeved navy shirt with a dotted print and khaki shorts,
   cut from torn paper with a white fibre edge (a displacement filter). 0.8 to 0.9 kB.
4. **On a bicycle:** energetic. Chunky and rounded on a bicycle, in collage papers: a lined-envelope jacket and an airmail-stripe
   satchel (SVG patterns). 0.9 to 1.0 kB.
5. **Origami:** steady. Folded facets of light and shadow, with a satchel so full the letters stick out. 1.0 to 1.1 kB.

The sizes for 2 to 5 are drawn inline (no shared parts sheet yet), and their papers and filters are shared on the page. The
chosen take gets rebuilt as a parts sheet with fasteners, plus pose files and still twins, as option 1 has.

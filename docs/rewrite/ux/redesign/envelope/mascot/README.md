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
- **Pose files:** `poses/*.svg`, one self-contained file per pose for `<img alt="">` (fullstack-engineer-4's delivery). Each
  carries its own finite motion and reduced-motion stop, and is 1.2 to 1.5 kB gzip. Written by `mascot.write_poses()`.

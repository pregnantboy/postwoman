"""UX-69 landing round 5 (D-195, simplified by D-196 and D-197): the pop-up postie cycles in on direction A (pop-up book,
round 4) and stops on the bicycle. Envelopes stream from the satchel while it rides (one every 0.25 s), stop coming when it
stops, and each flies an arc and fades away in the air; none stays on screen. The whole arrival is one pose
file, mascot/round-2/c/poses/arrive.svg (3.65 s, no filters), with its still twin arrive-still.svg (the postie stopped on
the bicycle) swapped in through <picture> under reduced motion (FE-142).

The art sits inside the right-hand page, which clips it, so nothing can pass over the headline, the sign-in field or the
counter on the left page (on phones the page stacks and the scene sits below the form). It is absolutely placed with a
fixed aspect ratio, so it causes no layout shift. The page's own fold-up of the street is round 4's, made quicker so it
finishes (about 1 s) before the bicycle reaches the middle of the page.

Also writes a filmstrip harness to the scratchpad (FRAMES): the same page with the SVG inlined, so its animations can be
paused and seeked for key-frame shots; an <img>'s inner animations can't be reached from the page."""
import os
import re
import sys
from common import OUT
from signedout import page
import landing4 as L4

os.makedirs(OUT + 'landing/round-5', exist_ok=True)
POSES = '../../mascot/round-2/c/poses'
ARRIVE = (f'<picture><source srcset="{POSES}/arrive.svg" media="(prefers-reduced-motion: no-preference)">'
          f'<img class="pa__img" src="{POSES}/arrive-still.svg" alt="" width="380" height="214"></picture>')

old_guy = re.search(r'<div class="pa__guy postie up" style="--d: 1000">.*?</div>', L4.A, re.S)[0]
A5 = L4.A.replace(old_guy, f'<div class="pa__arrive postie">{ARRIVE}</div>')
# round 4's fold-up, quicker: the street is up by about 1 s, before the bicycle is halfway across
A5 = re.sub(r'--d: (\d+)', lambda m: f'--d: {int(int(m[1]) * .4)}', A5)

A5_CSS = L4.A_CSS + '''
  /* D-195: the arrival art spans the right-hand page and stands on the road; the page clips it */
  .pa__arrive { left: 1%; right: 1%; bottom: 3%; z-index: 2; }
  .pa__arrive img { display: block; width: 100%; height: auto; }
  @media (prefers-reduced-motion: no-preference) { .book__r .up { animation-duration: 600ms; } }
  @media (max-width: 52rem) { .pa__arrive { left: 0; right: 0; bottom: 2%; } }'''

DESC = 'Round 5, Direction A with the arrival: the pop-up postie cycles onto the right-hand page with envelopes streaming from the satchel and fading away, and stops on the bicycle.'
page('landing/round-5/a-pop-up-book.html', 'Email citizens, safely and at scale', DESC, L4.STATES, 'count', A5, A5_CSS, root='../../')

# ---- the filmstrip harness (scratchpad only): the SVG inline, the stylesheet by absolute path
FRAMES = os.environ.get('FRAMES')
if FRAMES:
    svg = open(OUT + 'mascot/round-2/c/poses/arrive.svg').read().replace('width="380" height="214"', 'width="380" height="214" class="pa__img" style="display:block;width:100%;height:auto"')
    html = open(OUT + 'landing/round-5/a-pop-up-book.html').read()
    html = html.replace(ARRIVE, svg).replace('href="./../../app.css"', f'href="file://{os.path.abspath(OUT)}/app.css"')
    html = re.sub(r'src="(\.\./)+apps/web/public/', 'src="file://' + os.path.abspath(OUT + '../../../../../apps/web/public') + '/', html)
    open(FRAMES, 'w').write(html)


# ---- filmstrip.html: the key frames side by side (still shots can't show motion), from FRAMES captured in Orca
from common import FONT
T = [(0, 'The street folds up'), (1000, 'The postie rides in; envelopes fly from the satchel and fade'), (2000, 'Slowing down, envelopes still coming'), (3000, 'Stopped on the bicycle; the last envelopes fade away'), (4500, 'The end frame: the postie on the bicycle (all motion ended at 3.65 s)')]
cells = lambda w: ''.join(f'<figure><img src="shots/frame-{t}-{w}.jpg" alt="{c}, at {t / 1000:g} s, {w} px wide" width="{w if w == 320 else 640}" loading="lazy"><figcaption><strong>{t / 1000:g} s</strong> {c}</figcaption></figure>' for t, c in T)
FILM = f'''<!doctype html>
<html lang="en-SG">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Landing round 5: the postie cycles in, key frames - Postman</title>
{FONT}
<link rel="stylesheet" href="../../app.css">
<style>
  .fs {{ padding-block: var(--space-xl) var(--space-2xl); display: grid; gap: var(--space-xl); }}
  .fs h1 {{ font-size: var(--text-4xl); }} .fs h2 {{ font-size: var(--text-2xl); }} .fs p {{ max-width: 66ch; color: var(--color-ink-2); }}
  .strip {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr)); gap: var(--space-md); }}
  .strip--phone {{ grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); }}
  .strip figure {{ margin: 0; display: grid; gap: var(--space-2xs); }}
  .strip img {{ display: block; width: 100%; height: auto; border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); }}
  .strip figcaption {{ font-size: var(--text-sm); color: var(--color-ink-2); }}
</style>
</head>
<body>
<main id="main" class="container fs">
  <div><h1>The postie cycles in</h1><p>Landing round 5 (D-195), on direction A. Key frames of the arrival at 0, 1, 2, 3 and 4.5 seconds. Open <a class="link" href="a-pop-up-book.html">the live page</a> to see it move; with reduced motion on, it shows the last frame and nothing moves.</p></div>
  <section aria-labelledby="d-h"><h2 id="d-h">Desktop, 1280</h2><div class="strip">{cells(1280)}</div></section>
  <section aria-labelledby="p-h"><h2 id="p-h">Phone, 320 (scrolled to the scene)</h2><div class="strip strip--phone">{cells(320)}</div></section>
  <section aria-labelledby="c-h"><h2 id="c-h">One pedal turn, close up</h2><p>The last turn before the bicycle stops, in 8 frames, a 45° turn of the crank apart. Thighs swing from the hip, shins bend at the knee, the feet stay on the pedals, and the two legs are half a turn apart (D-198).</p>
    <div class="strip strip--phone">{''.join(f'<figure><img src="shots/pedal-{j}.jpg" alt="Crank at {45 * j}°" width="240" loading="lazy"><figcaption><strong>{45 * j}°</strong></figcaption></figure>' for j in range(8))}</div></section>
</main>
</body>
</html>
'''
open(OUT + 'landing/round-5/filmstrip.html', 'w').write(FILM)

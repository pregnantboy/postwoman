"""UX-75 (D-198, S-064): the status page's sending animation redrawn with the cycling postie, replacing UX-70's letters along
the progress bar. Everything else on the status page is status.py's, unchanged, including UX-70's auto-update line and
Refresh (S-065).

The postie rides in place at the bar's leading edge, with envelopes streaming from the satchel and fading
(mascot/round-2/c/poses/ride-loop.svg, a loop, no filters). It moves only while the run is starting or sending and the
last refresh worked. Everything else shows the still twin (ride-loop-still.svg):
  9b       Sending: moving, with a Pause animation button (WCAG 2.2.2: it can run longer than 5 s)
  paused   the officer pressed Pause: still, the button reads Play animation (aria-pressed)
  9c       couldn't refresh: still (we can't see progress, so it doesn't pretend), no button; UX-70's error line unchanged
  (A manual "Refreshing…" keeps it moving, as UX-70's letters did: the last refresh worked. A dialog over the page, Stop
  sending's confirm, shows the still.)
  reduced  prefers-reduced-motion: still, no button (nothing moves)
  9d       Sent: the postie stopped at the end of the full bar, no button
Pausing swaps the <img> to the still twin (an <img>'s inner animation can't be paused from the page); see the README."""
import re
import status as ST
from common import page

POSES = 'mascot/round-2/c/poses'
STATES = ['9b', 'paused', '9c', 'reduced', '9d']
ds = lambda s: f' data-show="{s}"'


def rider(state_moving, states_still):
    moving = (f'<picture{ds(state_moving)}><source srcset="{POSES}/ride-loop.svg" media="(prefers-reduced-motion: no-preference)">'
              f'<img src="{POSES}/ride-loop-still.svg" alt="" width="290" height="200"></picture>') if state_moving else ''
    still = f'<img{ds(states_still)} src="{POSES}/ride-loop-still.svg" alt="" width="290" height="200">'
    return f'<div class="rider" aria-hidden="true">{moving}{still}</div>'


body = ST.body
# 'paused' looks like Sending in every other part of the page (the run is still sending; only the drawing is still)
body = re.sub(r'data-(show|hide)="([^"]*)"', lambda m: f'data-{m[1]}="' + ' '.join(t + (' paused' if t == 'reduced' else '') for t in m[2].split()) + '"', body)
run = re.search(r'<div class="run"[^>]*>.*?</progress></div>', body, re.S)[0]
show = re.search(r'data-show="([^"]*)"', run)[1]
NEW = (f'<div class="run run--ride"{ds(show)} style="--p: 26%">'
       f'<div class="track">{rider("9b refreshing", "paused 9c reduced stop-confirm stop-failed")}</div>'
       '<progress value="1250" max="4812" aria-label="Sending progress">1,250 of 4,812 done</progress>'
       '<p class="ride__ctl" data-show="9b refreshing paused">'
       '<button class="btn btn--sm" type="button" aria-pressed="false" data-show="9b refreshing">Pause animation</button>'
       '<button class="btn btn--sm" type="button" aria-pressed="true" data-show="paused">Play animation</button></p></div>'
       # Sent: the postie stopped at the end of the full bar
       f'<div class="run run--ride"{ds("9d")} style="--p: 100%"><div class="track">{rider("", "9d")}</div>'
       '<progress value="4812" max="4812" aria-label="Sending progress">4,812 of 4,812 done</progress></div>')
body = body.replace(run, NEW)

CSS = ST.CSS + '''
  /* UX-75 (D-198): the cycling postie at the bar's leading edge, on the bar as its road. Decorative, aria-hidden. */
  .run--ride { padding-top: 0; }
  .track { position: relative; height: 5.5rem; }
  .rider { position: absolute; bottom: -6px; left: var(--p); width: 8rem; transform: translateX(-72%); }
  .rider img { display: block; width: 100%; height: auto; }
  .ride__ctl { display: flex; justify-content: flex-end; margin: var(--space-2xs) 0 0; }
  /* Nothing moves under reduced motion, so there's nothing to pause */
  @media (prefers-reduced-motion: reduce) { .ride__ctl { display: none; } }
  body[data-state="reduced"] .ride__ctl { display: none !important; }
  @media (max-width: 40rem) { .track { height: 4.25rem; } .rider { width: 6.25rem; } }'''

page('status-ride.html', 'Flu jab reminder, Oct 2026: sending status', 'The status page with the cycling postie as the sending animation (UX-75, D-198): sending, paused by the officer, couldn’t refresh, reduced motion, and sent.', STATES, '9b', body, CSS)

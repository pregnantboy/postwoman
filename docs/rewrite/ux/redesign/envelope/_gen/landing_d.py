"""UX-69 round 3, direction D (main, 2026-11-23): my top pick from the round-3 roll. A paper-cut scene at the foot of an HDB
block: the headline and sign-in on a notice taped to the wall, a bank of letterboxes, and the mascot posting letters into
three of them. One motion within 5 s: three letters leave the satchel, three flaps lift, the mascot waves. Still under
prefers-reduced-motion. Every number is an example and says so."""
from landing2 import HEAD, signin, BASE, N, TAG
from signedout import page
from mascot import SHEET as MSHEET, figure

STATES = ['count', 'nocount']
ROWS, COLS = 4, 6
TARGETS = {(0, 1): 0, (1, 3): 1, (2, 4): 2}  # box -> letter number
UNITS = [f'#{f:02d}-{u}' for f in (12, 11, 10, 9) for u in (101, 103, 105, 107, 109, 111)]
boxes = ''
for r in range(ROWS):
    for c in range(COLS):
        k = TARGETS.get((r, c))
        cls = f' box--hit" style="--n: {k}' if k is not None else ''
        boxes += f'<span class="box{cls}"><span class="box__flap"></span><span class="box__no">{UNITS[r * COLS + c]}</span></span>'
LETTER = '<svg class="fly__l" viewBox="0 0 24 16"><rect x=".75" y=".75" width="22.5" height="14.5" rx="1.5" fill="#fffcf6" stroke="#8a7e6b" stroke-width="1"/><path d="m1.5 1.5 10.5 7.5 10.5-7.5" fill="none" stroke="#8a7e6b" stroke-width="1"/><rect x="17" y="2.5" width="4.5" height="4.5" fill="#c8402a"/></svg>'
flies = ''.join(f'<span class="fly" style="--n: {i}">{LETTER}</span>' for i in range(3))
WINDOWS = ''.join('<span></span>' for _ in range(40))

D = f'''{HEAD}
<main id="main" class="pd">
  <div class="container">
    <section class="scene" aria-labelledby="pd-h">
      <div class="scene__sky" aria-hidden="true"></div>
      <div class="scene__block" aria-hidden="true"><div class="windows">{WINDOWS}</div></div>
      <div class="scene__wall" aria-hidden="true">
        <div class="boxes">{boxes}</div>
      </div>
      <p class="plate" data-show="count"><strong>{N}</strong> emails sent with Postman <span class="ex">Example</span></p>
      <div class="scene__ground" aria-hidden="true"></div>
      <div class="flies" aria-hidden="true">{flies}</div>
      <div class="guy pd__guy">{figure('wave')}</div>
      <div class="notice">
        <span class="tape tape--l" aria-hidden="true"></span><span class="tape tape--r" aria-hidden="true"></span>
        <h1 id="pd-h">{TAG}</h1>
        <p class="notice__sub">For Singapore public officers.</p>
        {signin('ed')}
      </div>
    </section>
  </div>
</main>'''

D_CSS = BASE + '''
  /* Stretches: a whole paper-cut scene as the page (DESIGN.md keeps illustration to the envelope); kraft ground, navy wall.
     Each layer is a cut sheet with a soft cast shadow, back to front: sky, block, letterbox wall, plate, ground, mascot, notice. */
  :root { --box: #d6dcea; --box-flap: #c3cbdf; --box-edge: rgb(20 32 69 / .25); --tape: rgb(223 201 164 / .85); }
  .pd { padding-block: var(--space-lg) var(--space-2xl); }
  .scene { position: relative; height: 600px; border-radius: var(--radius-card); overflow: clip; box-shadow: var(--shadow-card); }
  .scene > * { position: absolute; }
  .scene__sky { inset: 0; background: var(--color-accent-soft); }
  .scene__block { right: 24px; top: 28px; width: 620px; bottom: 60px; background: var(--color-paper-3); border-radius: 4px 4px 0 0; box-shadow: 0 3px 6px -2px var(--color-shadow); }
  .windows { position: absolute; left: 24px; right: 24px; top: 20px; display: grid; grid-template-columns: repeat(8, 1fr); gap: var(--space-sm) var(--space-md); }
  .windows span { height: 22px; border-radius: 2px; background: var(--color-paper); box-shadow: inset 0 2px 2px -1px var(--color-shadow); }
  .scene__wall { right: 40px; top: 230px; padding: var(--space-md); background: var(--color-accent); border-radius: 6px; box-shadow: 0 4px 8px -3px var(--color-shadow); }
  .boxes { display: grid; grid-template-columns: repeat(6, 72px); gap: var(--space-xs); perspective: 400px; }
  .box { position: relative; height: 56px; border-radius: 3px; background: var(--box); box-shadow: inset 0 -2px 0 var(--box-edge); }
  .box::after { content: ""; position: absolute; left: 14px; right: 14px; top: 16px; height: 5px; border-radius: 3px; background: var(--color-accent-hover); }
  .box__flap { position: absolute; left: 10px; right: 10px; top: 12px; height: 13px; border-radius: 2px; background: var(--box-flap); transform-origin: 50% 0; z-index: 1; }
  /* A posted letter's edge shows above the slot of each box that got one */
  .box--hit::before { content: ""; position: absolute; left: 22px; right: 22px; top: 8px; height: 10px; background: var(--color-paper-2); border-radius: 1px; box-shadow: 0 1px 1px var(--color-shadow); z-index: 0; }
  .box__no { position: absolute; left: 6px; bottom: 4px; font-size: 0.625rem; font-weight: 600; color: var(--color-accent-hover); letter-spacing: 0; }
  .plate { right: 40px; top: 548px; z-index: 2; padding: var(--space-2xs) var(--space-sm); background: var(--color-paper-2); border-radius: 3px; box-shadow: 0 2px 4px -1px var(--color-shadow); font-size: var(--text-sm); color: var(--color-ink-2); }
  .plate strong { color: var(--color-ink); font-size: var(--text-lg); letter-spacing: -0.02em; }
  .plate .ex { margin-left: var(--space-xs); }
  .scene__ground { left: 0; right: 0; bottom: 0; height: 64px; background: var(--color-kraft); box-shadow: 0 -2px 6px -3px var(--color-shadow); }
  .pd__guy { right: 470px; bottom: 26px; width: 250px; z-index: 3; }
  .guy .mascot { display: block; width: 100%; height: auto; }
  .flies { inset: 0; pointer-events: none; z-index: 4; }
  .fly { position: absolute; right: 437px; top: 422px; width: 24px; height: 16px; opacity: 0; }
  .fly__l { display: block; width: 24px; height: 16px; filter: drop-shadow(0 1px 1px var(--color-shadow)); }
  /* The notice: the headline and sign-in on a taped sheet, the front layer */
  .notice { left: 40px; top: 44px; width: 31rem; z-index: 5; padding: var(--space-xl) var(--space-xl) var(--space-lg); background: var(--color-paper-2); border-radius: 3px; transform: rotate(-1.2deg); box-shadow: 0 10px 20px -10px var(--color-shadow), 0 2px 4px -2px var(--color-shadow); display: grid; gap: var(--space-sm); }
  .notice h1 { font-size: 3.4rem; line-height: 0.95; letter-spacing: -0.035em; max-width: 11ch; }
  .notice__sub { font-size: var(--text-lg); color: var(--color-ink-2); margin-bottom: var(--space-xs); }
  .tape { position: absolute; top: -12px; width: 86px; height: 26px; background: var(--tape); box-shadow: 0 1px 2px var(--color-shadow); }
  .tape--l { left: 28px; transform: rotate(-6deg); } .tape--r { right: 28px; transform: rotate(5deg); }
  /* The one moment (4.6 s): three letters leave the satchel for three boxes, each flap lifts as its letter lands, then a wave */
  @media (prefers-reduced-motion: no-preference) {
    .fly { animation: pd-fly 900ms calc(300ms + var(--n) * 700ms) cubic-bezier(.4,0,.2,1) both; }
    .fly:nth-child(1) { --tx: 37px; --ty: -320px; } .fly:nth-child(2) { --tx: 197px; --ty: -256px; } .fly:nth-child(3) { --tx: 277px; --ty: -192px; }
    .box--hit::before { animation: pd-in 200ms calc(1100ms + var(--n) * 700ms) both; }
    @keyframes pd-in { from { opacity: 0; } }
    .box--hit .box__flap { animation: pd-flap 500ms calc(1050ms + var(--n) * 700ms) var(--ease-out) both; }
    .pd__guy .m-ra { animation: pd-wave 4.6s ease-in-out both; }
    @keyframes pd-fly { 0% { opacity: 0; transform: translate(0, 0) scale(.6); } 12% { opacity: 1; } 60% { transform: translate(calc(var(--tx) * .6), calc(var(--ty) * .85)) scale(1.1) rotate(-8deg); } 88% { opacity: 1; transform: translate(var(--tx), var(--ty)) scale(.8); } 100% { opacity: 0; transform: translate(var(--tx), calc(var(--ty) + 6px)) scale(.5); } }
    @keyframes pd-flap { 0%, 100% { transform: rotateX(0); } 40% { transform: rotateX(-70deg); } }
    @keyframes pd-wave { 0%, 58% { transform: rotate(-12deg); } 50% { transform: rotate(-12deg); } 66%, 82%, 98% { transform: rotate(-150deg); } 74%, 90% { transform: rotate(-118deg); } 100% { transform: rotate(-150deg); } }
  }
  @media (max-width: 75rem) { .scene__block { width: 540px; } .pd__guy { right: 430px; width: 210px; } .notice { width: 27rem; } .notice h1 { font-size: 2.9rem; } .fly { display: none; } }
  @media (max-width: 52rem) {
    .scene { height: auto; display: grid; padding: var(--space-md) var(--space-sm) 0; overflow: clip; }
    .scene > * { position: relative; inset: auto; right: auto; left: auto; top: auto; bottom: auto; }
    .scene__sky { position: absolute; inset: 0; }
    .notice { width: auto; transform: rotate(-1deg); padding: var(--space-lg) var(--space-md) var(--space-md); order: -1; margin-bottom: var(--space-lg); }
    .notice h1 { font-size: 2.3rem; }
    .scene__block { display: none; }
    .scene__wall { justify-self: end; padding: var(--space-xs); margin-right: var(--space-xs); }
    .boxes { grid-template-columns: repeat(4, 48px); gap: var(--space-2xs); }
    .box { height: 40px; } .box:nth-child(6n+5), .box:nth-child(6n+6) { display: none; }
    .box::after { left: 9px; right: 9px; top: 11px; height: 4px; } .box--hit::before { left: 14px; right: 14px; top: 5px; height: 8px; } .box__flap { left: 6px; right: 6px; top: 8px; height: 10px; } .box__no { font-size: 0.5rem; left: 4px; bottom: 2px; }
    .plate { order: 2; justify-self: stretch; margin: var(--space-xs) 0 var(--space-md); font-size: var(--text-xs); text-align: center; z-index: 4; }
    .pd__guy { order: 1; width: 120px; margin: calc(var(--space-2xl) * -1.2) 0 0 0; z-index: 3; }
    .scene__ground { order: 3; height: 24px; margin: 0 calc(var(--space-sm) * -1); }
    .fly { display: none; }
  }'''

page('landing/round-3/d-letterboxes.html', 'Email citizens, safely and at scale', 'Round 3, Direction D, Letterboxes: a paper-cut scene at the foot of an HDB block; the mascot posts letters into the letterboxes and waves.', STATES, 'count', MSHEET + D, D_CSS, root='../../')

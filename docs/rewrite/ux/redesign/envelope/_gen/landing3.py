"""UX-69 round 3 (human, 2026-11-23): the landing page with the paper-cut mascot as the hero. impeccable surface roll
seed:596580de9589d42c dealt structures 4, 7, 5 of the seven in landing/round-3/README.md: the mascot with round 2's postmark,
departures board and sorting run. One orchestrated motion each, CSS only, done within 5 s, still under reduced motion."""
import os
import landing2 as L2
from common import OUT
from signedout import page
from mascot import SHEET as MSHEET, figure

STATES = ['count', 'nocount']
os.makedirs(OUT + 'landing/round-3', exist_ok=True)


def put(body, anchor, html, before=True):
    assert body.count(anchor) == 1, anchor[:50]
    return body.replace(anchor, html + anchor if before else anchor + html)


# Shared motion: a step cycle that ends with the legs straight, and a wave that ends at the pose's own angle (-150deg).
STEP = '''  @media (prefers-reduced-motion: no-preference) {
    @keyframes m-step { 0%, 50%, 100% { transform: rotate(0); } 25% { transform: rotate(18deg); } 75% { transform: rotate(-18deg); } }
    @keyframes m-wave { 0%, 40% { transform: rotate(-12deg); } 55%, 75%, 95% { transform: rotate(-150deg); } 65%, 85% { transform: rotate(-118deg); } 100% { transform: rotate(-150deg); } }
    @keyframes m-wave-only { 0% { transform: rotate(-12deg); } 30%, 60%, 90% { transform: rotate(-150deg); } 45%, 75% { transform: rotate(-118deg); } 100% { transform: rotate(-150deg); } }
  }
  .guy .mascot { display: block; width: 100%; height: auto; }'''

# ---------------------------------------------------------------- A. Stamped (the roll's lead): walks in, stamps, waves
A = put(L2.A, '      <div class="pa__mark" aria-hidden="true">', f'      <div class="guy pa__guy">{figure("wave")}</div>\n')
A_CSS = L2.A_CSS + STEP + '''
  /* Stretch: the mascot stands on the page's ground line beside the postmark, as tall as the headline's three lines */
  .pa__guy { position: absolute; z-index: 2; right: 300px; top: 150px; width: 330px; }
  @media (prefers-reduced-motion: no-preference) {
    .pa__guy { animation: pa-in 1.6s cubic-bezier(.3,.7,.4,1) both; }
    .pa__guy .m-ll { animation: m-step 0.8s linear 2; } .pa__guy .m-rl { animation: m-step 0.8s linear 2 reverse; }
    .pa__guy .m-la { animation: m-step 0.8s linear 2 reverse; }
    .pa__guy .m-ra { animation: m-wave 4.4s ease-in-out both; }
    .pa__mark { animation-delay: 1.75s !important; }
    .pa__waves path { animation-delay: 2.1s !important; }
    @keyframes pa-in { from { transform: translateX(-420px); } }
  }
  @media (max-width: 60rem) { .pa__guy { right: 200px; top: 170px; width: 220px; } }
  @media (max-width: 40rem) { .pa__guy { right: auto; left: -8px; top: 0; width: 160px; } @media (prefers-reduced-motion: no-preference) { @keyframes pa-in { from { transform: translateX(-140px); } } } }'''

# ---------------------------------------------------------------- B. Departures: pops up over the board and waves at Sent
B = put(L2.B, '      </table>', f'\n      <div class="guy pb__guy">{figure("wave")}</div>', before=False)
B_CSS = L2.B_CSS + STEP + '''
  .board { position: relative; overflow: visible; padding-bottom: calc(var(--space-2xl) * 2 + var(--space-md)); }
  /* The mascot steps out of the board's lower edge, left of the sign-in stub, and greets the row that turned to Sent */
  .pb__guy { position: absolute; left: var(--space-xl); bottom: calc(var(--space-2xl) * -2.6); width: 240px; z-index: 2; }
  .legend { margin-top: calc(var(--space-2xl) * 2 + var(--space-md)); }
  @media (prefers-reduced-motion: no-preference) {
    .pb__guy { animation: pb-up 500ms 1.95s var(--ease-out) backwards; }
    .pb__guy .m-ra { animation: m-wave-only 2.2s 2.4s ease-in-out backwards; }
    @keyframes pb-up { from { transform: translateY(70px) scaleY(.2); opacity: 0; } }
  }
  @media (max-width: 40rem) { .board { padding-bottom: var(--space-xl); } .pb__guy { position: relative; left: auto; bottom: auto; width: 130px; margin: var(--space-md) auto var(--space-md); } .legend { margin-top: var(--space-2xl); } }'''

# ---------------------------------------------------------------- C. Sorting run: letters leave the satchel for the inbox
C = put(L2.C, '      <div class="track" aria-hidden="true">', f'      <div class="hub"><div class="guy pc__guy">{figure("stand")}</div>\n')
C = put(C, '      <figure class="inbox">', '</div>\n')
C_CSS = L2.C_CSS + STEP + '''
  /* Stretch: the mascot works the belt; letters leave its satchel and run to the inbox */
  .hub { display: grid; grid-template-columns: 150px minmax(0, 1fr); align-items: end; gap: 0; }
  .pc__belt { grid-template-columns: minmax(0, 1.2fr) minmax(16rem, 0.9fr) minmax(0, 1fr); }
  .pc__guy { width: 150px; margin-bottom: calc(var(--space-md) * -1); position: relative; z-index: 1; }
  .hub .track { margin-top: 0; margin-bottom: var(--space-lg); }
  @media (prefers-reduced-motion: no-preference) {
    .pc__guy .m-ra { animation: pc-hand 1s ease-in-out 2 both; }
    @keyframes pc-hand { 0%, 100% { transform: rotate(-8deg); } 50% { transform: rotate(-60deg); } }
  }
  @media (max-width: 40rem) { .pc__belt { grid-template-columns: minmax(0, 1fr); } .hub { grid-template-columns: 120px 2px; justify-content: center; gap: var(--space-md); align-items: center; } .pc__guy { width: 120px; margin: 0; } .hub .track { margin: 0; } }'''

for name, desc, body, css in [
    ('a-stamped', 'Round 3, Direction A, Stamped: the mascot walks in, stamps the giant postmark and waves.', A, A_CSS),
    ('b-departures', 'Round 3, Direction B, Departures: the mascot pops up over the board and waves as a row turns to Sent.', B, B_CSS),
    ('c-sorting-run', 'Round 3, Direction C, Sorting run: letters leave the mascot’s satchel for citizens’ inboxes; the bad rows stay behind.', C, C_CSS),
]:
    page(f'landing/round-3/{name}.html', 'Email citizens, safely and at scale', desc, STATES, 'count', MSHEET + body, css, root='../../')

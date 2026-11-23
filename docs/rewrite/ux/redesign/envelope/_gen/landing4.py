"""UX-69 landing round 4 (D-170, D-175): three new directions where the pop-up postie (mascot round 2, direction c) and its
world are the page, not a sticker on an earlier layout. Rounds 1 to 3's layouts are retired as bases.

  A  Pop-up book:   the first screen is an open pop-up book. The left page carries the headline and sign-in; on the right
                    page the street folds up (blocks, letterbox bank, the postie on a tab) and the postie waves.
  B  Void deck:     a full-width HDB letterbox bank in the pop-up card style; the sign-in is the door of one big letterbox
                    in the middle, and the postie posts letters into the slots beside it.
  C  Storyboard:    a paper-cut storyboard of one send, four pop-up panels after a title card (write, check the list, test,
                    send and track), each with the postie in a working pose.

Kept from every landing round: the tagline, sign-in in the first screen, the gov.sg masthead, Guide and Contact us, the
footer, and the optional counter (states count and nocount; F-90). The counter number is an example and says so.

The postie is the shipped pose file in <img> (hashed /assets file in the build, D-174), never inline, so the page adds no JS
and shares the cache with the app. Moving poses go through <picture> with their still twin (FE-142). Scenes are HTML and
CSS cut-paper layers; motion is CSS only, finite, done within 5 s, and absent under prefers-reduced-motion.
Legacy: legacy/frontend/src/components/landing/Landing.tsx (tagline, sign-in entry, counter)."""
import gzip
import os
import re
from common import OUT
from landing2 import HEAD, signin, BASE, N, TAG
from signedout import page

os.makedirs(OUT + 'landing/round-4', exist_ok=True)
STATES = ['count', 'nocount']
POSES = '../../mascot/round-2/c/poses'
MOVES = {'wave', 'carry', 'send'}


def pic(name, cls, w=160, h=200, eager=True):
    """The pose file; a moving pose swaps to its still twin under reduced motion. Decorative: alt=""."""
    if name == 'send':
        w, h = 220, 208
    load = '' if eager else ' loading="lazy"'
    img = f'<img class="{cls}" src="{POSES}/{name}{"-still" if name in MOVES else ""}.svg" alt="" width="{w}" height="{h}"{load}>'
    if name not in MOVES:
        return img
    return f'<picture><source srcset="{POSES}/{name}.svg" media="(prefers-reduced-motion: no-preference)">{img}</picture>'


COUNT = f'<p class="plate" data-show="count"><strong>{N}</strong> emails sent with Postman <span class="ex">Example</span></p>'

# Shared cut-paper language, matched to the pop-up postie: card with a darker cut face (thickness) and a long soft shadow
PAPER = '''
  :root { --cut: 1.3px 1.7px 0; --cast: 3px 5px 7px rgb(34 29 23 / .28); --kraft-deep: #c8b48e; --kraft-edge: #9c8c72; --navy-edge: #152040; --paper-edge: #b2b0ac; --cream: #f4ead6; }
  .pop { box-shadow: var(--cut) var(--edge, var(--kraft-edge)), var(--cast); }
  .postie img { display: block; width: 100%; height: auto; }
  .plate { padding: var(--space-2xs) var(--space-sm); background: var(--color-paper-2); border-radius: 3px; font-size: var(--text-sm); color: var(--color-ink-2); box-shadow: var(--cut) var(--paper-edge), var(--cast); }
  .plate strong { color: var(--color-ink); font-size: var(--text-lg); letter-spacing: -0.02em; }
  .plate .ex { margin-left: var(--space-xs); }
  .sub { font-size: var(--text-lg); color: var(--color-ink-2); }
  /* A flat that folds up from the page: hinged at its foot */
  .up { transform-origin: 50% 100%; }
  @media (prefers-reduced-motion: no-preference) {
    .up { animation: up 700ms calc(var(--d, 0) * 1ms) cubic-bezier(.2, .9, .3, 1.15) both; }
    @keyframes up { from { transform: perspective(600px) rotateX(82deg); } }
  }'''

# ============================================================================================ A. Pop-up book
blocks = ''.join(f'<div class="pa__blk pop up" style="--x: {x}%; --w: {w}%; --h: {h}%; --d: {d}; --edge: {e}"><i></i></div>'
                 for x, w, h, d, e in [(4, 18, 62, 200, 'var(--kraft-edge)'), (24, 22, 78, 320, '#8c7d63'), (60, 20, 70, 440, 'var(--kraft-edge)'), (80, 16, 54, 560, '#8c7d63')])
boxes_a = ''.join('<span></span>' for _ in range(12))
A = f'''{HEAD}
<main id="main" class="pa">
  <div class="container">
    <section class="book" aria-labelledby="pa-h">
      <div class="book__l">
        <h1 id="pa-h">{TAG}</h1>
        <p class="sub">For Singapore public officers.</p>
        {signin('ea')}
        {COUNT}
      </div>
      <div class="book__r" aria-hidden="true">
        {blocks}
        <div class="pa__bank pop up" style="--d: 700; --edge: var(--navy-edge)">{boxes_a}</div>
        <div class="pa__road pop up" style="--d: 820"></div>
        <div class="pa__guy postie up" style="--d: 1000">{pic('wave', 'pa__img')}</div>
      </div>
    </section>
  </div>
</main>'''

A_CSS = BASE + PAPER + '''
  /* The page is an open pop-up book on a kraft desk: left page print, right page the street folding up out of the gutter */
  .pa { background: var(--color-kraft); padding-block: var(--space-xl) var(--space-2xl); }
  .book { display: grid; grid-template-columns: 1fr 1fr; min-height: 34rem; border-radius: 6px; background: var(--color-paper-2);
    box-shadow: 0 2px 0 var(--paper-edge), 0 5px 0 #e9e1cf, 0 8px 0 var(--paper-edge), 0 24px 40px -14px rgb(34 29 23 / .45); }
  .book__l { display: grid; align-content: center; gap: var(--space-md); padding: var(--space-2xl) var(--space-xl);
    background: linear-gradient(to left, rgb(34 29 23 / .1), transparent 3.5rem); border-radius: 6px 0 0 6px; }
  .book__l h1 { font-size: var(--text-6xl); line-height: .95; letter-spacing: -0.04em; max-width: 10ch; }
  .book__l .plate { justify-self: start; }
  .book__r { position: relative; overflow: clip; border-radius: 0 6px 6px 0; background: linear-gradient(to right, rgb(34 29 23 / .12), transparent 3.5rem), var(--cream); }
  .book__r > * { position: absolute; }
  .pa__blk { left: var(--x); width: var(--w); bottom: 22%; height: var(--h); background: var(--color-kraft); border-radius: 3px 3px 0 0; }
  .pa__blk:nth-child(2n) { background: var(--color-kraft-2); }
  .pa__blk i { position: absolute; inset: 10% 14% 8%; background: repeating-linear-gradient(to bottom, var(--color-accent) 0 12px, transparent 12px 26px); opacity: .5;
    mask: repeating-linear-gradient(to right, #000 0 12px, transparent 12px 22px); }
  .pa__bank { left: 8%; right: 8%; bottom: 14%; height: 30%; display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; padding: 10px; background: var(--color-accent); border-radius: 4px; }
  .pa__bank span { background: #d6dcea; border-radius: 2px; box-shadow: inset 0 -2px 0 rgb(20 32 69 / .3); }
  .pa__road { left: 0; right: 0; bottom: 0; height: 16%; background: var(--kraft-deep); --edge: #8c7d63; }
  .pa__guy { right: 12%; bottom: 4%; width: 46%; max-width: 15rem; }
  @media (max-width: 52rem) {
    .book { grid-template-columns: 1fr; }
    .book__l { padding: var(--space-xl) var(--space-md) var(--space-lg); background: linear-gradient(to top, rgb(34 29 23 / .1), transparent 2.5rem); border-radius: 6px 6px 0 0; }
    .book__l h1 { font-size: var(--text-4xl); }
    .book__r { height: 22rem; background: linear-gradient(to bottom, rgb(34 29 23 / .12), transparent 2.5rem), var(--cream); border-radius: 0 0 6px 6px; }
    .pa__guy { width: 11rem; right: 6%; }
  }
  @media (max-width: 40rem) { .pa { padding-block: var(--space-md) var(--space-xl); } .book__l h1 { font-size: var(--text-3xl); } .book__r { height: 18rem; } .pa__guy { width: 9rem; } }'''

# ============================================================================================ B. Void deck
UNITS = [f'#{f:02d}-{u}' for f in (12, 11, 10, 9) for u in (101, 103, 105, 107, 109, 111, 113, 115)]
HIT = {2: 0, 13: 1, 21: 2}
def box(i):
    k = HIT.get(i)
    hit = f' box--hit" style="--n: {k}' if k is not None else ''
    return f'<span class="box{hit}"><b></b><small>{UNITS[i]}</small></span>'
left = ''.join(box(i) for i in range(16))
right = ''.join(box(i) for i in range(16, 32))
LTR = '<svg class="ltr" viewBox="0 0 24 16" aria-hidden="true"><rect x=".75" y=".75" width="22.5" height="14.5" rx="1.5" fill="#fffcf6" stroke="#8c7d63"/><path d="m1.5 1.5 10.5 7.5 10.5-7.5" fill="none" stroke="#8c7d63"/><rect x="17" y="2.5" width="4.5" height="4.5" fill="#c8402a"/></svg>'
B = f'''{HEAD}
<main id="main" class="pb">
  <section class="deck" aria-labelledby="pb-h">
    <div class="deck__pillar" aria-hidden="true"></div>
    <div class="deck__wall pop">
      <div class="bank" aria-hidden="true">{left}</div>
      <div class="door">
        <span class="door__slot" aria-hidden="true"></span>
        <h1 id="pb-h">{TAG}</h1>
        <p class="sub">For Singapore public officers.</p>
        {signin('eb')}
        <span class="door__no" aria-hidden="true">#01-POSTMAN</span>
      </div>
      <div class="bank" aria-hidden="true">{right}</div>
    </div>
    <div class="deck__floor" aria-hidden="true"></div>
    <div class="flies" aria-hidden="true">{''.join(f'<span class="fly" style="--n: {i}">{LTR}</span>' for i in range(3))}</div>
    <div class="pb__guy postie" aria-hidden="true">{pic('carry', 'pb__img')}</div>
    <div class="pb__count">{COUNT}</div>
  </section>
</main>'''

B_CSS = BASE + PAPER + '''
  /* The void deck of an HDB block: a full-width navy letterbox bank cut from card; the sign-in is the door of one big box */
  .pb { padding: 0; }
  .deck { position: relative; display: grid; justify-items: center; padding: var(--space-xl) var(--space-md) 7rem; background: var(--cream); overflow: clip; }
  .deck__pillar { position: absolute; left: 2%; top: 0; bottom: 4rem; width: 4rem; background: var(--color-kraft-2); box-shadow: var(--cut) var(--kraft-edge), var(--cast); }
  .deck__wall { --edge: var(--navy-edge); position: relative; z-index: 1; display: grid; grid-template-columns: 1fr minmax(0, 30rem) 1fr; gap: var(--space-sm); align-items: stretch;
    width: min(100%, 76rem); padding: var(--space-sm); background: var(--color-accent); border-radius: 6px; }
  .bank { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; align-content: start; }
  .box { position: relative; height: 64px; border-radius: 3px; background: #d6dcea; box-shadow: inset 0 -2px 0 rgb(20 32 69 / .3); }
  .box b { position: absolute; left: 22%; right: 22%; top: 16px; height: 5px; border-radius: 3px; background: var(--color-accent-hover); }
  .box small { position: absolute; left: 6px; bottom: 4px; font-size: .625rem; font-weight: 600; color: var(--color-accent-hover); }
  .box--hit::before { content: ""; position: absolute; left: 30%; right: 30%; top: 10px; height: 9px; background: var(--color-paper-2); border-radius: 1px; box-shadow: 0 1px 1px rgb(34 29 23 / .3); }
  /* The big box: paper door, a slot at the top, its unit number at the foot */
  .door { position: relative; display: grid; align-content: start; gap: var(--space-sm); padding: var(--space-2xl) var(--space-lg) var(--space-xl); background: var(--color-paper-2); border-radius: 4px; box-shadow: var(--cut) var(--paper-edge); }
  .door h1 { font-size: var(--text-5xl); line-height: .95; letter-spacing: -0.035em; max-width: 11ch; }
  .door__slot { position: absolute; left: 25%; right: 25%; top: var(--space-md); height: 8px; border-radius: 4px; background: var(--color-accent-hover); }
  .door__no { justify-self: end; margin-top: var(--space-sm); font-size: var(--text-xs); font-weight: 700; color: var(--color-muted); letter-spacing: .04em; }
  .deck__floor { position: absolute; left: 0; right: 0; bottom: 0; height: 7.5rem; background: var(--kraft-deep); box-shadow: 0 -2px 0 #8c7d63; }
  .pb__guy { position: absolute; z-index: 2; right: max(2%, calc(50% - 40rem)); bottom: 2.5rem; width: 13rem; }
  .pb__count { position: absolute; z-index: 2; left: max(var(--space-md), calc(50% - 37rem)); bottom: 2.75rem; }
  .flies { position: absolute; inset: 0; z-index: 3; pointer-events: none; }
  .fly { position: absolute; right: calc(max(2%, calc(50% - 40rem)) + 6.5rem); bottom: 9rem; width: 24px; opacity: 0; }
  .ltr { display: block; width: 24px; height: 16px; filter: drop-shadow(1px 2px 1px rgb(34 29 23 / .3)); }
  /* The one moment (about 3.6 s): three letters leave the satchel for three boxes in the right-hand bank */
  @media (prefers-reduced-motion: no-preference) {
    .fly { animation: fly 1s calc(300ms + var(--n) * 800ms) cubic-bezier(.4, 0, .2, 1) both; }
    .fly:nth-child(1) { --tx: -60px; --ty: -330px; } .fly:nth-child(2) { --tx: -180px; --ty: -250px; } .fly:nth-child(3) { --tx: -110px; --ty: -170px; }
    .box--hit::before { animation: land 200ms calc(1200ms + var(--n) * 800ms) both; }
    @keyframes land { from { opacity: 0; } }
    @keyframes fly { 0% { opacity: 0; transform: translate(0, 0) scale(.6); } 12% { opacity: 1; } 60% { transform: translate(calc(var(--tx) * .5), calc(var(--ty) * .9)) scale(1.15) rotate(-10deg); } 90% { opacity: 1; transform: translate(var(--tx), var(--ty)) scale(.8); } 100% { opacity: 0; transform: translate(var(--tx), calc(var(--ty) + 6px)) scale(.5); } }
  }
  @media (max-width: 75rem) { .deck__wall { grid-template-columns: 1fr minmax(0, 27rem) 1fr; } .bank { grid-template-columns: repeat(3, 1fr); } .box:nth-child(4n) { display: none; } .fly { display: none; } .box--hit::before { animation: none; } }
  @media (max-width: 52rem) {
    .deck { padding: var(--space-md) var(--space-sm) 10rem; }
    .deck__pillar { display: none; }
    .deck__wall { grid-template-columns: 1fr; padding: var(--space-xs); }
    .bank { grid-template-columns: repeat(4, 1fr); gap: 4px; } .box, .box:nth-child(4n) { display: block; height: 40px; } .box:nth-child(n+9) { display: none; } .box small { font-size: .5rem; }
    .box b { top: 10px; height: 4px; } .box--hit::before { top: 5px; height: 7px; }
    .door { padding: var(--space-xl) var(--space-md) var(--space-md); } .door h1 { font-size: var(--text-3xl); }
    .pb__guy { width: 9rem; right: var(--space-sm); bottom: 1.5rem; } .pb__count { position: relative; z-index: 2; left: auto; bottom: auto; justify-self: start; margin-top: var(--space-md); max-width: 11rem; } .deck__floor { height: 6rem; }
  }'''

# ============================================================================================ C. Storyboard
PANELS = [
    ('hero', 'Write it once', 'Add each person’s name and details from your list, and every email is their own.'),
    ('puzzled', 'Check the list', 'Addresses that can’t work are flagged before anything goes out.'),
    ('wave', 'Send a test', 'See it in your own inbox first, exactly as citizens will.'),
    ('send', 'Send and track', 'Send to thousands, then follow every delivery and bounce.'),
]
panels = ''.join(f'''<li class="pan pop up" style="--d: {500 + i * 450}">
          <span class="pan__n" aria-hidden="true">{i + 1}</span>
          <div class="pan__art postie{' pan__art--send' if p == 'send' else ''}" aria-hidden="true">{pic(p, 'pc__img', eager=False)}</div>
          <h2>{t}</h2><p>{d}</p>
        </li>''' for i, (p, t, d) in enumerate(PANELS))
C = f'''{HEAD}
<main id="main" class="pc">
  <div class="container">
    <section class="board" aria-labelledby="pc-h">
      <div class="title pop">
        <div class="title__copy">
          <h1 id="pc-h">{TAG}</h1>
          <p class="sub">For Singapore public officers.</p>
          {signin('ec')}
          {COUNT}
        </div>
        <div class="title__guy postie" aria-hidden="true">{pic('wave', 'pc__img')}</div>
      </div>
      <h2 class="board__h">One send, start to finish</h2>
      <ol class="strip">{panels}</ol>
    </section>
  </div>
</main>'''

C_CSS = BASE + PAPER + '''
  /* A storyboard pinned to kraft board: the title card, then four pop-up panels of one send, each with the postie at work */
  .pc { background: var(--color-kraft); padding-block: var(--space-xl) var(--space-2xl); }
  .board { display: grid; gap: var(--space-lg); }
  .title { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); align-items: end; gap: var(--space-lg); padding: var(--space-xl) var(--space-xl) 0; background: var(--color-paper-2); border-radius: 4px; --edge: var(--paper-edge); }
  .title__copy { display: grid; gap: var(--space-md); align-self: center; padding-bottom: var(--space-xl); }
  .title__copy h1 { font-size: var(--text-6xl); line-height: .95; letter-spacing: -0.04em; max-width: 11ch; }
  .title__copy .plate { justify-self: start; }
  .title__guy { width: min(100%, 17rem); justify-self: center; }
  .board__h { font-size: var(--text-2xl); letter-spacing: -0.02em; }
  .strip { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-md); counter-reset: none; }
  .pan { position: relative; display: grid; align-content: start; gap: var(--space-xs); padding: var(--space-md); background: var(--color-paper-2); border-radius: 4px; --edge: var(--paper-edge); }
  .pan:nth-child(2n) { transform: rotate(.6deg); } .pan:nth-child(2n+1) { transform: rotate(-.5deg); }
  .pan__n { position: absolute; left: var(--space-sm); top: var(--space-sm); display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 50%; background: var(--color-accent); color: var(--color-accent-ink); font-weight: 700; }
  .pan__art { height: 11rem; display: grid; place-items: end center; background: var(--cream); border-radius: 3px; box-shadow: inset 0 -1.75rem 0 var(--color-kraft-2); }
  .pan__art img { width: auto; height: 10rem; } .pan__art--send img { height: 10.5rem; }
  .pan h2 { font-size: var(--text-lg); margin-top: var(--space-xs); }
  .pan p { color: var(--color-ink-2); font-size: var(--text-sm); }
  /* Panels fold up in turn (.up, staggered by --d); each settles at its own slight tilt, the fold's end value */
  @media (max-width: 64rem) { .strip { grid-template-columns: repeat(2, minmax(0, 1fr)); } .title__copy h1 { font-size: var(--text-5xl); } }
  @media (max-width: 40rem) {
    .pc { padding-block: var(--space-md) var(--space-xl); }
    .title { grid-template-columns: 1fr; padding: var(--space-lg) var(--space-md) 0; }
    .title__copy { padding-bottom: 0; } .title__copy h1 { font-size: var(--text-3xl); }
    .title__guy { width: 10rem; }
    .strip { grid-template-columns: 1fr; }
    .pan__art { height: 9rem; } .pan__art img { height: 8.5rem; } .pan__art--send img { height: 9rem; }
  }'''

PAGES = [
    ('a-pop-up-book', 'Round 4, Direction A, Pop-up book: the first screen is an open pop-up book; the street folds up on the right page and the postie waves.', A, A_CSS),
    ('b-void-deck', 'Round 4, Direction B, Void deck: a full-width HDB letterbox bank; the sign-in is the door of one big letterbox and the postie posts letters beside it.', B, B_CSS),
    ('c-storyboard', 'Round 4, Direction C, Storyboard: a title card with the sign-in, then four pop-up panels of one send with the postie at work.', C, C_CSS),
]
for name, desc, body, css in PAGES:
    page(f'landing/round-4/{name}.html', 'Email citizens, safely and at scale', desc, STATES, 'count', body, css, root='../../')


def weights():
    """Gzip of each page's own markup and CSS (what the landing route ships besides the shared app CSS), and the poses it loads."""
    out = {}
    for name, _, body, css in PAGES:
        html = open(f'{OUT}landing/round-4/{name}.html').read()
        own = gzip.compress((body + css).encode(), 9)
        poses = sorted(set(re.findall(r'poses/([\w-]+\.svg)', html)))
        pb = {p: len(gzip.compress(open(f'{OUT}mascot/round-2/c/poses/{p}', 'rb').read(), 9)) for p in poses}
        out[name] = (len(own), pb)
    return out


if __name__ == '__main__':
    for k, (own, pb) in weights().items():
        print(k, 'scene markup+css', own, 'B gzip; poses', pb)


# ============================================================================================ compare.html
from common import FONT
INFO = {
    'a-pop-up-book': ('A', 'Pop-up book', 'The first screen is an open pop-up book on a kraft desk. The left page carries the headline and sign-in; on the right page the street folds up out of the gutter (four blocks, a letterbox bank, the road) and the postie pops up on a tab and waves.',
                      'Flats fold up in turn, then the postie (1.7 s); the wave runs to 2.7 s.'),
    'b-void-deck': ('B', 'Void deck', 'A full-width HDB letterbox bank cut from navy card. The sign-in is the door of one big letterbox in the middle, unit #01-POSTMAN, and the postie stands on the deck posting letters into the boxes beside it.',
                    'Three letters leave the satchel and land in three slots (3.0 s); the postie walks on the spot to 3.2 s.'),
    'c-storyboard': ('C', 'Storyboard', 'A storyboard pinned to kraft board. The title card holds the headline, sign-in and the postie; below it four pop-up panels tell one send: write it once, check the list, send a test, send and track, with the postie in a working pose in each.',
                     'Panels fold up one after another (2.55 s); the postie waves to 2.7 s and the letters orbit in panel 4 to 3.7 s.'),
}
W = weights()
secs = ''
for name, _, _, _ in PAGES:
    L, t, idea, motion = INFO[name]
    own, pb = W[name]
    secs += f'''
  <section class="dir" aria-labelledby="d-{L}">
    <div class="dir__head"><p class="dir__n" aria-hidden="true">{L}</p><div><h2 id="d-{L}">{t}</h2><p class="dir__idea">{idea}</p>
      <p class="dir__meta"><strong>Motion:</strong> {motion} Nothing moves under reduced motion.</p>
      <p class="dir__meta"><strong>Weight:</strong> scene markup and CSS {own / 1000:.1f} kB gzip, no JS; pose files {", ".join(f"{k} {v / 1000:.1f} kB" for k, v in pb.items())} (hashed assets, cached with the app).</p>
      <p><a class="link" href="{name}.html">Open the page</a> · <a class="link" href="{name}.html#nocount">without the counter</a></p></div></div>
    <div class="dir__shots">
      <figure><img src="shots/{name}-count-1280.jpg" alt="{t} at 1280 px wide, end of its motion"><figcaption>Desktop, 1280</figcaption></figure>
      <figure class="ph"><img src="shots/{name}-count-320.jpg" alt="{t} at 320 px wide"><figcaption>Phone, 320</figcaption></figure>
    </div>
  </section>'''
CMP = f'''<!doctype html>
<html lang="en-SG">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Landing round 4: the pop-up postie's world - Postman</title>
<meta name="description" content="D-170 landing round 4: three directions where the pop-up postie and its world are the page (pop-up book, void deck, storyboard).">
{FONT}
<link rel="stylesheet" href="../../app.css">
<style>
  .cmp {{ padding-block: var(--space-xl) var(--space-2xl); display: grid; gap: var(--space-2xl); }}
  .cmp h1 {{ font-size: var(--text-4xl); }} .cmp__lede {{ font-size: var(--text-lg); color: var(--color-ink-2); max-width: 64ch; margin-top: var(--space-xs); }}
  .dir {{ display: grid; gap: var(--space-md); padding-top: var(--space-xl); border-top: var(--rule-hair) solid var(--color-rule-2); }}
  .dir__head {{ display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-md); }}
  .dir__n {{ display: grid; place-items: center; width: 2.5rem; height: 2.5rem; border-radius: 50%; background: var(--color-accent); color: var(--color-accent-ink); font-weight: 700; font-size: var(--text-lg); }}
  .dir h2 {{ font-size: var(--text-3xl); }} .dir__idea {{ font-size: var(--text-lg); color: var(--color-ink-2); max-width: 66ch; margin-block: var(--space-xs); }}
  .dir__meta {{ font-size: var(--text-sm); color: var(--color-ink-2); max-width: 80ch; }}
  .dir__shots {{ display: grid; grid-template-columns: minmax(0, 1fr) 200px; gap: var(--space-md); align-items: start; }}
  .dir__shots figure {{ margin: 0; display: grid; gap: var(--space-2xs); }} .dir__shots img {{ display: block; width: 100%; height: auto; border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); }}
  .dir__shots figcaption {{ font-size: var(--text-sm); color: var(--color-muted); }}
  @media (max-width: 52rem) {{ .dir__shots {{ grid-template-columns: 1fr; }} .ph {{ max-width: 240px; }} .cmp h1 {{ font-size: var(--text-3xl); }} .dir h2 {{ font-size: var(--text-2xl); }} .dir__idea {{ font-size: var(--text-md); }} }}
</style>
</head>
<body>
<main id="main" class="container cmp">
  <div><h1>The pop-up postie’s world, three ways</h1><p class="cmp__lede">Landing round 4 (D-170). The postie picked in D-175 and its world are the page: the headline and sign-in sit inside the scene. Each direction is a real page; open it to see the motion. The shots show where the motion ends.</p></div>
  {secs}
</main>
</body>
</html>
'''
open(f'{OUT}landing/round-4/compare.html', 'w').write(CMP)

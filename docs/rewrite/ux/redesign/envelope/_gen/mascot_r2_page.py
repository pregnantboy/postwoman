"""mascot/round-2/compare.html (UX-69 round 2, D-173): the current flat carrier (option 0) beside three real paper-cut
directions. Every figure is an <img> of the shipped pose file, so the page proves the files are self-contained; animated
poses go through <picture> with a still twin (FE-142). Each direction gets its own torn-paper world for the landing crop.

Run after mascot_r2.py:  python3 mascot_r2_page.py"""
import gzip
from common import FONT
from landing2 import signin
from mascot_r2 import DIRS, POSES, OUT, tear, CREAM, CREAM2, KRAFT, KRAFT2, KRAFT3, SLATE, SLATE2, BROWN, NAVY, DEEP, INK, RED, gz

WORK = [('wave', 'Waving hello'), ('carry', 'Carrying letters'), ('puzzled', 'Puzzled'), ('rest', 'Resting')]
CUR = {'wave': 'wave', 'carry': 'walk', 'puzzled': 'puzzled', 'rest': 'sit'}   # option 0's files for the same four jobs
MOVES = {'wave', 'carry', 'walk', 'send'}


def pic(src_dir, name, cls, w=None):
    """An <img> of a pose file; animated ones swap to their still twin under reduced motion."""
    size = f' width="{w}" height="{round(w * 1.25)}"' if w else ''
    img = f'<img class="{cls}" src="{src_dir}/{name}.svg" alt=""{size}>'
    if name not in MOVES:
        return img
    still = img.replace(f'{name}.svg', f'{name}-still.svg')
    return (f'<picture><source srcset="{src_dir}/{name}.svg" media="(prefers-reduced-motion: no-preference)">'
            f'{still}</picture>')


def strip(pts, seed, fill, fibre=CREAM, extra=''):
    return f'<g{extra}><path d="{tear(pts, seed + 7, 1.4, 7, 2.2)}" fill="{fibre}"/><path d="{tear(pts, seed, 1.3, 7)}" fill="{fill}"/></g>'


# ---- each direction's world, as one inline SVG behind the crop (640 x 360, sliced to fit)
SH = '<filter id="{k}-ss" x="-5%" y="-20%" width="110%" height="150%"><feDropShadow dx="0" dy="{d}" stdDeviation="{b}" flood-color="#221d17" flood-opacity="{o}"/></filter>'


def world(k):
    f = f'filter="url(#{k}-ss)"'
    if k == 'a':   # torn kraft and cream strips, white fibre on the tears, one curled corner
        s = SH.format(k=k, d=2, b=2.5, o=.22)
        s += strip([(-20, -10), (660, -10), (660, 110), (-20, 130)], 1, KRAFT, extra=f' {f}')
        s += strip([(-20, 112), (660, 96), (660, 200), (-20, 214)], 2, CREAM2, extra=f' {f}')
        s += strip([(-20, 196), (660, 184), (660, 290), (-20, 300)], 3, KRAFT2, extra=f' {f}')
        s += strip([(-20, 284), (660, 276), (660, 380), (-20, 380)], 4, KRAFT3, extra=f' {f}')
        s += f'<path d="M640 96l-46 4 38 32z" fill="{CREAM}" {f}/><path d="M640 96l-46 4 38 32z" fill="{KRAFT2}" opacity=".5"/>'   # curl
        return s
    if k == 'b':   # collage: printed papers torn at angles
        s = SH.format(k=k, d=1.5, b=1.4, o=.25)
        s += (f'<pattern id="b-rule" width="10" height="9" patternUnits="userSpaceOnUse"><rect width="10" height="9" fill="{CREAM}"/><path d="M0 8.5h10" stroke="#b9c3df"/></pattern>'
              f'<pattern id="b-news" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="{KRAFT}"/><circle cx="2" cy="2" r="1" fill="{KRAFT3}"/></pattern>'
              f'<pattern id="b-air" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="16" height="16" fill="{CREAM}"/><rect width="4" height="16" fill="{RED}"/><rect x="8" width="4" height="16" fill="{SLATE2}"/></pattern>')
        s += strip([(-20, -10), (660, -10), (660, 150), (-20, 190)], 11, 'url(#b-rule)', extra=f' {f}')
        s += strip([(-20, 170), (660, 120), (660, 250), (-20, 290)], 12, 'url(#b-news)', extra=f' {f}')
        s += strip([(-20, 262), (660, 236), (660, 262), (-20, 290)], 13, 'url(#b-air)', extra=f' {f}')
        s += strip([(-20, 280), (660, 252), (660, 380), (-20, 380)], 14, SLATE, extra=f' {f}')
        return s
    # c: a pop-up book: stand-up flats with strong shadows on a page that folds at the gutter
    s = SH.format(k=k, d=6, b=4, o=.3)
    s += f'<rect width="640" height="360" fill="{CREAM2}"/>'
    s += f'<path class="gutter" d="M0 0h320v360H0z" fill="#221d17" opacity=".04"/>'
    blocks = [(350, 150, 60, 130, KRAFT2), (420, 100, 70, 180, KRAFT), (500, 70, 60, 210, KRAFT2), (570, 140, 60, 140, KRAFT3)]   # the right-hand page only: the left page carries the headline
    for x, y, w, h, c in blocks:
        s += f'<g {f}><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="3" fill="{c}"/>'
        s += ''.join(f'<rect x="{x + 10 + 22 * i}" y="{y + 14 + 26 * j}" width="12" height="14" fill="{NAVY}" opacity=".55"/>' for i in range(w // 26) for j in range(h // 34))
        s += '</g>'
    s += f'<g {f}><path d="M-10 280q170-30 330-8t340-6v120H-10z" fill="{KRAFT3}"/></g>'
    s += f'<g {f}><path d="M-10 316q200-24 340 0t330-4v60H-10z" fill="{NAVY}"/></g>'
    s += f'<path class="gutter" d="M320 0v360" stroke="#221d17" stroke-opacity=".18" stroke-width="2"/>'   # the book's fold
    return s


def world_svg(k):
    return f'<svg class="world" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">{world(k)}</svg>'


DESC = {
    'a': ('Kraft cut', 'Warm and chunky: a big-headed postie cut from smooth kraft, cream and slate papers, every piece casting a '
          'soft shadow on the one below, with a fleck of grain in the paper. Closest to the reference’s feel.'),
    'b': ('Torn collage', 'Playful and handmade: taller, and torn rather than cut, with a white fibre core along every tear, '
          'printed papers for the uniform (pinstripe shirt, dotted trousers, an airmail satchel) and a pinking-shear hem.'),
    'c': ('Pop-up', 'Solid and sculptural: a folded-card postie with visible paper thickness, a crease down the body and face, '
          'long strong shadows, standing on a pop-up tab in a pop-up-book street.'),
}
TAPES = [('Email only', -4), ('Test before you send', 3), ('Track every delivery', -2)]


def sizes_line(k):
    import os
    d = f'{OUT}/{k}/poses'
    g = lambda n: len(gzip.compress(open(f'{d}/{n}.svg', 'rb').read(), 9))
    parts = ', '.join(f'{t.split()[0].lower()} {g(p) / 1000:.1f}' for p, t in [('hero', 'Hero')] + WORK)
    line = f'Gzip per pose file, filters included: {parts} kB; sending sketch {g("send") / 1000:.1f} kB; filter and papers {gz(DIRS[k].filters)} B of that.'
    if k == 'c':   # D-175: the picked direction's moving files are filter-free (fullstack-engineer)
        line += ' The moving files (waving, carrying, sending) carry baked shadows and no filters; their still twins keep the blurred ones.'
    return line


sections = ''
# ---- option 0: the current flat carrier, from its own pose files
cur = '../poses'
poses0 = ''.join(f'<figure class="po"><div class="po__l">{pic(cur, CUR[p], "fig")}</div><div class="po__s">{pic(cur, CUR[p], "fig", 64)}</div><figcaption>{t}</figcaption></figure>' for p, t in WORK)
sections += f'''
  <section class="opt opt--0" aria-labelledby="o-0">
    <div class="opt__head">
      <div class="opt__hero">{pic(cur, 'wave', 'fig')}</div>
      <div>
        <p class="opt__n" aria-hidden="true">0</p><h2 id="o-0">Current (flat carrier, b97bba6)</h2>
        <p class="opt__why">For comparison: clean flat shapes on paper fasteners, navy on kraft. Reads well at 64 px, but looks printed rather than cut.</p>
        <p class="opt__size">Gzip per pose file: 1.2 to 1.5 kB.</p>
      </div>
    </div>
    <div class="poses">{poses0}</div>
  </section>'''

for i, (k, D) in enumerate(DIRS.items()):
    src = f'{k}/poses'
    name, why = DESC[k]
    poses = ''.join(f'<figure class="po"><div class="po__l">{pic(src, p, "fig")}</div><div class="po__s">{pic(src, p, "fig", 64)}</div><figcaption>{t}</figcaption></figure>' for p, t in WORK)
    tapes = ''.join(f'<span class="tape tape--{j}" style="--r: {r}deg">{t}</span>' for j, (t, r) in enumerate(TAPES))
    sections += f'''
  <section class="opt opt--{k}" aria-labelledby="o-{k}">
    <div class="opt__head">
      <div class="opt__hero">{pic(src, 'hero', 'fig')}</div>
      <div>
        <p class="opt__n" aria-hidden="true">{i + 1}</p><h2 id="o-{k}">{name}</h2>
        <p class="opt__why">{why}</p>
        <p class="opt__size">{sizes_line(k)}</p>
      </div>
    </div>
    <div class="poses">{poses}</div>
    <div class="town town--{k}">
      {world_svg(k)}
      <div class="town__copy"><h3 class="town__h">Email citizens, safely and at scale.</h3>{signin(f'e-{k}')}</div>
      <div class="town__guy">{pic(src, 'hero', 'fig')}</div>
      <div class="town__tapes">{tapes}</div>
    </div>
    <div class="pair">
      <div class="empty">
        <div class="empty__guy">{pic(src, 'rest', 'fig')}</div>
        <div><h3>No campaigns yet</h3><p>Your campaigns show up here once you create one.</p><button class="btn btn--primary btn--lg" type="button">Create campaign</button></div>
      </div>
      <div class="send">
        <div class="send__guy">{pic(src, 'send', 'fig')}</div>
        <p class="send__line"><strong>Sending</strong> 1,240 of 5,000 emails</p>
        <div class="send__bar" aria-hidden="true"><span></span></div>
      </div>
    </div>
  </section>'''

CSS = '''  .alt { padding-block: var(--space-xl) var(--space-2xl); display: grid; gap: var(--space-2xl); }
  .alt > div > h1 { font-size: var(--text-4xl); }
  .alt__lede { font-size: var(--text-lg); color: var(--color-ink-2); max-width: 64ch; margin-top: var(--space-xs); }
  .fig { display: block; width: 100%; height: auto; }
  .opt { display: grid; gap: var(--space-md); padding-top: var(--space-xl); border-top: var(--rule-hair) solid var(--color-rule-2); }
  .opt__head { display: grid; grid-template-columns: 17rem minmax(0, 1fr); gap: var(--space-xl); align-items: center; }
  .opt__hero { background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); padding: var(--space-sm); }
  .opt h2 { font-size: var(--text-3xl); }
  .opt__n { margin-bottom: var(--space-xs); font-weight: 700; display: inline-grid; place-items: center; width: 2.25rem; height: 2.25rem; border-radius: 50%; background: var(--color-accent); color: var(--color-accent-ink); font-size: var(--text-lg); }
  .opt__why { font-size: var(--text-lg); color: var(--color-ink-2); max-width: 56ch; margin-top: var(--space-xs); }
  .opt__size { font-size: var(--text-sm); color: var(--color-muted); margin-top: var(--space-xs); max-width: 70ch; }
  .poses { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-sm); }
  .po { margin: 0; display: grid; grid-template-columns: minmax(0, 1fr) 64px; gap: var(--space-xs); align-items: end; background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); padding: var(--space-sm); }
  .po__s { width: 64px; }
  .po figcaption { grid-column: 1 / -1; font-size: var(--text-sm); color: var(--color-ink-2); }
  /* Town-style landing crop: the character is the hero in a torn-paper world, the headline beside it, tape labels around */
  .town { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); min-height: 26rem; border-radius: var(--radius-card); overflow: clip; box-shadow: var(--shadow-card); isolation: isolate; }
  .world { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1; }
  .town__copy { display: grid; align-content: center; gap: var(--space-md); padding: var(--space-xl); }
  .town__h { font-size: var(--text-5xl); font-weight: 700; line-height: .95; letter-spacing: -0.035em; max-width: 11ch; }
  .town__copy .go { background: var(--color-paper-2); padding: var(--space-sm); border-radius: var(--radius-card); box-shadow: 0 3px 8px -4px var(--color-shadow); max-width: 30rem; }
  .town__guy { align-self: end; justify-self: center; width: 17rem; margin-bottom: var(--space-sm); }
  .town__tapes { position: absolute; right: var(--space-md); top: var(--space-md); display: grid; justify-items: end; gap: var(--space-xs); }
  .tape { display: inline-block; padding: var(--space-2xs) var(--space-sm); background: rgb(255 252 246 / .9); color: var(--color-ink); font-weight: 700; font-size: var(--text-sm); transform: rotate(var(--r)); box-shadow: 0 2px 3px -1px var(--color-shadow);
    clip-path: polygon(0 8%, 4% 0, 7% 10%, 11% 0, 89% 0, 93% 12%, 96% 0, 100% 10%, 100% 92%, 96% 100%, 92% 88%, 88% 100%, 12% 100%, 8% 90%, 4% 100%, 0 90%); }
  .town--b .tape { background: rgb(234 217 188 / .95); } .town--c .tape { background: var(--color-paper-2); box-shadow: 3px 5px 6px -2px var(--color-shadow); clip-path: none; border-radius: 2px; }
  .town--b .town__guy { width: 15rem; }
  /* Empty state and sending sketch, side by side */
  .pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--space-md); }
  .empty, .send { background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); padding: var(--space-lg); }
  .empty { display: grid; grid-template-columns: 8rem minmax(0, 1fr); gap: var(--space-lg); align-items: center; }
  .empty h3 { font-size: var(--text-2xl); } .empty p { color: var(--color-ink-2); margin-block: var(--space-2xs) var(--space-md); }
  .send { display: grid; justify-items: center; gap: var(--space-xs); }
  .send__guy { width: 15rem; }
  .send__line { font-size: var(--text-md); }
  .send__bar { width: 100%; max-width: 22rem; height: 8px; border-radius: 4px; background: var(--color-paper-3); overflow: clip; }
  .send__bar span { display: block; width: 25%; height: 100%; background: var(--color-accent); }
  @media (max-width: 52rem) { .opt__head { grid-template-columns: 10rem minmax(0, 1fr); gap: var(--space-md); } .poses { grid-template-columns: repeat(2, minmax(0, 1fr)); } .pair { grid-template-columns: minmax(0, 1fr); } .town { grid-template-columns: minmax(0, 1fr); } .town__h { font-size: var(--text-4xl); } .town__tapes { position: static; justify-items: start; padding: 0 var(--space-xl); order: 3; } .town__guy { width: 13rem; } .gutter { display: none; } }
  @media (max-width: 40rem) { .opt__head { grid-template-columns: minmax(0, 1fr); } .opt__hero { width: 12rem; } .poses { grid-template-columns: minmax(0, 1fr); } .po { grid-template-columns: minmax(0, 9rem) 64px; justify-content: space-between; } .alt > div > h1 { font-size: var(--text-3xl); } .opt h2 { font-size: var(--text-2xl); } .opt__why { font-size: var(--text-md); } .town__copy { padding: var(--space-lg) var(--space-md); } .town__h { font-size: var(--text-3xl); } .town__tapes { padding: 0 var(--space-md); } .go__row { flex-direction: column; } .empty { grid-template-columns: minmax(0, 1fr); } .empty__guy { width: 7rem; } .send__guy { width: 12rem; } }'''

html = f'''<!doctype html>
<html lang="en-SG">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mascot round 2: real paper-cut - Postman</title>
<meta name="description" content="UX-69 round 2 (D-173): the current flat carrier beside three real paper-cut directions (kraft cut, torn collage, pop-up), each in a hero pose, four working poses at large and 64 px, a landing crop, an empty state and a sending sketch.">
{FONT}
<link rel="stylesheet" href="../../app.css">
<style>
{CSS}
</style>
</head>
<body>
<main id="main" class="container alt">
  <div><h1>The postie, cut from real paper</h1><p class="alt__lede">Option 0 is today’s flat carrier. Options 1 to 3 rebuild the same letter carrier as cut paper three ways: chunky kraft pieces, torn collage, and a pop-up card. Each is shown in its hero pose, the four poses the app needs (large and at 64 px), a landing crop, an empty state and the sending moment. Every figure is the real pose file in an image tag.</p></div>
  {sections}
</main>
</body>
</html>
'''
open(f'{OUT}/compare.html', 'w').write(html)
print('compare.html', len(html), 'B; worlds gzip:', {k: gz(world(k)) for k in DIRS})

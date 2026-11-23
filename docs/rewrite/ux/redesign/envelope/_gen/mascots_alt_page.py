"""mascot/alternatives.html: five paper-cut mascots side by side for the human to choose from (UX-69 round 3)."""
from common import OUT, FONT
from mascot import SHEET
from mascots_alt import OPTIONS, POSES4, gz
from landing2 import signin

HERO = {'carrier': 'wave', 'otter': 'wave', 'kingfisher': 'carry', 'envelope': 'wave', 'plane': 'carry'}
SCENE_POSE = {'carrier': 'wave', 'otter': 'rest', 'kingfisher': 'carry', 'envelope': 'carry', 'plane': 'carry'}
# Each character's own small world for the landing sketch, cut-paper layers in CSS
SCENES = {
    'carrier': '<div class="sc-boxes">' + '<span></span>' * 12 + '</div><div class="sc-ground"></div>',
    'otter': '<div class="sc-bank"></div><div class="sc-water"></div><div class="sc-water sc-water--front"></div>',
    'kingfisher': '<div class="sc-roofs"><span></span><span></span><span></span><span></span></div>',
    'envelope': '<div class="sc-desk"></div><div class="sc-stack"><span></span><span></span><span></span></div>',
    'plane': '<div class="sc-blocks"><span></span><span></span><span></span><span></span><span></span></div>',
}

sections = ''
for i, (k, name, f, why) in enumerate(OPTIONS):
    poses = ''.join(f'<figure class="po"><div class="po__l">{f(pk)}</div><div class="po__s">{f(pk)}</div><figcaption>{t}</figcaption></figure>' for pk, t in POSES4)
    sizes = ', '.join(f'{t.split()[0].lower()} {gz(f(pk))} B' for pk, t in POSES4)
    sections += f'''
  <section class="opt" aria-labelledby="o-{k}">
    <div class="opt__head">
      <div class="opt__hero">{f(HERO[k])}</div>
      <div>
        <p class="opt__n" aria-hidden="true">{i + 1}</p><h2 id="o-{k}">{name}</h2>
        <p class="opt__why">{why}</p>
        <p class="opt__size">Gzip per pose: {sizes}. All share one 0.3 kB paper filter.</p>
      </div>
    </div>
    <div class="poses">{poses}</div>
    <div class="crop crop--{k}">
      <div class="crop__copy"><p class="crop__h">Email citizens, safely and at scale.</p>{signin(f'e-{k}')}</div>
      <div class="crop__scene" aria-hidden="true">{SCENES[k]}<div class="crop__guy">{f(SCENE_POSE[k])}</div></div>
    </div>
  </section>'''

CSS = '''  .alt { padding-block: var(--space-xl) var(--space-2xl); display: grid; gap: var(--space-2xl); }
  .alt > h1 { font-size: var(--text-4xl); }
  .alt__lede { font-size: var(--text-lg); color: var(--color-ink-2); max-width: 64ch; margin-top: var(--space-xs); }
  .mascot { display: block; width: 100%; height: auto; }
  .opt { display: grid; gap: var(--space-md); padding-top: var(--space-xl); border-top: var(--rule-hair) solid var(--color-rule-2); }
  .opt__head { display: grid; grid-template-columns: 15rem minmax(0, 1fr); gap: var(--space-xl); align-items: center; }
  .opt__hero { background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); padding: var(--space-sm); }
  .opt h2 { font-size: var(--text-3xl); }
  .opt__n { margin-bottom: var(--space-xs); font-weight: 700; display: inline-grid; place-items: center; width: 2.25rem; height: 2.25rem; border-radius: 50%; background: var(--color-accent); color: var(--color-accent-ink); font-size: var(--text-lg); letter-spacing: 0; }
  .opt__why { font-size: var(--text-lg); color: var(--color-ink-2); max-width: 52ch; margin-top: var(--space-xs); }
  .opt__size { font-size: var(--text-sm); color: var(--color-muted); margin-top: var(--space-xs); }
  .poses { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-sm); }
  .po { margin: 0; display: grid; grid-template-columns: minmax(0, 1fr) 64px; gap: var(--space-xs); align-items: end; background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); padding: var(--space-sm); }
  .po__s { width: 64px; }
  .po figcaption { grid-column: 1 / -1; font-size: var(--text-sm); color: var(--color-ink-2); }
  /* The landing sketch: headline and sign-in on paper, the character in a small world of its own */
  .crop { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); min-height: 21rem; border-radius: var(--radius-card); overflow: clip; box-shadow: var(--shadow-card); background: var(--color-paper-2); }
  .crop__copy { display: grid; align-content: center; gap: var(--space-md); padding: var(--space-lg) var(--space-xl); }
  .crop__h { font-size: var(--text-3xl); font-weight: 600; line-height: 1; letter-spacing: -0.03em; max-width: 14ch; }
  .go { display: grid; gap: var(--space-xs); } .go label { font-weight: 600; font-size: var(--text-sm); } .go__row { display: flex; gap: var(--space-xs); } .go__row .input { flex: 1; min-width: 0; }
  .crop__scene { position: relative; background: var(--color-accent-soft); overflow: clip; min-height: 15rem; }
  .crop__scene > * { position: absolute; }
  .crop__guy { width: 13rem; left: 50%; bottom: var(--space-sm); transform: translateX(-50%); }
  .sc-ground { left: 0; right: 0; bottom: 0; height: 2.5rem; background: var(--color-kraft); box-shadow: 0 -2px 4px -2px var(--color-shadow); }
  .sc-boxes { right: var(--space-lg); top: var(--space-lg); display: grid; grid-template-columns: repeat(4, 40px); gap: var(--space-2xs); padding: var(--space-xs); background: var(--color-accent); border-radius: 4px; box-shadow: 0 3px 6px -2px var(--color-shadow); }
  .sc-boxes span { height: 30px; border-radius: 2px; background: var(--color-accent-soft); }
  .crop--carrier .crop__guy { left: 32%; width: 15rem; bottom: 0; }
  .sc-bank { left: -10%; bottom: 3.5rem; width: 60%; height: 3rem; border-radius: 50% 50% 0 0; background: var(--color-kraft-2); box-shadow: 0 -2px 4px -2px var(--color-shadow); }
  .sc-water { left: 0; right: 0; bottom: 0; height: 5rem; background: var(--color-accent); border-radius: 40% 60% 0 0 / 12px 18px 0 0; box-shadow: 0 -2px 4px -2px var(--color-shadow); }
  .sc-water--front { height: 2.25rem; background: var(--color-accent-hover); z-index: 2; }
  .crop--otter .crop__guy { width: 26rem; bottom: -2.5rem; z-index: 1; }
  .sc-roofs { left: 0; right: 0; bottom: 0; display: flex; align-items: end; gap: var(--space-xs); }
  .sc-roofs span { flex: 1; height: 5rem; background: var(--color-paper-3); clip-path: polygon(0 40%, 50% 0, 100% 40%, 100% 100%, 0 100%); box-shadow: 0 -2px 4px -2px var(--color-shadow); }
  .sc-roofs span:nth-child(2n) { height: 7rem; background: var(--color-kraft); }
  .crop--kingfisher .crop__guy { bottom: 4rem; width: 16rem; }
  .sc-desk { left: 0; right: 0; bottom: 0; height: 3rem; background: var(--color-kraft-2); box-shadow: 0 -2px 4px -2px var(--color-shadow); }
  .sc-stack { right: 12%; bottom: 3rem; display: grid; gap: var(--space-2xs); }
  .sc-stack span { width: 70px; height: 12px; border-radius: 2px; background: var(--color-paper-2); box-shadow: 0 1px 2px var(--color-shadow); }
  .crop--envelope .crop__guy { left: 40%; bottom: 2rem; width: 15rem; }
  .sc-blocks { left: 0; right: 0; bottom: 0; display: flex; align-items: end; gap: var(--space-sm); padding: 0 var(--space-sm); }
  .sc-blocks span { flex: 1; height: 6rem; background: var(--color-paper-3); border-radius: 3px 3px 0 0; box-shadow: 0 -2px 4px -2px var(--color-shadow); background-image: linear-gradient(var(--color-paper) 0 0); background-size: 0 0; }
  .sc-blocks span:nth-child(2n) { height: 9rem; } .sc-blocks span:nth-child(3) { height: 11rem; background: var(--color-kraft); }
  .crop--plane .crop__guy { top: 0; bottom: auto; width: 20rem; }
  @media (max-width: 52rem) { .opt__head { grid-template-columns: 9rem minmax(0, 1fr); gap: var(--space-md); } .poses { grid-template-columns: repeat(2, minmax(0, 1fr)); } .crop { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 40rem) { .opt__head { grid-template-columns: minmax(0, 1fr); } .opt__hero { width: 11rem; } .poses { grid-template-columns: minmax(0, 1fr); } .po { grid-template-columns: minmax(0, 9rem) 64px; justify-content: space-between; } .crop__guy { width: 11rem !important; } .crop--otter .crop__guy, .crop--plane .crop__guy { width: 16rem !important; } .alt > h1 { font-size: var(--text-3xl); } .opt h2 { font-size: var(--text-2xl); } .opt__why { font-size: var(--text-md); } .crop__copy { padding: var(--space-lg) var(--space-md); } .crop__h { font-size: var(--text-2xl); } .go__row { flex-direction: column; } }'''

html = f'''<!doctype html>
<html lang="en-SG">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mascot alternatives - Postman</title>
<meta name="description" content="Five paper-cut mascots to choose from (UX-69 round 3): letter carrier, otter postie, kingfisher courier, envelope, paper plane; each in four working poses at large and 64 px, and in a landing sketch.">
<meta name="states" content="compare">
{FONT}
<link rel="stylesheet" href="../app.css">
<style>
{CSS}
</style>
</head>
<body data-default="compare">
{SHEET}
<main id="main" class="container alt">
  <div><h1>Pick a mascot</h1><p class="alt__lede">Five characters cut from the same paper and palette. Each one is shown in the four poses the app needs, at 64 px, and in a sketch of the landing page.</p></div>
  {sections}
</main>
</body>
</html>
'''
open(OUT + 'mascot/alternatives.html', 'w').write(html)

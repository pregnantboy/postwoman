"""UX-69 round 3: the mascot's model sheet and a preview of where it goes in the app (mascot/model-sheet.html,
mascot/in-app.html). The artwork is mascot.py's; these pages only lay it out."""
import os
from common import OUT, FONT
from common import BAR, FOOT, nav
from mascot import SHEET, figure, POSES, gz

os.makedirs(OUT + 'mascot', exist_ok=True)
HEAD = f'''<!doctype html>
<html lang="en-SG">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{title}} - Postman</title>
<meta name="description" content="{{desc}}">
<meta name="states" content="{{states}}">
{FONT}
<link rel="stylesheet" href="../app.css">
<style>
{{css}}
</style>
</head>
<body data-default="{{default}}">'''
WALK = '''  /* The walk: legs and arms swing on their fasteners, the body bobs. Off under reduced motion. */
  @media (prefers-reduced-motion: no-preference) {
    .walking .m-ll { animation: m-swing 0.6s ease-in-out infinite alternate; }
    .walking .m-rl { animation: m-swing 0.6s ease-in-out infinite alternate-reverse; }
    .walking .m-la { animation: m-swing 0.6s ease-in-out infinite alternate-reverse; }
    .walking .m-ra { animation: m-swing 0.6s ease-in-out infinite alternate; }
    .walking > g { animation: m-bob 0.3s ease-in-out infinite alternate; }
    @keyframes m-swing { from { transform: rotate(-18deg); } to { transform: rotate(18deg); } }
    @keyframes m-bob { to { transform: translateY(-2px); } }
  }'''

# ---------------------------------------------------------------- model sheet
USES = [
    ('stand', 'Standing', 'The base pose; every other pose turns its pins from here.'),
    ('wave', 'Waving hello', 'Landing page, sign-in.'),
    ('walk', 'Walking with the satchel', 'Sending: walks along the progress bar.'),
    ('post', 'Posting a letter', 'Sent: drops the letter in the slot, once.'),
    ('sit', 'Sitting on a parcel', 'Empty states: no campaigns, no lists, no keys.'),
    ('puzzled', 'Puzzled', 'Errors and the 404 page.'),
    ('protect', 'Holding a locked letter', 'Password-protected email and the citizen’s password page.'),
]
LAYERS = [('1', 'Props behind', 'post slot, parcel'), ('2', 'Legs', 'turn at the hips'), ('3', 'Back arm', 'turns at the shoulder'),
          ('4', 'Jacket', 'fixed'), ('5', 'Satchel strap and bag', 'fixed; the bag flap can lift'), ('6', 'Head', 'neck, face, hair; tilts at the neck'),
          ('7', 'Cap', 'rides on the head'), ('8', 'Front arm', 'turns at the shoulder'), ('9', 'Props in hand', 'letter, lock, question mark')]
PAL = [('Kraft', 'var(--color-kraft)', 'face, hands, satchel'), ('Kraft rule', 'var(--color-kraft-2)', 'neck, strap, flap, fasteners'), ('Navy', 'var(--color-accent)', 'cap, jacket, arms'),
       ('Navy deep', 'var(--color-accent-hover)', 'brim, trousers'), ('Ink', 'var(--color-ink)', 'eyes, smile, shoes'), ('Ink 2', 'var(--color-ink-2)', 'hair'),
       ('Paper', 'var(--color-paper-2)', 'collar, letter, badge'), ('Stamp red', 'var(--color-stamp)', 'badge, satchel button, cheeks at 35%')]

sizes = ''.join(f'<tr><th scope="row">{t}</th><td class="n">{gz(figure(k))} B</td></tr>' for k, t, _ in USES)
poses = ''.join(f'''<figure class="pose"><div class="pose__big">{figure(k)}</div><div class="pose__small">{figure(k, 64)}<span>64 px</span></div>
      <figcaption><strong>{t}</strong>{u}</figcaption></figure>''' for k, t, u in USES)
layers = ''.join(f'<li><span class="n">{n}</span><strong>{a}</strong> {b}</li>' for n, a, b in LAYERS)
pal = ''.join(f'<li><span class="chip-sw" style="background:{c}"></span><strong>{n}</strong> <span class="muted">{u}</span></li>' for n, c, u in PAL)
PINS = ''.join(f'<circle cx="{x}" cy="{y}" r="4.5"/>' for x, y in [(34, 78), (86, 78), (53, 124), (67, 124), (60, 64)])

sheet_body = f'''{SHEET}
<main id="main" class="container ms">
  <h1>Postman mascot</h1>
  <p class="lede">A letter carrier cut from paper and pinned at the joints, so every pose is the same pieces turned on their pins.</p>
  <section class="views" aria-labelledby="v-h">
    <h2 id="v-h">Front and three-quarter</h2>
    <div class="views__row">
      <figure class="view">{figure('stand')}<svg class="pins" viewBox="-10 0 150 170" aria-hidden="true">{PINS}</svg><figcaption>Front, with the five fasteners</figcaption></figure>
      <figure class="view">{figure('stand', view='34')}<figcaption>Three-quarter</figcaption></figure>
      <div class="notes">
        <h3>Construction, back to front</h3>
        <ol class="layers">{layers}</ol>
        <h3>Palette (Envelope, nothing new)</h3>
        <ul class="pal">{pal}</ul>
      </div>
    </div>
  </section>
  <section aria-labelledby="p-h">
    <h2 id="p-h">Poses, large and at 64 px</h2>
    <div class="poses">{poses}</div>
  </section>
  <section class="sz" aria-labelledby="s-h">
    <h2 id="s-h">Size</h2>
    <p>One symbol sheet of parts, {gz(SHEET)} B gzip, shared by every pose. Each pose on top of it:</p>
    <div class="table-card"><table class="tbl"><caption class="visually-hidden">Gzip size of each pose, without the shared sheet</caption><tbody>{sizes}</tbody></table></div>
  </section>
</main>'''

SHEET_CSS = '''  .ms { padding-block: var(--space-xl) var(--space-2xl); display: grid; gap: var(--space-2xl); }
  .ms h1 { font-size: var(--text-4xl); }
  .lede { font-size: var(--text-lg); color: var(--color-ink-2); max-width: 60ch; margin-top: var(--space-xs); }
  .ms h2 { font-size: var(--text-2xl); margin-bottom: var(--space-md); }
  .ms h3 { font-size: var(--text-lg); margin: 0 0 var(--space-xs); }
  .views__row { display: grid; grid-template-columns: 18rem 18rem minmax(0, 1fr); gap: var(--space-xl); align-items: start; }
  .view { position: relative; margin: 0; background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); padding: var(--space-md); }
  .view .mascot, .view .pins { display: block; width: 100%; height: auto; }
  .view .pins { position: absolute; inset: var(--space-md); width: calc(100% - 2 * var(--space-md)); fill: none; stroke: var(--color-stamp); stroke-width: 1.5; stroke-dasharray: 2 2; }
  .view figcaption { margin-top: var(--space-xs); font-size: var(--text-sm); color: var(--color-muted); text-align: center; }
  .layers { list-style: none; padding: 0; margin: 0 0 var(--space-lg); display: grid; gap: var(--space-2xs); font-size: var(--text-sm); }
  .layers .n { display: inline-grid; place-items: center; width: 1.5rem; height: 1.5rem; margin-right: var(--space-xs); border-radius: 50%; background: var(--color-accent-soft); color: var(--color-accent); font-weight: 700; font-size: var(--text-xs); }
  .pal { list-style: none; padding: 0; margin: 0; display: grid; gap: var(--space-2xs); font-size: var(--text-sm); }
  .chip-sw { display: inline-block; width: 1rem; height: 1rem; border-radius: 3px; border: var(--rule-hair) solid var(--color-rule-2); vertical-align: -3px; margin-right: var(--space-xs); }
  .poses { display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: var(--space-md); }
  .pose { margin: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-sm); align-items: end; background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); padding: var(--space-md); }
  .pose__big .mascot { display: block; width: 100%; height: auto; max-height: 14rem; }
  .pose__small { display: grid; justify-items: center; gap: var(--space-2xs); font-size: var(--text-xs); color: var(--color-muted); }
  .pose figcaption { grid-column: 1 / -1; font-size: var(--text-sm); color: var(--color-ink-2); }
  .pose figcaption strong { display: block; color: var(--color-ink); font-size: var(--text-md); }
  .sz .table-card { max-width: 26rem; }
  .n { text-align: right; }
  @media (max-width: 60rem) { .views__row { grid-template-columns: 1fr 1fr; } .notes { grid-column: 1 / -1; } }
  @media (max-width: 40rem) { .views__row { grid-template-columns: 1fr; } .ms h1 { font-size: var(--text-3xl); } }'''

html = HEAD.format(title='Mascot model sheet', desc='The Postman mascot (UX-69 round 3): paper-cut construction, front and three-quarter views, and the poses for the app, large and at 64 px.', states='sheet', default='sheet', css=SHEET_CSS) + '\n' + sheet_body + '\n</body>\n</html>\n'
open(OUT + 'mascot/model-sheet.html', 'w').write(html)

# ---------------------------------------------------------------- in-app preview
inapp_body = f'''{SHEET}
{BAR.replace('{inert}', '').replace('{nav}', nav('campaigns'))}
<main id="main" class="container ia">
  <h1 class="visually-hidden">Where the mascot goes</h1>
  <section class="ia__panel" aria-label="Sending">
    <h2 class="ia__tag">Status page, sending</h2>
    <p class="ia__h">Sending: 1,250 of 4,812 done</p>
    <div class="ia__run" style="--p: 26%">
      <div class="ia__walker">{figure('walk', 56, extra_cls='walking')}</div>
      <progress max="4812" value="1250" aria-label="Sending progress">1,250 of 4,812 done</progress>
    </div>
    <p>You can leave this page. Sending carries on.</p>
  </section>
  <section class="ia__panel ia__empty" aria-label="No campaigns yet">
    <h2 class="ia__tag">Campaign list, first use</h2>
    <div class="ia__row">{figure('sit', 150)}<div><p class="ia__h">No campaigns yet</p><button class="btn btn--primary btn--lg" type="button">Create campaign</button></div></div>
  </section>
  <section class="ia__panel" aria-label="Page not found">
    <h2 class="ia__tag">404</h2>
    <div class="ia__row">{figure('puzzled', 150)}<div><p class="ia__h">Page not found</p><p>Check the address, or go to the <a class="link" href="#">home page</a>.</p></div></div>
  </section>
  <section class="ia__panel" aria-label="Sent">
    <h2 class="ia__tag">Status page, the moment it’s sent</h2>
    <div class="ia__row">{figure('post', 150, extra_cls='posting')}<div><p class="ia__h">Sent to 4,812 of 4,812</p><p class="muted">Plays once when the run turns Sent on an open page, beside the postmark.</p></div></div>
  </section>
</main>
{FOOT.replace('{inert}', '')}'''

INAPP_CSS = WALK + '''
  .ia { padding-block: var(--space-xl); display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-lg); }
  .ia__panel { background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); padding: var(--space-lg); display: grid; gap: var(--space-sm); align-content: start; }
  .ia__tag { font-size: var(--text-sm); font-weight: 400; letter-spacing: 0; color: var(--color-muted); }
  .ia__h { font-weight: 600; }
  .ia__h { font-size: var(--text-2xl); letter-spacing: -0.02em; }
  .ia__row { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-lg); align-items: center; }
  .ia__row .btn { margin-top: var(--space-sm); }
  .ia__run { position: relative; padding-top: var(--space-2xl); }
  .ia__walker { position: absolute; bottom: 4px; left: calc(var(--p) - 28px); }
  progress { appearance: none; width: 100%; height: 8px; border: 0; border-radius: 4px; background: var(--color-rule); overflow: hidden; }
  progress::-webkit-progress-bar { background: var(--color-rule); } progress::-webkit-progress-value { background: var(--color-accent); } progress::-moz-progress-bar { background: var(--color-accent); }
  /* Sent: the arm drops the letter into the slot, once */
  @media (prefers-reduced-motion: no-preference) {
    .posting .m-ra { animation: m-post 900ms 300ms var(--ease-out) both; }
    @keyframes m-post { from { transform: rotate(-150deg); } }
  }
  @media (max-width: 52rem) { .ia { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 40rem) { .ia__row { grid-template-columns: minmax(0, 1fr); justify-items: start; } .ia__row .mascot { width: 110px; height: auto; } }'''

html = HEAD.format(title='Mascot in the app', desc='Preview of the mascot in the app (UX-69 round 3): walking along the sending progress bar, sitting on a parcel for an empty campaign list, puzzled on the 404 page, posting a letter at Sent.', states='preview', default='preview', css=INAPP_CSS) + '\n' + inapp_body + '\n</body>\n</html>\n'
open(OUT + 'mascot/in-app.html', 'w').write(html)

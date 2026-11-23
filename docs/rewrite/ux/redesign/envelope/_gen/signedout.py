"""The signed-out shell (DESIGN.md Shell: gov.sg masthead, one centred column, compact footer), for signin.html and
errors.html. Masthead copy from shell.tsx (legacy/frontend/src/components/landing/banner/Banner.tsx)."""
from common import OUT, FONT, MARK, SWITCH, FOOT, BAR

CREST = '<img src="../../../../../apps/web/public/email/sg-crest-red-32.png" width="16" height="16" alt="">'
MASTHEAD = f'''<header class="masthead"{{show}}>
  <div class="container"><span class="masthead__id">{CREST}A Singapore Government Agency Website</span>
    <button class="masthead__how" type="button" aria-expanded="false" aria-controls="masthead-panel">How to identify <span aria-hidden="true">▾</span></button></div>
</header>'''

CSS = '''  /* gov.sg masthead colours: gov.sg's spec, not ours (shell.tsx:69) */
  :root { --gov-masthead: #f0f0f0; --gov-masthead-ink: #333; }
  .masthead { background: var(--gov-masthead); color: var(--gov-masthead-ink); font-size: 0.8125rem; }
  .masthead .container { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2xs) var(--space-xs); min-height: 28px; }
  .masthead__id { display: inline-flex; align-items: center; gap: var(--space-xs); }
  .masthead__id img { width: 16px; height: 16px; }
  .masthead__how { min-height: 24px; border: 0; background: none; padding: 0; color: var(--color-accent); text-decoration: underline; text-underline-offset: 0.2em; cursor: pointer; font-size: inherit; }
  .so { display: grid; place-items: center; min-height: calc(100dvh - 28px - 64px); padding: var(--space-lg) var(--space-md); }
  .so__col { width: min(100%, 28rem); display: grid; gap: var(--space-md); }
  .so__mark { justify-self: center; font-size: var(--text-xl); }
  .so__mark .mark { width: 45px; height: 32px; }
  /* Card paper with the compose sheet's 6 px kraft edge (D-133 (1)); a rule, no shadow */
  .card { position: relative; background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); padding: var(--space-xl) var(--space-xl) var(--space-lg); }
  .card::before { content: ""; position: absolute; inset: 0 0 auto; height: 6px; border-radius: var(--radius-card) var(--radius-card) 0 0; background: var(--color-kraft); }
  .card h1 { font-size: var(--text-2xl); margin-bottom: var(--space-md); }
  .so .footer { margin-top: 0; }
  @media (max-width: 40rem) { .card { padding: var(--space-lg) var(--space-md) var(--space-md); } }'''


def page(name, title, desc, states, default, body, css='', shells=None, masthead=MASTHEAD, font=FONT, root=''):
    """shells: {'out': states with the masthead, 'in': states with the signed-in bar}; default all signed out.
    masthead, font: the plain-HTML unsubscribe page passes its own (a <details> masthead, no web font).
    root: '../' for a page one folder down (landing/)."""
    masthead = masthead.replace('src="../', f'src="{root}../')
    shells = shells or {'out': states, 'in': []}
    show = lambda sts: f' data-show="{" ".join(sts)}"' if sts != states else ''
    bar = BAR.replace('{inert}', show(shells['in'])) if shells['in'] else ''
    html = f'''<!doctype html>
<html lang="en-SG">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} - Postman</title>
<meta name="description" content="{desc}">
<meta name="states" content="{' '.join(states)}">
{font}
<link rel="stylesheet" href="./{root}app.css">
<style>
{CSS}
{css}
</style>
</head>
<body data-default="{default}">
<a class="skip" href="#main">Skip to main content</a>
{masthead.replace('{show}', show(shells['out'])) if shells['out'] else ''}
{bar}
{body}
{FOOT.replace('{inert}', '')}
{SWITCH}
</body>
</html>
'''
    open(OUT + name, 'w').write(html)

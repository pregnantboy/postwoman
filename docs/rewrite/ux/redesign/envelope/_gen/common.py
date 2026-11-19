import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..') + '/'

MARK = '<svg class="mark" viewBox="0 0 56 40" aria-hidden="true"><rect x="3" y="6" width="26" height="30" rx="1" style="fill: var(--color-stamp)"/><rect x="3" y="6" width="26" height="30" rx="1" fill="none" style="stroke: var(--color-paper)" stroke-width="3" stroke-dasharray="0 4.35" stroke-linecap="round"/><path d="M9 15h14v11H9z m0 0 7 6 7-6" fill="none" style="stroke: var(--color-paper-2)" stroke-width="2" stroke-linejoin="round"/><circle cx="31" cy="15" r="10" fill="none" style="stroke: var(--color-accent)" stroke-width="2.5"/><path d="M43 10c2-1.6 4 1.6 6 0s4 1.6 6 0M43 15c2-1.6 4 1.6 6 0s4 1.6 6 0M43 20c2-1.6 4 1.6 6 0s4 1.6 6 0" fill="none" style="stroke: var(--color-accent)" stroke-width="2" stroke-linecap="round"/></svg>'
WARN = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 15 14H1z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 6v4M8 11.5v1.2" stroke="currentColor" stroke-width="1.6"/></svg>'
INFO = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 7v4.5M8 4.5v1.2" stroke="currentColor" stroke-width="1.4"/></svg>'
CHECK = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8.5 3 3 7-7" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>'
SEND = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8 14 2l-4 12-2.5-5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>'
PREV = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
NEXT = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
SPIN = '<span class="spinner" aria-hidden="true"></span>'

FONT = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..700&display=swap" rel="stylesheet">'

BAR = f'''<header class="bar"{{inert}}>
  <div class="container">
    <a class="wordmark" href="list.html">{MARK}Postman</a>
    <nav aria-label="Main">{{nav}}</nav>
    <div class="who"><span>officer@example.gov.sg</span><a class="link" href="#">Sign out</a></div>
  </div>
</header>'''

FOOT = '''<footer class="footer"{inert}>
  <div class="container">
    <a href="#">Contact us</a><a href="#">Terms of Use</a><a href="#">Privacy Policy</a><a href="#">Report Vulnerability</a>
    <span class="built">Built by Open Government Products</span>
  </div>
</footer>'''

SWITCH = '''<script>
  const s = location.hash.slice(1) || document.body.dataset.default;
  document.body.dataset.state = s;
  document.querySelectorAll('[data-show]').forEach((e) => { e.hidden = !e.dataset.show.split(' ').includes(s); });
  document.querySelectorAll('[data-hide]').forEach((e) => { if (e.dataset.hide.split(' ').includes(s)) e.hidden = true; });
  const b = JSON.parse(document.body.dataset.behind || '{}')[s] || 'ready';
  document.querySelectorAll('[data-bshow]').forEach((e) => { e.hidden = !e.dataset.bshow.split(' ').includes(b); });
  document.querySelectorAll('[data-bhide]').forEach((e) => { if (e.dataset.bhide.split(' ').includes(b)) e.hidden = true; });
</script>'''


NAV = [('campaigns', 'list.html', 'Campaigns'), ('lists', 'lists.html', 'Mailing lists'), ('keys', 'api-keys.html', 'API keys')]


def nav(current):
    cur = ' aria-current="page"'
    return ''.join(f'<a href="{h}"{cur if k == current else ""}>{t}</a>' for k, h, t in NAV)


def page(name, title, desc, states, default, body, css='', inert_shell=False, skip=True, body_attrs='', current='campaigns'):
    inert = ' inert' if inert_shell else ''
    html = f'''<!doctype html>
<html lang="en-SG">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} - Postman</title>
<meta name="description" content="{desc}">
<meta name="states" content="{' '.join(states)}">
{FONT}
<link rel="stylesheet" href="./app.css">
<style>
{css}
</style>
</head>
<body data-default="{default}"{body_attrs}>
{'<a class="skip" href="#main">Skip to main content</a>' if skip and not inert_shell else ''}
{BAR.replace('{inert}', inert).replace('{nav}', nav(current))}
{body}
{FOOT.replace('{inert}', inert)}
{SWITCH}
</body>
</html>
'''
    open(OUT + name, 'w').write(html)


def env_from(sender=True):
    if sender:
        return '''<dl class="envelope__from">
            <dt>From</dt><dd>Ministry of Health via Postman</dd>
            <dt>Replies go to</dt><dd>officer@example.gov.sg</dd>
          </dl>'''
    return '''<dl class="envelope__from">
            <dt>From</dt><dd class="todo">No sender name yet. Citizens see it as “Name via Postman”.</dd>
          </dl>'''


def stamp(main='Draft', sub='not sent', cls=''):
    return f'<p class="stamp {cls}"><span class="visually-hidden">Status: </span>{main}<small>{sub}</small></p>'


FIELD = '<span class="field">{{name}}</span>'


def behind(name='campaign.html'):
    """The campaign page in its ready state, inert, for dialogs to sit over."""
    import re
    h = open(OUT + name).read()
    main = h[h.index('<main'):h.index('</main>') + 7]
    css = h[h.index('<style>') + 7:h.index('</style>')]
    main = main.replace('data-show=', 'data-bshow=').replace('data-hide=', 'data-bhide=').replace('<main id="main" class="container">', '<main class="container" inert>')
    return main, css

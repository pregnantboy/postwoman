"""UX-73: the officer guide (S-103) on Fumadocs UI 17's DocsLayout, in landing direction A, and the app's Guide link (S-101).
Copy is word for word from docs/rewrite/notes/fullstack-engineer-4-docs-outline.md (FE-143); placeholders are left out.
Writes docs/home.html, docs/article.html, docs/search.html, docs/nav.html. Shots: node _gen/shoot2.mjs docs/<file>.html."""
from common import OUT, MARK, FONT, SWITCH, PREV, NEXT

D = OUT + 'docs/'
CREST = '<img src="../../../../../../apps/web/public/email/sg-crest-red-32.png" width="16" height="16" alt="">'
SEARCH = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m10.6 10.6 3.4 3.4" stroke="currentColor" stroke-width="1.6"/></svg>'
MENU = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" stroke-width="1.6"/></svg>'
CLOSE = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 3.5 9 9m0-9-9 9" stroke="currentColor" stroke-width="1.6"/></svg>'
EXT = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M9 2.5h4.5V7M13.5 2.5 7.5 8.5M11.5 9.5v4h-9v-9h4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'
NEWTAB = '<span class="visually-hidden"> (opens in a new tab)</span>'
ds = lambda *s: f' data-show="{" ".join(s)}"'

# The page tree, in the outline's order (meta.json separators). Slugs are the MDX paths.
TREE = [
    ('Get started', [('sign-in', 'Sign in'), ('create-a-campaign', 'Create a campaign'), ('manage-campaigns', 'Rename, duplicate or delete a campaign')]),
    ('Write', [('write-your-message', 'Write your message'), ('fields', 'Personalise with fields'), ('add-an-image', 'Add an image'),
               ('attach-a-file', 'Attach a file'), ('singpass-verified-email', 'Singpass-verified email')]),
    ('Recipients', [('recipients-file', 'Your recipients file'), ('left-out', "Who won’t get your email"), ('mailing-lists', 'Mailing lists')]),
    ('Send', [('send-a-test', 'Send a test'), ('send', 'Send your campaign'), ('schedule', 'Schedule a send'), ('status', 'Sending status and report'),
              ('stop-and-resume', 'Stop and resume sending'), ('bounces-and-unsubscribes', 'Bounces, spam and unsubscribes')]),
    ('For developers', [('api/keys', 'API keys'), ('api/transactional', 'Send email with the API')]),
]

MASTHEAD = f'<header class="masthead">{CREST}A Singapore Government Agency Website <button type="button" aria-expanded="false">How to identify <span aria-hidden="true">▾</span></button></header>'
TITLE = f'<a class="title" href="home.html">{MARK}Postman <span class="guide">Guide</span></a>'
FOOT = '''<footer class="footer">
  <div class="container">
    <span class="name">Postman</span><a href="#">Contact us</a><a href="#">Terms of Use</a><a href="#">Privacy Policy</a><a href="#">Report Vulnerability</a>
    <span class="built">Built by Open Government Products</span>
  </div>
</footer>'''


def sidebar(current):
    tree = ''.join(
        f'<p class="sep">{g}</p><ul class="tree">' + ''.join(
            f'<li><a href="#"{" aria-current=page" if s == current else ""}>{t}</a></li>' for s, t in items) + '</ul>'
        for g, items in TREE)
    return f'''<aside id="nd-sidebar" aria-label="Guide">
    <div class="sb__top">{TITLE}
      <button class="search" type="button">{SEARCH}Search<kbd aria-hidden="true">⌘ K</kbd></button></div>
    <nav class="sb__view" aria-label="Guide pages">
      <a class="sb__link" href="#">Go to Postman{EXT}{NEWTAB}</a>
      {tree}
    </nav>
  </aside>'''


def subnav():
    return f'''<header id="nd-subnav">{TITLE}
    <button class="iconbtn" type="button" aria-label="Search">{SEARCH}</button>
    <button class="iconbtn" type="button" aria-expanded="false">{MENU}Menu</button>
  </header>'''


def page(name, title, states, default, layout, extra='', full=False):
    html = f'''<!doctype html>
<html lang="en-SG">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} · Postman Guide</title>
<meta name="states" content="{' '.join(states)}">
{FONT}
<link rel="stylesheet" href="./docs.css">
</head>
<body data-default="{default}">
<div{' inert' if name == 'search.html' else ''}>
{MASTHEAD}
<div id="nd-docs-layout"{' class="full"' if full else ''}>
  <a class="skip" href="#nd-page">Skip to main content</a>
  {subnav()}
  {layout}
</div>
{FOOT}
</div>
{extra}
{SWITCH}
<script>
  // Fumadocs scrolls the sidebar to the current page; so does the mockup.
  document.querySelectorAll('.sb__view').forEach((v) => {{ const a = v.querySelector('[aria-current]'); if (a && v.clientHeight) v.scrollTop = a.offsetTop - v.offsetTop - v.clientHeight / 2; }});
  document.querySelectorAll('.drawer:not([hidden]) .drawer__panel').forEach((p) => {{ const a = p.querySelector('[aria-current]'); p.scrollTop = a.offsetTop - p.clientHeight / 2; }});
</script>
</body>
</html>
'''
    open(D + name, 'w').write(html)


# ===== Home (index): DocsPage full, the open book. Copy: outline "Home (index)". =====
groups = ''.join(
    f'<section><span class="n" aria-hidden="true">{i}</span><h2>{g}</h2><ul>' + ''.join(f'<li><a href="#">{t}</a></li>' for _, t in items) + '</ul></section>'
    for i, (g, items) in enumerate(TREE, 1))
home = f'''{sidebar('')}
  <article id="nd-page" class="book">
    <div class="book__l">
      <div><h1>Postman guide</h1>
      <p class="desc">Postman lets public officers email large groups of people from a CSV file. You need a <code>.gov.sg</code> email address.</p></div>
      <p class="contact">Something wrong? <a href="#">Contact us</a>.</p>
    </div>
    <nav class="book__r groups" aria-label="Contents">{groups}</nav>
  </article>'''
page('home.html', 'Home', ['home'], 'home', home, full=True)


# ===== Article: API keys (api/keys), with #rotate. Copy: outline "API keys (api/keys)". =====
def article():
    return f'''{sidebar('api/keys')}
  <div data-toc-popover role="navigation" aria-label="On this page"><button class="ptoc" type="button" aria-expanded="false">{NEXT}On this page</button></div>
  <article id="nd-page">
    <h1>Let your agency’s system send email through Postman</h1>
    <p class="desc">An API key lets a system (say, your agency’s appointment booking system) send single emails through Postman without anyone signing in.</p>
    <div class="prose">
      <ol>
        <li>Go to <b>API keys</b> and select <b>Create an API key</b>.</li>
        <li>Name the system and where it runs, and add who looks after it (up to 10 contacts, one per line).</li>
        <li>Select <b>Create key</b>, then copy the key. This is the only time you’ll see it.</li>
      </ol>
      <p>Postman shows each key’s last 5 characters and when it was last used.</p>
      <h2 id="rotate">Change a key before it expires<a class="anchor" href="#rotate" aria-label="Link to this section">#</a></h2>
      <p>Keys expire 6 months after they’re created. To change keys, create a new one, switch your system to it, then delete the old one. Deleting a key stops the system using it straight away.</p>
    </div>
    <nav class="pager" aria-label="Previous and next page">
      <a href="#"><small>{PREV}Previous</small><b>Bounces, spam and unsubscribes</b></a>
      <a class="next" href="#"><small>Next{NEXT}</small><b>Send email with the API</b></a>
    </nav>
  </article>
  <nav id="nd-toc" aria-labelledby="toc-title">
    <h2 id="toc-title">On this page</h2>
    <ul class="toclist"><li><a href="#rotate">Change a key before it expires</a></li></ul>
  </nav>'''


DRAWER = f'''<div class="drawer" data-show="menu" role="dialog" aria-modal="true" aria-label="Guide pages">
  <div class="drawer__panel">
    <div class="drawer__top"><button class="iconbtn" type="button" aria-label="Close menu">{CLOSE}</button></div>
    {sidebar('api/keys').replace('<div class="sb__top">' + TITLE, '<div class="sb__top">')}
  </div>
</div>'''
page('article.html', 'API keys', ['top', 'rotate', 'menu'], 'top', article(), extra=DRAWER)


# ===== Search dialog over the article: open (no query), results, no results =====
def opt(i, kind, body, crumbs=''):
    sel = ' aria-selected="true"' if i == 0 else ' aria-selected="false"'
    c = f'<span class="crumbs">{crumbs}</span>' if crumbs else ''
    h = '<span class="hash" aria-hidden="true">#</span>' if kind == 'heading' else ''
    return f'<li role="option" id="fd-search-option-{i}" class="{kind}"{sel}>{h}{c}<span>{body}</span></li>'


K = '<span class="hl">key</span>'
OPEN = [('page', 'Your recipients file', ''), ('page', 'Personalise with fields', ''), ('page', 'Send a test', ''),
        ('page', 'Sending status and report', '')]
RESULTS = [('page', f'API {K}s', 'For developers'),
           ('heading', f'Change a {K} before it expires', ''),
           ('text', f'Keys expire 6 months after they’re created. To change {K}s, create a new one, switch your system to it, then delete…', ''),
           ('text', f'Select <b>Create {K}</b>, then copy the {K}. This is the only time you’ll see it.', ''),
           ('page', 'Send email with the API', 'For developers'),
           ('text', f'…with the {K} as a bearer token…', '')]


def listbox(items, active):
    return (f'<ul class="sd__list" id="fd-search-list" role="listbox" aria-label="Search">'
            + ''.join(opt(i, k, b, c) for i, (k, b, c) in enumerate(items)) + '</ul>')


SD = f'''<div class="overlay"></div>
<div class="sd" role="dialog" aria-modal="true" aria-label="Search">
  <div class="sd__head">{SEARCH}
    <input data-show="open" role="combobox" aria-expanded="true" aria-controls="fd-search-list" aria-activedescendant="fd-search-option-0" aria-label="Search" placeholder="Search" autofocus>
    <input data-show="results" role="combobox" aria-expanded="true" aria-controls="fd-search-list" aria-activedescendant="fd-search-option-0" aria-label="Search" value="key">
    <input data-show="none" role="combobox" aria-expanded="false" aria-label="Search" value="payslip">
    <button class="sd__esc" type="button">ESC<span class="visually-hidden">Close search</span></button>
  </div>
  <div data-show="open">{listbox(OPEN, 0)}</div>
  <div data-show="results">{listbox(RESULTS, 0)}</div>
  <div data-show="none" class="sd__empty" role="status">Nothing matches “payslip”. Try another word, or <a href="#">contact us</a>.</div>
</div>'''
page('search.html', 'Search', ['open', 'results', 'none'], 'open', article(), extra=SD)


# ===== The app's Guide link (S-101): signed-in bar and footer, as shell.tsx and Footer.tsx plus Guide =====
NAV_CSS = '''  .ext { display: inline-flex; align-items: center; gap: var(--space-2xs); color: var(--color-ink-2); font-weight: 600; text-underline-offset: 0.2em; min-height: 32px; }
  .ext .icon { width: 14px; height: 14px; }
  .footer .ext { color: var(--color-muted); font-weight: 400; min-height: 44px; }
  .footer .ext:hover { color: var(--color-accent); }
  .footer nav ul { display: flex; flex-wrap: wrap; gap: 0 var(--space-lg); list-style: none; margin: 0; padding: 0; }
  .footer nav a { display: inline-flex; align-items: center; min-height: 44px; }
  body[data-state="focus"] .bar .ext { outline: 2px solid var(--color-focus); outline-offset: 2px; border-radius: 2px; }
  main { padding-block: var(--space-lg) var(--space-2xl); }
  .head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-md); margin-bottom: var(--space-lg); }
  .stub { height: 14rem; border: var(--rule-hair) dashed var(--color-rule-2); border-radius: var(--radius-card); display: grid; place-items: center; color: var(--color-muted); }
  @media (max-width: 40rem) { .footer .container { justify-content: center; } }'''
GUIDE = f'<a class="ext" href="#" target="_blank" rel="noopener">Guide{EXT}{NEWTAB}</a>'
nav_html = f'''<!doctype html>
<html lang="en-SG">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Campaigns · Postman</title>
<meta name="states" content="bar focus">
{FONT}
<link rel="stylesheet" href="../app.css">
<style>
{NAV_CSS}
</style>
</head>
<body data-default="bar">
<a class="skip" href="#main">Skip to main content</a>
<header class="bar">
  <div class="container">
    <a class="wordmark" href="#">{MARK}Postman</a>
    <nav aria-label="Main"><a href="#" aria-current="page">Campaigns</a><a href="#">Mailing lists</a><a href="#">API keys</a></nav>
    <div class="who">{GUIDE}<span>officer@example.gov.sg</span><a class="link" href="#">Sign out</a></div>
  </div>
</header>
<main id="main" class="container">
  <div class="head"><h1>Campaigns</h1><a class="btn btn--primary" href="#">Create campaign</a></div>
  <div class="stub">The campaign list (list.html)</div>
</main>
<footer class="footer">
  <div class="container">
    <span style="font-weight:600;color:var(--color-ink)">Postman</span>
    <nav aria-label="Footer"><ul><li>{GUIDE}</li><li><a href="#">Contact us</a></li><li><a href="#">Terms of Use</a></li><li><a href="#">Privacy Policy</a></li><li><a href="#">Report Vulnerability</a></li></ul></nav>
    <span class="built">Built by Open Government Products</span>
  </div>
</footer>
{SWITCH}
</body>
</html>
'''
open(D + 'nav.html', 'w').write(nav_html)

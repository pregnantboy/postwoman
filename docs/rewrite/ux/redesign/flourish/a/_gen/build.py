"""Pop-up town pages, built from the approved envelope mockups: same words, same controls, new scene.
Run: python3 build.py  (reads ../../../envelope/*.html, writes ../*.html; landing.html is written by hand)"""
import os, re, json
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
SRC, OUT = os.path.join(HERE, '../../../envelope/'), os.path.join(HERE, '..')
POSE = '../../envelope/mascot/round-2/c/poses/'
VOID = {'input', 'img', 'br', 'meta', 'link', 'path', 'rect', 'circle', 'hr', 'source', 'use', 'line', 'ellipse'}


def state(name, s):
    """One state of a mockup, with the state switches removed."""
    src = open(SRC + name).read()
    m = re.search(r"data-behind='([^']*)'", src)
    b = (json.loads(m.group(1)) if m else {}).get(s, 'ready')
    out, skip = [], 0

    class Q(HTMLParser):
        def handle_starttag(self, t, a):
            nonlocal skip
            d = dict(a)
            off = any((('data-' + p + 'show') in d and v not in d['data-' + p + 'show'].split()) or (('data-' + p + 'hide') in d and v in d['data-' + p + 'hide'].split()) for p, v in (('', s), ('b', b)))
            raw = re.sub(r'''\sdata-(b?show|b?hide|default|behind)=("[^"]*"|'[^']*')''', '', self.get_starttag_text())
            if t in VOID or raw.endswith('/>'):
                if not skip and not off: out.append(raw)
            elif skip or off: skip += 1
            else: out.append(raw)
        handle_startendtag = handle_starttag
        def handle_endtag(self, t):
            nonlocal skip
            if t in VOID: return
            if skip: skip -= 1
            else: out.append(f'</{t}>')
        def handle_data(self, x): skip or out.append(x)
        def handle_entityref(self, x): skip or out.append(f'&{x};')
        def handle_charref(self, x): skip or out.append(f'&#{x};')
        def handle_decl(self, x): out.append(f'<!{x}>')
    q = Q(convert_charrefs=False)
    q.feed(src)
    h = re.sub(r'\n\s*\n+', '\n', ''.join(out))
    h = re.sub(r'<script>.*?</script>\n?', '', h, flags=re.S)
    h = re.sub(r'<meta name="states"[^>]*>\n?', '', h)
    h = h.replace('href="./app.css">', 'href="../../envelope/app.css">\n<link rel="stylesheet" href="./flourish.css">')
    return h.replace('../../../../../apps/web/public', '../../../../../../apps/web/public').replace('mascot/round-2/c/poses/', POSE)


def sub(h, a, b):
    assert h.count(a) == 1, (h.count(a), a[:80])
    return h.replace(a, b)


def postie(still, moving=None, w=160, ht=200, cls='postie'):
    src = f'<source srcset="{POSE}{moving}.svg" media="(prefers-reduced-motion: no-preference)">' if moving else ''
    return f'<picture class="{cls}">{src}<img src="{POSE}{still}.svg" alt="" width="{w}" height="{ht}"></picture>'


def body(h, cls):
    return re.sub(r'<body[^>]*>', f'<body class="{cls}">', h, count=1)


def css_after(h):
    """The page's own rules first, then flourish.css, so the new file wins without !important."""
    l = '<link rel="stylesheet" href="./flourish.css">\n'
    h = sub(h, l, '')
    return h.replace('</head>', l + '</head>', 1)


def write(name, h):
    for bad in ('data-show', 'data-hide'): assert bad not in h
    open(os.path.join(OUT, name + '.html'), 'w').write(css_after(h))


# 3 list
h = body(state('list.html', 'full'), 'morning')
h = sub(h, '<main id="main" class="container" >', '<main id="main">')
h = re.sub(r'<div class="page-head">\s*(<h1>.*?</h1>)\s*(<button.*?</button>)\s*</div>', lambda m: f'<div class="scene">\n    <div class="container">{m[1]}\n    {m[2]}</div>\n    {postie("arrive-still", "arrive", 380, 214)}\n  </div>\n  <div class="container stage"><div class="stand">', h, flags=re.S)
h = sub(h, '</main>', '</div></div>\n</main>')
write('list', h)

# 4 list, empty
CARD = lambda title, btn: f'<div class="stand"><h2 id="first-h">{title}</h2>\n      {btn}</div>'
def empty(src, cls, h1, pose):
    h = body(state(src, 'empty'), cls)
    m = re.search(r'<h2 id="first-h">(.*?)</h2>\s*(<button.*?</button>)', h, re.S)
    main = f'<main id="main">\n  <section class="scene scene--full" aria-labelledby="page-h">\n    <div class="container"><h1 id="page-h">{h1}</h1></div>\n    {pose}\n    <div class="container">{CARD(m[1], m[2])}</div>\n  </section>\n</main>'
    return re.sub(r'<main.*?</main>', lambda _: main, h, flags=re.S)
write('list-empty', empty('list.html', 'nap', 'Campaigns', postie('rest')))
write('lists-empty', empty('lists.html', 'boxes', 'Mailing lists', postie('carry-still', 'carry')))

# 5 compose, 6 send
def desk(h):
    h = body(h, 'desk-top')
    h = re.sub(r'<main([^>]*?) class="container"([^>]*)>\s*(<a class="back link".*?</a>)', lambda m: f'<main{m[1]}{m[2]}>\n  <div class="scene"><div class="container">{m[3]}</div>{postie("hero")}</div>\n  <div class="container stage">', h, flags=re.S)
    assert 'container stage' in h
    return sub(h, '</main>', '</div>\n</main>')
write('compose', desk(state('campaign-v4.html', 'ready')))
h = desk(state('confirm.html', '8b'))
h = sub(h, '<header><h2 class="title" id="confirm-h">Send this campaign?</h2></header>', f'<header class="scene"><h2 class="title" id="confirm-h">Send this campaign?</h2>{postie("send-still", "send", 220, 208)}</header>')
write('send', h)

# 7 sending, 8 sent
def status(h, cls, extra, art=''):
    h = body(h, cls)
    back = re.search(r'<a class="back link".*?</a>', h)[0]
    h1 = re.search(r'<h1>.*?</h1>', h, re.S)[0]
    h2 = re.search(r'<div class="result">\s*(<h2>.*?</h2>)', h, re.S)[1]
    h = h.replace(h2, '', 1)
    h = re.sub(r'<main id="main" class="container">\s*<div class="head">.*?</div>', lambda _: f'<main id="main">\n  <div class="scene">{art}<div class="container">{back}\n    {h1}\n    {h2}</div>\n    {extra}</div>\n  <div class="container stage">', h, count=1, flags=re.S)
    h = h.replace('<div class="result">', '<div class="result stand">', 1)
    # one card: the result and its table stand together
    h, k = re.subn(r'</div>\s*(<div class="table-card counts">.*?</table>\s*</div>)', lambda m: m[1] + '</div>', h, count=1, flags=re.S)
    assert k == 1
    return sub(h, '</main>', '</div>\n</main>')
h = state('status-ride.html', '9b')
rider = f'<div class="rider" aria-hidden="true">{postie("ride-loop-still", "ride-loop", 290, 200, "")}</div>'.replace(' class=""', '')
bar = re.search(r'<progress.*?</progress>', h)[0]
road = f'<div class="container road" style="--p: 26%">{rider}<div class="lane">{bar}</div></div>'
ctl = re.search(r'<p class="ride__ctl">(.*?)</p>', h, re.S)[1]
h = re.sub(r'<div class="run run--ride".*?</p></div>\n', '', h, count=1, flags=re.S)
h = h.replace('Stop sending</button></div>', 'Stop sending</button>' + ctl.replace('btn btn--sm', 'btn btn--quiet', 1).replace('<button', '<button id="pause"', 1) + '</div>', 1)
h = status(h, 'ride', road)
h = h.replace('</body>', '''<script>
  // Mockup only: the app already has this control (D-198). Pausing swaps in the still twin.
  const b = document.getElementById('pause'), s = document.querySelector('.rider source'), on = s?.srcset;
  b.onclick = () => { const p = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', p); s.srcset = p ? document.querySelector('.rider img').src : on; };
</script>
</body>''')
write('sending', h)
write('sent', status(state('status.html', '9d'), 'dusk', postie('wave-still', 'wave'), '<div class="lights"></div>'))

# 9 not found
h = body(state('errors.html', 'notfound-in'), 'lost')
m = re.search(r'(<h1>Page not found</h1>)(<p>.*?</p>)', h, re.S)
h = re.sub(r'<main.*?</main>', lambda _: f'<main id="main">\n  <div class="scene scene--full"><div class="container">{m[1]}\n    {m[2]}</div>\n    {postie("puzzled")}</div>\n</main>', h, flags=re.S)
write('notfound', h)

# 2 sign in
h = body(state('signin.html', 'email'), 'counter')
h = re.sub(r'<main id="main" class="so">(.*?)</main>', lambda m: f'<main id="main" class="scene">{postie("wave-still", "wave")}<div class="so">{m[1]}</div></main>', h, flags=re.S)
mk = re.search(r'\s*<a class="wordmark so__mark".*?</a>', h, re.S)[0]
h = h.replace(mk, '', 1)
h = re.sub(r'(<form class="card"[^>]*>)', lambda m: m[1] + mk, h, count=1)
write('signin', h)

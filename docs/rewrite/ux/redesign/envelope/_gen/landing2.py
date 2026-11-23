"""UX-69 round 2: the landing page at / (S-100), three new directions after the human found round 1 "hella boring".
Run through the impeccable new-work flow (surface scope, Persuade, seed:81829b576b53a361); the roll and verdicts are in
landing/round-2/README.md. Each first viewport shows the product working and holds the sign-in form itself.
Legacy: legacy/frontend/src/components/landing/Landing.tsx. Every campaign, name and number drawn here is an example and
says so on the page. States: count and nocount (the counter is optional, F-90)."""
import os
from common import OUT, MARK, CHECK, WARN
from signedout import page

os.makedirs(OUT + 'landing/round-2', exist_ok=True)
STATES = ['count', 'nocount']
N = '61,482,309'
TAG = 'Email citizens, safely and at scale.'

HEAD = f'''<header class="lbar">
  <div class="container">
    <a class="wordmark" href="#">{MARK}Postman</a>
    <nav aria-label="Main"><a href="#">Guide</a><a href="#">Contact us</a></nav>
  </div>
</header>'''


def signin(fid, cls=''):
    """The sign-in email step in working form (LoginPage.tsx); Get code moves on to the code step in place."""
    return f'''<form class="go {cls}" novalidate aria-label="Sign in">
        <label for="{fid}">Sign in with your .gov.sg email</label>
        <div class="go__row"><input class="input" id="{fid}" type="email" autocomplete="email" placeholder="name@agency.gov.sg"><button class="btn btn--primary btn--lg" type="submit">Get code</button></div>
      </form>'''


WAVE = lambda y, w: f'M0 {y}' + ''.join(f' q{w/4:.0f} -9 {w/2:.0f} 0 t{w/2:.0f} 0' for _ in range(12))

BASE = '''  ::selection { background: var(--color-accent); color: var(--color-accent-ink); }
  .lbar .container { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-xs) var(--space-lg); min-height: 64px; }
  .lbar nav { display: flex; gap: var(--space-lg); font-size: var(--text-sm); font-weight: 600; }
  .lbar nav a { color: var(--color-ink); text-underline-offset: 0.25em; }
  .lbar nav a:hover { color: var(--color-accent); }
  .go { display: grid; gap: var(--space-xs); max-width: 34rem; }
  .go label { font-weight: 600; }
  .go__row { display: flex; gap: var(--space-xs); }
  .go__row .input { flex: 1; min-width: 0; min-height: 48px; }
  .go__row .btn { flex: none; }
  .input::placeholder { color: var(--color-muted); }
  .ex { display: inline-block; font-size: var(--text-xs); font-weight: 600; padding: 0 var(--space-xs); border: var(--rule-hair) solid currentColor; border-radius: var(--radius-pill); }
  .footer { margin-top: 0; }
  @media (max-width: 40rem) { .go__row { flex-direction: column; } .go__row .btn { width: 100%; } }'''

# ======================================================================================================
# A. Cancelled: the page is stamped by one giant postmark; the cancellation lines run under the headline.
# ======================================================================================================
RING = 'POSTMAN · SINGAPORE · '
A = f'''{HEAD}
<main id="main" class="pa">
  <section class="pa__hero">
    <div class="container pa__grid">
      <h1 class="pa__h">{TAG.replace(', ', ',<br>')}</h1>
      <svg class="pa__waves" viewBox="0 0 900 96" preserveAspectRatio="none" aria-hidden="true">{''.join(f'<path d="{WAVE(y, 75)}"/>' for y in (16, 40, 64, 88))}</svg>
      <div class="pa__mark" aria-hidden="true">
        <svg viewBox="0 0 600 600">
          <defs><path id="ring" d="M300 300 m-232 0 a232 232 0 1 1 464 0 a232 232 0 1 1 -464 0"/></defs>
          <circle cx="300" cy="300" r="290" class="r1"/><circle cx="300" cy="300" r="276" class="r2"/><circle cx="300" cy="300" r="196" class="r2"/>
          <text class="ring ring--count"><textPath href="#ring" textLength="1440" lengthAdjust="spacing">{N} EMAILS SENT · {RING}</textPath></text><text class="ring ring--no"><textPath href="#ring" textLength="1440" lengthAdjust="spacing">{RING}EMAIL CITIZENS · </textPath></text>
        </svg>
        <div class="pa__core"><span class="ex">Example</span><strong>Sent</strong><span>4,812 of 4,812</span><span class="pa__date">30 Oct 2026, 11:04 am SGT</span></div>
      </div>
      {signin('ea')}
      <p class="pa__n" data-show="count"><strong>{N}</strong> emails sent with Postman</p>
    </div>
  </section>
  <section class="pa__run container" aria-labelledby="pa-run">
    <h2 id="pa-run">One envelope, postmarked as it goes</h2>
    <div class="envelope pa__env">
      <dl class="envelope__from"><dt>From</dt><dd>Ministry of Health via Postman</dd><dt>To</dt><dd>4,812 recipients</dd></dl>
      <span class="ex pa__ex">Example campaign</span>
      <ol class="pa__marks">
        <li><span class="pm pm--live">Starting</span><p>Every address checked. Nothing goes out twice.</p></li>
        <li><span class="pm pm--live">Sending<small>1,250 of 4,812</small></span><p>Leave the page. You can stop it any time.</p></li>
        <li><span class="pm pm--ok">Sent<small>4,812 of 4,812</small></span><p>Delivered, bounced and reported as spam, each counted.</p></li>
      </ol>
    </div>
  </section>
</main>'''

A_CSS = BASE + f'''
  .pa__hero {{ overflow-x: clip; padding-block: var(--space-xl) var(--space-2xl); }}
  .pa__grid {{ position: relative; display: grid; gap: var(--space-lg); }}
  /* Stretch: display type at 6rem, the top of the craft floor, above DESIGN.md's 3.583rem count */
  .pa__h {{ position: relative; z-index: 1; font-size: clamp(2.75rem, 8vw, 6rem); line-height: 0.95; letter-spacing: -0.035em; max-width: 11ch; }}
  .pa__waves {{ width: min(62%, 760px); height: 96px; fill: none; stroke: var(--color-accent); stroke-width: 3; stroke-linecap: round; margin-block: calc(var(--space-xs) * -1); }}
  .pa__mark {{ position: absolute; right: -150px; top: -40px; width: 600px; height: 600px; transform: rotate(-9deg); color: var(--color-accent); }}
  .pa__mark svg {{ width: 100%; height: 100%; }}
  .pa__mark .r1 {{ fill: color-mix(in srgb, var(--color-accent-soft) 55%, transparent); stroke: currentColor; stroke-width: 6; }}
  .pa__mark .r2 {{ fill: none; stroke: currentColor; stroke-width: 2; }}
  .ring {{ fill: currentColor; font-size: 30px; font-weight: 700; }}
  /* SVG has no hidden property, so the state switch is CSS here; the app renders one or the other */
  body[data-state="count"] .ring--no, body[data-state="nocount"] .ring--count {{ display: none; }}
  .pa__core {{ position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: var(--space-2xs); text-align: center; }}
  .pa__core strong {{ font-size: 5.5rem; line-height: 0.9; letter-spacing: -0.04em; }}
  .pa__core span {{ font-weight: 600; font-size: var(--text-lg); }}
  .pa__core .pa__date {{ font-size: var(--text-sm); }}
  .pa__core .ex {{ font-size: var(--text-xs); }}
  .go {{ position: relative; z-index: 1; }}
  .pa__n {{ position: relative; z-index: 1; color: var(--color-ink-2); font-size: var(--text-sm); }} .pa__n strong {{ font-size: var(--text-xl); color: var(--color-ink); letter-spacing: -0.02em; }}
  .pa__run {{ padding-block: var(--space-xl) var(--space-2xl); }}
  .pa__run h2 {{ font-size: var(--text-2xl); margin-bottom: var(--space-lg); }}
  .pa__env {{ grid-template-columns: minmax(0, 14rem) minmax(0, 1fr); align-items: start; }}
  .pa__env dd + dt {{ margin-top: var(--space-xs); }}
  .pa__ex {{ position: absolute; top: var(--space-md); right: var(--space-md); color: var(--color-ink-2); }}
  .pa__marks {{ list-style: none; margin: 0; padding: var(--space-lg) 0 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-lg); position: relative; }}
  .pa__marks::before {{ content: ""; position: absolute; top: calc(var(--space-lg) + 54px); left: 60px; right: 20%; border-top: 3px dotted var(--color-kraft-2); }}
  .pa__marks li {{ position: relative; display: grid; gap: var(--space-sm); justify-items: start; }}
  .pm {{ display: grid; place-content: center; text-align: center; width: 112px; height: 112px; border-radius: 50%; border: 3px double; transform: rotate(-8deg); font-weight: 700; font-size: var(--text-md); line-height: 1.15; }}
  .pm small {{ display: block; font-weight: 400; font-size: var(--text-xs); }}
  .pm--live {{ color: var(--color-accent); background: var(--color-accent-soft); }}
  .pm--ok {{ color: var(--color-ok); background: var(--color-ok-soft); }}
  .pa__marks p {{ max-width: 28ch; color: var(--color-ink); }}
  /* The one moment: the postmark lands, then the cancelling machine runs the lines under the headline. */
  @media (prefers-reduced-motion: no-preference) {{
    .pa__mark {{ animation: pa-stamp 420ms 150ms var(--ease-out) both; }}
    .pa__waves path {{ stroke-dasharray: 1400; animation: pa-cancel 900ms 520ms var(--ease-out) both; }}
    @keyframes pa-stamp {{ from {{ opacity: 0; transform: rotate(-3deg) scale(1.35); }} }}
    @keyframes pa-cancel {{ from {{ stroke-dashoffset: 1400; }} }}
  }}
  @media (max-width: 60rem) {{ .pa__mark {{ width: 420px; height: 420px; right: -170px; top: -20px; }} .pa__core strong {{ font-size: 4rem; }} }}
  @media (max-width: 40rem) {{
    .pa__hero {{ padding-top: var(--space-lg); }}
    .pa__mark {{ position: relative; right: auto; top: auto; width: 250px; height: 250px; justify-self: end; margin: calc(var(--space-md) * -1) -56px calc(var(--space-xl) * -1) 0; order: -1; }}
    .pa__core strong {{ font-size: 2.25rem; }} .pa__core span {{ font-size: var(--text-sm); }} .pa__core .pa__date {{ display: none; }}
    .pa__waves {{ width: 100%; height: 56px; }}
    .pa__env {{ grid-template-columns: minmax(0, 1fr); }}
    .pa__ex {{ position: static; justify-self: start; }}
    .pa__marks {{ grid-template-columns: minmax(0, 1fr); }} .pa__marks::before {{ display: none; }}
    .pa__marks li {{ grid-template-columns: auto minmax(0, 1fr); align-items: center; }} .pm {{ width: 88px; height: 88px; font-size: var(--text-sm); }}
  }}'''

# ======================================================================================================
# B. Departures: a split-flap board of the day's sends, one row changing to Sent and holding its light.
# ======================================================================================================
def flap(text):
    k = iter(range(99))
    return ''.join('<span class="w">' + ''.join(f'<span style="--k: {next(k)}">{c}</span>' for c in w) + '</span>' for w in text.split())

ROWS = [('8:00 am', 'Polyclinic appointments, Nov', '12,040', 'sent'),
        ('9:30 am', 'Flu jab reminder, Oct 2026', '4,812', 'flip'),
        ('11:00 am', 'Library card renewal', '30,118', 'sched'),
        ('2:00 pm', 'School holiday programme', '2,406', 'sched')]
STATUS = {'sent': f'{CHECK}Sent', 'sched': 'Scheduled'}
rows = ''
for i, (t, c, n, s) in enumerate(ROWS):
    cell = (f'<span class="st st--was" aria-hidden="true">Sending 26%</span><span class="st st--now">{CHECK}Sent</span>' if s == 'flip'
            else f'<span class="st">{STATUS[s]}</span>')
    rows += f'<tr class="{"is-changed" if s == "flip" else ""}" style="--i: {i}"><td class="t">{t}</td><th scope="row">{c}</th><td class="n">{n}</td><td>{cell}</td></tr>'

B = f'''{HEAD}
<main id="main" class="pb">
  <div class="container">
    <section class="board" aria-labelledby="pb-h">
      <h1 id="pb-h" class="board__h"><span class="visually-hidden">{TAG}</span><span class="flaps" aria-hidden="true"><span class="line">{flap('Email citizens,')}</span><span class="line">{flap('safely and at scale.')}</span></span></h1>
      <div class="board__bar"><p>Sending today <span class="ex">Example</span></p><p class="board__n" data-show="count">{N} <span>emails sent with Postman</span></p></div>
      <table class="board__t">
        <caption class="visually-hidden">Example campaigns and their status</caption>
        <thead><tr><th scope="col">Starts (SGT)</th><th scope="col">Campaign</th><th scope="col" class="n">To</th><th scope="col">Status</th></tr></thead>
        <tbody>{rows}</tbody>
      </table>
    </section>
    <div class="stub">{signin('eb')}</div>
    <section class="legend" aria-labelledby="pb-l">
      <h2 id="pb-l">What the board tells you</h2>
      <dl>
        <div><dt>Scheduled</dt><dd>Starts at the time you set, in Singapore time.</dd></div>
        <div><dt>Sending</dt><dd>Counts update by themselves. Stop it any time.</dd></div>
        <div><dt>Sent</dt><dd>Delivered, bounced and reported as spam, each counted.</dd></div>
        <div><dt>Halted</dt><dd>Too many bounces, so it stopped itself.</dd></div>
      </dl>
    </section>
  </div>
</main>'''

B_CSS = BASE + '''
  /* Stretches: navy deep as a ground (DESIGN.md keeps navy for actions), and split-flap lettering for the headline */
  :root { --board-ink: #f3eee4; --board-dim: #b9c3df; --cell: #1b2a55; }
  .pb { --board: var(--color-accent-hover); padding-block: var(--space-lg) var(--space-2xl); }
  .board { background: var(--board); color: var(--board-ink); border-radius: var(--radius-card); padding: var(--space-xl) var(--space-xl) var(--space-2xl); box-shadow: var(--shadow-card); overflow-x: clip; }
  .board__h { margin: 0 0 var(--space-lg); max-width: none; }
  .flaps, .line, .w { font-size: 3.4rem; }
  .flaps { display: grid; gap: var(--space-xs); }
  .line { display: flex; flex-wrap: wrap; gap: var(--space-xs) 0.4em; }
  .w { display: flex; gap: var(--space-2xs); }
  .w span { position: relative; display: grid; place-items: center; width: 0.9em; height: 1.1em; background: var(--cell); border-radius: 3px; font-weight: 700; line-height: 1; letter-spacing: 0; }
  .w span::after { content: ""; position: absolute; left: 0; right: 0; top: 50%; border-top: 1px solid var(--board); }
  .board__bar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: var(--space-xs) var(--space-lg); padding-bottom: var(--space-sm); border-bottom: 1px solid var(--cell); color: var(--board-dim); font-weight: 600; }
  .board__bar .ex { color: var(--board-dim); margin-left: var(--space-xs); }
  .board__n { color: var(--board-ink); font-size: var(--text-xl); font-weight: 700; letter-spacing: -0.02em; }
  .board__n span { font-size: var(--text-sm); font-weight: 600; color: var(--board-dim); letter-spacing: 0; }
  .board__t { width: 100%; border-collapse: separate; border-spacing: 0 6px; margin-top: var(--space-sm); }
  .board__t thead th { text-align: left; font-size: var(--text-sm); font-weight: 600; color: var(--board-dim); padding: 0 var(--space-sm); }
  .board__t td, .board__t tbody th { background: var(--cell); padding: var(--space-sm); font-size: var(--text-lg); font-weight: 600; text-align: left; white-space: nowrap; }
  .board__t tbody th { width: 100%; white-space: normal; }
  .board__t tr > :first-child { border-radius: 3px 0 0 3px; } .board__t tr > :last-child { border-radius: 0 3px 3px 0; min-width: 9.5rem; }
  .board__t .n { text-align: right; font-variant-numeric: tabular-nums; }
  .board__t .t { color: var(--board-dim); }
  .st { display: inline-flex; align-items: center; gap: var(--space-2xs); }
  td:last-child { display: grid; } td:last-child .st { grid-area: 1 / 1; }
  .st--was { opacity: 0; }
  /* The changed row holds its light until you've seen it (paper on navy, not colour alone: the word changes too) */
  .is-changed > * { background: var(--board-ink) !important; color: var(--color-accent-hover) !important; }
  .is-changed .st--now { color: var(--color-ok); }
  .stub { position: relative; z-index: 1; width: min(100%, 30rem); margin: calc(var(--space-xl) * -1) var(--space-xl) 0 auto; background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-top: 6px solid var(--color-kraft); border-radius: var(--radius-card); padding: var(--space-lg); box-shadow: var(--shadow-card); }
  .legend { margin-top: var(--space-2xl); }
  .legend h2 { font-size: var(--text-2xl); margin-bottom: var(--space-md); }
  .legend dl { display: flex; flex-wrap: wrap; gap: var(--space-md) var(--space-2xl); margin: 0; }
  .legend dl div { flex: 1 1 12rem; border-top: 2px solid var(--color-ink); padding-top: var(--space-xs); }
  .legend dt { font-weight: 700; font-size: var(--text-lg); } .legend dd { margin: var(--space-2xs) 0 0; color: var(--color-ink-2); }
  /* The one moment: rows flip in top to bottom, then 9:30 am turns from Sending to Sent and stays lit. */
  @media (prefers-reduced-motion: no-preference) {
    .w span { animation: pb-flip 260ms calc(var(--k, 0) * 18ms) var(--ease-out) backwards; transform-origin: 50% 50%; }
    .board__t tbody tr > * { animation: pb-flip 320ms calc(500ms + var(--i) * 110ms) var(--ease-out) backwards; }
    .is-changed > * { animation: pb-flip 320ms 830ms var(--ease-out) backwards, pb-light 400ms 1900ms backwards !important; }
    .st--was { animation: pb-was 1900ms 830ms both; }
    .st--now { animation: pb-now 300ms 1900ms var(--ease-out) backwards; }
    @keyframes pb-flip { from { transform: rotateX(90deg); } }
    @keyframes pb-light { from { background: var(--cell); color: var(--board-ink); } }
    @keyframes pb-was { 0%, 95% { opacity: 1; } 100% { opacity: 0; } }
    @keyframes pb-now { from { opacity: 0; transform: rotateX(90deg); } }
  }
  @media (max-width: 60rem) { .flaps, .line, .w { font-size: 2.4rem; } }
  @media (max-width: 40rem) {
    .board { padding: var(--space-md) var(--space-sm) var(--space-xl); }
    .w { gap: var(--space-3xs); } .flaps, .line, .w { font-size: 1.5rem; } .w span { border-radius: 2px; }
    .board__t thead { display: none; }
    .board__t tr { display: grid; grid-template-columns: auto minmax(0, 1fr); margin-bottom: var(--space-xs); background: var(--cell); border-radius: 3px; }
    .is-changed { background: var(--board-ink) !important; }
    .board__t td, .board__t tbody th { padding: var(--space-2xs) var(--space-sm); font-size: var(--text-sm); border-radius: 0 !important; }
    .board__t tbody th { grid-column: 1 / -1; order: -1; padding-top: var(--space-sm); font-size: var(--text-md); }
    .board__t .n { text-align: left; } .board__t td:last-child { grid-column: 1 / -1; min-width: 0; padding-bottom: var(--space-sm); }
    .stub { margin: calc(var(--space-lg) * -1) var(--space-xs) 0; width: auto; padding: var(--space-md); }
    /* Two rows carry the idea on a phone and keep the sign-in near the first screen */
    .board__t tbody tr:nth-child(n+3) { display: none; }
  }'''

# ======================================================================================================
# C. Sorting run: a recipients file turns into letters in citizens' inboxes; the bad rows stay behind.
# ======================================================================================================
ENV = '<svg class="ltr" viewBox="0 0 40 28" aria-hidden="true"><rect x="1" y="1" width="38" height="26" rx="2"/><path d="m2 3 18 13L38 3"/></svg>'
SHEET = [('tan.ah.kow@example.com', 'Tan Ah Kow', 'ok'), ('lim.mei@example.com', 'Lim Mei', 'ok'), ('raj.k@@example.com', 'Rajesh K', 'bad'),
         ('siti.n@example.com', 'Siti Nurhaliza', 'ok'), ('lim.mei@example.com', 'Lim Mei', 'rep')]
NOTE = {'ok': '', 'bad': '<span class="why">Invalid, not sent</span>', 'rep': '<span class="why">Repeated, sent once</span>'}
sheet = ''.join(f'<tr class="r-{k}"><td class="rn">{i + 2}</td><td>{e}{NOTE[k]}</td><td>{n}</td></tr>' for i, (e, n, k) in enumerate(SHEET))
inbox = ''.join(f'<li style="--i: {i}"><strong>Ministry of Health via Postman</strong><span>Your free flu jab is ready, {n}</span></li>' for i, n in enumerate(['Tan Ah Kow', 'Lim Mei', 'Siti Nurhaliza']))

C = f'''{HEAD}
<main id="main" class="pc">
  <section class="container pc__hero">
    <h1 class="pc__h">{TAG}</h1>
    {signin('ec')}
  </section>
  <section class="pc__run" aria-label="Example: a recipients file becoming emails">
    <div class="container pc__belt">
      <figure class="sheet">
        <figcaption>flu-oct.csv <span class="ex">Example</span></figcaption>
        <table><thead><tr><th></th><th>recipient</th><th>name</th></tr></thead><tbody>{sheet}</tbody></table>
      </figure>
      <div class="track" aria-hidden="true">{ENV * 4}</div>
      <figure class="inbox">
        <figcaption>Inbox</figcaption>
        <ul>{inbox}</ul>
      </figure>
    </div>
    <p class="container pc__n" data-show="count"><strong>{N}</strong> emails sent with Postman</p>
  </section>
  <section class="container pc__how" aria-labelledby="pc-how">
    <h2 id="pc-how" class="visually-hidden">What Postman checks</h2>
    <div class="leg">
      <div class="frag frag--review"><p class="big">4,812</p><p>will receive this email</p><ul><li><span>312</span> invalid addresses</li><li><span>48</span> repeated, sent once</li><li><span>30</span> unsubscribed or bounced before</li></ul></div>
      <p class="say"><strong>Checked before anything is sent.</strong> You see who gets it, and who doesn’t, before you press Send.</p>
    </div>
    <div class="leg leg--r">
      <div class="frag frag--letter"><p>Dear <span class="field">{{{{name}}}}</span>,</p><p class="arrow" aria-hidden="true">becomes</p><p>Dear <strong>Tan Ah Kow</strong>,</p></div>
      <p class="say"><strong>Each person’s own details.</strong> Columns in your file fill the fields, and you send yourself a test first.</p>
    </div>
    <div class="leg">
      <div class="frag frag--status"><span class="pm pm--live">Sending<small>1,250 of 4,812</small></span><div><p class="big">26%</p><span class="bar"><span></span></span></div></div>
      <p class="say"><strong>The real state, never a guess.</strong> Delivered, bounced and reported as spam, each counted as it happens.</p>
    </div>
  </section>
</main>'''

C_CSS = BASE + '''
  .pc__hero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 26rem); gap: var(--space-lg) var(--space-2xl); align-items: end; padding-block: var(--space-xl) var(--space-lg); }
  .pc__h { font-size: clamp(2.5rem, 6.2vw, 5rem); line-height: 0.95; letter-spacing: -0.035em; max-width: 13ch; }
  /* Stretch: kraft as a full-bleed band, the sorting belt (DESIGN.md keeps kraft for the envelope) */
  .pc__run { background: var(--color-kraft); border-block: var(--rule-hair) solid var(--color-kraft-2); padding-block: var(--space-lg); overflow-x: clip; }
  .pc__belt { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(5rem, 0.7fr) minmax(0, 1fr); align-items: center; gap: var(--space-md); }
  figure { margin: 0; background: var(--color-paper-2); border-radius: var(--radius-card); box-shadow: 0 10px 24px -14px var(--color-shadow); overflow: hidden; }
  figcaption { display: flex; justify-content: space-between; align-items: center; padding: var(--space-xs) var(--space-md); font-size: var(--text-sm); font-weight: 600; border-bottom: var(--rule-hair) solid var(--color-rule); }
  .sheet table { width: 100%; border-collapse: collapse; font-size: var(--text-sm); }
  .sheet th { text-align: left; font-weight: 600; color: var(--color-muted); background: var(--color-paper-3); padding: var(--space-2xs) var(--space-sm); }
  .sheet td { padding: var(--space-2xs) var(--space-sm); border-top: var(--rule-hair) solid var(--color-rule); white-space: nowrap; }
  .sheet .rn { color: var(--color-muted); text-align: right; width: 2rem; }
  .why { display: block; font-size: var(--text-xs); font-weight: 600; }
  .r-bad td { background: var(--color-bad-soft); } .r-bad .why { color: var(--color-bad); }
  .r-rep td { background: var(--color-warn-soft); } .r-rep .why { color: var(--color-warn); }
  .track { position: relative; height: 48px; border-top: 2px dashed var(--color-kraft-2); margin-top: var(--space-lg); }
  .ltr { position: absolute; top: -16px; left: 0; width: 40px; height: 28px; fill: var(--color-paper-2); stroke: var(--color-accent); stroke-width: 2; stroke-linejoin: round; }
  .ltr:nth-child(1) { left: 4%; } .ltr:nth-child(2) { left: 30%; } .ltr:nth-child(3) { left: 56%; } .ltr:nth-child(4) { display: none; }
  .inbox ul { list-style: none; margin: 0; padding: 0; }
  .inbox li { display: grid; padding: var(--space-xs) var(--space-md); border-top: var(--rule-hair) solid var(--color-rule); font-size: var(--text-sm); }
  .inbox li:first-child { border-top: 0; }
  .inbox li span { color: var(--color-ink-2); }
  .pc__n { margin-top: var(--space-md); font-size: var(--text-sm); color: var(--color-ink-2); } .pc__n strong { font-size: var(--text-xl); color: var(--color-ink); letter-spacing: -0.02em; }
  .pc__how { position: relative; display: grid; gap: var(--space-2xl); padding-block: var(--space-2xl); }
  .pc__how::before { content: ""; position: absolute; left: 50%; top: var(--space-2xl); bottom: var(--space-2xl); border-left: 2px dashed var(--color-rule-2); }
  .leg { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--space-2xl); align-items: center; }
  .leg--r .frag { order: 2; }
  .frag { justify-self: end; width: min(100%, 26rem); background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); padding: var(--space-lg); }
  .leg--r .frag { justify-self: start; }
  .say { max-width: 30ch; font-size: var(--text-lg); color: var(--color-ink-2); } .say strong { display: block; color: var(--color-ink); font-size: var(--text-xl); letter-spacing: -0.02em; }
  .leg--r .say { justify-self: end; text-align: right; }
  .big { font-size: var(--text-5xl); font-weight: 700; letter-spacing: -0.04em; line-height: 1; }
  .frag--review ul { list-style: none; padding: 0; margin: var(--space-sm) 0 0; border-top: var(--rule-hair) solid var(--color-rule); }
  .frag--review li { padding-top: var(--space-2xs); color: var(--color-ink-2); } .frag--review li span { display: inline-block; min-width: 2.5rem; font-weight: 700; color: var(--color-ink); }
  .frag--letter { font-size: var(--text-xl); display: grid; gap: var(--space-xs); }
  .frag--letter .arrow { font-size: var(--text-sm); color: var(--color-muted); }
  .frag--status { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-lg); align-items: center; }
  .pm { display: grid; place-content: center; text-align: center; width: 104px; height: 104px; border-radius: 50%; border: 3px double; transform: rotate(-8deg); font-weight: 700; line-height: 1.15; }
  .pm small { display: block; font-weight: 400; font-size: var(--text-xs); }
  .pm--live { color: var(--color-accent); background: var(--color-accent-soft); }
  .bar { display: block; height: 8px; border-radius: 4px; background: var(--color-rule); margin-top: var(--space-xs); overflow: hidden; } .bar span { display: block; width: 26%; height: 100%; background: var(--color-accent); }
  /* The one moment: letters run the belt from the file to the inbox twice, all done by 4.9 s (WCAG 2.2.2), then the
     belt rests; the bad rows never leave the sheet. */
  @media (prefers-reduced-motion: no-preference) {
    .ltr { left: 0 !important; display: block !important; animation: pc-run 2s linear 2 both; }
    .ltr:nth-child(2) { animation-delay: 0.3s; } .ltr:nth-child(3) { animation-delay: 0.6s; } .ltr:nth-child(4) { animation-delay: 0.9s; }
    .track { container-type: inline-size; }
    @keyframes pc-run { 0% { transform: translateX(-10px) scale(0.6); opacity: 0; } 15% { transform: translateX(10cqw) scale(1); opacity: 1; } 85% { opacity: 1; } 100% { transform: translateX(calc(100cqw - 30px)) scale(0.8); opacity: 0; } }
  }
  @media (max-width: 60rem) { .pc__hero { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 40rem) {
    .pc__belt { grid-template-columns: minmax(0, 1fr); }
    .sheet td:nth-child(3), .sheet th:nth-child(3) { display: none; }
    .track { height: 40px; margin: 0 auto; width: 2px; border-top: 0; border-left: 2px dashed var(--color-kraft-2); container-type: normal; }
    .ltr { left: -20px !important; top: 6px; } .ltr:nth-child(n+2) { display: none !important; }
    @media (prefers-reduced-motion: no-preference) { .ltr { animation: none; } }
    .pc__how::before { left: 16px; }
    .leg, .leg--r { grid-template-columns: minmax(0, 1fr); gap: var(--space-md); padding-left: var(--space-xl); }
    .leg--r .frag { order: 0; } .frag, .leg--r .frag { justify-self: stretch; width: auto; } .leg--r .say { justify-self: start; text-align: left; }
    .big { font-size: var(--text-4xl); }
  }'''

for name, desc, body, css in [
    ('a-cancelled', 'Round 2, Direction A, Cancelled: one giant postmark stamps the page and its cancellation lines run under the headline.', A, A_CSS),
    ('b-departures', 'Round 2, Direction B, Departures: a split-flap board of the day’s sends; one row turns to Sent and holds its light.', B, B_CSS),
    ('c-sorting-run', 'Round 2, Direction C, Sorting run: a recipients file turns into letters in citizens’ inboxes; the bad rows stay behind.', C, C_CSS),
]:
    page(f'landing/round-2/{name}.html', 'Email citizens, safely and at scale', desc, STATES, 'count', body, css, root='../../')

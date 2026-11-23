"""UX-69: the landing page at / for signed-out visitors (S-100, F-90), three directions to choose from (PM-17).
Legacy: legacy/frontend/src/components/landing/Landing.tsx (hero, "messages sent" counter from
legacy/backend/src/core/routes/stats.routes.ts, Sign in, "Need help? Talk to us", guide link in the footer).
Links: guide https://postman-v1.guides.gov.sg/ today, the S-103 docs site after; contact https://go.gov.sg/postman-contact-us
(legacy/frontend/src/locales/en/messages.po, link.guideUrl and link.contactUsUrl).
States per direction: count (the counter answered) and nocount (it didn't, or isn't built: F-90 "only if cheap").
The number is sample data, not a real total."""
import os
from common import OUT, MARK
from signedout import page

os.makedirs(OUT + 'landing', exist_ok=True)
STATES = ['count', 'nocount']
N = '61,482,309'

HEAD = f'''<header class="lbar">
  <div class="container">
    <a class="wordmark" href="#">{MARK}Postman</a>
    <nav aria-label="Main"><a href="#">Guide</a><a href="#">Contact us</a></nav>
  </div>
</header>'''

COUNT = f'<p class="count" data-show="count"><span class="count__n">{N}</span> <span class="count__l">emails sent with Postman</span></p>'

CSS = '''  .lbar .container { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-xs) var(--space-lg); min-height: 64px; }
  .lbar nav { display: flex; gap: var(--space-lg); font-size: var(--text-sm); font-weight: 600; }
  .lbar nav a { color: var(--color-ink); text-underline-offset: 0.25em; }
  .lbar nav a:hover { color: var(--color-accent); }
  .lead { font-size: var(--text-lg); color: var(--color-ink-2); }
  .count { display: grid; gap: var(--space-3xs); }
  .count__n { font-size: var(--text-4xl); font-weight: 700; letter-spacing: -0.04em; line-height: 1; }
  .count__l { font-size: var(--text-sm); color: var(--color-muted); }
  .hero-h { font-size: var(--text-6xl); letter-spacing: -0.035em; line-height: 1; max-width: 14ch; }
  @media (max-width: 40rem) { .hero-h { font-size: var(--text-4xl); } .count__n { font-size: var(--text-3xl); } }'''

# ---------- A. Doorway: the landing is the sign-in ----------
CARD = '''<form class="card a__card" novalidate>
        <h2>Sign in</h2>
        <div class="field-row"><label for="email">Email address</label><p class="hint" id="email-hint">Your .gov.sg email, for example name@agency.gov.sg</p>
          <input class="input" id="email" type="email" autocomplete="email" aria-describedby="email-hint"></div>
        <button class="btn btn--primary btn--lg btn--block" type="submit">Get code</button>
      </form>'''

A = f'''{HEAD}
<main id="main" class="a">
  <div class="container a__grid">
    <div class="a__pitch">
      <h1 class="hero-h">Email citizens, safely and at scale.</h1>
      <p class="lead">For Singapore public officers.</p>
      {COUNT}
    </div>
    {CARD}
  </div>
</main>'''

A_CSS = CSS + '''
  .a { display: grid; align-items: center; min-height: calc(100dvh - 28px - 64px - 72px); padding-block: var(--space-xl); }
  .a__grid { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 26rem); gap: var(--space-2xl); align-items: center; }
  .a__pitch { display: grid; gap: var(--space-md); align-content: center; }
  .a__pitch .count { margin-top: var(--space-lg); padding-top: var(--space-md); border-top: var(--rule-hair) solid var(--color-rule); max-width: 24rem; }
  .a__card { display: grid; gap: var(--space-md); }
  .a__card h2 { font-size: var(--text-2xl); margin: 0; }
  .btn--block { width: 100%; }
  @media (max-width: 52rem) { .a__grid { grid-template-columns: minmax(0, 1fr); gap: var(--space-xl); } .a { align-items: start; } }'''

# ---------- B. Postmarked: the envelope greets you and carries the count ----------
WAVES = '<svg class="waves" viewBox="0 0 64 44" aria-hidden="true"><path d="M2 8c5-4 10 4 15 0s10 4 15 0 10 4 15 0 10 4 15 0M2 22c5-4 10 4 15 0s10 4 15 0 10 4 15 0 10 4 15 0M2 36c5-4 10 4 15 0s10 4 15 0 10 4 15 0 10 4 15 0" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
B = f'''{HEAD}
<main id="main" class="b">
  <div class="container">
    <div class="b__head">
      <h1 class="hero-h">Email citizens, safely and at scale.</h1>
      <p class="lead">For Singapore public officers.</p>
      <a class="btn btn--primary btn--lg" href="#">Sign in</a>
    </div>
    <div class="envelope b__env">
      <dl class="envelope__from"><dt>From</dt><dd>Your agency via Postman</dd></dl>
      <span class="b__stamp" aria-hidden="true">{MARK}</span>
      <div class="envelope__to" data-show="count"><span class="lbl">Emails sent with Postman</span><span class="count">{N}</span></div>
      <div class="envelope__to" data-show="nocount" aria-hidden="true"><span class="lbl">To</span><span class="count b__to">Citizens of Singapore</span></div>
      <p class="postmark" aria-hidden="true">{WAVES}<strong>Sent</strong></p>
    </div>
  </div>
</main>'''

B_CSS = CSS + '''
  .b { padding-block: var(--space-xl) var(--space-lg); }
  .b__head { display: grid; justify-items: center; text-align: center; gap: var(--space-md); }
  .b__head .hero-h { max-width: 18ch; }
  .b__head .btn { margin-top: var(--space-xs); min-width: 12rem; }
  .b__env { max-width: 46rem; margin: var(--space-2xl) auto 0; min-height: 300px; grid-template-columns: minmax(0, 1fr) auto; transform: rotate(-1deg); }
  .b__stamp { grid-column: 2; grid-row: 1; display: grid; place-items: center; width: 96px; height: 112px; background: var(--color-paper-2); background-clip: padding-box; border: 6px dotted var(--color-paper-2); outline: var(--rule-hair) solid var(--color-rule-2); outline-offset: -12px; transform: rotate(3deg); }
  .b__stamp .mark { width: 64px; height: 46px; color: var(--color-stamp); }
  .b__env .envelope__to { align-self: center; }
  .b__to { font-size: var(--text-4xl) !important; }
  .postmark { position: absolute; right: 168px; top: 30px; width: 120px; height: 120px; display: grid; place-items: center; border: 3px double var(--color-ok); border-radius: 50%; color: var(--color-ok); background: color-mix(in srgb, var(--color-ok-soft) 70%, transparent); transform: rotate(-12deg); }
  .postmark strong { font-size: var(--text-lg); }
  .postmark .waves { position: absolute; left: -58px; top: 36px; width: 64px; height: 44px; }
  /* One quiet arrival, CSS only: the envelope settles, then the postmark lands. Off under reduced motion (DESIGN.md Motion). */
  @media (prefers-reduced-motion: no-preference) {
    .b__env { animation: settle 420ms var(--ease-paper, ease-out) both; }
    .postmark { animation: stamp 260ms 520ms ease-out both; }
    @keyframes settle { from { opacity: 0; transform: translateY(12px) rotate(-1deg); } }
    @keyframes stamp { from { opacity: 0; transform: scale(1.25) rotate(-12deg); } }
  }
  @media (max-width: 40rem) {
    .b__env { margin-top: var(--space-xl); min-height: 0; transform: none; grid-template-columns: minmax(0, 1fr) auto; }
    .b__stamp { width: 72px; height: 84px; }
    .b__stamp .mark { width: 44px; height: 32px; }
    .b__env .count { font-size: var(--text-4xl); }
    .postmark { right: 56px; top: 56px; width: 76px; height: 76px; }
    .postmark strong { font-size: var(--text-md); }
    .postmark .waves { display: none; }
    .b__to { font-size: var(--text-2xl) !important; }
  }'''

# ---------- C. Field guide: the job in four steps, each linked to its guide page ----------
STEPS = [
    ('Upload recipients', 'Every address is checked before anything is sent.', 'Preparing a recipients file'),
    ('Write your message', 'Add fields like {{name}} from your file.', 'Personalising a message'),
    ('Send a test', 'See it in your own inbox first.', 'Sending a test'),
    ('Send and track', 'See what was delivered, bounced or unsubscribed.', 'Reading delivery results'),
]
steps = ''.join(f'<li class="c__step"><h3>{t}</h3><p>{d}</p><a class="link" href="#">{l}</a></li>' for t, d, l in STEPS)
C = f'''{HEAD}
<main id="main" class="c">
  <div class="container">
    <section class="c__hero">
      <div class="c__pitch">
        <h1 class="hero-h">Email citizens, safely and at scale.</h1>
        <p class="lead">For Singapore public officers with a .gov.sg email.</p>
        <a class="btn btn--primary btn--lg" href="#">Sign in</a>
      </div>
      {COUNT}
    </section>
    <section class="c__how" aria-labelledby="how">
      <h2 id="how">How a campaign works</h2>
      <ol class="c__steps">{steps}</ol>
    </section>
    <p class="c__api">Sending from your own system? <a class="link" href="#">Use the API</a></p>
  </div>
</main>'''

C_CSS = CSS + '''
  .c { padding-block: var(--space-2xl) 0; }
  .c__hero { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-xl); align-items: end; padding-bottom: var(--space-2xl); border-bottom: var(--rule-hair) solid var(--color-rule); }
  .c__pitch { display: grid; gap: var(--space-md); justify-items: start; }
  .c__pitch .btn { margin-top: var(--space-xs); min-width: 12rem; }
  .c__hero .count { text-align: right; }
  .c__how { padding-block: var(--space-xl); }
  .c__how h2 { margin-bottom: var(--space-lg); }
  .c__steps { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-md); counter-reset: step; }
  .c__step { position: relative; display: flex; flex-direction: column; gap: var(--space-xs); background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); padding: var(--space-lg) var(--space-md) var(--space-md); counter-increment: step; }
  .c__step::before { content: counter(step); font-size: var(--text-3xl); font-weight: 700; letter-spacing: -0.04em; line-height: 1; color: var(--color-accent); }
  .c__step h3 { font-size: var(--text-lg); }
  .c__step p { flex: 1; color: var(--color-ink-2); }
  .c__step .link { align-self: start; margin-top: var(--space-xs); font-size: var(--text-sm); }
  .c__api { color: var(--color-ink-2); }
  @media (max-width: 60rem) { .c__steps { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 40rem) {
    .c { padding-top: var(--space-xl); }
    .c__hero { grid-template-columns: minmax(0, 1fr); padding-bottom: var(--space-xl); }
    .c__hero .count { text-align: left; }
    .c__steps { grid-template-columns: minmax(0, 1fr); }
  }'''

for name, desc, body, css in [
    ('a-doorway', 'Direction A, Doorway: the landing page is the sign-in, with the tagline and the counter beside it.', A, A_CSS),
    ('b-postmarked', 'Direction B, Postmarked: one large envelope greets the visitor and carries the emails-sent count.', B, B_CSS),
    ('c-field-guide', 'Direction C, Field guide: the tagline and Sign in, then the job in four steps, each linked to its guide page.', C, C_CSS),
]:
    page(f'landing/{name}.html', 'Email citizens, safely and at scale', desc, STATES, 'count', body, css, root='../')

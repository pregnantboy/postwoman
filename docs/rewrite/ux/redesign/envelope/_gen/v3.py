"""UX-43d: the safe campaign page. One column of parts with the same anatomy, Send fixed in the header, the theme in materials."""
from common import *

STATES = ['new', 'nofile', 'partial', 'ready', 'tested']
TO_DONE, FROM_DONE, MSG_DONE = 'partial ready tested', 'nofile ready tested', 'nofile partial ready tested'
LIVE = 'ready tested'
LEAD = {'to': 'new nofile', 'from': 'partial', 'message': '', 'test': 'ready'}


def marker(n, done, nxt):
    todo = ' '.join(s for s in STATES if s not in done.split() and s not in nxt.split())
    out = f'<span class="mk mk--done" data-show="{done}" aria-hidden="true">{CHECK}</span>' if done else ''
    out += f'<span class="mk mk--next" data-show="{nxt}" aria-hidden="true">{n}</span>' if nxt else ''
    out += f'<span class="mk" data-show="{todo}" aria-hidden="true">{n}</span>' if todo else ''
    return out


def status(done, nxt, todo_word='To do'):
    todo = ' '.join(s for s in STATES if s not in done.split() and s not in nxt.split())
    out = f'<span class="st st--done" data-show="{done}">Done</span>' if done else ''
    out += f'<span class="st st--next" data-show="{nxt}">Next</span>' if nxt else ''
    out += f'<span class="st" data-show="{todo}">{todo_word}</span>' if todo else ''
    return out


def part(key, n, label, done, rows):
    """rows: list of (states, summary html, button html)."""
    body = ''.join(f'''
          <div class="part__body" data-show="{st}"><p class="part__sum">{summ}</p><div class="part__act">{btn}</div></div>''' for st, summ, btn in rows)
    return f'''
        <section class="part" id="sec-{key}" tabindex="-1" aria-labelledby="h-{key}">
          {marker(n, done, LEAD[key])}
          <div class="part__main">
            <div class="part__head"><h2 id="h-{key}">{label}</h2>{status(done, LEAD[key]) if key != 'test' else ''}</div>{body}
          </div>
        </section>'''


B = lambda label, next_states='', extra='', href=None: (
    (f'<a class="btn btn--row" href="{href}"{extra}>{label}</a>' if href else f'<button class="btn btn--row" type="button"{extra}>{label}</button>'))


def nextable(label, states_next, states_all, href=None, extra=''):
    """The same button, navy-outlined where this part leads."""
    rest = ' '.join(s for s in states_all.split() if s not in states_next.split())
    a = f'<a class="btn btn--row btn--next" href="{href}" data-show="{states_next}">{label}</a>' if href else f'<button class="btn btn--row btn--next" type="button" data-show="{states_next}"{extra}>{label}</button>'
    b = (f'<a class="btn btn--row" href="{href}" data-show="{rest}">{label}</a>' if href else f'<button class="btn btn--row" type="button" data-show="{rest}"{extra}>{label}</button>') if rest else ''
    return a + b


parts = ''.join([
    part('to', 1, 'To', TO_DONE, [
        (TO_DONE, '<strong>4,812 recipients</strong> from flu-oct.csv. 390 rows left out: 312 invalid, 48 repeated, 27 unsubscribed, 3 bounced or reported as spam.', B('Review recipients', href='recipients.html#review')),
        ('new nofile', 'Nobody yet. Upload a CSV file with a column named recipient. We check every address before anything is sent.', nextable('Upload recipients', 'new nofile', 'new nofile', href='recipients.html#upload')),
    ]),
    part('from', 2, 'From', FROM_DONE, [
        (FROM_DONE, '<strong>Ministry of Health via Postman</strong>. Replies go to officer@example.gov.sg.', B('Edit sender')),
        ('new partial', 'Add the sender name citizens will see, as “Name via Postman”.', nextable('Add sender', 'partial', 'new partial')),
    ]),
    part('message', 3, 'Message', MSG_DONE, [
        (MSG_DONE, f'<strong>Your free flu jab is ready, {FIELD}</strong>', B('Edit message')),
        ('new', 'Write the subject and the email. Type {{ to add a field from your file, like ' + FIELD + '.', B('Write message')),
    ]),
    f'''
        <section class="part" id="sec-test" tabindex="-1" aria-labelledby="h-test">
          {marker(4, 'tested', 'ready')}
          <div class="part__main">
            <div class="part__head"><h2 id="h-test">Test</h2><span class="st st--done" data-show="tested">Done</span><span class="tag" data-hide="tested">Recommended</span></div>
            <div class="part__body" data-show="ready"><p class="part__sum">No test sent yet. It goes to officer@example.gov.sg, filled in with row 2.</p><div class="part__act"><button class="btn btn--row btn--next" type="button">Send a test</button></div></div>
            <div class="part__body" data-show="new nofile partial"><p class="part__sum why" id="test-why"><span data-show="new">Write a subject and message first.</span><span data-show="nofile">Add recipients first. Your message uses fields, so the test fills them from a recipient.</span><span data-show="partial">Add a sender name first.</span></p><div class="part__act"><button class="btn btn--row" type="button" aria-disabled="true" aria-describedby="test-why">Send a test</button></div></div>
            <div class="part__body" data-show="tested"><p class="part__sum">Sent at 10:53 am SGT to officer@example.gov.sg, using row 2. It matches the message as it is now.</p><div class="part__act"><button class="btn btn--row" type="button">Send another</button></div></div>
          </div>
        </section>''',
])

letter = f'''<aside class="sheet-wrap" aria-labelledby="letter-h">
      <h2 id="letter-h" class="aside-h">What citizens will read</h2>
      <div class="paper" data-hide="new">
        <div class="paper__head">
          <div class="row" data-show="{TO_DONE}">
            <span>As row 2 of 4,812 will see it, tan.ah.kow@example.com</span>
            <span class="pg"><button class="btn btn--sm" type="button" aria-label="Previous recipient" aria-disabled="true">{PREV}</button><button class="btn btn--sm" type="button" aria-label="Next recipient">{NEXT}</button></span>
          </div>
          <p class="note-line" data-show="nofile">Fields show as {FIELD} until you add recipients. Then you can preview each recipient’s email.</p>
        </div>
        <div class="mail">
          <p class="mail__from"><strong>Ministry of Health via Postman</strong><span data-show="{TO_DONE}">Your free flu jab is ready, Tan Ah Kow</span><span data-show="nofile">Your free flu jab is ready, {FIELD}</span></p>
          <div class="mail__mast">Singapore Government emails are sent from .gov.sg addresses</div>
          <div class="mail__body">
            <p data-show="{TO_DONE}">Dear Tan Ah Kow,</p><p data-show="nofile">Dear {FIELD},</p>
            <p>Your free flu jab is ready. Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am.</p>
            <p><strong>What to bring</strong></p>
            <ul><li>Your NRIC</li><li>Your appointment letter (this email is enough)</li></ul>
          </div>
        </div>
      </div>
      <div class="paper paper--blank" data-show="new"><p class="muted">Your email will appear here as citizens will see it, once you write a subject and message.</p></div>
    </aside>'''

body = f'''<main id="main" class="container">
  <a class="back link" href="list.html">Back to campaigns</a>
  <div class="phead">
    <div class="phead__title">
      <h1>Flu jab reminder, Oct 2026</h1>
      <p class="stamp stamp--badge"><span class="visually-hidden">Status: </span>Draft</p>
      <span class="muted" data-hide="new">Saved at 10:51 am SGT</span><span class="muted" data-show="new">Draft created at 10:12 am SGT</span>
      <button class="btn btn--quiet" type="button">Rename</button>
    </div>
    <div class="phead__send">
      <button class="btn btn--primary btn--lg" type="button" aria-describedby="send-hint" data-show="{LIVE}">Send to 4,812 recipients</button>
      <p class="muted" id="send-hint" data-show="{LIVE}">You’ll see a summary before anything is sent.</p>
      <button class="btn btn--primary btn--lg" type="button" aria-disabled="true" aria-describedby="send-why" data-hide="{LIVE}">Send</button>
      <p class="why" id="send-why" data-hide="{LIVE}"><span data-show="new">To send: add recipients, a sender name and a message.</span><span data-show="nofile">To send: add recipients.</span><span data-show="partial">To send: add a sender name.</span></p>
    </div>
  </div>

  <div class="split">
    <div class="parts">{parts}
    </div>
    {letter}
  </div>
</main>'''

CSS = '''  :root { --color-mail-paper: #fffefa; --color-mail-ink: #222222; --color-mail-band: #f0f0f0; --font-mail: Arial, Helvetica, sans-serif;
    --color-crease: color-mix(in oklab, var(--color-paper-2) 92%, var(--color-ink)); }
  .back { display: inline-block; color: var(--color-muted); margin-bottom: var(--space-xs); }
  .phead { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: var(--space-md) var(--space-xl); margin-bottom: var(--space-xl); }
  .phead__title { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs) var(--space-md); min-width: 0; }
  .phead__send { display: grid; justify-items: end; gap: var(--space-2xs); max-width: 20rem; text-align: right; }
  .phead__send .btn { min-width: 16rem; }
  .why { font-weight: 600; color: var(--color-ink); }
  /* The stamp is the status badge: small, perforated, read-only */
  .stamp--badge { width: auto; min-height: 0; padding: var(--space-2xs) var(--space-sm); border-width: 4px; outline-offset: -7px; font-size: var(--text-sm); transform: rotate(-2deg); }

  .split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 26rem); gap: var(--space-2xl); align-items: start; }
  /* The parts: one card, same anatomy on every row */
  .parts { background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); box-shadow: 0 2px 6px -3px var(--color-shadow); }
  .part { display: grid; grid-template-columns: 2rem minmax(0, 1fr); gap: var(--space-md); padding: var(--space-lg); border-bottom: var(--rule-hair) solid var(--color-rule); }
  .part:last-child { border-bottom: 0; }
  .part:focus { outline: 2px solid var(--color-focus); outline-offset: -2px; border-radius: var(--radius-card); }
  .mk { width: 2rem; height: 2rem; border-radius: 50%; display: grid; place-items: center; font-weight: 700; font-size: var(--text-sm); color: var(--color-muted); border: var(--rule-hair) solid var(--color-rule-2); background: var(--color-paper); }
  .mk--next { background: var(--color-accent); border-color: var(--color-accent); color: var(--color-accent-ink); }
  .mk--done { background: var(--color-ok-soft); border-color: var(--color-ok-rule); color: var(--color-ok); }
  .part__head { display: flex; align-items: center; gap: var(--space-xs); min-height: 2rem; }
  .part__head h2 { font-size: var(--text-lg); }
  .st { font-size: var(--text-sm); color: var(--color-muted); }
  .st--done { color: var(--color-ok); font-weight: 600; }
  .st--next { color: var(--color-accent); font-weight: 600; }
  .tag { display: inline-block; padding: 0 var(--space-xs); border-radius: var(--radius-pill); background: var(--color-accent-soft); color: var(--color-accent); font-size: var(--text-xs); font-weight: 600; line-height: 1.7; }
  .part__body { display: grid; grid-template-columns: minmax(0, 1fr) 12rem; gap: var(--space-sm) var(--space-lg); align-items: start; margin-top: var(--space-2xs); }
  .part__sum { color: var(--color-ink-2); max-width: 52ch; }
  .part__sum.why { color: var(--color-ink); }
  .part__act { display: flex; justify-content: flex-end; }
  .btn--row { width: 100%; }
  .btn--next { border: 2px solid var(--color-accent); color: var(--color-accent); font-weight: 600; }
  .btn--next:hover { background: var(--color-accent-soft); }

  /* The letter: the email preview on a sheet of paper, with one fold */
  .aside-h { font-size: var(--text-md); color: var(--color-muted); font-weight: 400; margin-bottom: var(--space-sm); }
  .paper { position: relative; border: var(--rule-hair) solid var(--color-rule); border-radius: 2px; box-shadow: 0 10px 24px -14px var(--color-shadow), 0 1px 2px var(--color-shadow);
    background: linear-gradient(to bottom, var(--color-paper-2) 0 38%, var(--color-crease) 38% calc(38% + 1px), var(--color-paper-2) calc(38% + 1px)); }
  .paper__head { padding: var(--space-md) var(--space-lg) 0; }
  .paper .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-xs); color: var(--color-muted); font-size: var(--text-sm); }
  .note-line { color: var(--color-muted); font-size: var(--text-sm); }
  .pg { display: flex; gap: var(--space-2xs); }
  .pg .btn { min-width: 32px; padding: 0; }
  .mail { padding: var(--space-md) var(--space-lg) var(--space-lg); }
  .mail__from { display: grid; font-size: var(--text-sm); margin-bottom: var(--space-sm); }
  .mail__mast { background: var(--color-mail-band); color: var(--color-mail-ink); font: var(--text-xs)/1.6 var(--font-mail); padding: var(--space-2xs) var(--space-md); }
  .mail__body { background: var(--color-mail-paper); color: var(--color-mail-ink); font-family: var(--font-mail); line-height: 1.55; padding: var(--space-md); border: var(--rule-hair) solid var(--color-rule); }
  .mail__body p, .mail__body ul { margin: 0 0 var(--space-sm); }
  .paper--blank { min-height: 20rem; padding: var(--space-xl) var(--space-lg); background: repeating-linear-gradient(to bottom, transparent 0 31px, var(--color-rule) 31px 32px), var(--color-paper-2); }

  @media (max-width: 60rem) { .split { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 40rem) {
    .phead { grid-template-columns: minmax(0, 1fr); }
    .phead__send { justify-items: stretch; text-align: left; max-width: none; width: 100%; }
    .phead__send .btn { min-width: 0; width: 100%; }
    .part { padding: var(--space-md); grid-template-columns: 2rem minmax(0, 1fr); gap: var(--space-sm); }
    .part__body { grid-template-columns: minmax(0, 1fr); }
    .mail { padding: var(--space-sm); }
  }'''

page('campaign-v3.html', 'Flu jab reminder, Oct 2026', 'Campaign page, UX-43d: one column of parts in order, Send fixed in the header, the letter as the preview.', STATES, 'new', body, CSS)

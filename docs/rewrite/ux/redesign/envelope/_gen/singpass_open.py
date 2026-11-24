"""UX-73: the citizen's page for a Singpass-verified message at /p?id= and the fixed test page /p/test (S-146; ADR 0006 §6, §8).
Replaces UX-71's unlock page (unlock.py, kept for history). Legacy: legacy/frontend/src/components/protected/Protected.tsx.

Plain server-rendered pages served by the `unlock` service: they need no script (the harness script below only switches the
mock's states), every action is a form button (Log in with Singpass and Try again POST /p/login; Log out POSTs /p/logout).
Unknown id, malformed id and a mismatch are one page ("wasn't sent to this Singpass account"), and no page names the agency,
campaign or recipient before the match. The pop-up postie (D-175) is decoration: a still pose file, alt="", never the only
carrier of a state. The Singpass button is a plain labelled button here; the build uses Singpass's own login button asset."""
from common import INFO, CHECK, MARK
from signedout import page

STATES = ['login', 'test', 'returning', 'message', 'notsent', 'delegated', 'expired', 'unfinished', 'down', 'rate', 'timeout', 'cantopen']
POSES = 'mascot/round-2/c/poses'
ds = lambda s: f' data-show="{s}"'
ALERT = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2M8 10.6v1.2" stroke="currentColor" stroke-width="1.6"/></svg>'


def postie(pose):
    if pose == 'wave':   # the one moving pose: still twin under reduced motion (FE-142)
        return (f'<picture class="postie"><source srcset="{POSES}/wave.svg" media="(prefers-reduced-motion: no-preference)">'
                f'<img src="{POSES}/wave-still.svg" alt="" width="160" height="200"></picture>')
    return f'<img class="postie" src="{POSES}/{pose}.svg" alt="" width="160" height="200">'


LOGIN = '<form method="post" action="/p/login"><input type="hidden" name="id" value="…"><button class="btn btn--primary btn--lg btn--block sp" type="submit">Log in with Singpass</button></form>'
RETRY = LOGIN.replace('>Log in with Singpass<', '>Try again<')
LOGOUT = '<form method="post" action="/p/logout"><button class="btn btn--lg btn--block" type="submit">Log out</button></form>'
# Provisional until the human hears from Singpass on B2 (D-181 (2)); ADR B3: people without Singpass can't open these messages
NOSP = '<p class="nosp">No Singpass? Contact the agency that sent you the email.</p>'

# (state, pose, heading, body, actions)
CARDS = [
    ('login', 'wave', 'Log in with Singpass to open your message',
     '<p>Only the person this message was sent to can open it.</p>',
     LOGIN + '<p class="hint">You’ll scan a QR code with the Singpass app on your phone.</p>' + NOSP),
    ('notsent', 'puzzled', 'This message wasn’t sent to this Singpass account',
     '<p>Check that you opened the link from your own email. If someone else is logged in on this device, log out, then log in with your own Singpass.</p>',
     LOGOUT + '<p class="nosp">Think it’s yours? Contact the agency that sent the email. They may have a different NRIC or FIN for you.</p>'),
    ('delegated', 'puzzled', 'Log in with your own Singpass account',
     '<p>Only the person this message was sent to can open it, with their own Singpass. It can’t be opened by someone acting for them.</p>',
     RETRY),
    ('expired', 'rest', 'This message has expired',
     '<p>It can’t be opened any more. Contact the agency that sent it if you still need it.</p>',
     LOGOUT),
    ('unfinished', 'puzzled', 'You didn’t finish logging in',
     '<p>Nothing was opened. Try again, and finish logging in on the Singpass app.</p><p class="hint">If you opened the link inside an email app, try your phone’s browser instead.</p>',
     RETRY + NOSP),
    ('down', 'rest', 'Singpass isn’t available right now',
     '<p>Your message is safe. Try again in a few minutes.</p>',
     RETRY),
    ('rate', 'rest', 'Too many tries from your network',
     '<p>Wait a few minutes, then try again.</p>',
     ''),
    ('timeout', 'rest', 'You were logged out',
     '<p>To keep your messages safe, you’re logged out 15 minutes after you log in. Log in again to open this message.</p>',
     LOGIN),
    ('cantopen', 'puzzled', 'We can’t open messages right now',
     '<p>Your message is safe. Try again later.</p>',
     '<form method="get" action="/p"><input type="hidden" name="id" value="…"><button class="btn btn--primary btn--lg btn--block" type="submit">Try again</button></form>'),
]
cards = ''.join(f'''
    <div class="card un"{ds(s)}>
      <h1>{h}</h1>
      {b}
      {a}
    </div>''' for s, p, h, b, a in CARDS)
posties = ''.join(f'<div class="un__art"{ds(s)} aria-hidden="true">{postie(p)}</div>' for s, p, *_ in CARDS)

# /p/test: what a person sees before they log in, as a sample (ADR §8); the button doesn't start a login
TEST = f'''
    <div class="testband" role="note"{ds('test')}><strong>This is a test page.</strong> In the real email, this link opens a page like this one. The person logs in with Singpass and sees only their own message. Tests never open a real message.</div>
    <div class="un__art"{ds('test')} aria-hidden="true">{postie('wave')}</div>
    <div class="card un"{ds('test')}>
      <h1>Log in with Singpass to open your message</h1>
      <p>Only the person this message was sent to can open it.</p>
      <button class="btn btn--primary btn--lg btn--block sp" type="button" aria-disabled="true" aria-describedby="test-why">Log in with Singpass</button>
      <p class="hint" id="test-why">Not available on the test page.</p>
      {NOSP}
    </div>'''

MSG = 'returning message'
body = f'''<main id="main" class="so" data-hide="{MSG}">
  <div class="so__col">
    <span class="wordmark so__mark">{MARK}Postman</span>
    {TEST}
    {posties}
    {cards}
  </div>
</main>
<main class="msg-page container"{ds(MSG)}>
  <div class="msg-bar"><span class="wordmark">{MARK}Postman</span><span class="who">Logged in with Singpass</span>{LOGOUT.replace('btn--lg btn--block', 'btn--sm')}</div>
  <p class="note note--ok" role="status"{ds('returning')}>{CHECK}<span><strong>You’re logged in.</strong> For the next 15 minutes you can open other messages sent to you without logging in again.</span></p>
  <p class="note trust">{INFO}<span><strong>Only trust links that end in .gov.sg.</strong> Don’t share the link to this page.</span></p>
  <article class="mail" aria-label="Your message">
    <div class="mail__mast">Singapore Government emails are sent from .gov.sg addresses</div>
    <div class="mail__body">
      <p>Dear Tan Ah Kow,</p>
      <p>Here is your payslip for November 2026.</p>
      <table><tr><th>Basic pay</th><td>$4,200.00</td></tr><tr><th>CPF (employee)</th><td>$840.00</td></tr><tr><th>Net pay</th><td>$3,360.00</td></tr></table>
      <p>Ministry of Manpower, Payroll</p>
    </div>
  </article>
  <p class="muted until">You can open this message until 24 Nov 2027.</p>
</main>'''

CSS = '''  .card.un { display: grid; gap: var(--space-md); }
  .un h1 { margin: 0; font-size: var(--text-2xl); }
  .un p { margin: 0; }
  .un form { display: grid; }
  .btn--block { width: 100%; }
  /* Placeholder for Singpass's own login button (their asset and colours at build) */
  .sp { letter-spacing: 0; }
  .nosp { font-size: var(--text-sm); color: var(--color-ink-2); padding-top: var(--space-sm); border-top: var(--rule-hair) solid var(--color-rule); }
  /* The pop-up postie stands on the card's top edge, as on its pop-up tab */
  .un__art { justify-self: center; width: 7.5rem; margin-bottom: calc(var(--space-md) * -1); position: relative; z-index: 1; }
  .postie, .un__art img { display: block; width: 100%; height: auto; }
  .testband { padding: var(--space-sm) var(--space-md); background: var(--color-warn-soft); border: var(--rule-hair) solid var(--color-warn-rule); border-radius: var(--radius-card); color: var(--color-ink); font-size: var(--text-sm); }
  .msg-page { padding-block: var(--space-lg) var(--space-xl); display: grid; gap: var(--space-md); max-width: 46rem; }
  .msg-bar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs) var(--space-md); }
  .msg-bar .who { margin-left: auto; color: var(--color-ink-2); font-size: var(--text-sm); }
  .note--ok .icon { color: var(--color-ok); }
  .trust { align-items: start; }
  .until { font-size: var(--text-sm); }
  /* The message: the citizen email's own look (packages/templating theme), in the sandboxed frame */
  :root { --color-mail-paper: #fffefa; --color-mail-ink: #222222; --color-mail-band: #f0f0f0; --font-mail: Arial, Helvetica, sans-serif; --stored-table-rule: #b5c4ff; }
  .mail { box-shadow: var(--shadow-card); border-radius: var(--radius-card); overflow: hidden; }
  .mail__mast { background: var(--color-mail-band); color: var(--color-mail-ink); font: var(--text-xs)/1.6 var(--font-mail); padding: var(--space-2xs) var(--space-md); }
  .mail__body { background: var(--color-mail-paper); color: var(--color-mail-ink); font-family: var(--font-mail); line-height: 1.55; padding: var(--space-lg); }
  .mail__body p { margin: 0 0 var(--space-sm); }
  .mail__body table { border-collapse: collapse; margin: 0 0 var(--space-sm); }
  .mail__body th, .mail__body td { border: 1px solid var(--stored-table-rule); padding: var(--space-2xs) var(--space-xs); text-align: left; }
  @media (max-width: 40rem) { .msg-bar .who { margin-left: 0; flex-basis: 100%; order: 2; } .un__art { width: 6rem; } }'''

page('singpass-open.html', 'Your message', 'The citizen page for a Singpass-verified message (UX-73, S-146, ADR 0006 §6): log in with Singpass, returning, the message, not sent to this account, delegated login refused, expired, unfinished login, Singpass down, rate limited, logged out after 15 minutes, can’t open right now, and the /p/test page.', STATES, 'login', body, CSS)

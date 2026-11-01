"""UX-52: sign-in (S-010, J13, D-052, D-054 (4)-(5), D-058, D-133 (1)). Copy is LoginPage.tsx's unless the README lists
it as new. Every state of auth/LoginPage.tsx: the email step, the code step, their errors and busy states, and the
four signed-out notices."""
from common import MARK, INFO, SPIN
from signedout import page

EMAIL_STATES = ['email', 'email-empty', 'email-format', 'email-not-gov', 'sending', 'send-failed',
                'notice-idle', 'notice-absolute', 'notice-other', 'signed-out']
CODE_STATES = ['code', 'code-ready', 'code-empty', 'code-format', 'code-wrong', 'code-expired', 'rate-limited',
               'signin-failed', 'signing-in', 'resent', 'already-sent']
STATES = EMAIL_STATES + CODE_STATES
ALERT = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2M8 10.6v1.2" stroke="currentColor" stroke-width="1.6"/></svg>'
EMAIL = 'tan_ah_kow@moh.gov.sg'
CONTACT = '<a class="link" href="#">contact us</a>'

NOTICES = {
    'notice-idle': 'You were signed out because you hadn’t used Postman for 30 minutes. Your drafts are saved. Sign in to carry on.',
    'notice-absolute': 'You were signed out because sessions last 12 hours. Your drafts are saved. Sign in to carry on.',
    'notice-other': 'You were signed out. Sign in to carry on.',
    'signed-out': 'You’ve signed out.',
}
EMAIL_ERR = {
    'email-empty': ('Enter your email address.', ''),
    'email-format': ('Enter an email address in the format name@agency.gov.sg.', 'tan_ah_kow@moh'),
    'email-not-gov': ('Use your .gov.sg work email. Postman is only for public officers.', 'tan.ah.kow@gmail.com'),
    'send-failed': (f'We couldn’t send the code. Try again in a few minutes. If it keeps happening, {CONTACT}.', EMAIL),
}
CODE_ERR = {
    'code-empty': ('Enter the code from your email.', ''),
    'code-format': ('The code has 8 letters and numbers. Check your email and try again.', 'K7Q4M2'),
    'code-wrong': ('That code didn’t work. You have 4 more tries.', 'K7Q4M2PX'),
    'code-expired': ('This code has expired or been tried too many times. Ask for a new code.', 'K7Q4M2PX'),
    'rate-limited': ('Too many tries. Try again after 4:12 pm SGT.', 'K7Q4M2PX'),
    'signin-failed': (f'We couldn’t sign you in. Try again in a few minutes. If it keeps happening, {CONTACT}.', 'K7Q4M2PX'),
}
# Shown visibly now (today they are sr-only status text), so a sighted officer also knows a code went out.
STATUS = {
    'resent': f'We sent a new code to {EMAIL}. The earlier code no longer works.',
    'already-sent': f'We already sent a code to {EMAIL}. Use that code, or ask for a new one when the wait ends.',
}

ds = lambda sts: f' data-show="{" ".join(sts)}"'


def field(fid, label, hint, errs, typ, values, extra, states):
    """Label, hint, the error above the input (role=alert, focus moves to the input), then the input; one input per look.
    values: state -> value for the states without an error."""
    cls = 'input input--code' if fid == 'code' else 'input'
    out = f'<div class="field-row"><label for="{fid}">{label}</label><p class="hint" id="{fid}-hint">{hint}</p>'
    for s, (msg, _) in errs.items():
        out += f'<p class="err" id="{fid}-err-{s}" role="alert"{ds([s])}>{ALERT}<span>{msg}</span></p>'
    looks = {}
    for s in states:
        if s not in errs:
            looks.setdefault(values.get(s, ''), []).append(s)
    for i, (v, sts) in enumerate(looks.items()):
        name = f' id="{fid}"' if i == 0 else f' aria-label="{label}"'
        out += f'<input class="{cls}"{name} type="{typ}" value="{v}" aria-describedby="{fid}-hint"{extra}{ds(sts)}>'
    for s, (_, v) in errs.items():
        out += f'<input class="{cls}" type="{typ}" aria-label="{label}" value="{v}" aria-invalid="true" aria-describedby="{fid}-err-{s} {fid}-hint"{extra}{ds([s])}>'
    return out + '</div>'


email_field = field('email', 'Email address', 'Your .gov.sg email, for example name@agency.gov.sg', EMAIL_ERR, 'email', {'sending': EMAIL}, ' autocomplete="email"', EMAIL_STATES)
code_field = field('code', 'Code', f'We sent an 8-character code to {EMAIL}. It works until 3:42 pm SGT.', CODE_ERR, 'text',
                   {s: 'K7Q4M2PX' for s in ['signing-in']}, ' autocomplete="one-time-code" autocapitalize="characters" spellcheck="false"', CODE_STATES)

notices = ''.join(f'<div class="note" role="region" aria-label="Signed out" tabindex="-1"{ds([s])}>{INFO}<p>{t}</p></div>' for s, t in NOTICES.items())
statuses = ''.join(f'<p class="status-line" role="status"{ds([s])}>{INFO}<span>{t}</span></p>' for s, t in STATUS.items())
WAITING = [s for s in CODE_STATES if s != 'code-ready']

body = f'''<main id="main" class="so">
  <div class="so__col">
    <a class="wordmark so__mark" href="#">{MARK}Postman</a>
    {notices}
    <form class="card" novalidate{ds(EMAIL_STATES)}>
      <h1>Sign in</h1>
      {email_field}
      <button class="btn btn--primary btn--lg btn--block" type="submit" data-hide="sending">Get code</button>
      <button class="btn btn--primary btn--lg btn--block is-busy" type="submit" aria-disabled="true" data-show="sending">{SPIN}Sending code…</button>
    </form>
    <form class="card" novalidate{ds(CODE_STATES)}>
      <h1>Check your email</h1>
      {statuses}
      {code_field}
      <button class="btn btn--primary btn--lg btn--block" type="submit" data-hide="signing-in">Sign in</button>
      <button class="btn btn--primary btn--lg btn--block is-busy" type="submit" aria-disabled="true" data-show="signing-in">{SPIN}Signing in…</button>
      <div class="resend">
        <button class="btn btn--sm" type="button" aria-disabled="true" aria-describedby="resend-wait"{ds(WAITING)}>Resend code</button>
        <span class="muted" id="resend-wait"{ds(WAITING)}>You can ask for a new code in 23 s</span>
        <button class="btn btn--sm" type="button" data-show="code-ready">Resend code</button>
        <p class="visually-hidden" role="status" data-show="code-ready">You can now ask for a new code.</p>
      </div>
      <button class="link other" type="button">Use a different email</button>
    </form>
    <p class="tagline muted">Email citizens, safely and at scale. For Singapore public officers.</p>
  </div>
</main>'''

CSS = '''  .card { display: grid; gap: var(--space-md); }
  .card h1 { margin-bottom: 0; }
  .btn--block { width: 100%; }
  .is-busy[aria-disabled="true"] { background: var(--color-accent-hover); border-color: var(--color-accent-hover); color: var(--color-accent-ink); cursor: progress; }
  .field-row .err { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); }
  .field-row .err .icon { margin-top: var(--space-3xs); }
  /* The code: spaced so 8 characters read easily; no forced capitals (the server ignores case, LoginPage.tsx:172) */
  .input--code { font-size: var(--text-lg); font-weight: 600; letter-spacing: 0.2em; }
  .resend { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2xs) var(--space-sm); font-size: var(--text-sm); }
  .other { justify-self: start; font-size: var(--text-sm); }
  .status-line { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); font-size: var(--text-sm); color: var(--color-ink-2); }
  .status-line .icon { color: var(--color-accent); margin-top: var(--space-2xs); }
  .note:focus { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  .tagline { text-align: center; font-size: var(--text-sm); }'''

page('signin.html', 'Sign in', 'Sign-in (UX-52, D-133 (1)): the email and code steps, every error, busy state and signed-out notice.', STATES, 'email', body, CSS)

"""UX-71: the citizen's unlock page at /p?id= (S-044, S-072), to SA-66 §6 (a small page of its own, not the officer app;
5 wrong tries per message then a 15-minute lockout, Q-P5; per-IP limit; the same page for any id). Legacy:
legacy/frontend/src/components/protected/Protected.tsx. The message shows in a sandboxed frame, drawn here as the letter."""
from common import INFO, WARN, SPIN, MARK
from signedout import page

STATES = ['form', 'opening', 'wrong', 'locked', 'rate', 'failed', 'notfound', 'message']
ALERT = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2M8 10.6v1.2" stroke="currentColor" stroke-width="1.6"/></svg>'
LOCK = '<svg class="lock" viewBox="0 0 48 48" aria-hidden="true"><rect x="9" y="21" width="30" height="21" rx="3"/><path d="M16 21v-6a8 8 0 0 1 16 0v6"/></svg>'
ds = lambda s: f' data-show="{s}"'
FORM = 'form opening wrong locked rate failed'
ERR = {
    'wrong': 'That password didn’t work. You have 3 more tries.',
    'locked': 'Too many wrong tries. Try again after 4:27 pm SGT.',
    'rate': 'Too many tries from your network. Wait a few minutes, then try again.',
}
# Offline or a server fault (FE-2): the error slot, but the password isn't marked wrong, so the first input stays
FAILED = '<p class="err" id="pw-err-failed" role="alert" data-show="failed">' + ALERT + '<span>The message couldn’t be opened. Check your connection, then try again.</span></p>'
errs = FAILED + ''.join(f'<p class="err" id="pw-err-{s}" role="alert"{ds(s)}>{ALERT}<span>{t}</span></p>' for s, t in ERR.items())
inputs = (f'<input class="input" id="pw" type="password" autocomplete="off" aria-describedby="pw-hint" data-hide="wrong locked rate">'
          + ''.join(f'<input class="input" type="password" aria-label="Password" value="••••••••" aria-invalid="true" aria-describedby="pw-hint pw-err-{s}"{ds(s)}>' for s in ERR))

body = f'''<main id="main" class="so" data-hide="message">
  <div class="so__col">
    <span class="wordmark so__mark">{MARK}Postman</span>
    <form class="card un" novalidate{ds(FORM)}>
      {LOCK}
      <h1>This message is password-protected</h1>
      <div class="field-row">
        <label for="pw">Password</label>
        <p class="hint" id="pw-hint">The email you got says what it is.</p>
        {errs}
        <div class="pw">{inputs}<button class="btn btn--sm pw__show" type="button" aria-pressed="false">Show</button></div>
      </div>
      <button class="btn btn--primary btn--lg btn--block" type="submit" data-hide="opening locked">Open message</button>
      <button class="btn btn--primary btn--lg btn--block is-busy" type="submit" aria-disabled="true"{ds('opening')}>{SPIN}Opening…</button>
      <button class="btn btn--primary btn--lg btn--block" type="submit" aria-disabled="true" aria-describedby="pw-err-locked"{ds('locked')}>Open message</button>
      <p class="visually-hidden" role="status"{ds('opening')}>Opening your message.</p>
    </form>
    <div class="card un"{ds('notfound')}>
      {LOCK}
      <h1>This link doesn’t work</h1>
      <p>Check that you opened the whole link from the email. If it still doesn’t work, contact the agency that sent it.</p>
    </div>
  </div>
</main>
<main class="msg-page container"{ds('message')}>
  <span class="wordmark">{MARK}Postman</span>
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
</main>'''

CSS = '''  .card.un { display: grid; gap: var(--space-md); }
  .un h1 { margin: 0; font-size: var(--text-2xl); }
  .lock { width: 40px; height: 40px; fill: var(--color-accent-soft); stroke: var(--color-accent); stroke-width: 3; stroke-linejoin: round; }
  .btn--block { width: 100%; }
  .is-busy[aria-disabled="true"] { background: var(--color-accent-hover); border-color: var(--color-accent-hover); color: var(--color-accent-ink); cursor: progress; }
  .field-row .err { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); }
  .field-row .err .icon { margin-top: var(--space-3xs); }
  .pw { position: relative; display: grid; }
  .pw .input { padding-right: 5rem; }
  .pw__show { position: absolute; right: var(--space-xs); top: 50%; transform: translateY(-50%); }
  .msg-page { padding-block: var(--space-xl); display: grid; gap: var(--space-md); max-width: 46rem; }
  .trust { align-items: start; }
  /* The message: the citizen email's own look (packages/templating theme), in the sandboxed frame */
  :root { --color-mail-paper: #fffefa; --color-mail-ink: #222222; --color-mail-band: #f0f0f0; --font-mail: Arial, Helvetica, sans-serif; --stored-table-rule: #b5c4ff; }
  .mail { box-shadow: var(--shadow-card); border-radius: var(--radius-card); overflow: hidden; }
  .mail__mast { background: var(--color-mail-band); color: var(--color-mail-ink); font: var(--text-xs)/1.6 var(--font-mail); padding: var(--space-2xs) var(--space-md); }
  .mail__body { background: var(--color-mail-paper); color: var(--color-mail-ink); font-family: var(--font-mail); line-height: 1.55; padding: var(--space-lg); }
  .mail__body p { margin: 0 0 var(--space-sm); }
  .mail__body table { border-collapse: collapse; margin: 0 0 var(--space-sm); }
  .mail__body th, .mail__body td { border: 1px solid var(--stored-table-rule); padding: var(--space-2xs) var(--space-xs); text-align: left; }'''

page('unlock.html', 'Password-protected message', 'The citizen unlock page (UX-71, SA-66 §6): password, opening, wrong password, locked, rate limited, link not found, and the message.', STATES, 'form', body, CSS)

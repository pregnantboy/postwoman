"""UX-43g (D-119): Preview and test in one dialog over the v4 compose page. Hash #preview."""
from common import *

STATES = ['saving', 'save-failed', 'loading', 'ready', 'multi', 'max', 'find', 'nomatch', 'invalid', 'refused', 'refused-blocked', 'sending', 'sent', 'partial', 'failed', 'rate', 'rate-none',
          'nofields', 'nofile', 'missing', 'nobody', 'blocked']
main, bcss = behind('campaign-v4.html')
main = main.replace('<main class="container" inert>', '<main class="container" inert>')

PICKER = 'saving save-failed loading ready multi max find nomatch invalid refused refused-blocked sending sent partial failed rate rate-none missing blocked'
NOPICK = 'nofields nofile nobody'
BLOCKED = 'nofile missing nobody blocked save-failed'
WAIT = 'saving loading'
ROW3 = 'find'

def note(kind, icon, show, title, body='', extra=''):
    # D-123 (8): info notes are plain text, never alerts; the blocked button points at them
    role = {'note--ok': ' role="status"', 'note--error': ' role="alert"'}.get(kind, '')
    return f'<div class="note {kind}"{role} id="note-{show.split()[0]}" tabindex="-1" data-show="{show}">{icon}<div><p><strong>{title}</strong></p>{f"<p>{body}</p>" if body else ""}{extra}</div></div>'

results = ''.join([
    note('note--ok', CHECK, 'sent', 'Test sent to officer@example.gov.sg at 10:53 am SGT, using row 2 (tan.ah.kow@example.com).', 'It can take a minute to arrive. If you can’t find it, check your junk folder.'),
    note('note--ok', CHECK, 'partial', 'Test sent to officer@example.gov.sg and ops-team@example.gov.sg at 10:53 am SGT, using row 2 (tan.ah.kow@example.com).', 'It can take a minute to arrive. If you can’t find it, check your junk folder.',
         '<p>We couldn’t send it to lim.mei@example.gov.sg. Check the address and try again.</p>'),
    note('note--error', WARN, 'save-failed', 'We couldn’t save your latest changes, so nothing was sent.', 'Check your connection, then try again. The preview shows your last saved version.', '<p><button class="btn btn--sm" type="button">Try again</button></p>'),
    note('', INFO, 'blocked', 'Add a subject', 'You can send a test once this is done.'),
    note('note--error', WARN, 'failed', 'We couldn’t send the test', 'Nothing was sent. Try again in a few minutes. If it keeps happening, <a class="link" href="#">contact us</a>.'),
    note('note--error', WARN, 'rate', 'You’ve reached the limit of 20 test emails an hour', 'You’ve sent 18 test emails in the last hour, and this test needs 3. The limit is 20 an hour, and each address counts as one. Nothing was sent this time. Remove 1 address, or send this test at 11:05 am SGT.'),
    note('note--error', WARN, 'rate-none', 'You’ve reached the limit of 20 test emails an hour', 'Each address counts as one test email. Nothing was sent this time. You can send this test at 11:05 am SGT.'),
    note('note--error', WARN, 'missing', 'Message uses {{clinic}}, which isn’t in your recipients', 'Add the column to your file and upload it again, or edit the message. You can’t send a test until this is fixed.'),
    note('note--error', WARN, 'nobody', 'Upload a different file: no one in flu-oct.csv can receive this email'),
    note('', INFO, 'nofile', 'Add recipients first. Your message uses fields, so the test fills them from a recipient.', 'Fields show as {{name}} until you add recipients.'),
    note('', INFO, 'nofields', 'Your message has no fields to fill, so you can send a test before adding recipients.'),
])

addr = lambda n, v, rm=True: f'''<div class="addr"><label for="a{n}">Address {n}</label><div class="addr__row"><input class="input" id="a{n}" type="email" value="{v}">{f'<button class="btn btn--sm" type="button" aria-label="Remove address {n}">Remove</button>' if rm else ''}</div></div>'''

body = main + f'''
<div class="scrim">
  <section class="sheet sheet--pt" role="dialog" aria-modal="true" aria-labelledby="pt-h" aria-describedby="pt-d">
    <header class="pt__head">
      <div><h2 class="title" id="pt-h">Preview and test</h2><p id="pt-d">See the email as each recipient will get it, then send yourself a test.</p><p class="pt__count" data-hide="{NOPICK}">4,812 recipients</p></div>
      <button class="btn btn--sm" type="button">Close</button>
    </header>
    <div class="pt__body">
      <section class="pt__picker" aria-labelledby="pv-h">
        <h3 id="pv-h" class="visually-hidden">Preview</h3>
        <div class="picker" data-show="{PICKER}">
          <div class="picker__row">
            <button class="btn btn--sm" type="button" aria-label="Previous recipient" aria-disabled="true" data-hide="{ROW3}">{PREV}</button>
            <button class="btn btn--sm" type="button" aria-label="Previous recipient" data-show="{ROW3}">{PREV}</button>
            <p class="picker__now" id="row-now" aria-live="polite"><span data-show="loading">Loading the first recipient…</span><span data-show="saving">Saving your changes…</span><span data-hide="{WAIT} {ROW3}"><strong>Row 2</strong>, tan.ah.kow@example.com</span><span data-show="{ROW3}"><strong>Row 3</strong>, lim.mei@example.com</span></p>
            <button class="btn btn--sm" type="button" aria-label="Next recipient" data-hide="{WAIT}">{NEXT}</button>
          </div>
          <form class="picker__find" action="#" role="search">
            <label for="fq" class="visually-hidden">Find a recipient by email address or row number</label>
            <input class="input" id="fq" placeholder="Row number or email address" data-hide="find nomatch"><input class="input" aria-label="Find a recipient" value="lim.mei@example.com" data-show="find"><input class="input" aria-label="Find a recipient" value="lim.mei@gmail.com" data-show="nomatch">
            <button class="btn btn--sm" type="submit">Find</button>
          </form>
          <p role="status" class="picker__msg" data-show="find">2 recipients match “lim.mei@example.com”. Using row 3.</p>
          <div class="uses" data-show="find"><button class="btn btn--sm is-on" type="button" aria-pressed="true">Row 3, lim.mei@example.com</button><button class="btn btn--sm" type="button" aria-pressed="false">Row 2,940, LIM.MEI@example.com</button></div>
          <p role="status" class="picker__msg" data-show="nomatch">No recipient matches “lim.mei@gmail.com”. Check the spelling, or enter a row number.</p>
        </div>

      </section>
      <section class="pt__test" aria-labelledby="test-h">
        <h3 id="test-h">Send a test to me</h3>
        <p class="muted"><span data-hide="sent partial">No test sent yet. Recommended.</span><span class="ok" data-show="sent partial">{CHECK}Tested 10:53 am SGT, row 2</span></p>
        <p class="muted">It’s sent only to the addresses below.</p>
        {results}
        <fieldset class="addrs" aria-describedby="to-hint">
          <legend>Send the test to</legend>
          <p class="hint" id="to-hint">Up to 5 email addresses. We remember them on this browser.</p>
          <div data-hide="invalid refused refused-blocked">{addr(1, 'officer@example.gov.sg', False)}</div>
          <div data-show="refused"><div class="addr"><label for="ar">Address 1</label><p class="err" id="ar-e">This test environment can’t send to this address. Use an address on its allowlist.</p><div class="addr__row"><input class="input" id="ar" type="email" value="someone@gmail.com" aria-invalid="true" aria-describedby="ar-e"></div></div></div>
          <div data-show="refused-blocked"><div class="addr"><label for="ab">Address 1</label><p class="err" id="ab-e">Postman can’t email this address. It bounced or was marked as spam before.</p><div class="addr__row"><input class="input" id="ab" type="email" value="tan.wei@example.gov.sg" aria-invalid="true" aria-describedby="ab-e"></div></div></div>
          <div data-show="invalid"><div class="addr"><label for="ai">Address 1</label><p class="err" id="ai-e">Enter an email address in the format name@example.com.</p><div class="addr__row"><input class="input" id="ai" type="email" value="officer@example" aria-invalid="true" aria-describedby="ai-e"></div></div></div>
          <div data-show="multi max partial rate">{addr(2, 'lim.mei@example.gov.sg')}{addr(3, 'ops-team@example.gov.sg')}</div>
          <div data-show="max">{addr(4, 'tan.wei@example.gov.sg')}{addr(5, 'comms@example.gov.sg')}</div>
          <button class="btn btn--sm" type="button" data-hide="sending max">Add another address</button>
          <p class="muted" data-show="max">You’ve added 5 addresses, the most for one test.</p>
        </fieldset>
        <div class="pt__send">
          <button class="btn btn--primary" type="button" data-show="ready find nomatch invalid refused refused-blocked failed rate-none"><span data-hide="{ROW3}">Send test of row 2</span><span data-show="{ROW3}">Send test of row 3</span></button>
          <button class="btn btn--primary" type="button" data-show="multi rate partial">Send test of row 2 to 3 addresses</button>
          <button class="btn btn--primary" type="button" data-show="max">Send test of row 2 to 5 addresses</button>
          <button class="btn btn--primary" type="button" data-show="nofields">Send test</button>
          <button class="btn btn--primary" type="button" aria-disabled="true" data-show="sending">{SPIN}Sending test…</button>
          <button class="btn btn--primary" type="button" aria-disabled="true" aria-describedby="test-block" data-show="{BLOCKED} {WAIT}">Send test of row 2</button>
          <button class="btn" type="button" data-show="sent">Send another test</button>
          <p class="visually-hidden" id="test-block"><span data-show="nofile">Add recipients first.</span><span data-show="missing">Message uses {{{{clinic}}}}, which isn’t in your recipients.</span><span data-show="nobody">No one in flu-oct.csv can receive this email.</span><span data-show="loading">Loading the first recipient.</span><span data-show="saving">Saving your changes.</span><span data-show="blocked">Add a subject.</span><span data-show="save-failed">We couldn’t save your latest changes.</span></p>
        </div>
      </section>
      <div class="pt__letter">
        <div class="paper" data-hide="{WAIT}">
          <p class="mail__from"><strong>Ministry of Health via Postman</strong>
            <span data-hide="{ROW3} {NOPICK} blocked">Your free flu jab is ready, Tan Ah Kow</span><span class="muted" data-show="blocked">No subject</span><span data-show="{ROW3}">Your free flu jab is ready, Lim Mei</span><span data-show="nofile nobody">Your free flu jab is ready, {FIELD}</span><span data-show="nofields">Your free flu jab is ready</span></p>
          <div class="mail__mast">Singapore Government emails are sent from .gov.sg addresses</div>
          <div class="mail__body">
            <p data-hide="{ROW3} {NOPICK}">Dear Tan Ah Kow,</p><p data-show="{ROW3}">Dear Lim Mei,</p><p data-show="nofile nobody">Dear {FIELD},</p><p data-show="nofields">Dear resident,</p>
            <p data-hide="{NOPICK} missing">Your free flu jab is ready. Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am.</p>
            <p data-show="nofile nobody">Your free flu jab is ready. Your appointment is at {FIELD.replace('name', 'clinic')} on {FIELD.replace('name', 'date')}.</p>
            <p data-show="missing">Your free flu jab is ready. Your appointment is at {FIELD.replace('name', 'clinic')} on 24 Oct 2026, 10:00 am.</p>
            <p data-show="nofields">Your free flu jab is ready. Book a slot at any polyclinic.</p>
            <p><strong>What to bring</strong></p>
            <ul><li>Your NRIC</li><li>Your appointment letter (this email is enough)</li></ul>
          </div>
        </div>
        <div class="paper paper--loading" data-show="{WAIT}" aria-hidden="true"><span class="sk"></span><span class="sk"></span><span class="sk" style="width: 60%"></span></div>

      </div>
    </div>
  </section>
</div>'''

CSS = bcss + '''
  :root { --color-mail-paper: #fffefa; --color-mail-ink: #222222; --color-mail-band: #f0f0f0; --font-mail: Arial, Helvetica, sans-serif; }
  .sheet--pt { width: min(100%, 64rem); max-height: calc(100dvh - 48px); display: grid; grid-template-rows: auto minmax(0, 1fr); }
  .pt__head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-md); padding: var(--space-lg) var(--space-xl) var(--space-md); border-bottom: var(--rule-hair) solid var(--color-rule); }
  .pt__head p { color: var(--color-muted); }
  .pt__count { font-weight: 600; color: var(--color-ink) !important; }
  .pt__body { display: grid; grid-template-columns: minmax(0, 1fr) 20rem; grid-template-areas: "picker test" "letter test"; grid-template-rows: min-content 1fr; min-height: 0; overflow: auto; background: linear-gradient(to right, var(--color-paper-3) calc(100% - 20rem), var(--color-paper) 0) local; }
  .pt__picker { grid-area: picker; padding: var(--space-lg) var(--space-xl) var(--space-md); background: var(--color-paper-3); }
  .pt__letter { grid-area: letter; padding: 0 var(--space-xl) var(--space-lg); background: var(--color-paper-3); }
  .pt__test { grid-area: test; padding: var(--space-lg); display: grid; gap: var(--space-sm); align-content: start; border-left: var(--rule-hair) solid var(--color-rule); }
  .pt__test .ok { display: inline-flex; gap: var(--space-2xs); align-items: center; color: var(--color-ok); font-weight: 600; }
  .pt__test h3 { font-size: var(--text-lg); }
  .picker { display: grid; gap: var(--space-xs); }
  .picker__row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--space-sm); }
  .picker__row .btn { min-width: 36px; padding: 0; }
  .picker__now { text-align: center; }
  .picker__find { display: flex; gap: var(--space-xs); }
  .picker__msg { font-size: var(--text-sm); color: var(--color-ink-2); }
  .uses { display: flex; flex-wrap: wrap; gap: var(--space-xs); }
  .btn.is-on { background: var(--color-accent-soft); border-color: var(--color-accent); color: var(--color-accent); }
  .paper { background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: 2px; box-shadow: 0 10px 24px -14px var(--color-shadow), 0 1px 2px var(--color-shadow); padding: var(--space-md) var(--space-lg) var(--space-lg); }
  .paper--loading { display: grid; gap: var(--space-sm); min-height: 18rem; }
  .paper--loading .sk { height: 1em; background: var(--color-rule); border-radius: 4px; }
  .mail__from { display: grid; font-size: var(--text-sm); margin-bottom: var(--space-sm); }
  .mail__mast { background: var(--color-mail-band); color: var(--color-mail-ink); font: var(--text-xs)/1.6 var(--font-mail); padding: var(--space-2xs) var(--space-md); }
  .mail__body { background: var(--color-mail-paper); color: var(--color-mail-ink); font-family: var(--font-mail); line-height: 1.55; padding: var(--space-md); border: var(--rule-hair) solid var(--color-rule); }
  .mail__body p, .mail__body ul { margin: 0 0 var(--space-sm); }
  .addrs { border: 0; margin: 0; padding: 0; display: grid; gap: var(--space-xs); justify-items: start; }
  .addrs legend { font-weight: 600; }
  .addrs .hint { color: var(--color-muted); font-size: var(--text-sm); }
  .addrs .err { color: var(--color-bad); font-size: var(--text-sm); font-weight: 600; }
  .addrs > div, .addr { width: 100%; }
  .addr { display: grid; gap: var(--space-2xs); margin-bottom: var(--space-2xs); }
  .addr label { font-size: var(--text-sm); }
  .addr__row { display: flex; gap: var(--space-xs); align-items: center; }
  .pt__send { padding-top: var(--space-sm); border-top: var(--rule-hair) solid var(--color-rule); }
  .pt__send .btn { width: 100%; white-space: normal; }
  @media (max-width: 52rem) { .pt__body { background: var(--color-paper-3); grid-template-columns: minmax(0, 1fr); grid-template-areas: "picker" "test" "letter"; grid-template-rows: auto; } .pt__test { border-left: 0; border-block: var(--rule-hair) solid var(--color-rule); background: var(--color-paper); } .pt__letter { padding-top: var(--space-lg); } }
  @media (max-width: 40rem) { .pt__head, .pt__picker, .pt__letter { padding-inline: var(--space-md); } .pt__test { padding: var(--space-md); } .paper { padding: var(--space-sm); } .picker__now { font-size: var(--text-sm); } }'''

page('preview-test.html', 'Preview and test', 'Preview and test (D-119): the email for any recipient row, and a test of that row sent to you.', STATES, 'ready', body, CSS, inert_shell=True,
     body_attrs=''' data-behind='{"nofile": "nofile", "missing": "flagged", "nobody": "nobody"}' ''')

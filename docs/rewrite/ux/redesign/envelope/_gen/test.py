from common import *

STATES = ['loading-row', 'idle', 'multi', 'max', 'invalid', 'refused', 'matches', 'find', 'nomatch', 'nofields', 'sending', 'success', 'partial', 'rate', 'rate-none', 'server']
main, bcss = behind()

ERR = lambda show, t, d: f'<div class="note note--error" role="alert" tabindex="-1" data-show="{show}">{WARN}<div><p><strong>{t}</strong></p><p>{d}</p></div></div>'
results = f'''
      <div class="note note--ok" role="status" data-show="success partial">{CHECK}<div><p>Test sent to officer@example.gov.sg at 10:42 am SGT, using row 2 (tan.ah.kow@example.com).</p><p>It can take a minute to arrive. If you can’t find it, check your junk folder.</p><p data-show="partial">We couldn’t send it to lim.mei@example.gov.sg. Check the address and try again.</p></div></div>
      {ERR('rate', 'You’ve reached the limit of 20 test emails an hour', 'You’ve sent 18 test emails in the last hour, and this test needs 3. The limit is 20 an hour, and each address counts as one. Nothing was sent this time. Remove 1 address, or send this test at 11:05 am SGT.')}
      {ERR('rate-none', 'You’ve reached the limit of 20 test emails an hour', 'Each address counts as one test email. Nothing was sent this time. You can send this test at 11:05 am SGT.')}
      {ERR('server', 'We couldn’t send the test', 'Nothing was sent. Try again in a few minutes. If it keeps happening, <a class="link" href="#">contact us</a>.')}'''

addr = lambda n, v, extra='': f'''<div class="addr"><label for="a{n}">Address {n}</label><div class="addr__row"><input class="input" id="a{n}" type="email" value="{v}" {extra}>{'' if n == 1 else f'<button class="btn btn--sm" type="button" aria-label="Remove address {n}">Remove</button>'}</div></div>'''

body = main + f'''
<div class="scrim">
  <section class="sheet sheet--test" role="dialog" aria-modal="true" aria-labelledby="t-h" aria-describedby="t-d">
    <header><h2 class="title" id="t-h">Send a test email</h2><p id="t-d">See exactly what recipients will get. Only the addresses below get the test.</p></header>
    <div class="sheet__body">
      {results}
      <fieldset class="field-row" aria-describedby="to-hint">
        <legend>Send the test to</legend>
        <p class="hint" id="to-hint">Up to 5 email addresses.</p>
        <div data-hide="invalid refused">{addr(1, 'officer@example.gov.sg')}</div>
        <div data-show="invalid"><div class="addr"><label for="ai">Address 1</label><p class="err" id="ai-e">Enter an email address in the format name@example.com.</p><div class="addr__row"><input class="input" id="ai" type="email" value="officer@example" aria-invalid="true" aria-describedby="ai-e"></div></div></div>
        <div data-show="refused"><div class="addr"><label for="ar">Address 1</label><p class="err" id="ar-e">This test environment can’t send to this address. Use an address on its allowlist.</p><div class="addr__row"><input class="input" id="ar" type="email" value="someone@gmail.com" aria-invalid="true" aria-describedby="ar-e"></div></div></div>
        <div data-show="multi max partial rate">{addr(2, 'lim.mei@example.gov.sg')}{addr(3, 'ops-team@example.gov.sg')}</div>
        <div data-show="max">{addr(4, 'tan.wei@example.gov.sg')}{addr(5, 'comms@example.gov.sg')}</div>
        <button class="btn btn--sm" type="button" data-hide="max success sending">Add another address</button>
        <p class="muted" data-show="max">You’ve added 5 addresses, the most for one test.</p>
      </fieldset>

      <section class="rowpick" aria-labelledby="row-h" data-hide="nofields">
        <h3 id="row-h">Fill fields using</h3>
        <p class="row-now" data-show="loading-row" role="status">Loading the first recipient…</p>
        <p class="row-now" data-hide="find loading-row" id="row-now">Row 2, tan.ah.kow@example.com</p>
        <p class="row-now" data-show="find" tabindex="-1">Row 3, lim.mei@example.com</p>
        <dl class="vals" aria-labelledby="row-now" data-hide="loading-row">
          <dt>name</dt><dd data-hide="find">Tan Ah Kow</dd><dd data-show="find">Lim Mei</dd>
          <dt>clinic</dt><dd>Bukit Batok Polyclinic</dd>
          <dt>date</dt><dd data-hide="find">24 Oct 2026, 10:00 am</dd><dd data-show="find">31 Oct 2026, 9:30 am</dd>
        </dl>
        <div class="pick" data-hide="loading-row">
          <button class="btn btn--sm" type="button" aria-disabled="true" data-hide="find">{PREV}Previous recipient</button>
          <button class="btn btn--sm" type="button" data-show="find">{PREV}Previous recipient</button>
          <button class="btn btn--sm" type="button">Next recipient{NEXT}</button>
        </div>
        <div class="field-row find">
          <label for="fq">Use a different recipient</label><p class="hint" id="fq-h">Email address or row number</p>
          <div class="addr__row"><input class="input" id="fq" aria-describedby="fq-h" value="" data-hide="find nomatch matches"><input class="input" aria-label="Use a different recipient" value="lim.mei@example.com" data-show="find matches"><input class="input" aria-label="Use a different recipient" value="lim.mei@gmail.com" data-show="nomatch"><button class="btn btn--sm" type="button">Find</button></div>
          <p role="status" data-show="matches">2 recipients match “lim.mei@example.com”.</p>
          <div class="uses" data-show="matches"><button class="btn btn--sm" type="button">Use row 3, lim.mei@example.com</button><button class="btn btn--sm" type="button">Use row 2,940, LIM.MEI@example.com</button></div>
          <p role="status" data-show="find">Using row 3, lim.mei@example.com.</p>
          <p role="status" data-show="nomatch">No recipient matches “lim.mei@gmail.com”. Check the spelling, or enter a row number.</p>
        </div>
      </section>
      <p class="note" data-show="nofields">{INFO}<span>Your message has no fields to fill, so you can send a test before adding recipients.</span></p>
    </div>
    <div class="sheet__foot"><div class="end">
      <button class="btn btn--lg" type="button" data-hide="success partial">Cancel</button>
      <button class="btn btn--lg" type="button" data-show="partial">Done</button>
      <button class="btn btn--primary btn--lg" type="submit" data-show="loading-row idle invalid refused matches find nomatch nofields server rate-none">Send test to 1 address</button>
      <button class="btn btn--primary btn--lg" type="submit" data-show="multi rate partial">Send test to 3 addresses</button>
      <button class="btn btn--primary btn--lg" type="submit" data-show="max">Send test to 5 addresses</button>
      <button class="btn btn--primary btn--lg" type="submit" aria-disabled="true" data-show="sending">{SPIN}Sending test…</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="success">Done</button>
    </div></div>
  </section>
</div>'''

CSS = bcss + '''
  .sheet--test { width: min(100%, 40rem); max-height: calc(100dvh - 48px); display: grid; grid-template-rows: auto minmax(0, 1fr) auto; }
  .sheet--test .sheet__body { overflow: auto; }
  fieldset { border: 0; margin: 0; padding: 0; display: grid; gap: var(--space-xs); justify-items: start; }
  fieldset > div, .addr { width: 100%; }
  .addr { display: grid; gap: var(--space-2xs); margin-bottom: var(--space-xs); }
  .addr label { font-size: var(--text-sm); }
  .addr__row { display: flex; gap: var(--space-xs); align-items: center; }
  .addr__row .btn { flex: none; }
  .rowpick { display: grid; gap: var(--space-xs); padding: var(--space-md); background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); }
  .rowpick h3 { font-size: var(--text-md); }
  .row-now { font-weight: 600; }
  .vals { margin: 0; display: grid; grid-template-columns: 6rem minmax(0, 1fr); gap: var(--space-2xs) var(--space-md); }
  .vals dt { color: var(--color-muted); }
  .vals dd { margin: 0; }
  .pick { display: flex; flex-wrap: wrap; gap: var(--space-xs); }
  .find { margin-top: var(--space-xs); }
  .find label { font-weight: 400; font-size: var(--text-sm); }
  .uses { display: flex; flex-wrap: wrap; gap: var(--space-xs); }
  .uses .btn { white-space: normal; text-align: left; height: auto; padding-block: var(--space-2xs); }
  @media (max-width: 40rem) { .vals { grid-template-columns: minmax(0, 1fr); } .vals dd { margin-bottom: var(--space-2xs); } }'''

page('test.html', 'Send a test email', 'The test dialog: addresses, the recipient row it fills fields from, and every result and error.', STATES, 'idle', body, CSS, inert_shell=True)

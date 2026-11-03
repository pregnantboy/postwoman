from common import *

STATES = ['8a', '8b', '8c', '8d', '8d-save', '8e', '8f', '8g', '8h', '8i', '8j', '8k', '8l', '8m']
main, bcss = behind()

def alert(show, kind, icon, t, d, extra=''):
    return f'<div class="note {kind}" role="alert" tabindex="-1" data-show="{show}">{icon}<div><p><strong>{t}</strong></p><p>{d}</p>{extra}</div></div>'

errors = ''.join([
    alert('8d', 'note--error', WARN, 'We couldn’t start sending. Nothing was sent.', 'Postman is busy or had a problem. Try again in a minute. If it keeps happening, <a class="link" href="#">contact us</a>.'),
    alert('8d-save', 'note--error', WARN, 'We couldn’t save your latest changes, so nothing was sent.', 'Check your connection, then try again.'),
    alert('8e', 'note--warn', WARN, 'We didn’t hear back, so we don’t know if sending started.', 'Check your internet connection, then try again. If sending already started, we’ll show you its status instead. Nobody gets the email twice.'),
    alert('8f', 'note--error', WARN, 'This campaign was changed in another tab or window. Nothing was sent.', 'Load the latest version and check it before you send.'),
    f'<div class="note note--error" role="alert" tabindex="-1" data-show="8g">{WARN}<div><p><strong>Something needs fixing before you can send. Nothing was sent.</strong></p><ul><li>Fix the sender name: use only letters, numbers, spaces, dashes and underscores</li><li>Message uses <span class="field">{{{{clinic}}}}</span>, which isn’t in your recipients</li></ul><p>This changed after you opened this summary, for example in another tab.</p></div></div>',
    alert('8h', '', INFO, 'This campaign has already started sending.', 'It was started from another tab or window, or your earlier click went through. Nobody gets the email twice.'),
    alert('8i', 'note--error', WARN, '12 recipients aren’t on this test environment’s allowlist. Nothing was sent.', 'Upload a file with only test addresses, for example ones ending in @simulator.amazonses.com.'),
])

body = main + f'''
<div class="scrim">
  <section class="sheet" role="alertdialog" aria-modal="true" aria-labelledby="confirm-h" aria-describedby="send-summary send-note">
    <header><h2 class="title" id="confirm-h">Send this campaign now?</h2></header>
    <div class="sheet__body">
      {errors}
      <div class="note" data-show="8b 8i">{INFO}<div><p><strong>Test environment</strong></p><p>Postman only sends to addresses on this environment’s allowlist. If any recipient isn’t on it, sending won’t start.</p></div></div>
      <div id="send-summary">
        <div class="envelope">
          {env_from()}
          <p class="stamp stamp--live" aria-hidden="true">Starts<small>now</small></p>
          <dl class="envelope__to">
            <dt class="lbl">To</dt>
            <dd><strong class="count">4,812 <small>recipients</small></strong><p>from flu-oct.csv</p></dd>
          </dl>
        </div>
        <dl class="facts">
          <dt>Campaign</dt><dd>Flu jab reminder, Oct 2026</dd>
          <dt>Subject</dt><dd>Your free flu jab is ready, {FIELD}</dd>
          <dt>Last test</dt><dd data-hide="8j 8l 8k 8m">10:42 am SGT to officer@example.gov.sg, using row 2</dd><dd data-show="8j 8l">None</dd><dd data-show="8k 8m">10:42 am SGT, before the last change</dd>
          <dt>Starts</dt><dd>Now</dd>
        </dl>
      </div>
      <div class="note gate" data-show="8j 8k 8l 8m" id="send-note" tabindex="-1">{INFO}<div>
        <p data-show="8j 8l">No test sent yet.</p>
        <p data-show="8k">Message changed since your last test.</p>
        <p data-show="8m"><strong>Message changed since your last test. Nothing was sent.</strong></p>
        <p class="err" id="tick-err" data-show="8l">Tick the box to continue.</p>
        <label class="check" data-hide="8k 8l"><input type="checkbox"> Send without a test</label>
        <label class="check" data-show="8k"><input type="checkbox" checked> Send without a test</label>
        <label class="check" data-show="8l"><input type="checkbox" aria-invalid="true" aria-describedby="tick-err"> Send without a test</label>
      </div></div>
    </div>
    <div class="sheet__foot">
      <button class="btn btn--lg" type="button" data-show="8a 8b 8d 8d-save 8e 8i 8j 8k 8l 8m">Go back</button>
      <button class="btn btn--lg" type="button" aria-disabled="true" data-show="8c">Go back</button>
      <p class="irrev">Emails already sent can’t be taken back. You can stop the rest.</p>
      <button class="btn btn--primary btn--lg" type="button" data-show="8a 8b 8k">Send to 4,812 recipients</button>
      <button class="btn btn--primary btn--lg" type="button" aria-disabled="true" aria-describedby="tick" data-show="8j 8l 8m">Send to 4,812 recipients</button>
      <button class="btn btn--primary btn--lg" type="button" aria-disabled="true" data-show="8c">{SPIN}Starting…</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="8d 8d-save 8e">Try again</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="8f">Load the latest version</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="8g">Go back to the campaign</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="8h">See sending status</button>
      <p class="visually-hidden" id="tick" data-show="8j 8l 8m">Tick the box to continue.</p>
    </div>
  </section>
</div>'''

CSS = bcss + '''
  #send-summary { display: grid; gap: var(--space-sm); }
  dl.envelope__to { margin: 0; } dl.envelope__to dd { margin: 0; }
  .sheet .stamp { width: 84px; min-height: 92px; }
  .check { font-weight: 600; }
  @media (max-width: 40rem) { .sheet .envelope .stamp { display: none; } .sheet__foot { flex-direction: column; } .sheet__foot .btn--primary { order: -2; } .sheet__foot .irrev { order: -3; } }'''

page('confirm.html', 'Send this campaign now?', 'The send confirmation: the sealed envelope with every fact, the test acknowledgement, and every error and outcome.', STATES, '8a', body, CSS, inert_shell=True)

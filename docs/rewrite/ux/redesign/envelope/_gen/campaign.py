from common import *

STATES = ['new', 'partial', 'checking', 'flagged', 'from-edit', 'from-error', 'ready', 'tested', 'stale']

MAIL = '''<div class="mail">
          <div class="mail__mast">Singapore Government emails are sent from .gov.sg addresses</div>
          <div class="mail__body">
            <p>Dear Tan Ah Kow,</p>
            <p>Your free flu jab is ready. Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am.</p>
            <p><strong>What to bring</strong></p>
            <ul><li>Your NRIC</li><li>Your appointment letter (this email is enough)</li></ul>
          </div>
        </div>'''


def envelope_main():
    return f'''<section class="envelope" aria-labelledby="env-h">
        <h2 id="env-h" class="visually-hidden">Who it goes to and who it’s from</h2>
        <div data-show="checking flagged ready tested stale">
          {env_from()}
          <button class="btn btn--sm part-act" type="button">Edit sender</button>
        </div>
        <div data-show="new partial">
          {env_from(False)}
          <button class="btn btn--sm part-act" type="button">Add sender</button>
        </div>
        <form class="from-edit" data-show="from-edit from-error" aria-label="Edit sender" action="#" novalidate>
          <div class="field-row">
            <label for="fname">Sender name</label>
            <p class="hint" id="fname-hint" aria-live="polite">Recipients see: Ministry of Health via Postman</p>
            <input class="input" id="fname" aria-describedby="fname-hint" value="Ministry of Health">
          </div>
          <div class="field-row">
            <label for="freply">Replies go to</label>
            <p class="hint" id="freply-hint">Leave blank to get replies at officer@example.gov.sg.</p>
            <p class="err" id="freply-err" data-show="from-error">Enter an email address in the format name@example.com.</p>
            <input class="input" id="freply" aria-describedby="freply-hint" data-hide="from-error" value="">
            <input class="input" aria-label="Replies go to" aria-invalid="true" aria-describedby="freply-err freply-hint" data-show="from-error" value="flu-team@moh">
          </div>
          <div class="from-acts"><button class="btn btn--primary" type="submit">Save</button><button class="btn" type="button">Cancel</button></div>
        </form>
        {stamp()}
        <div class="envelope__to" data-show="partial ready tested stale from-edit from-error">
          <span class="lbl">To</span>
          <strong class="count">4,812 <small>recipients</small></strong>
          <p>from flu-oct.csv</p>
          <p>390 rows left out: 312 invalid, 48 repeated, 27 unsubscribed, 3 bounced or reported as spam.</p>
          <a class="btn btn--sm part-act" href="recipients.html#review">Review recipients</a>
        </div>
        <div class="envelope__to" data-show="flagged">
          <span class="lbl">To</span>
          <strong class="count">4,812 <small>recipients</small></strong>
          <p>from flu-oct.csv</p>
          <div class="note note--error part-note" id="to-flag" tabindex="-1">{WARN}<p>Message uses <span class="field">{{{{clinic}}}}</span>, which isn’t in your recipients.</p></div>
          <a class="btn btn--sm part-act" href="recipients.html#review">Review recipients</a>
        </div>
        <div class="envelope__to" data-show="checking">
          <span class="lbl">To</span>
          <strong class="count count--empty">Checking…</strong>
          <p>flu-oct.csv, 2.1 MB, uploaded</p>
          <p role="status">Checking rows… 7,100 checked so far</p>
          <p class="todo">You can keep working. We’ll show the count when it’s done.</p>
          <a class="btn btn--sm part-act" href="recipients.html#checking">See progress</a>
        </div>
        <div class="envelope__to" data-show="new">
          <span class="lbl">To</span>
          <strong class="count count--empty">Nobody yet</strong>
          <p class="todo">Upload a CSV file with a column named recipient. We check every address before anything is sent.</p>
          <a class="btn part-act" href="recipients.html#upload"><svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 11V2.5M4.5 6 8 2.5 11.5 6M2.5 11v2.5h11V11" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>Upload recipients</a>
        </div>
      </section>'''


def letter():
    return f'''<section class="letter" aria-label="The email" data-hide="new">
        <div class="letter__head">
          <dl class="subjline"><dt>Subject</dt><dd class="subj">Your free flu jab is ready, {FIELD}</dd></dl>
          <button class="btn btn--sm" type="button">Edit message</button>
          <div class="row" data-hide="checking">
            <span>As row 2 of 4,812 will see it, tan.ah.kow@example.com</span>
            <button class="btn" type="button" aria-label="Previous recipient" aria-disabled="true">{PREV}</button>
            <button class="btn" type="button" aria-label="Next recipient">{NEXT}</button>
          </div>
          <p class="row" data-show="checking">Fields show as {FIELD} until your recipients are checked.</p>
        </div>
        {MAIL}
      </section>
      <section class="letter letter--empty" aria-labelledby="letter-h2" data-show="new">
        <h2 id="letter-h2">The email</h2>
        <p class="todo">No subject or message yet. Type {{{{ in either to add a field from your file, like {FIELD}.</p>
        <button class="btn btn--sm" type="button">Write message</button>
      </section>'''


SIDE = f'''<aside class="side" aria-label="Test and send">
      <section data-show="ready from-edit from-error flagged checking partial">
        <div class="sechead"><h2>Test</h2><span class="tag">Recommended</span></div>
        <p class="muted">No test sent yet. It goes to officer@example.gov.sg, filled in with row 2.</p>
        <button class="btn" type="button">Send a test</button>
      </section>
      <section data-show="stale">
        <div class="sechead"><h2>Test</h2><span class="tag">Recommended</span></div>
        <p class="muted">Changed since your last test (10:42 am SGT).</p>
        <button class="btn" type="button">Send another test</button>
      </section>
      <section data-show="tested">
        <h2>Test</h2>
        <p class="muted">Sent at 10:53 am SGT to officer@example.gov.sg, using row 2. It matches the message as it is now.</p>
        <button class="btn btn--sm" type="button">Send another</button>
      </section>
      <section data-show="new">
        <h2>Test</h2>
        <p class="muted">You can send a test once there’s a message.</p>
      </section>
      <section>
        <h2>Send</h2>
        <p class="muted">Starts now, when you send.</p>
        <button class="btn btn--primary btn--lg" type="button" aria-describedby="send-hint" data-show="ready tested stale">Send to 4,812 recipients</button>
        <p class="muted" id="send-hint" data-show="ready tested stale">You’ll see a summary before anything is sent.</p>
        <button class="btn btn--primary btn--lg" type="button" aria-disabled="true" aria-describedby="send-why" data-hide="ready tested stale">Send</button>
        <p class="why" id="send-why" data-show="new">To send: add recipients, a sender name and a message.</p>
        <p class="why" data-show="partial">To send: add a sender name.</p>
        <p class="why" data-show="checking">Wait for your recipients to be checked.</p>
        <p class="why" data-show="flagged">Fix the flagged section first: To.</p>
        <p class="why" data-show="from-edit from-error">Save or cancel your changes to From first.</p>
      </section>
    </aside>'''

body = f'''<main id="main" class="container">
  <div class="head">
    <a class="back link" href="list.html">All campaigns</a>
    <h1>Flu jab reminder, Oct 2026</h1>
    <span class="muted" data-hide="new">Saved at 10:51 am SGT</span>
    <span class="muted" data-show="new">Draft created at 10:12 am SGT</span>
    <button class="btn btn--quiet" type="button">Rename</button>
  </div>
  <div class="split">
    <div>
      {envelope_main()}
      {letter()}
    </div>
    {SIDE}
  </div>
</main>'''

CSS = '''  :root { --color-mail-paper: #fffefa; --color-mail-ink: #222222; --color-mail-band: #f0f0f0; --font-mail: Arial, Helvetica, sans-serif; }
  .split { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: var(--space-2xl); align-items: start; }
  .letter { margin: calc(-1 * var(--space-md)) var(--space-xl) 0; position: relative; z-index: var(--z-base); }
  .letter__head { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-2xs) var(--space-md); align-items: center; padding: var(--space-md) var(--space-lg); border-bottom: var(--rule-hair) solid var(--color-rule); }
  .letter__head .subj { font-size: var(--text-lg); font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
  .letter__head .row { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs); color: var(--color-muted); font-size: var(--text-sm); }
  .letter__head .row .btn { min-width: 32px; min-height: 32px; padding: 0; }
  .subjline { margin: 0; } .subjline dt { color: var(--color-muted); font-size: var(--text-sm); } .subjline dd { margin: 0; }
  .mail { padding: var(--space-md) var(--space-lg) var(--space-lg); }
  .mail__mast { background: var(--color-mail-band); color: var(--color-mail-ink); font: var(--text-xs)/1.6 var(--font-mail); padding: var(--space-2xs) var(--space-md); }
  .mail__body { background: var(--color-mail-paper); color: var(--color-mail-ink); font-family: var(--font-mail); line-height: 1.55; padding: var(--space-md); border: var(--rule-hair) solid var(--color-rule); }
  .mail__body p, .mail__body ul { margin: 0 0 var(--space-sm); }
  .letter--empty { display: grid; gap: var(--space-xs); justify-items: start; padding: var(--space-xl) var(--space-lg) var(--space-lg); }
  .count--empty { font-size: var(--text-3xl) !important; color: var(--color-ink-2) !important; }
  .part-note { margin-top: var(--space-xs); }
  .envelope__to .note p { border: 0; margin: 0; padding: 0; }
  .from-edit { display: grid; gap: var(--space-md); max-width: 26rem; padding: var(--space-md); background: var(--color-paper-2); border-radius: var(--radius-card); border: var(--rule-hair) solid var(--color-kraft-2); }
  .from-acts { display: flex; gap: var(--space-sm); }
  .side { display: grid; gap: var(--space-lg); padding-top: var(--space-xs); }
  .side section { display: grid; gap: var(--space-xs); justify-items: start; padding-bottom: var(--space-lg); border-bottom: var(--rule-hair) solid var(--color-rule); }
  .side section:last-child { border-bottom: 0; }
  .side .btn--primary { width: 100%; }
  .why { font-weight: 600; color: var(--color-ink); }
  .sechead { display: flex; align-items: center; gap: var(--space-xs); }
  .tag { display: inline-block; padding: 0 var(--space-xs); border-radius: var(--radius-pill); background: var(--color-accent-soft); color: var(--color-accent); font-size: var(--text-xs); font-weight: 600; line-height: 1.7; }
  @media (max-width: 40rem) { .letter { margin: var(--space-md) 0 0; } .letter__head { grid-template-columns: minmax(0, 1fr); } .mail { padding: var(--space-sm); } .envelope .count { font-size: var(--text-4xl); } }'''

page('campaign.html', 'Flu jab reminder, Oct 2026', 'Campaign page: the campaign as an envelope with its letter, from a fresh draft to ready to send.', STATES, 'ready', body, CSS)

from common import *

STATES = ['loading', 'load-error', 'new', 'nofile', 'partial', 'checking', 'flagged', 'from-edit', 'from-error', 'leave', 'ready', 'tested', 'stale', 'newer-checking', 'newer-failed', 'nobody', 'conflict', 'timeout']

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
        <div class="part" id="sec-from" tabindex="-1">
        <div data-show="checking flagged ready tested stale newer-checking newer-failed nobody conflict timeout nofile">
          {env_from()}
          <button class="btn btn--sm part-act" type="button">Edit sender</button>
        </div>
        <div data-show="new partial">
          {env_from(False)}
          <button class="btn btn--sm part-act" type="button">Add sender</button>
        </div>
        <form class="from-edit" data-show="from-edit from-error leave" aria-label="Edit sender" action="#" novalidate>
          <div class="field-row">
            <label for="fname">Sender name</label>
            <p class="hint" id="fname-hint" aria-live="polite">Recipients see: Ministry of Health via Postman</p>
            <input class="input" id="fname" aria-describedby="fname-hint" value="Ministry of Health" data-hide="leave"><input class="input" aria-label="Sender name" value="Ministry of Health, Flu Team" data-show="leave">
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
        </div>
        {stamp()}
        <div class="part part--to" id="sec-to" tabindex="-1">
        <div class="envelope__to" data-show="partial ready tested stale from-edit from-error leave conflict timeout">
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
          <p>flu-oct.csv, uploaded</p>
          <p role="status">Checking rows… 7,100 checked so far</p>
          <p class="todo">You can keep working. We’ll show the count when it’s done.</p>
          <a class="btn btn--sm part-act" href="recipients.html#checking">See progress</a>
        </div>
        <div class="envelope__to" data-show="new nofile">
          <span class="lbl">To</span>
          <strong class="count count--empty">Nobody yet</strong>
          <p class="todo">Upload a CSV file with a column named recipient. We check every address before anything is sent.</p>
          <a class="btn part-act" href="recipients.html#upload"><svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 11V2.5M4.5 6 8 2.5 11.5 6M2.5 11v2.5h11V11" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>Upload recipients</a>
        </div>
        <div class="envelope__to" data-show="newer-checking newer-failed">
          <span class="lbl">To</span>
          <strong class="count">4,812 <small>recipients</small></strong>
          <p>from flu-oct.csv</p>
          <div class="note part-note" data-show="newer-checking">{INFO}<p role="status">Checking flu-oct-v2.csv… 7,100 checked so far. This campaign keeps using flu-oct.csv (4,812 recipients) until your new file is checked.</p></div>
          <div class="note note--error part-note" data-show="newer-failed">{WARN}<p>flu-oct-v2.csv couldn’t be used, so this campaign keeps using flu-oct.csv (4,812 recipients).</p></div>
          <a class="btn btn--sm part-act" href="recipients.html#review">Review recipients</a>
        </div>
        <div class="envelope__to" data-show="nobody">
          <span class="lbl">To</span>
          <strong class="count">0 <small>recipients</small></strong>
          <p>from flu-oct.csv</p>
          <div class="note note--error part-note" tabindex="-1">{WARN}<p>Upload a different file: no one in flu-oct.csv can receive this email.</p></div>
          <a class="btn btn--sm part-act" href="recipients.html#review">Review recipients</a>
        </div>
        </div>
      </section>'''


def letter():
    return f'''<div class="part" id="sec-message" tabindex="-1">
      <section class="letter" aria-label="The email" data-hide="new loading load-error">
        <div class="letter__head">
          <dl class="subjline"><dt>Subject</dt><dd class="subj">Your free flu jab is ready, {FIELD}</dd></dl>
          <button class="btn btn--sm" type="button">Edit message</button>
          <div class="row" data-hide="checking nofile">
            <span>As row 2 of 4,812 will see it, tan.ah.kow@example.com</span>
            <button class="btn" type="button" aria-label="Previous recipient" aria-disabled="true">{PREV}</button>
            <button class="btn" type="button" aria-label="Next recipient">{NEXT}</button>
          </div>
          <p class="row" data-show="checking">Fields show as {FIELD} until your recipients are checked.</p>
          <p class="row" data-show="nofile">Fields show as {FIELD} until you add recipients. Then you can preview each recipient’s email.</p>
        </div>
        {MAIL}
      </section>
      <section class="letter letter--empty" aria-labelledby="letter-h2" data-show="new">
        <h2 id="letter-h2">The email</h2>
        <p class="todo">No subject or message yet. Type {{{{ in either to add a field from your file, like {FIELD}.</p>
        <button class="btn btn--sm" type="button">Write message</button>
      </section>
      </div>'''


SIDE = f'''<aside class="side" aria-label="Test and send">
      <div class="part" id="sec-test" tabindex="-1">
      <section data-show="ready conflict timeout newer-failed">
        <div class="sechead"><h2>Test</h2><span class="tag">Recommended</span></div>
        <p class="muted">No test sent yet. It goes to officer@example.gov.sg, filled in with row 2.</p>
        <button class="btn" type="button">Send a test</button>
      </section>
      <section data-show="new nofile partial checking flagged from-edit from-error leave newer-checking nobody">
        <div class="sechead"><h2>Test</h2><span class="tag">Recommended</span></div>
        <button class="btn" type="button" aria-disabled="true" aria-describedby="test-why">Send a test</button>
        <p class="why" id="test-why"><span data-show="new">Write a subject and message first.</span><span data-show="nofile">Add recipients first. Your message uses fields, so the test fills them from a recipient.</span><span data-show="partial">Add a sender name first.</span><span data-show="checking newer-checking">Wait for your recipients to be checked first.</span><span data-show="flagged nobody">Fix the To section first.</span><span data-show="from-edit from-error leave">Save or cancel your changes to From first.</span></p>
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
      </div>
      <section>
        <h2>Send</h2>
        <p class="muted">Starts now, when you send.</p>
        <button class="btn btn--primary btn--lg" type="button" aria-describedby="send-hint" data-show="ready tested stale newer-failed conflict timeout">Send to 4,812 recipients</button>
        <p class="muted" id="send-hint" data-show="ready tested stale newer-failed conflict timeout">You’ll see a summary before anything is sent.</p>
        <button class="btn btn--primary btn--lg" type="button" aria-disabled="true" aria-describedby="send-why" data-hide="ready tested stale newer-failed conflict timeout">Send</button>
        <p class="why" id="send-why" data-hide="ready tested stale newer-failed conflict timeout"><span data-show="new">To send: add recipients, a sender name and a message.</span><span data-show="nofile">To send: add recipients.</span><span data-show="partial">To send: add a sender name.</span><span data-show="checking newer-checking">Wait for your recipients to be checked.</span><span data-show="flagged nobody">Fix the flagged section first: To.</span><span data-show="from-edit from-error leave">Save or cancel your changes to From first.</span></p>
      </section>
    </aside>'''

body = f'''<main id="main" class="container">
  <div class="head">
    <a class="back link" href="list.html">Back to campaigns</a>
    <h1 data-hide="loading">Flu jab reminder, Oct 2026</h1>
    <span class="sk sk-title" aria-hidden="true" data-show="loading"></span>
    <span class="muted" data-hide="new loading load-error">Saved at 10:51 am SGT</span>
    <span class="muted" data-show="new">Draft created at 10:12 am SGT</span>
    <button class="btn btn--quiet" type="button" data-hide="loading load-error">Rename</button>
  </div>
  <div class="note note--warn banner" role="region" aria-labelledby="conflict-h" tabindex="-1" data-show="conflict">{WARN}<div>
    <h2 id="conflict-h">This draft was changed somewhere else</h2>
    <p>A newer version was saved at 10:49 am SGT, in another tab, window or device. Your latest changes weren’t saved, so nothing was overwritten. Copy anything you want to keep, then load the latest version.</p>
    <button class="btn btn--primary" type="button">Load the latest version</button>
  </div></div>
  <section class="letter unsaved" aria-labelledby="unsaved-h" data-show="conflict">
    <h2 id="unsaved-h">Your unsaved changes</h2>
    <h3>Subject</h3>
    <p class="kept">Your free flu jab is ready, {{{{name}}}}: bring your NRIC</p>
    <button class="btn btn--sm" type="button">Copy subject</button>
  </section>
  <p class="muted" role="status" data-show="loading">Loading campaign…</p>
  <div class="note note--error" role="alert" data-show="load-error">{WARN}<div><p>We couldn’t load this campaign. Check your connection and try again.</p><button class="btn btn--sm" type="button">Try again</button></div></div>
  <div class="split" data-show="loading" aria-hidden="true">
    <div class="envelope sk-env"><span class="sk" style="width: 14rem"></span><span class="sk sk-stamp"></span><span class="sk sk-count"></span></div>
    <aside class="side"><section><span class="sk" style="width: 6rem"></span><span class="sk" style="width: 100%"></span></section><section><span class="sk" style="width: 5rem"></span><span class="sk sk-btn"></span></section></aside>
  </div>
  <div class="split" data-hide="loading load-error">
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
  .banner { margin-bottom: var(--space-lg); }
  .banner h2 { margin-bottom: var(--space-2xs); }
  .banner p { margin-bottom: var(--space-sm); }
  .unsaved { margin: 0 0 var(--space-lg); padding: var(--space-lg); display: grid; gap: var(--space-xs); justify-items: start; }
  .unsaved .kept { padding: var(--space-xs) var(--space-sm); background: var(--color-paper-3); border-radius: 4px; }
  .sk { display: block; height: 1em; border-radius: 4px; background: var(--color-kraft-2); }
  .side .sk { background: var(--color-rule); }
  .sk-title { width: 22rem; max-width: 70vw; height: 2.2rem; background: var(--color-rule); }
  .sk-env { min-height: 22rem; align-content: start; }
  .sk-stamp { width: 96px; height: 112px; grid-column: 2; grid-row: 1 / span 2; }
  .sk-count { width: 18rem; height: 3.5rem; grid-column: 1 / -1; justify-self: center; }
  .sk-btn { width: 100%; height: 48px; border-radius: var(--radius-pill); }
  .side { display: grid; gap: var(--space-lg); padding-top: var(--space-xs); }
  .side section { display: grid; gap: var(--space-xs); justify-items: start; padding-bottom: var(--space-lg); border-bottom: var(--rule-hair) solid var(--color-rule); }
  .side section:last-child { border-bottom: 0; }
  .side .btn--primary { width: 100%; }
  .why { font-weight: 600; color: var(--color-ink); }
  .part:focus { outline: 2px solid var(--color-focus); outline-offset: 4px; border-radius: var(--radius-card); }
  .part--to { grid-column: 1 / -1; display: grid; justify-items: center; }
  .side .part { display: grid; }
  .sechead { display: flex; align-items: center; gap: var(--space-xs); }
  .tag { display: inline-block; padding: 0 var(--space-xs); border-radius: var(--radius-pill); background: var(--color-accent-soft); color: var(--color-accent); font-size: var(--text-xs); font-weight: 600; line-height: 1.7; }
  @media (max-width: 40rem) { .letter { margin: var(--space-md) 0 0; } .letter__head { grid-template-columns: minmax(0, 1fr); } .mail { padding: var(--space-sm); } .envelope .count { font-size: var(--text-4xl); } }'''

body += f'''
<div class="scrim" data-show="leave">
  <section class="sheet sheet--narrow" role="alertdialog" aria-modal="true" aria-labelledby="leave-h" aria-describedby="leave-d">
    <header><h2 class="title" id="leave-h">Leave without saving?</h2><p id="leave-d">Your latest changes haven’t been saved.</p></header>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Stay on this page</button><button class="btn btn--primary btn--lg" type="button">Leave anyway</button></div></div>
  </section>
</div>
<div class="scrim" data-show="timeout">
  <section class="sheet sheet--narrow" role="alertdialog" aria-modal="true" aria-labelledby="to-h" aria-describedby="to-d">
    <header><h2 class="title" id="to-h">You’ll be signed out soon</h2><p id="to-d">For your security, you’ll be signed out at 3:42 pm SGT because you haven’t used Postman for a while. Your drafts are saved.</p></header>
    <div class="sheet__foot"><div class="end"><button class="btn btn--primary btn--lg" type="button">Stay signed in</button><button class="btn btn--lg" type="button">Sign out</button></div></div>
  </section>
</div>'''

page('campaign.html', 'Flu jab reminder, Oct 2026', 'Campaign page: the campaign as an envelope with its letter, from a fresh draft to ready to send.', STATES, 'ready', body, CSS)

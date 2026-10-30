"""UX-43c: two variants of the campaign page. v2a leans on the literal envelope, v2b on direction (sequence)."""
from common import *

STATES = ['new', 'nofile', 'partial', 'ready', 'tested']
TO_DONE = 'partial ready tested'
FROM_DONE = 'nofile ready tested'
MSG_DONE = 'nofile partial ready tested'
LIVE = 'ready tested'

UPLOAD_ICON = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 11V2.5M4.5 6 8 2.5 11.5 6M2.5 11v2.5h11V11" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
PEN_ICON = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13l1-3.5L10.5 3 13 5.5 6.5 12zM9.5 4l2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>'

MAIL = '''<div class="mail">
          <div class="mail__mast">Singapore Government emails are sent from .gov.sg addresses</div>
          <div class="mail__body">
            <p>Dear Tan Ah Kow,</p>
            <p>Your free flu jab is ready. Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am.</p>
            <p><strong>What to bring</strong></p>
            <ul><li>Your NRIC</li><li>Your appointment letter (this email is enough)</li></ul>
          </div>
        </div>'''


def step_tag(variant, show_done, done_text, next_text, todo_text, next_states):
    """v2b only: each part says where it is in the sequence."""
    if variant != 'b':
        return ''
    todo_states = ' '.join(s for s in STATES if s not in show_done.split() and s not in next_states.split())
    return (f'<p class="step step--done" data-show="{show_done}">{CHECK}{done_text}</p>'
            f'<p class="step step--next" data-show="{next_states}">Next: {next_text}</p>'
            )


def build(variant):
    v = variant

    envelope = f'''<section class="envelope env--{v}" aria-labelledby="env-h">
        <h2 id="env-h" class="visually-hidden">The envelope: who it’s from and who it goes to</h2>
        <span class="flap" aria-hidden="true"></span>
        <div class="part part--from" id="sec-from" tabindex="-1" data-next="partial">
          {step_tag(v, FROM_DONE, 'Signed', 'sign it', 'Sign it', 'partial')}
          <div data-show="{FROM_DONE}">
            {env_from()}
            <button class="btn btn--sm" type="button">Edit sender</button>
          </div>
          <div data-show="new partial">
            <dl class="envelope__from"><dt>From</dt><dd class="line line--blank"><span class="todo">Unsigned. Citizens see the sender as “Name via Postman”.</span></dd></dl>
            <button class="btn btn--sm" type="button" data-show="new">Add sender</button>
            <button class="btn btn--next" type="button" data-show="partial">{PEN_ICON}Add sender</button>
          </div>
        </div>
        {stamp()}
        <div class="part part--to" id="sec-to" tabindex="-1">
          <div class="address">
          {step_tag(v, TO_DONE, 'Addressed', 'address it', 'Address it', 'new nofile')}
            <span class="lbl">To</span>
            <div data-show="{TO_DONE}">
              <p class="line line--count"><strong class="count">4,812 <small>recipients</small></strong></p>
              <p class="line">from flu-oct.csv</p>
              <p class="line line--small">390 rows left out: 312 invalid, 48 repeated, 27 unsubscribed, 3 bounced or reported as spam.</p>
              <a class="btn btn--sm part-act" href="recipients.html#review">Review recipients</a>
            </div>
            <div data-show="new nofile">
              <p class="line line--blank line--count"><span class="todo">Nobody yet</span></p>
              <p class="line line--blank"></p>
              <p class="line line--blank line--small"><span class="todo">Upload a CSV file with a column named recipient. We check every address before anything is sent.</span></p>
              <a class="btn btn--next part-act" href="recipients.html#upload">{UPLOAD_ICON}Upload recipients</a>
            </div>
          </div>
        </div>
      </section>'''

    letter = f'''<div class="part part--letter" id="sec-message" tabindex="-1">
      <section class="letter letter--{v}" aria-label="The letter: your email" data-show="{MSG_DONE}">
        {step_tag(v, MSG_DONE, 'Written', 'write it', 'Write it', '')}
        <div class="letter__head">
          <dl class="subjline"><dt>Subject</dt><dd class="subj">Your free flu jab is ready, {FIELD}</dd></dl>
          <button class="btn btn--sm" type="button">Edit message</button>
          <div class="row" data-show="{TO_DONE}">
            <span>As row 2 of 4,812 will see it, tan.ah.kow@example.com</span>
            <button class="btn" type="button" aria-label="Previous recipient" aria-disabled="true">{PREV}</button>
            <button class="btn" type="button" aria-label="Next recipient">{NEXT}</button>
          </div>
          <p class="row" data-show="nofile">Fields show as {FIELD} until you add recipients. Then you can preview each recipient’s email.</p>
        </div>
        {MAIL}
      </section>
      <section class="letter letter--{v} letter--blank" aria-labelledby="letter-h" data-show="new">
        {step_tag(v, '', '', 'write it', 'Write it', '')}
        <h2 id="letter-h">The letter</h2>
        <p class="todo">Blank. Write the subject and the email. Type {{{{ in either to add a field from your file, like {FIELD}.</p>
        <button class="btn btn--sm" type="button">{PEN_ICON}Write message</button>
      </section>
      </div>'''

    side = f'''<aside class="side" aria-label="Test and send">
      <div class="part" id="sec-test" tabindex="-1">
      <section data-show="ready">
        <div class="sechead"><h2>Test</h2><span class="tag">Recommended</span></div>
        {step_tag(v, '', '', 'test it', 'Test it', 'ready')}
        <p class="muted">No test sent yet. It goes to officer@example.gov.sg, filled in with row 2.</p>
        <button class="btn btn--next" type="button">Send a test</button>
      </section>
      <section data-show="new nofile partial">
        <div class="sechead"><h2>Test</h2><span class="tag">Recommended</span></div>
        <button class="btn" type="button" aria-disabled="true" aria-describedby="test-why">Send a test</button>
        <p class="why" id="test-why"><span data-show="new">Write a subject and message first.</span><span data-show="nofile">Add recipients first. Your message uses fields, so the test fills them from a recipient.</span><span data-show="partial">Add a sender name first.</span></p>
      </section>
      <section data-show="tested">
        <h2>Test</h2>
        <p class="step step--done">{CHECK}Tested</p>
        <p class="muted">Sent at 10:53 am SGT to officer@example.gov.sg, using row 2. It matches the message as it is now.</p>
        <button class="btn btn--sm" type="button">Send another</button>
      </section>
      </div>
      <section class="send-part">
        <h2>Send</h2>
        {step_tag(v, '', '', 'send it', '', 'tested')}
        <p class="muted">Starts now, when you send.</p>
        <button class="btn btn--primary btn--lg" type="button" aria-describedby="send-hint" data-show="{LIVE}">Send to 4,812 recipients</button>
        <p class="muted" id="send-hint" data-show="{LIVE}">You’ll see a summary before anything is sent.</p>
        <button class="btn btn--primary btn--lg" type="button" aria-disabled="true" aria-describedby="send-why" data-hide="{LIVE}">Send</button>
        <p class="why" id="send-why" data-hide="{LIVE}"><span data-show="new">To send: add recipients, a sender name and a message.</span><span data-show="nofile">To send: add recipients.</span><span data-show="partial">To send: add a sender name.</span></p>
      </section>
    </aside>'''

    nextbar = '' if v == 'a' else f'''<p class="nextbar" id="next-cue">
      <span data-show="new nofile"><strong>Next: address it.</strong> Upload the file of people who should get this email.</span>
      <span data-show="partial"><strong>Next: sign it.</strong> Add the sender name citizens will see.</span>
      <span data-show="ready"><strong>Next: test it.</strong> Send yourself a test to see it as citizens will. It’s recommended, not required.</span>
      <span data-show="tested"><strong>Next: send it.</strong> You’ll see a summary before anything is sent.</span>
    </p>'''

    body = f'''<main id="main" class="container">
  <div class="head">
    <a class="back link" href="list.html">Back to campaigns</a>
    <h1>Flu jab reminder, Oct 2026</h1>
    <span class="muted" data-hide="new">Saved at 10:51 am SGT</span>
    <span class="muted" data-show="new">Draft created at 10:12 am SGT</span>
    <button class="btn btn--quiet" type="button">Rename</button>
  </div>
  {nextbar}
  <div class="split">
    <div class="desk">
      {envelope}
      {letter}
    </div>
    {side}
  </div>
</main>'''
    page(f'campaign-v2{v}.html', 'Flu jab reminder, Oct 2026',
         'Campaign page, UX-43c variant ' + ('A: the literal envelope and letter.' if v == 'a' else 'B: the envelope as a sequence, address it, sign it, write it, test, send.'),
         STATES, 'new', body, CSS_COMMON + (CSS_A if v == 'a' else CSS_B))


CSS_COMMON = '''  :root { --color-mail-paper: #fffefa; --color-mail-ink: #222222; --color-mail-band: #f0f0f0; --font-mail: Arial, Helvetica, sans-serif;
    --color-flap: color-mix(in oklab, var(--color-kraft) 55%, var(--color-kraft-2)); --color-crease: color-mix(in oklab, var(--color-paper-2) 92%, var(--color-ink)); }
  .split { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: var(--space-2xl); align-items: start; }
  .desk { position: relative; }

  /* The envelope: a closed flap drawn as a V, ruled address lines, the stamp */
  .envelope { position: relative; overflow: hidden; grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto 1fr; padding: var(--space-lg) var(--space-xl) var(--space-xl); z-index: var(--z-raised); }
  .envelope > :not(.flap):not(.visually-hidden) { position: relative; z-index: 1; }
  .flap { position: absolute !important; inset: 0 0 auto 0; height: 48%; z-index: 0 !important; pointer-events: none; }
  .part--to { grid-column: 1 / -1; display: grid; justify-items: center; }
  .address { width: min(100%, 27rem); }
  .address .count { display: block; font-size: var(--text-6xl); font-weight: 700; letter-spacing: -0.04em; line-height: 1; color: var(--color-ink); }
  .address .count small { font-size: var(--text-xl); font-weight: 500; letter-spacing: -0.02em; }
  .address .lbl { color: var(--color-muted); font-size: var(--text-sm); }
  .line { margin: 0; min-height: 2.1rem; padding: var(--space-2xs) 0; border-bottom: var(--rule-hair) solid var(--color-rule-2); display: flex; align-items: flex-end; }
  .line--count { min-height: 3.6rem; }
  .line--small { font-size: var(--text-sm); color: var(--color-ink-2); }
  .line--blank { border-bottom-style: dashed; }
  .count--empty, .line--count .todo { font-size: var(--text-3xl); font-weight: 600; color: var(--color-ink-2); letter-spacing: -0.03em; line-height: 1; }
  .envelope__from .line { min-height: 0; }
  .part-act { margin-top: var(--space-md); }
  .part--from .btn { margin-top: var(--space-sm); }
  .btn--next { min-height: var(--control-h); border: 2px solid var(--color-accent); color: var(--color-accent); background: var(--color-paper-2); font-weight: 600; }
  .btn--next:hover { background: var(--color-accent-soft); }
  .btn--next .icon { color: currentColor; }

  /* The letter: a sheet of paper pulled half out of the envelope */
  .part--letter { position: relative; z-index: 1; }
  .letter { position: relative; margin: calc(-1 * var(--space-xl)) var(--space-xl) 0 var(--space-2xl); transform: rotate(-0.6deg); transform-origin: top left;
    background: linear-gradient(to bottom, var(--color-paper-2) 0 34%, var(--color-crease) 34% calc(34% + 1px), var(--color-paper-2) calc(34% + 1px));
    border: var(--rule-hair) solid var(--color-rule); border-radius: 2px; box-shadow: 0 10px 24px -14px var(--color-shadow), 0 1px 2px var(--color-shadow); }
  .letter__head { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-2xs) var(--space-md); align-items: center; padding: calc(var(--space-xl) + var(--space-sm)) var(--space-lg) var(--space-md); }
  .letter__head .subj { font-size: var(--text-lg); font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
  .letter__head .row { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs); color: var(--color-muted); font-size: var(--text-sm); }
  .letter__head .row .btn { min-width: 32px; min-height: 32px; padding: 0; }
  .subjline { margin: 0; } .subjline dt { color: var(--color-muted); font-size: var(--text-sm); } .subjline dd { margin: 0; }
  .mail { padding: 0 var(--space-lg) var(--space-lg); }
  .mail__mast { background: var(--color-mail-band); color: var(--color-mail-ink); font: var(--text-xs)/1.6 var(--font-mail); padding: var(--space-2xs) var(--space-md); }
  .mail__body { background: var(--color-mail-paper); color: var(--color-mail-ink); font-family: var(--font-mail); line-height: 1.55; padding: var(--space-md); border: var(--rule-hair) solid var(--color-rule); }
  .mail__body p, .mail__body ul { margin: 0 0 var(--space-sm); }
  .letter--blank { display: grid; gap: var(--space-sm); justify-items: start; padding: var(--space-xl) var(--space-lg); min-height: 14rem;
    background: repeating-linear-gradient(to bottom, transparent 0 31px, var(--color-rule) 31px 32px), var(--color-paper-2); background-position: 0 var(--space-xl); }
  .letter--blank h2 { font-size: var(--text-lg); }
  .todo { color: var(--color-ink-2); font-weight: 400; }

  .side { display: grid; gap: var(--space-lg); padding-top: var(--space-xs); }
  .side section { display: grid; gap: var(--space-xs); justify-items: start; padding-bottom: var(--space-lg); border-bottom: var(--rule-hair) solid var(--color-rule); }
  .side .part { display: grid; }
  .side .send-part { border-bottom: 0; }
  .side .btn--primary { width: 100%; }
  .why { font-weight: 600; color: var(--color-ink); }
  .sechead { display: flex; align-items: center; gap: var(--space-xs); }
  .tag { display: inline-block; padding: 0 var(--space-xs); border-radius: var(--radius-pill); background: var(--color-accent-soft); color: var(--color-accent); font-size: var(--text-xs); font-weight: 600; line-height: 1.7; }
  .part:focus { outline: 2px solid var(--color-focus); outline-offset: 4px; border-radius: var(--radius-card); }
  .step { margin: 0; display: inline-flex; align-items: center; gap: var(--space-2xs); font-size: var(--text-sm); color: var(--color-muted); }
  .step--done { color: var(--color-ok); font-weight: 600; }
  @media (max-width: 40rem) {
    .envelope { min-height: 0; padding: var(--space-md); grid-template-columns: minmax(0, 1fr) auto; }
    .envelope .stamp { grid-row: auto; justify-self: auto; width: 72px; min-height: 84px; font-size: var(--text-sm); border-width: 5px; outline-offset: -10px; }
    .letter { margin: calc(-1 * var(--space-md)) var(--space-xs) 0 var(--space-md); }
    .letter__head { grid-template-columns: minmax(0, 1fr); }
    .mail { padding: 0 var(--space-sm) var(--space-sm); }
    .address .count { font-size: var(--text-4xl); }
  }'''

CSS_A = '''
  /* A: the flap is a filled V with a soft edge, so the shape reads as an envelope before any word does */
  .env--a .flap { background: var(--color-flap); clip-path: polygon(0 0, 100% 0, 50% 100%); }
  .env--a .flap::after { content: ""; position: absolute; inset: 0; background: linear-gradient(to top right, transparent calc(50% - 1px), var(--color-kraft-2) 50%, transparent calc(50% + 1px)) left / 50% 100% no-repeat, linear-gradient(to top left, transparent calc(50% - 1px), var(--color-kraft-2) 50%, transparent calc(50% + 1px)) right / 50% 100% no-repeat; }
  .env--a .part--to { margin-top: var(--space-xs); }'''

CSS_B = '''
  /* B: the flap is only a seam; the sequence carries the page */
  .env--b .flap { background: linear-gradient(to top right, transparent calc(50% - 1px), var(--color-kraft-2) 50%, transparent calc(50% + 1px)) left / 50% 100% no-repeat, linear-gradient(to top left, transparent calc(50% - 1px), var(--color-kraft-2) 50%, transparent calc(50% + 1px)) right / 50% 100% no-repeat; }
  .nextbar { display: block; margin: calc(-1 * var(--space-sm)) 0 var(--space-lg); padding: var(--space-sm) var(--space-md); border-radius: var(--radius-card); background: var(--color-accent-soft); color: var(--color-ink); border: var(--rule-hair) solid transparent; max-width: none; }
  .nextbar strong { color: var(--color-accent); }
  .step { display: flex; margin-bottom: var(--space-xs); }
  .step--next { color: var(--color-paper-2); background: var(--color-accent); padding: var(--space-3xs) var(--space-sm); border-radius: var(--radius-pill); font-weight: 600; width: max-content; }
  .part--from:has(.step--next:not([hidden])), .part--to:has(.step--next:not([hidden])) { outline: 2px solid var(--color-accent); outline-offset: var(--space-xs); border-radius: var(--radius-card); }
  .side .step--next { margin-bottom: 0; }'''

build('a')
build('b')

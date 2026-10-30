"""UX-43f: the campaign page as a compose window on a sheet of letter paper."""
from common import *

STATES = ['new', 'partial', 'ready', 'tested', 'ready-preview']
FROM_DONE = 'ready tested ready-preview'
TO_DONE = 'partial ready tested ready-preview'
MSG_DONE = 'partial ready tested ready-preview'
LIVE = 'ready tested ready-preview'
UP = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 11V2.5M4.5 6 8 2.5 11.5 6M2.5 11v2.5h11V11" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
EYE = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="2" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>'


def tool(label, glyph):
    return f'<button class="tb" type="button" aria-label="{label}">{glyph}</button>'


TOOLBAR = f'''<div class="toolbar" role="toolbar" aria-label="Formatting">
          <select class="tb-select" aria-label="Text style"><option>Normal text</option><option>Heading</option></select>
          <span class="tb-sep" aria-hidden="true"></span>
          {tool('Bold', '<strong>B</strong>')}{tool('Italic', '<em>I</em>')}{tool('Underline', '<u>U</u>')}
          <span class="tb-sep" aria-hidden="true"></span>
          {tool('Bulleted list', '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4h8M6 8h8M6 12h8" stroke="currentColor" stroke-width="1.5"/><circle cx="2.5" cy="4" r="1" fill="currentColor"/><circle cx="2.5" cy="8" r="1" fill="currentColor"/><circle cx="2.5" cy="12" r="1" fill="currentColor"/></svg>')}{tool('Numbered list', '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4h8M6 8h8M6 12h8" stroke="currentColor" stroke-width="1.5"/><text x="0.5" y="5.5" font-size="5" fill="currentColor">1</text><text x="0.5" y="9.5" font-size="5" fill="currentColor">2</text><text x="0.5" y="13.5" font-size="5" fill="currentColor">3</text></svg>')}
          {tool('Link', '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M7 9.5 9.5 7M6 7.5 4.5 9a2.1 2.1 0 0 0 3 3L9 10.5M10 8.5 11.5 7a2.1 2.1 0 0 0-3-3L7 5.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>')}
          <span class="tb-sep" aria-hidden="true"></span>
          <button class="tb tb--text" type="button">Insert field</button>
        </div>'''

body = f'''<main id="main" class="container">
  <a class="back link" href="list.html">Back to campaigns</a>

  <div class="desk">
  <article class="letter" aria-labelledby="camp-h">
    <header class="letter__bar">
      <div class="letter__title">
        <h1 id="camp-h">Flu jab reminder, Oct 2026</h1>
        <p class="stamp stamp--badge"><span class="visually-hidden">Status: </span>Draft</p>
      </div>
      <div class="letter__tools">
        <button class="btn btn--sm" type="button" aria-pressed="false" data-hide="new ready-preview">{EYE}Preview as a recipient</button>
        <button class="btn btn--sm is-on" type="button" aria-pressed="true" data-show="ready-preview">{EYE}Preview as a recipient</button>
      </div>
      <p class="letter__meta"><span class="muted" data-hide="new">Saved at 10:51 am SGT</span><span class="muted" data-show="new">Draft created at 10:12 am SGT</span> <button class="btn btn--quiet btn--sm" type="button">Rename</button></p>
    </header>

    <div class="fields">
      <section class="hf" id="sec-from" tabindex="-1" aria-labelledby="f-from">
        <h2 class="hf__label" id="f-from">From</h2>
        <div class="hf__value" data-show="{FROM_DONE}"><strong>Ministry of Health via Postman</strong> <span class="muted">Replies go to officer@example.gov.sg</span></div>
        <div class="hf__value todo" data-show="new partial">Add the sender name citizens will see, as “Name via Postman”.</div>
        <div class="hf__act">
          <button class="btn btn--sm" type="button" data-show="{FROM_DONE}">Edit sender</button>
          <button class="btn btn--sm" type="button" data-show="new">Add sender</button>
          <button class="btn btn--sm btn--next" type="button" data-show="partial">Add sender</button>
        </div>
      </section>
      <section class="hf" id="sec-to" tabindex="-1" aria-labelledby="f-to">
        <h2 class="hf__label" id="f-to">To <span class="next-word" data-show="new">Next</span></h2>
        <div class="hf__value" data-show="{TO_DONE}"><span class="pill"><strong>4,812 recipients</strong> from flu-oct.csv</span> <span class="muted">390 rows left out</span></div>
        <div class="hf__value todo" data-show="new">Nobody yet. Upload a CSV file with a column named recipient.</div>
        <div class="hf__act">
          <a class="btn btn--sm" href="recipients.html#review" data-show="{TO_DONE}">Review</a>
          <a class="btn btn--sm" href="recipients.html#upload-replace" data-show="{TO_DONE}">{UP}Upload a different file</a>
          <a class="btn btn--sm btn--next" href="recipients.html#upload" data-show="new">{UP}Upload recipients</a>
        </div>
      </section>
      <section class="hf hf--subject" id="sec-message" tabindex="-1" aria-labelledby="f-subj">
        <h2 class="hf__label"><label for="subj" id="f-subj">Subject</label></h2>
        <div class="hf__value">
          <div class="subject-input" id="subj" role="textbox" aria-multiline="false" contenteditable="true" data-show="{MSG_DONE}">Your free flu jab is ready, {FIELD}</div>
          <div class="subject-input is-empty" role="textbox" aria-label="Subject" aria-multiline="false" contenteditable="true" data-show="new" data-placeholder="Add a subject. Type {{{{ to add a field."></div>
        </div>
      </section>
    </div>

    {TOOLBAR}
    <div class="editor" role="textbox" aria-multiline="true" aria-label="Message" contenteditable="true">
      <div data-show="{MSG_DONE}">
        <p>Dear {FIELD},</p>
        <p>Your free flu jab is ready. Your appointment is at {FIELD.replace('name', 'clinic')} on {FIELD.replace('name', 'date')}.</p>
        <h3>What to bring</h3>
        <ul><li>Your NRIC</li><li>Your appointment letter (this email is enough)</li></ul>
        <p>Ministry of Health</p>
      </div>
      <p class="placeholder" data-show="new">Write your email. Type {{{{ to add a field from your file, like {FIELD}.</p>
    </div>
    <p class="savenote muted">Changes save as you type.</p>

    <footer class="actions" aria-label="Test and send">
      <div class="actions__side" id="sec-test" tabindex="-1">
        <button class="btn" type="button" aria-disabled="true" aria-describedby="test-why" title="Write a subject and message first." data-show="new">Send a test</button><button class="btn" type="button" aria-disabled="true" aria-describedby="test-why" title="Add a sender name first." data-show="partial">Send a test</button>
        <button class="btn" type="button" aria-describedby="test-line" data-show="ready ready-preview">Send a test</button>
        <button class="btn" type="button" aria-describedby="test-line" data-show="tested">Send another test</button>
        <p class="visually-hidden" id="test-why" data-show="new partial"><span data-show="new">Write a subject and message first.</span><span data-show="partial">Add a sender name first.</span></p>
        <p class="actions__line" id="test-line" data-hide="new partial"><span data-show="ready ready-preview">Recommended. Goes to you, filled in with row 2.</span><span class="done" data-show="tested">{CHECK}Tested at 10:53 am SGT, using row 2.</span></p>
      </div>
      <div class="actions__side actions__side--send">
        <p class="actions__line why" id="send-why" data-hide="{LIVE}"><span data-show="new">To send: add recipients, a sender name and a message.</span><span data-show="partial">To send: add a sender name.</span></p>
        <p class="visually-hidden" id="send-hint">You’ll see a summary first.</p>
        <button class="btn btn--primary" type="button" aria-disabled="true" aria-describedby="send-why" data-hide="{LIVE}">Send</button>
        <button class="btn btn--primary" type="button" aria-describedby="send-hint" title="You’ll see a summary first." data-show="{LIVE}">Send to 4,812 recipients</button>
      </div>
    </footer>
  </article>

  <aside class="preview" aria-labelledby="pv-h" data-show="ready-preview">
    <div class="preview__head"><h2 id="pv-h">Preview as a recipient</h2><button class="btn btn--sm" type="button">Close</button></div>
    <div class="row"><span>As row 2 of 4,812 will see it, tan.ah.kow@example.com</span>
      <span class="pg"><button class="btn btn--sm" type="button" aria-label="Previous recipient" aria-disabled="true">{PREV}</button><button class="btn btn--sm" type="button" aria-label="Next recipient">{NEXT}</button></span></div>
    <div class="mail">
      <p class="mail__from"><strong>Ministry of Health via Postman</strong><span>Your free flu jab is ready, Tan Ah Kow</span></p>
      <div class="mail__mast">Singapore Government emails are sent from .gov.sg addresses</div>
      <div class="mail__body"><p>Dear Tan Ah Kow,</p><p>Your free flu jab is ready. Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am.</p><p><strong>What to bring</strong></p><ul><li>Your NRIC</li><li>Your appointment letter (this email is enough)</li></ul></div>
    </div>
  </aside>
  </div>
</main>'''

CSS = '''  :root { --color-mail-paper: #fffefa; --color-mail-ink: #222222; --color-mail-band: #f0f0f0; --font-mail: Arial, Helvetica, sans-serif; }
  .back { display: inline-block; color: var(--color-muted); margin-bottom: var(--space-md); }
  .desk { display: grid; grid-template-columns: minmax(0, 54rem); justify-content: center; gap: var(--space-xl); align-items: start; }
  body[data-state="ready-preview"] .desk { grid-template-columns: minmax(0, 1fr) minmax(0, 24rem); }

  /* The letter: one sheet of paper holding the whole compose window */
  .letter { position: relative; background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: 3px; box-shadow: 0 18px 40px -22px var(--color-shadow), 0 1px 2px var(--color-shadow); }
  .letter::before { content: ""; position: absolute; inset: 0 0 auto; height: 6px; border-radius: 3px 3px 0 0; background: var(--color-kraft); }
  .letter__bar { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--space-2xs) var(--space-md); padding: var(--space-lg) var(--space-xl) var(--space-md); }
  .letter__meta { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs); }
  .letter__title { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2xs) var(--space-md); min-width: 0; }
  .letter__title h1 { font-size: var(--text-2xl); }
  .stamp--badge { width: auto; min-height: 0; padding: var(--space-2xs) var(--space-sm); border-width: 4px; outline-offset: -7px; font-size: var(--text-sm); transform: rotate(3deg); }
  .btn.is-on { background: var(--color-accent-soft); border-color: var(--color-accent); color: var(--color-accent); }

  /* Header fields, letterhead style: label, value, actions, each in the same place */
  .fields { border-top: var(--rule-hair) solid var(--color-rule); }
  .hf { display: grid; grid-template-columns: 6rem minmax(0, 1fr) auto; gap: var(--space-xs) var(--space-md); align-items: center; padding: var(--space-sm) var(--space-xl); border-bottom: var(--rule-hair) solid var(--color-rule); min-height: 3.5rem; }
  .hf:focus { outline: 2px solid var(--color-focus); outline-offset: -2px; }
  .hf__label { font-size: var(--text-sm); font-weight: 400; color: var(--color-muted); letter-spacing: 0; }
  .hf__value { min-width: 0; }
  .hf__value .muted { font-size: var(--text-sm); margin-left: var(--space-xs); }
  .hf__act { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-xs); }
  .todo { color: var(--color-ink-2); }
  .next-word { display: block; color: var(--color-accent); font-weight: 600; font-size: var(--text-xs); }
  .pill { display: inline; -webkit-box-decoration-break: clone; box-decoration-break: clone; padding: var(--space-3xs) var(--space-sm); border-radius: var(--radius-pill); background: var(--color-kraft); }
  .hf--subject { grid-template-columns: 6rem minmax(0, 1fr); }
  .subject-input { font-size: var(--text-lg); font-weight: 600; letter-spacing: -0.015em; padding: var(--space-2xs) 0; outline: none; }
  .subject-input:focus-visible { box-shadow: 0 2px 0 var(--color-focus); }
  .subject-input.is-empty::before { content: attr(data-placeholder); color: var(--color-muted); font-weight: 400; font-size: var(--text-md); }
  .btn--next { border: 2px solid var(--color-accent); color: var(--color-accent); font-weight: 600; }

  /* Toolbar and body: the compose editor on the sheet */
  .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2xs); padding: var(--space-xs) var(--space-xl); background: var(--color-paper); border-bottom: var(--rule-hair) solid var(--color-rule); }
  .tb { min-width: 32px; height: 32px; display: inline-grid; place-items: center; padding: 0 var(--space-xs); border: var(--rule-hair) solid transparent; border-radius: 4px; background: transparent; color: var(--color-ink); cursor: pointer; position: relative; transition: background-color var(--dur-micro) var(--ease-out); }
  .tb::after { content: ""; position: absolute; inset: -6px -2px; }
  .tb:hover { background: var(--color-paper-3); }
  .tb:focus-visible, .tb-select:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 1px; }
  .tb--text { font-weight: 600; font-size: var(--text-sm); color: var(--color-accent); }
  .tb-select { height: 32px; border: var(--rule-hair) solid var(--color-rule-2); border-radius: 4px; background: var(--color-paper-2); padding: 0 var(--space-xs); color: var(--color-ink); }
  .tb-sep { width: 1px; height: 20px; background: var(--color-rule); margin: 0 var(--space-2xs); }
  .editor { min-height: 18rem; padding: var(--space-lg) var(--space-xl); line-height: 1.6; outline: none; background: var(--color-paper-2); }
  .editor:focus-visible { box-shadow: inset 0 0 0 2px var(--color-focus); }
  .editor p, .editor ul { margin: 0 0 var(--space-sm); } .editor h3 { font-size: var(--text-md); margin: var(--space-md) 0 var(--space-2xs); }
  .editor .placeholder { color: var(--color-muted); }
  .savenote { padding: 0 var(--space-xl) var(--space-sm); font-size: var(--text-xs); }

  /* Actions bar: the sheet's own cream, a hairline and a soft lift, Send a test left and Send right */
  .actions { position: sticky; bottom: 0; z-index: var(--z-sticky); display: flex; align-items: center; justify-content: space-between; gap: var(--space-lg); padding: var(--space-sm) var(--space-xl); background: var(--color-paper-2); border-top: var(--rule-hair) solid var(--color-rule); border-radius: 0 0 3px 3px; box-shadow: 0 -10px 20px -18px var(--color-shadow); }
  .actions__side { display: flex; align-items: center; gap: var(--space-sm); min-width: 0; }
  .actions__side:focus { outline: 2px solid var(--color-focus); outline-offset: 4px; }
  .actions__side--send { justify-content: flex-end; }
  .actions__side .btn { flex: none; }
  .actions__line { font-size: var(--text-sm); color: var(--color-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .actions__line.why { color: var(--color-ink); font-weight: 600; overflow: visible; }
  .actions__line .done { display: inline-flex; gap: var(--space-2xs); align-items: center; color: var(--color-ok); font-weight: 600; }
  .why { font-weight: 600; color: var(--color-ink); }
  .tag { display: inline-block; padding: 0 var(--space-xs); border-radius: var(--radius-pill); background: var(--color-accent-soft); color: var(--color-accent); font-size: var(--text-xs); font-weight: 600; line-height: 1.7; }

  /* Preview as a recipient: a side panel beside the sheet */
  .preview { position: sticky; top: var(--space-md); background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); box-shadow: 0 2px 6px -3px var(--color-shadow); }
  .preview__head { display: flex; align-items: center; justify-content: space-between; padding: var(--space-md) var(--space-lg); border-bottom: var(--rule-hair) solid var(--color-rule); }
  .preview__head h2 { font-size: var(--text-md); }
  .preview .row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-xs); padding: var(--space-sm) var(--space-lg) 0; color: var(--color-muted); font-size: var(--text-sm); }
  .pg { display: flex; gap: var(--space-2xs); } .pg .btn { min-width: 32px; padding: 0; }
  .mail { padding: var(--space-md) var(--space-lg) var(--space-lg); }
  .mail__from { display: grid; font-size: var(--text-sm); margin-bottom: var(--space-sm); }
  .mail__mast { background: var(--color-mail-band); color: var(--color-mail-ink); font: var(--text-xs)/1.6 var(--font-mail); padding: var(--space-2xs) var(--space-md); }
  .mail__body { background: var(--color-mail-paper); color: var(--color-mail-ink); font-family: var(--font-mail); line-height: 1.55; padding: var(--space-md); border: var(--rule-hair) solid var(--color-rule); font-size: var(--text-sm); }
  .mail__body p, .mail__body ul { margin: 0 0 var(--space-sm); }

  @media (max-width: 60rem) { body[data-state="ready-preview"] .desk { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 40rem) {
    .letter__bar, .hf, .toolbar, .editor, .actions { padding-inline: var(--space-md); }
    .savenote { padding-inline: var(--space-md); }
    .hf, .hf--subject { grid-template-columns: minmax(0, 1fr); gap: var(--space-2xs); }
    .hf__act { justify-content: flex-start; }
    .letter__bar { grid-template-columns: minmax(0, 1fr); }
    .actions { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: var(--space-xs) var(--space-sm); padding: var(--space-sm) var(--space-md); }
    .actions__side, .actions__side--send { display: contents; }
    .actions__side--send .btn { grid-row: 1; grid-column: 1 / -1; width: 100%; }
    .actions__side:not(.actions__side--send) .btn { grid-row: 2; grid-column: 1; }
    .actions__line { grid-row: 2; grid-column: 2; white-space: normal; font-size: var(--text-xs); }
    body:is([data-state="new"], [data-state="partial"]) #send-why { grid-column: 2; }
  }'''

page('campaign-v4.html', 'Flu jab reminder, Oct 2026', 'Campaign page, UX-43f: a compose window on a sheet of letter paper.', STATES, 'new', body, CSS)

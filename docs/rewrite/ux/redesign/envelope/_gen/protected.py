"""UX-71: password-protected email for the officer (S-037, S-044, S-072), to system-architect's SA-66 draft
(docs/rewrite/notes/system-architect-wave3-protected.md) and its recommended Q-P1..Q-P5. Legacy:
legacy/frontend/src/components/dashboard/create/email/ProtectedEmailRecipients.tsx (Message B on the recipients step, "we do not
store password protected messages"), legacy/frontend/src/services/protect-csv.service.ts, crypto.service.ts.
Message A is the email in the inbox (only {{recipient}} and {{protectedlink}}); Message B is the protected message, typed with
the recipients file, encrypted in the browser, never stored."""
from common import *
from v4 import toolbar, EYE, PLANE, CSS as V4CSS

STATES = ['create', 'create-protected',
          'draft', 'a-missing', 'a-field',
          'b-write', 'b-errors', 'b-nocol', 'b-big', 'b-ready', 'b-locking', 'b-leave', 'b-uploading',
          # SA-70 (D-164, M13a): the browser won't lock while an image in Message B is checking or failed, or Message B has a problem
          'b-image-checking', 'b-image-failed', 'b-flag',
          'b-checking', 'done', 'done-changed', 'b-format', 'test']
SHEET = 'b-write b-errors b-nocol b-big b-ready b-locking b-leave b-uploading b-image-checking b-image-failed b-flag'
NOLOCK = {'b-write b-errors b-nocol b-big': 'Choose a recipients file first.', 'b-image-checking': 'Wait for the virus check on payslip-header.png.', 'b-image-failed b-flag': 'Fix the protected message first.'}
DIALOGS = 'create create-protected test ' + SHEET
NOFILE = 'create create-protected draft a-missing a-field ' + SHEET + ' b-format'
HASFILE = 'done done-changed test'
BLOCKED = 'a-missing a-field b-format'
ALERT = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2M8 10.6v1.2" stroke="currentColor" stroke-width="1.6"/></svg>'
LOCK = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'
F = lambda n: f'<span class="field">{{{{{n}}}}}</span>'
ds = lambda s: f' data-show="{s}"'

# ---------------------------------------------------------------- the campaign page (Message A on the sheet)
BODY_A = f'''<p>Dear {F('recipient')},</p>
          <p>Your November 2026 payslip is ready. Open it here: {F('protectedlink')}</p>
          <p>Your password is your date of birth, written as DDMMYYYY.</p>
          <p>Ministry of Manpower</p>'''
BODY_MISSING = BODY_A.replace(f"Open it here: {F('protectedlink')}", 'Open it with the link below.')
BODY_FIELD = BODY_A.replace(f"Dear {F('recipient')},", f"Dear {F('name')},")
FLAGS = {
    'a-missing': f'Add {F("protectedlink")} to the message. It’s the link recipients open with their password.',
    'a-field': f'{F("name")} can’t be used here, only {F("recipient")} and {F("protectedlink")}. Put {F("name")} in the protected message.',
}
flags = ''.join(f'<p class="row-err body-err" id="msg-flag-{s}" tabindex="-1"{ds(s)}>{WARN}<span>{t}</span></p>' for s, t in FLAGS.items())
editor = (f'<div class="editor" role="textbox" aria-multiline="true" aria-label="Email in the inbox" contenteditable="true" data-hide="a-missing a-field">{BODY_A}</div>'
          f'<div class="editor" role="textbox" aria-multiline="true" aria-label="Email in the inbox" contenteditable="true" aria-invalid="true" aria-describedby="msg-flag-a-missing"{ds("a-missing")}>{BODY_MISSING}</div>'
          f'<div class="editor" role="textbox" aria-multiline="true" aria-label="Email in the inbox" contenteditable="true" aria-invalid="true" aria-describedby="msg-flag-a-field"{ds("a-field")}>{BODY_FIELD}</div>')

TO_ROW = f'''<section class="hf" id="sec-to" tabindex="-1" aria-label="To"><div class="hf__row"><h2 class="hf__label">To</h2>
        <div class="hf__value">
          <span class="checking"{ds('b-checking')}>{SPIN}<span><strong>Checking…</strong> You can keep working. We’ll show the count when it’s done.</span></span>
          <span class="todo"{ds(NOFILE.replace(' b-format', ''))}>Nobody yet. Write the protected message, then upload recipients and their passwords.</span>
          <p class="row-err" id="to-flag" tabindex="-1"{ds('b-format')}>{WARN}<span>This file couldn’t be read. Upload it again from this page.</span></p>
          <span{ds(HASFILE)}><span class="pill"><strong>4,812 recipients</strong> from staff-payslips.csv</span><span class="muted locked">{LOCK}Locked. The protected message isn’t stored: to change it, write it again.</span></span>
        </div>
        <div class="hf__act">
          <a class="btn btn--sm" href="#b-write"{ds(NOFILE)}>Write protected message</a>
          <a class="btn btn--sm" href="recipients.html#review"{ds(HASFILE)}>Review</a><a class="btn btn--sm" href="#b-write"{ds(HASFILE)}>Start again</a>
        </div></div></section>'''

PAGE = f'''<main id="main" class="container">
  <a class="back link" href="list.html">Back to campaigns</a>
  <div class="desk">
  <article class="letter" aria-labelledby="camp-h">
    <header class="letter__bar">
      <div class="letter__title"><h1 id="camp-h">Payslip, Nov 2026</h1><p class="stamp stamp--badge"><span class="visually-hidden">Status: </span>Draft</p><span class="kind">{LOCK}Password-protected</span></div>
      <p class="letter__meta"><span class="muted saved">{CHECK}Saved</span> <button class="btn btn--quiet btn--sm" type="button">Rename</button></p>
      <div class="letter__tools">
        <div class="tool__row">
          <a class="btn" href="#test" aria-describedby="test-line">{EYE}Preview and test</a>
          <button class="btn btn--primary" type="button" aria-disabled="true" aria-describedby="send-why" data-hide="{HASFILE}">{PLANE}Send</button>
          <button class="btn btn--primary" type="button" data-show="{HASFILE}">{PLANE}Send</button>
        </div>
        <p class="tool__line why" id="send-why" data-hide="done done-changed test">Fix the flagged section first: <span data-show="a-missing a-field">Message</span><span data-hide="a-missing a-field">To</span>.</p>
        <p class="tool__line" id="test-line" data-hide="done-changed">No test sent yet. Recommended.</p>
        <p class="tool__line" data-show="done-changed">Changed since your last test (10:42 am SGT)</p>
      </div>
    </header>
    <div class="fields">
      <section class="hf" id="sec-from" tabindex="-1" aria-label="From"><div class="hf__row"><h2 class="hf__label">From</h2><div class="hf__value"><strong>Ministry of Manpower via Postman</strong> <span class="muted">Replies go to officer@example.gov.sg</span></div><div class="hf__act"><button class="btn btn--sm" type="button">Edit sender</button></div></div></section>
      {TO_ROW}
      <div class="msg" id="sec-message" tabindex="-1" role="group" aria-label="Message">
        <div class="mrow"><label class="hf__label" for="subj">Subject</label><div class="hf__value"><input class="input input--subject" id="subj" value="Your payslip for November 2026"></div></div>
        <p class="a-hint">The email in the inbox. Fields: {F('recipient')} and {F('protectedlink')} only.</p>
        <div class="tbwrap">{toolbar()}</div>
        {flags}
        {editor}
      </div>
    </div>
  </article>
  </div>
</main>'''

# ---------------------------------------------------------------- create dialog (Q-P1: chosen here, fixed after)
CREATE = f'''<div class="scrim"{ds('create create-protected')}>
  <section class="sheet sheet--narrow" role="dialog" aria-modal="true" aria-labelledby="create-h">
    <header><h2 class="title" id="create-h">Create a campaign</h2></header>
    <div class="sheet__body">
      <div class="field-row"><label for="cname">Campaign name</label><p class="hint" id="cname-hint">Only you see this.</p><input class="input" id="cname" aria-describedby="cname-hint" value="Payslip, Nov 2026"></div>
      <fieldset class="kinds" aria-describedby="kind-hint">
        <legend>Type</legend>
        <p class="hint" id="kind-hint">Can’t be changed later.</p>
        <label class="kind-opt"><input type="radio" name="k1" checked{ds('create')}><input type="radio" name="k2"{ds('create-protected')}><span><strong>Standard email</strong><small>Everyone reads it in their inbox.</small></span></label>
        <label class="kind-opt"><input type="radio" name="k1"{ds('create')}><input type="radio" name="k2" checked{ds('create-protected')}><span><strong>{LOCK}Password-protected email</strong><small>For payslips, results and other private details. Each recipient opens it with their own password.</small></span></label>
      </fieldset>
    </div>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Cancel</button><button class="btn btn--primary btn--lg" type="submit">Create campaign</button></div></div>
  </section>
</div>'''

# ---------------------------------------------------------------- the protected message and recipients sheet
BODY_B = f'''<p>Dear {F('name')},</p>
            <p>Here is your payslip for November 2026.</p>
            <table class="mtable"><tr><th>Basic pay</th><td>{F('basic_pay')}</td></tr><tr><th>CPF (employee)</th><td>{F('cpf')}</td></tr><tr><th>Net pay</th><td>{F('net_pay')}</td></tr></table>
            <p>Ministry of Manpower, Payroll</p>'''
IMG_WAIT = '<p><span class="img-box img-box--wait" role="img" aria-label="payslip-header.png, checking for viruses">Checking payslip-header.png for viruses…</span></p>'
IMG_BAD = f'<p><span class="img-box img-box--bad" role="img" aria-label="payslip-header.png, has a virus">{ALERT}payslip-header.png</span></p>'
BAD_LINK = '<p><a class="bad-link" href="#" aria-invalid="true">View past payslips</a></p>'
B_BODIES = {'b-image-checking': IMG_WAIT + BODY_B, 'b-image-failed': IMG_BAD + BODY_B, 'b-flag': BODY_B.replace('<p>Ministry of Manpower, Payroll</p>', BAD_LINK + '<p>Ministry of Manpower, Payroll</p>')}
B_FLAGS = {'b-image-failed': 'payslip-header.png has a virus. It was deleted. Remove or replace it.',
           'b-flag': 'Fallbacks work in text only. Remove “|https://go.gov.sg/payslips” from the link “View past payslips”.'}
b_editor = (f'<div class="editor editor--b" role="textbox" aria-multiline="true" aria-label="Protected message" contenteditable="true" data-hide="{" ".join(B_BODIES)}">{BODY_B}</div>'
            + ''.join(f'<p class="row-err body-err" id="b-flag-{k}" tabindex="-1"{ds(k)}>{WARN}<span>{t}</span></p>' for k, t in B_FLAGS.items())
            + ''.join(f'<div class="editor editor--b" role="textbox" aria-multiline="true" aria-label="Protected message" contenteditable="true"{ds(k)}{" aria-invalid=" + chr(34) + "true" + chr(34) + " aria-describedby=" + chr(34) + "b-flag-" + k + chr(34) if k in B_FLAGS else ""}>{h}</div>' for k, h in B_BODIES.items()))
ERRS = [('Row 9', 'the message is too long for this row, over 256 KB once filled in.'), ('Row 14', 'password is empty.'), ('Row 22', 'recipient isn’t an email address: <span class="mono">tan.wei@@mom.gov.sg</span>.'),
        ('Column', f'{F("cpf")} is in the message but not in the file.')]
errs = ''.join(f'<li><strong>{a}</strong> {b}</li>' for a, b in ERRS)
UPLOAD_PART = f'''<div class="pick-file" data-hide="b-ready b-locking b-leave b-uploading b-image-checking b-image-failed b-flag">
          <div class="note note--error" role="alert" tabindex="-1"{ds('b-errors')}>{ALERT}<div><p><strong>staff-payslips.csv has 4 problems.</strong> Fix them in the file and choose it again.</p><ul>{errs}</ul></div></div>
          <div class="note note--error" role="alert" tabindex="-1"{ds('b-nocol')}>{ALERT}<div><p><strong>staff-payslips.csv has no password column.</strong> Add one with each recipient’s password, and choose it again.</p></div></div>
          <div class="note note--error" role="alert" tabindex="-1"{ds('b-big')}>{ALERT}<div><p><strong>staff-payslips.csv has 12,400 rows. A protected campaign can have up to 10,000.</strong> Split it into 2 campaigns.</p></div></div>
          <p>Columns needed: {' '.join(f'<span class="field">{c}</span>' for c in ['recipient', 'password', 'name', 'basic_pay', 'cpf', 'net_pay'])}</p>
          <div class="zone"><p>Drag a CSV file here, or</p><button class="btn" type="button">Choose file</button><p class="muted">CSV, up to 10,000 rows</p></div>
        </div>
        <div class="checked"{ds('b-ready b-leave b-image-checking b-image-failed b-flag')}>
          <p class="filed">{CHECK}<span><strong>staff-payslips.csv</strong>: 4,812 recipients, each with a password</span> <button class="link" type="button">Choose a different file</button></p>
          <div class="note note--warn"><p>{WARN}<span><strong>41 passwords are shorter than 8 characters.</strong> Short passwords are easier to guess. You can still send.</span></p></div>
        </div>'''
LOCKING = f'''<div class="locking"{ds('b-locking b-uploading')}>
        <p class="locking__h" role="status"><span{ds('b-locking')}>Locking messages: 1,240 of 4,812</span><span{ds('b-uploading')}>Uploading 4,812 locked messages…</span></p>
        <progress max="4812" value="1240"{ds('b-locking')} aria-label="Locking progress">1,240 of 4,812</progress>
        <progress max="4812" value="4812"{ds('b-uploading')} aria-label="Upload progress">Uploading</progress>
        <p{ds('b-locking')}><strong>About 6 minutes left.</strong> Keep this tab open. Each message is locked with its own password, on this computer.</p>
      </div>'''
B_SHEET = f'''<div class="scrim scrim--top"{ds(SHEET)}>
  <section class="sheet sheet--wide" role="dialog" aria-modal="true" aria-labelledby="b-h">
    <header><h2 class="title" id="b-h">Protected message and recipients</h2></header>
    <div class="sheet__body">
      <section class="part" aria-labelledby="pb-h" data-hide="b-locking b-uploading">
        <h3 id="pb-h">Protected message</h3><p class="h-sub">Shown after the recipient types their password.</p>
        <p class="note note--warn keep"><span>{WARN}</span><span>Postman doesn’t store this message. If you leave this page before uploading, it’s gone.</span></p>
        <div class="msgb">
          <div class="tbwrap">{toolbar()}</div>
          {b_editor}
        </div>
      </section>
      <section class="part" aria-labelledby="pr-h" data-hide="b-locking b-uploading">
        <h3 id="pr-h">Recipients and passwords</h3>
        <fieldset class="src">
          <legend class="visually-hidden">Where the recipients come from</legend>
          <label class="src__opt is-off"><input type="radio" name="s" disabled aria-describedby="nolist"><span><strong>A mailing list</strong><small id="nolist">Not for password-protected email: each recipient needs their own password.</small></span></label>
          <label class="src__opt"><input type="radio" name="s" checked><span><strong>A CSV file with a password column</strong></span></label>
        </fieldset>
        {UPLOAD_PART}
      </section>
      {LOCKING}
    </div>
    <div class="sheet__foot"><div class="end">
      <button class="btn btn--lg" type="button" data-hide="b-locking b-uploading">Cancel</button>
      <button class="btn btn--lg" type="button"{ds('b-locking')}>Stop and discard</button>
      {''.join(f'<p class="foot-why" id="lock-why-{i}"{ds(k)}>{t}</p>' for i, (k, t) in enumerate(NOLOCK.items()))}
      {''.join(f'<button class="btn btn--primary btn--lg" type="button" aria-disabled="true" aria-describedby="lock-why-{i}"{ds(k)}>{LOCK}Lock and upload</button>' for i, k in enumerate(NOLOCK))}
      <button class="btn btn--primary btn--lg" type="button"{ds('b-ready b-leave')}>{LOCK}Lock and upload 4,812 messages</button>
    </div></div>
  </section>
</div>
<div class="scrim scrim--over"{ds('b-leave')}>
  <section class="sheet sheet--narrow" role="alertdialog" aria-modal="true" aria-labelledby="lv-h" aria-describedby="lv-d">
    <header><h2 class="title" id="lv-h">Leave and lose the protected message?</h2></header>
    <div class="sheet__body"><p id="lv-d">It isn’t saved anywhere. You’d write it again and choose the file again.</p></div>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Leave and lose it</button><button class="btn btn--primary btn--lg" type="button">Stay on this page</button></div></div>
  </section>
</div>'''

# ---------------------------------------------------------------- test send (SA-66 §8)
TEST = f'''<div class="scrim"{ds('test')}>
  <section class="sheet sheet--narrow" role="dialog" aria-modal="true" aria-labelledby="t-h">
    <header><h2 class="title" id="t-h">Send a test email</h2></header>
    <div class="sheet__body">
      <div class="field-row"><label for="ta">Send the test to</label><p class="hint" id="ta-h">Up to 5 email addresses.</p><input class="input" id="ta" type="email" value="officer@example.gov.sg" aria-describedby="ta-h"></div>
      <div class="field-row"><label for="tr">Fill it in with</label><select class="select" id="tr"><option>Row 2, tan.ah.kow@example.com</option></select></div>
      <p class="note">{INFO}<span>To see the protected message, open the link in the test and type row 2’s password from your file. Each try counts toward that recipient’s 5.</span></p>
    </div>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Cancel</button><button class="btn btn--primary btn--lg" type="button">Send test</button></div></div>
  </section>
</div>'''

body = PAGE + CREATE + B_SHEET + TEST + f'''
<script>if ('{DIALOGS}'.split(' ').includes(location.hash.slice(1) || 'draft')) document.querySelector('main').inert = true;</script>'''

CSS = V4CSS + '''
  .kind { display: inline-flex; align-items: center; gap: var(--space-2xs); font-size: var(--text-sm); font-weight: 600; color: var(--color-accent); background: var(--color-accent-soft); border-radius: var(--radius-pill); padding: var(--space-3xs) var(--space-sm); }
  .locked { display: flex; align-items: center; gap: var(--space-2xs); margin-top: var(--space-2xs); font-size: var(--text-sm); }
  .a-hint { padding: var(--space-xs) var(--space-xl); font-size: var(--text-sm); color: var(--color-muted); border-top: var(--rule-hair) solid var(--color-rule); }
  .kinds { border: 0; padding: 0; margin: 0; display: grid; gap: var(--space-xs); }
  .kinds legend { font-weight: 600; padding: 0; }
  .kind-opt, .src__opt { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-sm); align-items: start; padding: var(--space-md); border: var(--rule-hair) solid var(--color-rule-2); border-radius: var(--radius-card); background: var(--color-paper-2); cursor: pointer; }
  .kind-opt:has(input:checked:not([hidden])), .src__opt:has(input:checked:not([hidden])) { border-color: var(--color-accent); box-shadow: inset 0 0 0 1px var(--color-accent); }
  .kind-opt strong, .src__opt strong { display: inline-flex; align-items: center; gap: var(--space-2xs); }
  .kind-opt small, .src__opt small { display: block; color: var(--color-ink-2); font-size: var(--text-sm); margin-top: var(--space-3xs); }
  .src { border: 0; padding: 0; margin: 0 0 var(--space-md); display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-sm); }
  .src__opt.is-off { cursor: not-allowed; background: var(--color-paper-3); }
  .src__opt.is-off strong { color: var(--color-muted); }
  .sheet--wide { width: min(100%, 56rem); }
  .scrim--top { align-items: start; overflow-y: auto; }
  .scrim--over { z-index: calc(var(--z-modal) + 1); }
  .part + .part { margin-top: var(--space-lg); padding-top: var(--space-lg); border-top: var(--rule-hair) solid var(--color-rule); }
  .part h3 { font-size: var(--text-lg); margin-bottom: var(--space-sm); }
  .keep { display: flex; gap: var(--space-xs); align-items: start; margin-bottom: var(--space-sm); }
  .msgb { border: var(--rule-hair) solid var(--color-rule-2); border-radius: var(--radius-card); overflow: hidden; background: var(--color-paper-2); }
  .msgb .mrow { padding-inline: var(--space-md); }
  .editor--b { min-height: 12rem; }
  .mtable { border-collapse: collapse; margin: 0 0 var(--space-sm); } .mtable th, .mtable td { border: 1px solid var(--color-rule-2); padding: var(--space-2xs) var(--space-xs); text-align: left; }
  .zone { display: grid; justify-items: center; gap: var(--space-xs); padding: var(--space-lg); border: 2px dashed var(--color-rule-2); border-radius: var(--radius-card); background: var(--color-paper-2); margin-top: var(--space-sm); }
  .pick-file > .note { margin-bottom: var(--space-sm); }
  .pick-file ul { margin: var(--space-2xs) 0 0; padding-left: var(--space-lg); }
  .mono { font-family: ui-monospace, monospace; font-size: 0.95em; }
  .checked { display: grid; gap: var(--space-sm); }
  .filed { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: var(--space-2xs) var(--space-xs); } .filed .link { grid-column: 2; justify-self: start; } .filed .icon { margin-top: var(--space-2xs); }
  .h-sub { font-size: var(--text-sm); color: var(--color-muted); margin: calc(var(--space-xs) * -1) 0 var(--space-sm); }
  .filed .icon { color: var(--color-ok); }
  .note--warn p { display: flex; gap: var(--space-xs); align-items: start; }
  .img-box--wait { display: inline-grid; place-items: center; width: 20rem; max-width: 100%; box-sizing: border-box; padding: var(--space-sm); text-align: center; height: 6rem; border: 1.5px dashed var(--color-rule-2); color: var(--color-ink-2); }
  .img-box--bad { display: inline-flex; width: auto; max-width: 100%; box-sizing: border-box; align-items: center; gap: var(--space-xs); padding: 0 var(--space-lg); height: 6rem; color: var(--color-bad); background: var(--color-bad-soft); border: 1.5px dashed var(--color-bad); font-weight: 600; }
  .bad-link { color: var(--color-bad); text-decoration: underline wavy var(--color-bad); text-underline-offset: 0.2em; background: var(--color-bad-soft); font-weight: 600; }
  .sheet__body > *, .part, .msgb, .editor--b { min-width: 0; }
  .img-box--wait { display: grid; width: auto; max-width: 20rem; height: auto; min-height: 6rem; }
  .msgb .body-err { padding: var(--space-xs) var(--space-md) 0; }
  .sheet__foot .end { flex-wrap: wrap; justify-content: flex-end; align-items: center; }
  .foot-why { flex-basis: 100%; text-align: right; font-size: var(--text-sm); font-weight: 600; color: var(--color-ink-2); margin: 0; }
  .checking { display: flex; align-items: start; gap: var(--space-xs); }
  .locking { display: grid; gap: var(--space-sm); padding: var(--space-xl) 0; }
  .locking__h { font-size: var(--text-2xl); font-weight: 600; letter-spacing: -0.02em; }
  progress { appearance: none; width: 100%; height: 8px; border: 0; border-radius: 4px; background: var(--color-rule); overflow: hidden; }
  progress::-webkit-progress-bar { background: var(--color-rule); } progress::-webkit-progress-value { background: var(--color-accent); } progress::-moz-progress-bar { background: var(--color-accent); }
  @media (max-width: 40rem) { .src { grid-template-columns: minmax(0, 1fr); } .a-hint { padding-inline: var(--space-md); } .sheet__foot .end { flex-direction: column-reverse; width: 100%; } .foot-why { text-align: left; } .sheet__foot .end .btn { width: 100%; white-space: normal; min-height: 48px; height: auto; padding-block: var(--space-xs); } }'''

page('protected.html', 'Payslip, Nov 2026', 'Password-protected email (UX-71, SA-66): choose protection when creating, the inbox email with {{protectedlink}}, the protected message and recipients with passwords, locking in the browser, and a test.', STATES, 'draft', body, CSS)

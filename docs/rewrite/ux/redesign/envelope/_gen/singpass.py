"""UX-73: Singpass-verified email for the officer (S-144; D-177, D-180, D-182; ADR 0006 §1, §2, §7, §8). Replaces UX-71's
password-protected email (protected.py, kept for history). Legacy for Message B filled in the browser:
legacy/frontend/src/components/dashboard/create/email/ProtectedEmailRecipients.tsx.

Message A is the email in the inbox ({{recipient}} and {{protectedlink}} only). Message B, "the private message", is written
here, filled per row in the officer's browser from their file, previewed row by row, and uploaded as recipient,nric,message;
the server encrypts each row under KMS and keeps only a keyed hash of the NRIC or FIN. Nothing shows an NRIC or FIN after the
file is chosen, not even masked (D-180): problems are named by row number, email and reason."""
from common import *
from v4 import toolbar, EYE, PLANE, CSS as V4CSS
import os as _os
import re as _re
# protected.py's own CSS (the sheet, the source picker, the file zone), read from its source: importing it would run it and
# rewrite protected.html, which stays as it is for history (superseded by this page)
_src = open(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), 'protected.py')).read()
PCSS = _re.search(r"CSS = V4CSS \+ '''(.*?)'''", _src, _re.S)[1]

STATES = ['create', 'create-singpass',
          'draft', 'a-missing', 'a-field',
          'b-write', 'b-errors', 'b-nocol', 'b-big', 'b-image-checking', 'b-image-failed', 'b-flag',
          'b-ready', 'b-preview', 'b-leave', 'b-size', 'b-preparing', 'b-uploading',
          'b-checking', 'b-format', 'done', 'done-problems', 'review', 'done-changed', 'test', 'sent', 'sent-later']
SHEET = 'b-write b-errors b-nocol b-big b-image-checking b-image-failed b-flag b-ready b-preview b-leave b-size b-preparing b-uploading'
NOUP = {'b-write b-errors b-nocol b-big b-size': 'Choose a recipients file first.', 'b-image-checking': 'Wait for the virus check on payslip-header.png.',
        'b-image-failed b-flag': 'Fix the private message first.'}
DIALOGS = 'create create-singpass test review ' + SHEET
NOFILE = 'create create-singpass draft a-missing a-field ' + SHEET + ' b-format'
HASFILE = 'done done-problems review done-changed test'
ALERT = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2M8 10.6v1.2" stroke="currentColor" stroke-width="1.6"/></svg>'
# An ID card: the person, checked by Singpass (not a padlock: nothing here is locked with a password any more)
IDC = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="3" width="13" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="5.5" cy="7" r="1.6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M3 11c.6-1.4 1.5-2 2.5-2s1.9.6 2.5 2M9.5 6.5h3M9.5 9h3" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>'
F = lambda n: f'<span class="field">{{{{{n}}}}}</span>'
ds = lambda s: f' data-show="{s}"'

# ---------------------------------------------------------------- the campaign page (Message A on the sheet)
BODY_A = f'''<p>Hello,</p>
          <p>Your November 2026 payslip is ready. Log in with Singpass to open it: {F('protectedlink')}</p>
          <p>Only you can open it. This email was sent to {F('recipient')}.</p>
          <p>Ministry of Manpower</p>'''
BODY_MISSING = BODY_A.replace(f"Log in with Singpass to open it: {F('protectedlink')}", 'Log in with Singpass to open it with the link below.')
BODY_FIELD = BODY_A.replace('<p>Hello,</p>', f"<p>Dear {F('name')},</p>")
FLAGS = {
    'a-missing': f'Add {F("protectedlink")} to the message. It’s the link people open to log in with Singpass and see their message.',
    'a-field': f'{F("name")} can’t be used here, only {F("recipient")} and {F("protectedlink")}. Put {F("name")} in the private message.',
}
flags = ''.join(f'<p class="row-err body-err" id="msg-flag-{s}" tabindex="-1"{ds(s)}>{WARN}<span>{t}</span></p>' for s, t in FLAGS.items())
editor = (f'<div class="editor" role="textbox" aria-multiline="true" aria-label="Email in the inbox" contenteditable="true" data-hide="a-missing a-field">{BODY_A}</div>'
          f'<div class="editor" role="textbox" aria-multiline="true" aria-label="Email in the inbox" contenteditable="true" aria-invalid="true" aria-describedby="msg-flag-a-missing"{ds("a-missing")}>{BODY_MISSING}</div>'
          f'<div class="editor" role="textbox" aria-multiline="true" aria-label="Email in the inbox" contenteditable="true" aria-invalid="true" aria-describedby="msg-flag-a-field"{ds("a-field")}>{BODY_FIELD}</div>')

STORED = 'Stored encrypted. Each person can open only their own message, after logging in with Singpass. To change the message, upload again.'
TO_ROW = f'''<section class="hf" id="sec-to" tabindex="-1" aria-label="To"><div class="hf__row"><h2 class="hf__label">To</h2>
        <div class="hf__value">
          <span class="checking"{ds('b-checking')}>{SPIN}<span><strong>Checking and encrypting…</strong> You can keep working. We’ll show the count when it’s done.</span></span>
          <span class="todo"{ds(NOFILE.replace(' b-format', ''))}>Nobody yet. Write the private message, then upload recipients with their NRIC or FIN.</span>
          <p class="row-err" id="to-flag" tabindex="-1"{ds('b-format')}>{WARN}<span>This file couldn’t be read. Upload it again from this page.</span></p>
          <span data-show="done review done-changed test"><span class="pill"><strong>4,812 recipients</strong> from staff-payslips.csv</span><span class="muted locked">{IDC}{STORED}</span></span>
          <span{ds('done-problems')}><span class="pill"><strong>4,800 recipients</strong> from staff-payslips.csv</span>
            <span class="probs">{WARN}<span><strong>12 rows won’t be sent.</strong> <a class="link" href="#review">See which</a></span></span><span class="muted locked">{IDC}{STORED}</span></span>
          <span{ds('sent-later')}><span class="pill"><strong>Sent to 4,800 people</strong></span><span class="opened"><strong>1,950 of 4,800 opened</strong></span><span class="muted">Emails are removed 30 days after sending, so the list of who opened is gone. The count keeps updating.</span></span>
          <span{ds('sent')}><span class="pill"><strong>Sent to 4,800 people</strong> from staff-payslips.csv</span><span class="opened"><strong>412 of 4,800 opened</strong> <a class="link" href="singpass-opens.html">See who opened</a></span><span class="muted">Emails are removed 30 days after sending, on 24 Dec 2026.</span><span class="muted locked">{IDC}Stored encrypted. Each person can open only their own message, after logging in with Singpass.</span></span>
        </div>
        <div class="hf__act">
          <a class="btn btn--sm" href="#b-write"{ds(NOFILE)}>Write private message</a>
          <a class="btn btn--sm" href="#review"{ds(HASFILE)}>Review</a><a class="btn btn--sm" href="#b-write"{ds(HASFILE)}>Upload again</a>
        </div></div></section>'''
# How long the message can be opened (ADR §7; Q-S2 approved by the human, D-186). Set at create; changeable until sending starts
OPENS_ROW = f'''<section class="hf" id="sec-opens" tabindex="-1" aria-label="Can be opened for"><div class="hf__row"><h2 class="hf__label">Can be opened for</h2>
        <div class="hf__value"><span data-hide="sent sent-later"><strong>1 year</strong> after sending starts. <span class="muted">Then each message is deleted, and the person sees that it has expired.</span></span>
          <span{ds('sent sent-later')}><strong>Until the end of 24 Nov 2027</strong>, 1 year after sending started. <span class="muted">Then each message is deleted.</span></span></div>
        <div class="hf__act"><button class="btn btn--sm" type="button" data-hide="sent sent-later">Change</button></div></div></section>'''

PAGE = f'''<main id="main" class="container">
  <a class="back link" href="list.html">Back to campaigns</a>
  <div class="desk">
  <article class="letter" aria-labelledby="camp-h">
    <header class="letter__bar">
      <div class="letter__title"><h1 id="camp-h">Payslip, Nov 2026</h1><p class="stamp stamp--badge" data-hide="sent sent-later"><span class="visually-hidden">Status: </span>Draft</p><p class="stamp stamp--badge stamp--ok"{ds('sent sent-later')}><span class="visually-hidden">Status: </span>Sent</p><span class="kind">{IDC}Singpass-verified</span></div>
      <p class="letter__meta" data-hide="sent sent-later"><span class="muted saved">{CHECK}Saved</span> <button class="btn btn--quiet btn--sm" type="button">Rename</button></p>
      <p class="letter__meta"{ds('sent sent-later')}><span class="muted">Sent 24 Nov 2026, 9:00 am SGT</span></p>
      <div class="letter__tools" data-hide="sent sent-later">
        <div class="tool__row">
          <a class="btn" href="#test" aria-describedby="test-line">{EYE}Preview and test</a>
          <button class="btn btn--primary" type="button" aria-disabled="true" aria-describedby="send-why" data-hide="{HASFILE}">{PLANE}Send</button>
          <button class="btn btn--primary" type="button" data-show="{HASFILE}">{PLANE}Send</button>
        </div>
        <p class="tool__line why" id="send-why" data-hide="{HASFILE}">Fix the flagged section first: <span data-show="a-missing a-field">Message</span><span data-hide="a-missing a-field">To</span>.</p>
        <p class="tool__line" id="test-line" data-hide="done-changed">No test sent yet. Recommended.</p>
        <p class="tool__line" data-show="done-changed">Changed since your last test (10:42 am SGT)</p>
      </div>
      <div class="letter__tools"{ds('sent sent-later')}><div class="tool__row"><a class="btn" href="status.html">View delivery</a></div></div>
    </header>
    <div class="fields">
      <section class="hf" id="sec-from" tabindex="-1" aria-label="From"><div class="hf__row"><h2 class="hf__label">From</h2><div class="hf__value"><strong>Ministry of Manpower via Postman</strong> <span class="muted">Replies go to officer@example.gov.sg</span></div><div class="hf__act"><button class="btn btn--sm" type="button" data-hide="sent sent-later">Edit sender</button></div></div></section>
      {TO_ROW}
      {OPENS_ROW}
      <div class="msg" id="sec-message" tabindex="-1" role="group" aria-label="Message">
        <div class="mrow"><label class="hf__label" for="subj">Subject</label><div class="hf__value"><input class="input input--subject" id="subj" value="Your payslip for November 2026"></div></div>
        <p class="a-hint">The email in the inbox. Fields: {F('recipient')} and {F('protectedlink')} only. Everything personal goes in the private message.</p>
        <div class="tbwrap" data-hide="sent sent-later">{toolbar()}</div>
        {flags}
        {editor}
      </div>
    </div>
  </article>
  </div>
</main>'''

# ---------------------------------------------------------------- create dialog (type fixed at create; expiry chosen with it)
EXP = [('30', '30 days', ''), ('90', '90 days', ''), ('365', '1 year', ' checked'), ('730', '2 years', '')]
CREATE = f'''<div class="scrim"{ds('create create-singpass')}>
  <section class="sheet sheet--narrow" role="dialog" aria-modal="true" aria-labelledby="create-h">
    <header><h2 class="title" id="create-h">Create a campaign</h2></header>
    <div class="sheet__body">
      <div class="field-row"><label for="cname">Campaign name</label><p class="hint" id="cname-hint">Only you see this.</p><input class="input" id="cname" aria-describedby="cname-hint" value="Payslip, Nov 2026"></div>
      <fieldset class="kinds" aria-describedby="kind-hint">
        <legend>Type</legend>
        <p class="hint" id="kind-hint">Can’t be changed later.</p>
        <label class="kind-opt"><input type="radio" name="k1" checked{ds('create')}><input type="radio" name="k2"{ds('create-singpass')}><span><strong>Standard email</strong><small>Everyone reads it in their inbox.</small></span></label>
        <label class="kind-opt"><input type="radio" name="k1"{ds('create')}><input type="radio" name="k2" checked{ds('create-singpass')}><span><strong>{IDC}Singpass-verified email</strong><small>For payslips, results and other private details. The email holds a link, and only the person you name can open the message, after logging in with Singpass.</small></span></label>
      </fieldset>
      <fieldset class="kinds exp"{ds('create-singpass')} aria-describedby="exp-hint">
        <legend>People can open it for</legend>
        <p class="hint" id="exp-hint">Counted from when sending starts. Then each message is deleted, and the person sees that it has expired. You can change this until you send.</p>
        <div class="exp__opts">{''.join(f'<label class="exp__opt"><input type="radio" name="exp" value="{v}"{c}><span>{t}</span></label>' for v, t, c in EXP)}</div>
      </fieldset>
    </div>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Cancel</button><button class="btn btn--primary btn--lg" type="submit">Create campaign</button></div></div>
  </section>
</div>'''

# ---------------------------------------------------------------- the private message and recipients sheet
BODY_B = f'''<p>Dear {F('name')},</p>
            <p>Here is your payslip for November 2026.</p>
            <table class="mtable"><tr><th>Basic pay</th><td>{F('basic_pay')}</td></tr><tr><th>CPF (employee)</th><td>{F('cpf')}</td></tr><tr><th>Net pay</th><td>{F('net_pay')}</td></tr></table>
            <p>Ministry of Manpower, Payroll</p>'''
FILLED = '''<p>Dear Tan Ah Kow,</p>
            <p>Here is your payslip for November 2026.</p>
            <table class="mtable"><tr><th>Basic pay</th><td>$4,200.00</td></tr><tr><th>CPF (employee)</th><td>$840.00</td></tr><tr><th>Net pay</th><td>$3,360.00</td></tr></table>
            <p>Ministry of Manpower, Payroll</p>'''
IMG_WAIT = '<p><span class="img-box img-box--wait" role="img" aria-label="payslip-header.png, checking for viruses">Checking payslip-header.png for viruses…</span></p>'
IMG_BAD = f'<p><span class="img-box img-box--bad" role="img" aria-label="payslip-header.png, has a virus">{ALERT}payslip-header.png</span></p>'
BAD_LINK = '<p><a class="bad-link" href="#" aria-invalid="true">View past payslips</a></p>'
B_BODIES = {'b-image-checking': IMG_WAIT + BODY_B, 'b-image-failed': IMG_BAD + BODY_B, 'b-flag': BODY_B.replace('<p>Ministry of Manpower, Payroll</p>', BAD_LINK + '<p>Ministry of Manpower, Payroll</p>')}
B_FLAGS = {'b-image-failed': 'payslip-header.png has a virus. It was deleted. Remove or replace it.',
           'b-flag': 'Fallbacks work in text only. Remove “|https://go.gov.sg/payslips” from the link “View past payslips”.'}
b_editor = (f'<div class="editor editor--b" role="textbox" aria-multiline="true" aria-label="Private message" contenteditable="true" data-hide="{" ".join(B_BODIES)} b-preview">{BODY_B}</div>'
            + ''.join(f'<p class="row-err body-err" id="b-flag-{k}" tabindex="-1"{ds(k)}>{WARN}<span>{t}</span></p>' for k, t in B_FLAGS.items())
            + ''.join(f'<div class="editor editor--b" role="textbox" aria-multiline="true" aria-label="Private message" contenteditable="true"{ds(k)}{" aria-invalid=" + chr(34) + "true" + chr(34) + " aria-describedby=" + chr(34) + "b-flag-" + k + chr(34) if k in B_FLAGS else ""}>{h}</div>' for k, h in B_BODIES.items()))
# Problems by row number, email and reason; never the NRIC or FIN, whole or masked (D-180)
ERRS = [('Row 9', 'ong.bee@mom.gov.sg', 'the message is too long for this row, over 256 KB once filled in.'),
        ('Row 14', 'tan.wei@mom.gov.sg', 'the NRIC or FIN isn’t in the right format. Check it for a typo.'),
        ('Row 17', 'siti.n@mom.gov.sg', 'the NRIC or FIN is empty.'),
        ('Row 22', 'lim.mei@@mom.gov.sg', 'this isn’t an email address.')]
errs = ''.join(f'<li><strong>{a}</strong> <span class="mono">{e}</span>: {b}</li>' for a, e, b in ERRS) + f'<li><strong>Column</strong> {F("cpf")} is in the message but not in the file.</li>'
NO_ID = 'We don’t show NRICs or FINs here. Find each row in your file by its number.'
UPLOAD_PART = f'''<div class="pick-file" data-hide="b-ready b-preview b-leave b-preparing b-uploading b-image-checking b-image-failed b-flag">
          <div class="note note--error" role="alert" tabindex="-1"{ds('b-errors')}>{ALERT}<div><p><strong>staff-payslips.csv has 5 problems.</strong> Fix them in your file and choose it again.</p><ul>{errs}</ul><p class="muted">{NO_ID}</p></div></div>
          <div class="note note--error" role="alert" tabindex="-1"{ds('b-nocol')}>{ALERT}<div><p><strong>staff-payslips.csv has no NRIC or FIN column.</strong> Add a column named <span class="mono">nric</span> or <span class="mono">fin</span> with each person’s number, and choose it again.</p></div></div>
          <div class="note note--error" role="alert" tabindex="-1"{ds('b-size')}>{ALERT}<div><p><strong>staff-payslips.csv is 240 MB. The limit is 200 MB.</strong> Delete unused columns, or split it into 2 files.</p></div></div>
          <div class="note note--error" role="alert" tabindex="-1"{ds('b-big')}>{ALERT}<div><p><strong>staff-payslips.csv has 12,400 rows. A Singpass-verified campaign can have up to 10,000.</strong> Split it into 2 campaigns.</p></div></div>
          <p>Columns needed: {' '.join(f'<span class="field">{c}</span>' for c in ['recipient', 'nric', 'name', 'basic_pay', 'cpf', 'net_pay'])}</p>
          <p class="hint">Name the column <span class="mono">nric</span> or <span class="mono">fin</span>. Use each person’s current number: someone who has become a PR has a new NRIC, and their old FIN won’t match their Singpass.</p>
          <div class="zone"><p>Drag a CSV file here, or</p><button class="btn" type="button">Choose file</button><p class="muted">CSV, up to 10,000 rows. It stays on this computer until you upload.</p></div>
        </div>
        <div class="checked"{ds('b-ready b-preview b-leave b-image-checking b-image-failed b-flag')}>
          <p class="filed">{CHECK}<span><strong>staff-payslips.csv</strong>: 4,812 recipients, each with an NRIC or FIN in the right format</span> <button class="link" type="button">Choose a different file</button></p>
          <p class="note">{INFO}<span><strong>6 email addresses are on more than one row with a different NRIC or FIN</strong>, such as a shared family inbox. Each person gets their own email and can open only their own message.</span></p>
        </div>'''
# Row-by-row preview of the filled message, in the browser, from the file in memory (ADR §1): the officer's only look at it
PREVIEW = f'''<section class="part prev"{ds('b-ready b-preview b-leave')} aria-labelledby="pv-h">
        <h3 id="pv-h">Check the private message</h3>
        <p class="h-sub">What each person sees after logging in. After you upload, you can’t look at it again: only the person it’s for can open it.</p>
        <div class="prev__bar"><label for="pv-row" class="visually-hidden">Row</label><select class="select" id="pv-row"><option>Row 2, tan.ah.kow@example.com</option></select>
          <button class="btn btn--sm" type="button">Previous row</button><button class="btn btn--sm" type="button">Next row</button></div>
        <a class="btn" href="#b-preview" data-hide="b-preview">{EYE}Preview row 2</a>
        <div class="prev__mail"{ds('b-preview')}><div class="mail__mast">Shown only to the person in row 2, after they log in with Singpass</div><div class="mail__body">{FILLED.replace('            ', '')}</div></div>
      </section>'''
UPLOADING = f'''<div class="locking"{ds('b-preparing')}>
        <p class="locking__h" role="status">Preparing 4,812 messages…</p>
        <progress max="4812" value="2100" aria-label="Preparing progress">2,100 of 4,812</progress>
        <p>Filling in each person’s message on this computer: 2,100 of 4,812. Keep this tab open. The upload starts next.</p>
      </div>
      <div class="locking"{ds('b-uploading')}>
        <p class="locking__h" role="status">Uploading 4,812 messages…</p>
        <progress max="4812" value="3120" aria-label="Upload progress">3,120 of 4,812</progress>
        <p>Keep this tab open until it’s done. Then Postman checks each row again and stores each message encrypted.</p>
      </div>'''
B_SHEET = f'''<div class="scrim scrim--top"{ds(SHEET)}>
  <section class="sheet sheet--wide" role="dialog" aria-modal="true" aria-labelledby="b-h">
    <header><h2 class="title" id="b-h">Private message and recipients</h2></header>
    <div class="sheet__body">
      <section class="part" aria-labelledby="pb-h" data-hide="b-preparing b-uploading b-preview">
        <h3 id="pb-h">Private message</h3><p class="h-sub">Only the person you name can open it, after logging in with Singpass.</p>
        <p class="note keep">{INFO}<span>Postman stores each person’s message encrypted and shows it only to them. <strong>Nothing here is saved until you upload.</strong> If you leave this page first, it’s gone.</span></p>
        <div class="msgb">
          <div class="tbwrap">{toolbar()}</div>
          {b_editor}
        </div>
      </section>
      <section class="part" aria-labelledby="pr-h" data-hide="b-preparing b-uploading b-preview">
        <h3 id="pr-h">Recipients and their NRIC or FIN</h3>
        <fieldset class="src">
          <legend class="visually-hidden">Where the recipients come from</legend>
          <label class="src__opt is-off"><input type="radio" name="s" disabled aria-describedby="nolist"><span><strong>A mailing list</strong><small id="nolist">Not for Singpass-verified email: each row needs the person’s NRIC or FIN, and Postman doesn’t keep lists of them.</small></span></label>
          <label class="src__opt"><input type="radio" name="s" checked><span><strong>A CSV file with an NRIC or FIN column</strong></span></label>
        </fieldset>
        {UPLOAD_PART}
      </section>
      {PREVIEW}
      {UPLOADING}
    </div>
    <div class="sheet__foot"><div class="end">
      <button class="btn btn--lg" type="button" data-hide="b-preparing b-uploading">Cancel</button>
      <button class="btn btn--lg" type="button"{ds('b-preparing b-uploading')}>Stop</button>
      {''.join(f'<p class="foot-why" id="up-why-{i}"{ds(k)}>{t}</p>' for i, (k, t) in enumerate(NOUP.items()))}
      {''.join(f'<button class="btn btn--primary btn--lg" type="button" aria-disabled="true" aria-describedby="up-why-{i}"{ds(k)}>Upload</button>' for i, k in enumerate(NOUP))}
      <button class="btn btn--primary btn--lg" type="button"{ds('b-ready b-preview b-leave')}>Upload 4,812 messages</button>
    </div></div>
  </section>
</div>
<div class="scrim scrim--over"{ds('b-leave')}>
  <section class="sheet sheet--narrow" role="alertdialog" aria-modal="true" aria-labelledby="lv-h" aria-describedby="lv-d">
    <header><h2 class="title" id="lv-h">Leave and lose the private message?</h2></header>
    <div class="sheet__body"><p id="lv-d">It isn’t saved until you upload. You’d write it again and choose the file again.</p></div>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Leave and lose it</button><button class="btn btn--primary btn--lg" type="button">Stay on this page</button></div></div>
  </section>
</div>'''

# ---------------------------------------------------------------- review: rows that won't be sent (row, email, reason; no NRIC or FIN)
RROWS = [('5', 'tan.ah.kow@example.com', 'Repeated: same email and NRIC or FIN as row 2. Sent once.'),
         ('31', 'chua.lp@example.com', 'Unsubscribed from Ministry of Manpower emails'),
         ('88', 'nur.a@example.com', 'An earlier email to this address bounced'),
         ('140', 'goh.kc@example.com', 'The NRIC or FIN isn’t in the right format')]
REVIEW = f'''<div class="scrim"{ds('review')}>
  <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="rv-h">
    <header><h2 class="title" id="rv-h">12 rows won’t be sent</h2></header>
    <div class="sheet__body">
      <p>Everyone else gets the email. {NO_ID}</p>
      <div class="twrap"><table class="table rv"><thead><tr><th scope="col">Row</th><th scope="col">Email</th><th scope="col">Why</th></tr></thead>
        <tbody>{''.join(f'<tr><td>{r}</td><td class="mono">{e}</td><td>{w}</td></tr>' for r, e, w in RROWS)}</tbody></table></div>
      <p class="muted">Showing 4 of 12.</p>
      <p class="dl"><button class="btn" type="button">Download the 12 rows (CSV)</button><span class="muted">Row number, email and reason only. No NRICs, FINs or messages.</span></p>
    </div>
    <div class="sheet__foot"><div class="end"><button class="btn btn--primary btn--lg" type="button">Done</button></div></div>
  </section>
</div>'''

# ---------------------------------------------------------------- test send (ADR §8: the link opens the fixed /p/test page)
TEST = f'''<div class="scrim"{ds('test')}>
  <section class="sheet sheet--narrow" role="dialog" aria-modal="true" aria-labelledby="t-h">
    <header><h2 class="title" id="t-h">Send a test email</h2></header>
    <div class="sheet__body">
      <div class="field-row"><label for="ta">Send the test to</label><p class="hint" id="ta-h">Up to 5 email addresses.</p><input class="input" id="ta" type="email" value="officer@example.gov.sg" aria-describedby="ta-h"></div>
      <div class="field-row"><label for="tr">Fill it in with</label><select class="select" id="tr"><option>Row 2, tan.ah.kow@example.com</option></select></div>
      <p class="note">{INFO}<span>The link in the test opens a sample page, <a class="link" href="singpass-open.html#test">postman.gov.sg/p/test</a>, not a real message: only the person named in a row can open theirs. You checked the private message row by row before you uploaded.</span></p>
    </div>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Cancel</button><button class="btn btn--primary btn--lg" type="button">Send test</button></div></div>
  </section>
</div>'''

body = PAGE + CREATE + B_SHEET + REVIEW + TEST + f'''
<script>if ('{DIALOGS}'.split(' ').includes(location.hash.slice(1) || 'draft')) document.querySelector('main').inert = true;</script>'''

CSS = V4CSS + PCSS + '''
  .opened { display: block; margin-top: var(--space-2xs); }
  .stamp--ok { background-color: var(--color-ok-soft); border-color: var(--color-ok-soft); color: var(--color-ok); }
  .probs { display: flex; align-items: start; gap: var(--space-2xs); margin-top: var(--space-2xs); color: var(--color-warn); font-size: var(--text-sm); }
  .exp { margin-top: var(--space-md); }
  .exp__opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr)); gap: var(--space-xs); }
  .exp__opt span { white-space: nowrap; }
  .exp__opt { display: flex; align-items: center; gap: var(--space-xs); padding: var(--space-sm); border: var(--rule-hair) solid var(--color-rule-2); border-radius: var(--radius-card); background: var(--color-paper-2); cursor: pointer; font-weight: 600; }
  .exp__opt:has(input:checked) { border-color: var(--color-accent); box-shadow: inset 0 0 0 1px var(--color-accent); }
  .keep { align-items: start; }
  .prev__bar { display: flex; flex-wrap: wrap; gap: var(--space-xs); align-items: center; margin-bottom: var(--space-sm); }
  .prev__bar .select { flex: 1 1 16rem; min-width: 0; }
  .prev__mail { border-radius: var(--radius-card); overflow: hidden; box-shadow: var(--shadow-card); }
  :root { --color-mail-paper: #fffefa; --color-mail-ink: #222222; --color-mail-band: #f0f0f0; --font-mail: Arial, Helvetica, sans-serif; }
  .prev__mail .mail__mast { background: var(--color-mail-band); color: var(--color-mail-ink); font: var(--text-xs)/1.6 var(--font-mail); padding: var(--space-2xs) var(--space-md); }
  .prev__mail .mail__body { background: var(--color-mail-paper); color: var(--color-mail-ink); font-family: var(--font-mail); line-height: 1.55; padding: var(--space-lg); }
  .prev__mail .mail__body p { margin: 0 0 var(--space-sm); }
  .twrap { overflow-x: auto; margin-block: var(--space-sm); }
  .rv { width: 100%; } .rv td:first-child { font-variant-numeric: tabular-nums; }
  .dl { display: flex; flex-wrap: wrap; gap: var(--space-xs) var(--space-sm); align-items: center; margin-top: var(--space-sm); }
  @media (max-width: 40rem) { .prev__bar .btn { flex: 1; }
    /* the review table stacks: row and email on one line, the reason under them */
    .rv thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .rv tr { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0 var(--space-xs); padding-block: var(--space-xs); border-bottom: var(--rule-hair) solid var(--color-rule); }
    .rv td { display: block; border: 0; padding: 0; } .rv td:nth-child(2) { overflow-wrap: anywhere; } .rv td:nth-child(3) { grid-column: 2; color: var(--color-ink-2); }
    .rv td:first-child::before { content: "Row "; } }'''

page('singpass.html', 'Payslip, Nov 2026', 'Singpass-verified email for the officer (UX-73, S-144, ADR 0006): the type and expiry at create, the inbox email with {{protectedlink}}, the private message and recipients with their NRIC or FIN, problems by row number and email (never the NRIC), the row-by-row preview, upload, review, test and sent.', STATES, 'draft', body, CSS)

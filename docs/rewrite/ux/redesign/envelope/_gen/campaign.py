"""The campaign page (D-118): one column of parts, Send in the header, the letter as the preview. Every state is a row of the
tables below; each part renders one block per distinct look, shown in the states that share it."""
from common import *

STATES = ['loading', 'load-error', 'new', 'nofile', 'uploading', 'checking', 'to-error-rows', 'to-error-malformed', 'to-error-utf8', 'to-error-empty', 'to-error-network', 'to-error-server', 'partial', 'from-edit', 'from-error', 'leave',
          'flagged', 'nobody', 'ready', 'tested', 'stale', 'newer-checking', 'newer-failed', 'conflict', 'timeout', 'upload-leave', 'autosave-failed']
DRAFT = [s for s in STATES if s not in ('loading', 'load-error')]
UP = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 11V2.5M4.5 6 8 2.5 11.5 6M2.5 11v2.5h11V11" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
BANG = '<span aria-hidden="true">!</span>'
LIVE = 'ready tested stale newer-failed timeout autosave-failed'
COUNT = '<strong>4,812 recipients</strong> from flu-oct.csv.'
LEFT = ' 390 rows left out: 312 invalid, 48 repeated, 27 unsubscribed, 3 bounced or reported as spam.'

def btn(label, kind='', href=None, extra=''):
    cls = 'btn btn--row' + (' btn--next' if kind == 'next' else '')
    return f'<a class="{cls}" href="{href}"{extra}>{label}</a>' if href else f'<button class="{cls}" type="button"{extra}>{label}</button>'

def err(text, fid=None):
    land = f' id="{fid}" tabindex="-1"' if fid else ''
    return f'<span class="row-err" role="alert"{land}>{WARN}<span>{text}</span></span>'

# part -> state -> (marker: done|next|todo|busy|fix, status word, summary html, button html)
T = {}
T['to'] = {
    **{s: ('next', 'Next', 'Nobody yet. Upload a CSV file with a column named recipient. We check every address before anything is sent.', btn(UP + 'Upload recipients', 'next', 'recipients.html#upload')) for s in ['new', 'nofile']},
    'uploading': ('busy', 'Uploading…', '<span>flu-oct.csv, 2.1 MB. 60% uploaded.</span><progress value="60" max="100" aria-label="Upload progress">60%</progress><span class="hint">Keep this page open until the upload finishes. After that you can leave while we check the rows.</span>', btn('Cancel upload')),
    'checking': ('busy', 'Checking…', '<span>flu-oct.csv, uploaded.</span><span role="status">Checking rows… 7,100 checked so far. You can keep working.</span>', btn('Upload a different file', href='recipients.html#upload')),
    'to-error-rows': ('fix', 'Fix this', err('flu-oct.csv has more than 1,000,000 rows. That’s the limit for one file. Split it into files of up to 1,000,000 rows each, and create a campaign for each file.', 'to-flag-to-error-rows'), btn(UP + 'Upload a different file', 'next', 'recipients.html#upload')),
    'to-error-malformed': ('fix', 'Fix this', err('We couldn’t read flu-oct.csv. It may have a missing closing quote mark or a very long row. Open it in Excel, choose File &gt; Save As &gt; CSV UTF-8, then upload the new file.', 'to-flag-to-error-malformed'), btn(UP + 'Upload a different file', 'next', 'recipients.html#upload')),
    'to-error-utf8': ('fix', 'Fix this', err('flu-oct.csv isn’t saved as CSV UTF-8. In Excel, choose File &gt; Save As, pick “CSV UTF-8 (Comma delimited) (.csv)”, then upload the new file.', 'to-flag-to-error-utf8'), btn(UP + 'Upload a different file', 'next', 'recipients.html#upload')),
    'to-error-empty': ('fix', 'Fix this', err('flu-oct.csv has no recipients. We found the column names but no rows under them. Check that you saved and picked the right file.', 'to-flag-to-error-empty'), btn(UP + 'Upload a different file', 'next', 'recipients.html#upload')),
    'to-error-network': ('fix', 'Fix this', err('The upload of flu-oct.csv stopped. Check your connection, then upload it again.', 'to-flag-to-error-network'), btn(UP + 'Upload a different file', 'next', 'recipients.html#upload')),
    'to-error-server': ('fix', 'Fix this', err('We couldn’t check flu-oct.csv. Something went wrong on our side, not in your file. Upload it again. If it keeps happening, <a class="link" href="#">contact us</a>.', 'to-flag-to-error-server'), btn(UP + 'Upload a different file', 'next', 'recipients.html#upload')),
    'flagged': ('fix', 'Fix this', COUNT + err('Message uses <span class="field">{{clinic}}</span>, which isn’t in your recipients.', 'to-flag-flagged'), btn('Review recipients', href='recipients.html#review-missing')),
    'nobody': ('fix', 'Fix this', err('Upload a different file: no one in flu-oct.csv can receive this email.', 'to-flag-nobody'), btn(UP + 'Upload a different file', 'next', 'recipients.html#upload-replace')),
    'newer-checking': ('busy', 'Checking…', COUNT + '<span class="note-in" role="status">Checking flu-oct-v2.csv… 7,100 checked so far. This campaign keeps using flu-oct.csv (4,812 recipients) until your new file is checked.</span>', btn('Review recipients', href='recipients.html#review')),
    'newer-failed': ('done', 'Done', COUNT + err('flu-oct-v2.csv isn’t saved as CSV UTF-8. In Excel, choose File &gt; Save As, pick “CSV UTF-8 (Comma delimited) (.csv)”, then upload the new file. This campaign keeps using flu-oct.csv (4,812 recipients).', 'to-flag-newer-failed'), btn('Keep flu-oct.csv') + btn(UP + 'Upload a different file', 'next', 'recipients.html#upload')),
}
T['to']['upload-leave'] = T['to']['uploading']
RO = ' aria-disabled="true" aria-describedby="ro-why"'
T['to']['conflict'] = ('done', 'Done', COUNT + LEFT, btn('Review recipients', extra=RO))
for s in DRAFT:
    T['to'].setdefault(s, ('done', 'Done', COUNT + LEFT, btn('Review recipients', href='recipients.html#review')))

FROM_FORM = f'''<form class="from-edit" aria-label="Edit sender" action="#" novalidate>
              <div class="field-row"><label for="fname">Sender name</label><p class="hint" id="fname-hint" aria-live="polite">Recipients see: Ministry of Health via Postman</p>
                <input class="input" id="fname" aria-describedby="fname-hint" value="Ministry of Health"></div>
              <div class="field-row"><label for="freply">Replies go to</label><p class="hint" id="freply-hint">Leave blank to get replies at officer@example.gov.sg.</p>
                <p class="err" id="freply-err" data-show="from-error">Enter an email address in the format name@example.com.</p>
                <input class="input" id="freply" aria-describedby="freply-hint" data-hide="from-error leave" value="">
                <input class="input" aria-label="Replies go to" aria-invalid="true" aria-describedby="freply-err freply-hint" data-show="from-error" value="flu-team@moh">
                <input class="input" aria-label="Replies go to" aria-describedby="freply-hint" data-show="leave" value="flu-team@example.gov.sg"></div>
              <div class="from-acts"><button class="btn btn--primary" type="submit">Save</button><button class="btn" type="button">Cancel</button></div>
            </form>'''
T['from'] = {
    'new': ('todo', 'To do', 'Add the sender name citizens will see, as “Name via Postman”.', btn('Add sender')),
    'partial': ('next', 'Next', 'Add the sender name citizens will see, as “Name via Postman”.', btn('Add sender', 'next')),
    **{s: ('busy', 'Editing', FROM_FORM, '') for s in ['from-edit', 'from-error', 'leave']},
}
T['from']['conflict'] = ('done', 'Done', '<strong>Ministry of Health via Postman</strong>. Replies go to officer@example.gov.sg.', btn('Edit sender', extra=RO))
for s in DRAFT:
    T['from'].setdefault(s, ('done', 'Done', '<strong>Ministry of Health via Postman</strong>. Replies go to officer@example.gov.sg.', btn('Edit sender')))

T['message'] = {'new': ('todo', 'To do', 'Write the subject and the email. Type {{ to add a field from your file, like ' + FIELD + '.', btn('Write message'))}
T['message']['conflict'] = ('done', 'Done', f'<strong>Your free flu jab is ready, {FIELD}</strong>', btn('Edit message', extra=RO))
for s in DRAFT:
    T['message'].setdefault(s, ('done', 'Done', f'<strong>Your free flu jab is ready, {FIELD}</strong>', btn('Edit message')))

WHY = {'upload-leave': 'Add recipients first. Your message uses fields, so the test fills them from a recipient.', 'new': 'Write a subject and message first.', 'nofile': 'Add recipients first. Your message uses fields, so the test fills them from a recipient.',
       'uploading': 'Add recipients first. Your message uses fields, so the test fills them from a recipient.', 'partial': 'Add a sender name first.',
       'checking': 'Wait for your recipients to be checked first.', 'newer-checking': 'Wait for your recipients to be checked first.',
       'flagged': 'Fix the To section first.', 'nobody': 'Fix the To section first.', 'to-error-rows': 'Fix the To section first.', 'to-error-malformed': 'Fix the To section first.', 'to-error-utf8': 'Fix the To section first.', 'to-error-empty': 'Fix the To section first.', 'to-error-network': 'Fix the To section first.', 'to-error-server': 'Fix the To section first.',
       'from-edit': 'Save or cancel your changes to From first.', 'from-error': 'Save or cancel your changes to From first.', 'leave': 'Save or cancel your changes to From first.'}
T['test'] = {
    'ready': ('next', 'Recommended', 'No test sent yet. It goes to officer@example.gov.sg, filled in with row 2.', btn('Send a test', 'next')),
    'stale': ('next', 'Recommended', 'Changed since your last test (10:42 am SGT).', btn('Send another test', 'next')),
    'tested': ('done', 'Done', 'Sent at 10:53 am SGT to officer@example.gov.sg, using row 2. It matches the message as it is now.', btn('Send another')),
    **{s: ('todo', 'Recommended', f'<span class="why" id="test-why-{s}">{w}</span>', btn('Send a test', extra=f' aria-disabled="true" aria-describedby="test-why-{s}"')) for s, w in WHY.items()},
}
T['test']['conflict'] = ('todo', 'Recommended', 'No test sent yet. It goes to officer@example.gov.sg, filled in with row 2.', btn('Send a test', extra=RO))
for s in DRAFT:
    T['test'].setdefault(s, ('todo', 'Recommended', 'No test sent yet. It goes to officer@example.gov.sg, filled in with row 2.', btn('Send a test')))

LABEL = {'to': 'To', 'from': 'From', 'message': 'Message', 'test': 'Test'}
NUM = {'to': 1, 'from': 2, 'message': 3, 'test': 4}
MK = {'done': CHECK, 'fix': BANG}

def render_part(key):
    groups = {}
    for s in DRAFT:
        groups.setdefault(T[key][s], []).append(s)
    blocks = ''
    for (mk, word, summ, b), sts in groups.items():
        show = ' '.join(sts)
        word_html = f'<span class="tag">{word}</span>' if word == 'Recommended' else f'<span class="st st--{mk}">{word}</span>'
        blocks += f'''
          <div class="part__row" data-show="{show}">
            <span class="mk mk--{mk}" aria-hidden="true">{MK.get(mk, NUM[key])}</span>
            <div class="part__head"><h2 id="h-{key}-{sts[0]}">{LABEL[key]}</h2>{word_html}</div>
            <div class="part__sum">{summ}</div>
            <div class="part__act">{b}</div>
          </div>'''
    return f'''
        <section class="part" id="sec-{key}" tabindex="-1" aria-label="{LABEL[key]}">{blocks}
        </section>'''

SEND_WHY = {'upload-leave': 'To send: add recipients.', 'conflict': 'Load the latest version first.', 'new': 'To send: add recipients, a sender name and a message.', 'nofile': 'To send: add recipients.', 'uploading': 'To send: add recipients.',
            'partial': 'To send: add a sender name.', 'checking': 'Wait for your recipients to be checked.', 'newer-checking': 'Wait for your recipients to be checked.',
            'flagged': 'Fix the flagged section first: To.', 'nobody': 'Fix the flagged section first: To.', 'to-error-rows': 'Fix the flagged section first: To.', 'to-error-malformed': 'Fix the flagged section first: To.', 'to-error-utf8': 'Fix the flagged section first: To.', 'to-error-empty': 'Fix the flagged section first: To.', 'to-error-network': 'Fix the flagged section first: To.', 'to-error-server': 'Fix the flagged section first: To.',
            'from-edit': 'Save or cancel your changes to From first.', 'from-error': 'Save or cancel your changes to From first.', 'leave': 'Save or cancel your changes to From first.'}
why = ''.join(f'<span data-show="{s}">{w}</span>' for s, w in SEND_WHY.items())

FIELDS_ONLY = 'nofile uploading upload-leave to-error-rows to-error-malformed to-error-utf8 to-error-empty to-error-network to-error-server'
PREVIEW_ROW = ' '.join(s for s in DRAFT if s not in ('new', 'checking') and s not in FIELDS_ONLY.split())
letter = f'''<aside class="sheet-wrap" aria-labelledby="letter-h" data-hide="loading load-error">
      <h2 id="letter-h" class="aside-h">What citizens will read</h2>
      <div class="paper" data-hide="new">
        <div class="paper__head">
          <div class="row" data-show="{PREVIEW_ROW}">
            <span>As row 2 of 4,812 will see it, tan.ah.kow@example.com</span>
            <span class="pg"><button class="btn btn--sm" type="button" aria-label="Previous recipient" aria-disabled="true">{PREV}</button><button class="btn btn--sm" type="button" aria-label="Next recipient">{NEXT}</button></span>
          </div>
          <p class="note-line" data-show="{FIELDS_ONLY}">Fields show as {FIELD} until you add recipients. Then you can preview each recipient’s email.</p>
          <p class="note-line" data-show="checking">Fields show as {FIELD} until your recipients are checked.</p>
        </div>
        <div class="mail">
          <p class="mail__from"><strong>Ministry of Health via Postman</strong><span data-show="{PREVIEW_ROW}">Your free flu jab is ready, Tan Ah Kow</span><span data-hide="{PREVIEW_ROW}">Your free flu jab is ready, {FIELD}</span></p>
          <div class="mail__mast">Singapore Government emails are sent from .gov.sg addresses</div>
          <div class="mail__body">
            <p data-show="{PREVIEW_ROW}">Dear Tan Ah Kow,</p><p data-hide="{PREVIEW_ROW}">Dear {FIELD},</p>
            <p>Your free flu jab is ready. Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am.</p>
            <p><strong>What to bring</strong></p>
            <ul><li>Your NRIC</li><li>Your appointment letter (this email is enough)</li></ul>
          </div>
        </div>
      </div>
      <div class="paper paper--blank" data-show="new"><p class="muted">Your email will appear here as citizens will see it, once you write a subject and message.</p></div>
    </aside>'''

SK_ROW = '<div class="part__row" aria-hidden="true"><span class="mk"></span><span class="sk" style="width: 6rem"></span><span class="sk part__sum" style="width: 80%"></span><span class="sk sk-btn part__act"></span></div>'
body = f'''<main id="main" class="container">
  <a class="back link" href="list.html">Back to campaigns</a>
  <div class="phead">
    <div class="phead__title">
      <h1 data-hide="loading load-error">Flu jab reminder, Oct 2026</h1>
      <span class="sk sk-title" aria-hidden="true" data-show="loading load-error"></span>
      <p class="stamp stamp--badge" data-hide="loading load-error"><span class="visually-hidden">Status: </span>Draft</p>
      <span class="muted" data-hide="new loading load-error autosave-failed">Saved at 10:51 am SGT</span><span class="save-err" role="alert" data-show="autosave-failed">{WARN}We couldn’t save your changes. Check your connection. <button class="btn btn--sm" type="button">Try again</button></span><span class="muted" data-show="new">Draft created at 10:12 am SGT</span>
      <button class="btn btn--quiet" type="button" data-hide="loading load-error">Rename</button>
    </div>
    <div class="phead__send" data-hide="load-error">
      <span class="sk sk-btn" aria-hidden="true" data-show="loading"></span>
      <button class="btn btn--primary btn--lg" type="button" aria-describedby="send-hint" data-show="{LIVE}">Send to 4,812 recipients</button>
      <p class="muted" id="send-hint" data-show="{LIVE}">You’ll see a summary before anything is sent.</p>
      <button class="btn btn--primary btn--lg" type="button" aria-disabled="true" aria-describedby="send-why" data-hide="{LIVE} loading">Send</button>
      <p class="why" id="send-why" data-hide="{LIVE} loading">{why}</p>
    </div>
  </div>

  <p class="muted" role="status" data-show="loading">Loading campaign…</p>
  <div class="note note--error" role="alert" data-show="load-error">{WARN}<div><p>We couldn’t load this campaign. Check your connection and try again.</p><button class="btn btn--sm" type="button">Try again</button></div></div>
  <div class="note note--warn banner" role="region" aria-labelledby="conflict-h" tabindex="-1" data-show="conflict">{WARN}<div>
    <h2 id="conflict-h">This draft was changed somewhere else</h2>
    <p>A newer version was saved at 10:49 am SGT, in another tab, window or device. Your latest changes weren’t saved, so nothing was overwritten. Copy anything you want to keep, then load the latest version.</p>
    <button class="btn btn--primary" type="button">Load the latest version</button>
    <p class="visually-hidden" id="ro-why">Load the latest version first.</p>
  </div></div>
  <section class="unsaved" aria-labelledby="unsaved-h" data-show="conflict">
    <h2 id="unsaved-h">Your unsaved changes</h2>
    <h3>Subject</h3>
    <p class="kept">Your free flu jab is ready, {{{{name}}}}: bring your NRIC</p>
    <button class="btn btn--sm" type="button">Copy subject</button>
  </section>

  <div class="split" data-hide="load-error">
    <div class="parts" data-hide="loading">{render_part('to')}{render_part('from')}{render_part('message')}{render_part('test')}
    </div>
    <div class="parts" data-show="loading">{SK_ROW * 4}</div>
    {letter}
  </div>
</main>
<div class="scrim" data-show="leave">
  <section class="sheet sheet--narrow" role="alertdialog" aria-modal="true" aria-labelledby="leave-h" aria-describedby="leave-d">
    <header><h2 class="title" id="leave-h">Leave without saving?</h2><p id="leave-d">Your latest changes haven’t been saved.</p></header>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Stay on this page</button><button class="btn btn--primary btn--lg" type="button">Leave anyway</button></div></div>
  </section>
</div>
<div class="scrim" data-show="upload-leave">
  <section class="sheet sheet--narrow" role="alertdialog" aria-modal="true" aria-labelledby="ul-h" aria-describedby="ul-d">
    <header><h2 class="title" id="ul-h">Leave and cancel the upload?</h2><p id="ul-d">Your file hasn’t finished uploading. If you leave now, the upload stops and you’ll need to choose the file again.</p></header>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Stay on this page</button><button class="btn btn--primary btn--lg" type="button">Leave and cancel the upload</button></div></div>
  </section>
</div>
<div class="scrim" data-show="timeout">
  <section class="sheet sheet--narrow" role="alertdialog" aria-modal="true" aria-labelledby="to-h" aria-describedby="to-d">
    <header><h2 class="title" id="to-h">You’ll be signed out soon</h2><p id="to-d">For your security, you’ll be signed out at 3:42 pm SGT because you haven’t used Postman for a while. Your drafts are saved.</p></header>
    <div class="sheet__foot"><div class="end"><button class="btn btn--primary btn--lg" type="button">Stay signed in</button><button class="btn btn--lg" type="button">Sign out</button></div></div>
  </section>
</div>'''

CSS = '''  :root { --color-mail-paper: #fffefa; --color-mail-ink: #222222; --color-mail-band: #f0f0f0; --font-mail: Arial, Helvetica, sans-serif;
    --color-crease: color-mix(in oklab, var(--color-paper-2) 92%, var(--color-ink)); }
  .back { display: inline-block; color: var(--color-muted); margin-bottom: var(--space-xs); }
  .phead { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: var(--space-md) var(--space-xl); margin-bottom: var(--space-xl); }
  .phead__title { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs) var(--space-md); min-width: 0; }
  .phead__send { display: grid; justify-items: end; gap: var(--space-2xs); max-width: 20rem; text-align: right; }
  .phead__send .btn { min-width: 16rem; }
  .why { font-weight: 600; color: var(--color-ink); }
  .save-err { display: inline-flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs); color: var(--color-bad); font-weight: 600; }
  .part__act { flex-direction: column; gap: var(--space-xs); }
  .stamp--badge { width: auto; min-height: 0; padding: var(--space-2xs) var(--space-sm); border-width: 4px; outline-offset: -7px; font-size: var(--text-sm); transform: rotate(-2deg); }
  .banner { margin-bottom: var(--space-lg); } .banner h2 { margin-bottom: var(--space-2xs); } .banner p { margin-bottom: var(--space-sm); }
  .unsaved { margin: 0 0 var(--space-lg); padding: var(--space-lg); display: grid; gap: var(--space-xs); justify-items: start; background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); }
  .unsaved .kept { padding: var(--space-xs) var(--space-sm); background: var(--color-paper-3); border-radius: 4px; }

  .split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 26rem); gap: var(--space-2xl); align-items: start; }
  .parts { background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); box-shadow: 0 2px 6px -3px var(--color-shadow); }
  .part { border-bottom: var(--rule-hair) solid var(--color-rule); }
  .part:last-child { border-bottom: 0; }
  .part:focus { outline: 2px solid var(--color-focus); outline-offset: -2px; border-radius: var(--radius-card); }
  .part__row { display: grid; grid-template-columns: 2rem minmax(0, 1fr) 12rem; grid-template-areas: "mk head act" ". sum act"; gap: var(--space-2xs) var(--space-md); padding: var(--space-lg); align-items: start; }
  .parts > .part__row { border-bottom: var(--rule-hair) solid var(--color-rule); }
  .mk { grid-area: mk; width: 2rem; height: 2rem; border-radius: 50%; display: grid; place-items: center; font-weight: 700; font-size: var(--text-sm); color: var(--color-muted); border: var(--rule-hair) solid var(--color-rule-2); background: var(--color-paper); }
  .mk--next { background: var(--color-accent); border-color: var(--color-accent); color: var(--color-accent-ink); }
  .mk--done { background: var(--color-ok-soft); border-color: var(--color-ok-rule); color: var(--color-ok); }
  .mk--fix { background: var(--color-bad-soft); border-color: var(--color-bad-rule); color: var(--color-bad); }
  .mk--busy { background: var(--color-accent-soft); border-color: var(--color-accent-soft); color: var(--color-accent); }
  .part__head { grid-area: head; display: flex; align-items: center; gap: var(--space-xs); min-height: 2rem; }
  .part__head h2 { font-size: var(--text-lg); }
  .part__sum { grid-area: sum; color: var(--color-ink-2); max-width: 54ch; }
  .part__sum > span:not(.field), .part__sum > progress, .part__sum > form { display: block; margin-top: var(--space-2xs); }
  .part__sum > span.row-err { display: grid; }
  .part__sum .hint { color: var(--color-muted); font-size: var(--text-sm); }
  .part__act { grid-area: act; display: flex; justify-content: flex-end; align-self: center; }
  .st { font-size: var(--text-sm); color: var(--color-muted); }
  .st--done { color: var(--color-ok); font-weight: 600; }
  .st--next, .st--busy { color: var(--color-accent); font-weight: 600; }
  .st--fix { color: var(--color-bad); font-weight: 600; }
  .tag { display: inline-block; padding: 0 var(--space-xs); border-radius: var(--radius-pill); background: var(--color-accent-soft); color: var(--color-accent); font-size: var(--text-xs); font-weight: 600; line-height: 1.7; }
  .row-err { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); color: var(--color-bad); font-weight: 600; }
  .row-err .icon { margin-top: var(--space-2xs); }
  .note-in { color: var(--color-ink); }
  .btn--row { width: 100%; }
  .btn--next { border: 2px solid var(--color-accent); color: var(--color-accent); font-weight: 600; }
  .btn--next:hover { background: var(--color-accent-soft); }
  progress { appearance: none; width: 100%; height: 8px; border: 0; border-radius: 4px; background: var(--color-rule); overflow: hidden; }
  progress::-webkit-progress-bar { background: var(--color-rule); } progress::-webkit-progress-value { background: var(--color-accent); } progress::-moz-progress-bar { background: var(--color-accent); }
  /* From in place: the row grows into its form */
  .from-edit { display: grid; gap: var(--space-md); max-width: 28rem; margin-top: var(--space-xs); }
  .from-acts { display: flex; gap: var(--space-sm); }
  .part__row:has(.from-edit) { grid-template-areas: "mk head head" ". sum sum"; }

  .aside-h { font-size: var(--text-md); color: var(--color-muted); font-weight: 400; margin-bottom: var(--space-sm); }
  .paper { position: relative; border: var(--rule-hair) solid var(--color-rule); border-radius: 2px; box-shadow: 0 10px 24px -14px var(--color-shadow), 0 1px 2px var(--color-shadow);
    background: linear-gradient(to bottom, var(--color-paper-2) 0 38%, var(--color-crease) 38% calc(38% + 1px), var(--color-paper-2) calc(38% + 1px)); }
  .paper__head { padding: var(--space-md) var(--space-lg) 0; }
  .paper .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-xs); color: var(--color-muted); font-size: var(--text-sm); }
  .note-line { color: var(--color-muted); font-size: var(--text-sm); }
  .pg { display: flex; gap: var(--space-2xs); } .pg .btn { min-width: 32px; padding: 0; }
  .mail { padding: var(--space-md) var(--space-lg) var(--space-lg); }
  .mail__from { display: grid; font-size: var(--text-sm); margin-bottom: var(--space-sm); }
  .mail__mast { background: var(--color-mail-band); color: var(--color-mail-ink); font: var(--text-xs)/1.6 var(--font-mail); padding: var(--space-2xs) var(--space-md); }
  .mail__body { background: var(--color-mail-paper); color: var(--color-mail-ink); font-family: var(--font-mail); line-height: 1.55; padding: var(--space-md); border: var(--rule-hair) solid var(--color-rule); }
  .mail__body p, .mail__body ul { margin: 0 0 var(--space-sm); }
  .paper--blank { min-height: 20rem; padding: var(--space-xl) var(--space-lg); background: repeating-linear-gradient(to bottom, transparent 0 31px, var(--color-rule) 31px 32px), var(--color-paper-2); }
  .sk { display: block; height: 1em; border-radius: 4px; background: var(--color-rule); }
  .sk-title { width: 22rem; max-width: 70vw; height: 2.2rem; }
  .sk-btn { width: 16rem; height: 48px; border-radius: var(--radius-pill); }
  .parts .sk-btn { width: 100%; height: 40px; }

  @media (max-width: 60rem) { .split { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 40rem) {
    .phead { grid-template-columns: minmax(0, 1fr); }
    .phead__send { justify-items: stretch; text-align: left; max-width: none; width: 100%; }
    .phead__send .btn, .phead__send .sk-btn { min-width: 0; width: 100%; }
    .part__row, .part__row:has(.from-edit) { grid-template-columns: 2rem minmax(0, 1fr); grid-template-areas: "mk head" ". sum" ". act"; padding: var(--space-md); gap: var(--space-xs) var(--space-sm); }
    .part__act { justify-content: stretch; }
    .mail { padding: var(--space-sm); }
  }'''

page('campaign.html', 'Flu jab reminder, Oct 2026', 'Campaign page (D-118): To, From, Message and Test in order, Send in the header, the letter as the preview.', STATES, 'ready', body, CSS)

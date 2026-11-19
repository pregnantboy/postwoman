"""Campaign page v4 (D-119, D-120): the compose window on one sheet of letter paper. UX-46 redraws every state of
campaign.html here; UX-47 adds the message-on-the-sheet states. Each row of the sheet renders one block per distinct
look, shown in the states that share it (the same scheme as campaign.py)."""
from common import *

STATES = ['loading', 'load-error', 'new', 'nofile', 'uploading', 'checking', 'to-error-rows', 'to-error-malformed', 'to-error-utf8', 'to-error-empty', 'to-error-network', 'to-error-server', 'partial', 'from-edit', 'from-error', 'leave',
          'flagged', 'nobody', 'ready', 'tested', 'stale', 'newer-checking', 'newer-failed', 'conflict', 'timeout', 'upload-leave', 'autosave-failed',
          # UX-47: the message on the sheet
          'saving', 'field-menu', 'field-unavailable', 'message-malformed', 'body-empty',
          # D-121: the editor loads on first use; until then the saved message is drawn read-only
          'editor-idle', 'editor-loading']
IDLE = ['editor-idle', 'editor-loading']
DRAFT = [s for s in STATES if s not in ('loading', 'load-error')]
TO_ERRORS = ['to-error-rows', 'to-error-malformed', 'to-error-utf8', 'to-error-empty', 'to-error-network', 'to-error-server']
# No checked file, so the editor has no columns: Insert field is unavailable and no field is flagged (markUnknown).
NO_COLUMNS = ['new', 'nofile', 'uploading', 'upload-leave', 'checking', 'field-unavailable', *TO_ERRORS]
LIVE = 'ready tested stale newer-failed timeout autosave-failed saving field-menu editor-idle editor-loading'
UP = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 11V2.5M4.5 6 8 2.5 11.5 6M2.5 11v2.5h11V11" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
PLANE = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8 14 2l-4 12-2.5-5z M7.5 9 14 2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>'
EYE = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="2" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>'
RO = ' aria-disabled="true" aria-describedby="ro-why"'
UNKNOWN = '<span class="field field--unknown">{{clinic}}<span class="visually-hidden">, not in your recipients</span></span>'


def variants(table, wrap=lambda html: html, states=DRAFT):
    """One block per distinct html, shown in every state that shares it."""
    groups = {}
    for s in states:
        groups.setdefault(table[s], []).append(s)
    return ''.join(wrap(html).replace('<X', f'<div data-show="{" ".join(sts)}"', 1) for html, sts in groups.items())


def btn(label, kind='', href=None, extra=''):
    cls = 'btn btn--sm' + (' btn--next' if kind == 'next' else '')
    return f'<a class="{cls}" href="{href}"{extra}>{label}</a>' if href else f'<button class="{cls}" type="button"{extra}>{label}</button>'


def err(text, fid=None):
    land = f' id="{fid}" tabindex="-1"' if fid else ''
    return f'<span class="row-err" role="alert"{land}>{WARN}<span>{text}</span></span>'


def hf(key, label, table, extra_cls=''):
    """A header field: label left, value in the middle, its actions right. table: state -> (value, actions, next)."""
    rows = {s: (v, a, n) for s, (v, a, n) in table.items()}
    def block(t):
        v, a, n = t
        nx = '<span class="next-word">Next</span>' if n else ''
        return f'<X class="hf__row"><h2 class="hf__label">{label}{nx}</h2><div class="hf__value">{v}</div><div class="hf__act">{a}</div></div>'
    groups = {}
    for s in DRAFT:
        groups.setdefault(rows[s], []).append(s)
    inner = ''.join(block(t).replace('<X', f'<div data-show="{" ".join(sts)}"', 1) for t, sts in groups.items())
    return f'<section class="hf {extra_cls}" id="sec-{key}" tabindex="-1" aria-label="{label}">{inner}</section>'


# ---- To -------------------------------------------------------------------------------------------------------------
PILL = '<span class="pill"><strong>4,812 recipients</strong> from flu-oct.csv</span>'
LEFT = ' <span class="muted">390 rows left out</span>'
REPLACE = btn('Change recipients', href='recipients.html#upload-replace')
FIX_FILE = btn(UP + 'Upload a different file', 'next', 'recipients.html#upload')
TO = {
    **{s: ('<span class="todo">Nobody yet. Choose one of your mailing lists, or upload a CSV file with a column named recipient.</span>', btn('Choose recipients', 'next', 'recipients.html#choose-list'), True) for s in ['new', 'nofile', 'field-unavailable']},
    **{s: ('<span class="busy">Uploading…</span> <span>flu-oct.csv, 2.1 MB. 60% uploaded.</span><progress value="60" max="100" aria-label="Upload progress">60%</progress><span class="hint">Keep this page open until the upload finishes. After that you can leave while we check the rows.</span>', btn('Cancel upload'), False) for s in ['uploading', 'upload-leave']},
    'checking': ('<span class="busy">Checking…</span> <span>flu-oct.csv, uploaded.</span><span class="line" role="status">Checking rows… 7,100 checked so far. You can keep working.</span>', btn('Upload a different file', href='recipients.html#upload'), False),
    'to-error-rows': (err('flu-oct.csv has more than 1,000,000 rows. That’s the limit for one file. Split it into files of up to 1,000,000 rows each, and create a campaign for each file.', 'to-flag-to-error-rows'), FIX_FILE, False),
    'to-error-malformed': (err('We couldn’t read flu-oct.csv. It may have a missing closing quote mark or a very long row. Open it in Excel, choose File &gt; Save As &gt; CSV UTF-8, then upload the new file.', 'to-flag-to-error-malformed'), FIX_FILE, False),
    'to-error-utf8': (err('flu-oct.csv isn’t saved as CSV UTF-8. In Excel, choose File &gt; Save As, pick “CSV UTF-8 (Comma delimited) (.csv)”, then upload the new file.', 'to-flag-to-error-utf8'), FIX_FILE, False),
    'to-error-empty': (err('flu-oct.csv has no recipients. We found the column names but no rows under them. Check that you saved and picked the right file.', 'to-flag-to-error-empty'), FIX_FILE, False),
    'to-error-network': (err('The upload of flu-oct.csv stopped. Check your connection, then upload it again.', 'to-flag-to-error-network'), FIX_FILE, False),
    'to-error-server': (err('We couldn’t check flu-oct.csv. Something went wrong on our side, not in your file. Upload it again. If it keeps happening, <a class="link" href="#">contact us</a>.', 'to-flag-to-error-server'), FIX_FILE, False),
    'flagged': (PILL + err(f'Message uses <span class="field">{{{{clinic}}}}</span>, which isn’t in your recipients.', 'to-flag-flagged'), btn('Review', href='recipients.html#review-missing') + REPLACE, False),
    'nobody': (err('Upload a different file: no one in flu-oct.csv can receive this email.', 'to-flag-nobody'), btn('Review', href='recipients.html#review-zero') + btn(UP + 'Upload a different file', 'next', 'recipients.html#upload-replace'), False),
    'newer-checking': (PILL + '<span class="line" role="status">Checking flu-oct-v2.csv… 7,100 checked so far. This campaign keeps using flu-oct.csv (4,812 recipients) until your new file is checked.</span>', btn('Review', href='recipients.html#review'), False),
    'newer-failed': (PILL + err('flu-oct-v2.csv isn’t saved as CSV UTF-8. In Excel, choose File &gt; Save As, pick “CSV UTF-8 (Comma delimited) (.csv)”, then upload the new file. This campaign keeps using flu-oct.csv (4,812 recipients).', 'to-flag-newer-failed'), btn('Keep flu-oct.csv') + btn(UP + 'Upload a different file', href='recipients.html#upload'), False),
    'conflict': (PILL + LEFT, btn('Review', extra=RO) + btn('Change recipients', extra=RO), False),
}
for s in DRAFT:
    TO.setdefault(s, (PILL + LEFT, btn('Review', href='recipients.html#review') + REPLACE, False))

# ---- From -----------------------------------------------------------------------------------------------------------
SENDER = '<strong>Ministry of Health via Postman</strong> <span class="muted">Replies go to officer@example.gov.sg</span>'
FROM_FORM = '''<form class="from-edit" aria-label="Edit sender" action="#" novalidate>
              <div class="field-row"><label for="fname">Sender name</label><p class="hint" id="fname-hint" aria-live="polite">Recipients see: Ministry of Health via Postman</p>
                <input class="input" id="fname" aria-describedby="fname-hint" value="Ministry of Health"></div>
              <div class="field-row"><label for="freply">Replies go to</label><p class="hint" id="freply-hint">Leave blank to get replies at officer@example.gov.sg.</p>
                <p class="err" id="freply-err" data-show="from-error">Enter an email address in the format name@example.com.</p>
                <input class="input" id="freply" aria-describedby="freply-hint" data-hide="from-error leave" value="">
                <input class="input" aria-label="Replies go to" aria-invalid="true" aria-describedby="freply-err freply-hint" data-show="from-error" value="flu-team@moh">
                <input class="input" aria-label="Replies go to" aria-describedby="freply-hint" data-show="leave" value="flu-team@example.gov.sg"></div>
              <div class="from-acts"><button class="btn btn--primary" type="submit">Save</button><button class="btn" type="button">Cancel</button></div>
            </form>'''
ADD = '<span class="todo">Add the sender name citizens will see, as “Name via Postman”.</span>'
FROM = {
    'new': (ADD, btn('Add sender'), False),
    'partial': (ADD, btn('Add sender', 'next'), True),
    **{s: (FROM_FORM, '', False) for s in ['from-edit', 'from-error', 'leave']},
    'conflict': (SENDER, btn('Edit sender', extra=RO), False),
}
for s in DRAFT:
    FROM.setdefault(s, (SENDER, btn('Edit sender'), False))

# ---- Message: subject, preview text, toolbar, body -----------------------------------------------------------------
SUBJ = 'Your free flu jab is ready, {{name}}'
SUBJ_ERR = 'Fix a field in your message: write each field with two curly brackets on both sides, like {{name}} (in the subject)'
subject = f'''<div class="mrow">
          <label class="hf__label" for="subj">Subject</label>
          <div class="hf__value">
            <p class="row-err" id="msg-flag-subject" tabindex="-1" data-show="message-malformed">{WARN}<span>{SUBJ_ERR}</span></p>
            <input class="input input--subject" id="subj" value="{SUBJ}" aria-describedby="subj-hint" data-hide="new message-malformed conflict">
            <input class="input input--subject" aria-labelledby="f-subj-l" id="subj-new" value="" aria-describedby="subj-hint" data-show="new">
            <input class="input input--subject" aria-label="Subject" aria-invalid="true" value="Your free flu jab is ready, {{{{name}}" aria-describedby="msg-flag-subject subj-hint" data-show="message-malformed">
            <input class="input input--subject" aria-label="Subject" readonly value="{SUBJ}" data-show="conflict">
            <p class="hint" id="subj-hint">Keep it short. Type {{{{ to add a field.</p>
          </div>
        </div>
        <div class="mrow">
          <label class="hf__label" for="pre">Preview text <span class="opt">(optional)</span></label>
          <div class="hf__value">
            <input class="input" id="pre" value="" aria-describedby="pre-hint" data-hide="conflict">
            <input class="input" aria-label="Preview text (optional)" readonly value="" data-show="conflict">
            <p class="hint" id="pre-hint">Shown after the subject in most inboxes. Leave blank to use the start of your message.</p>
          </div>
        </div>'''
subject = subject.replace(' aria-labelledby="f-subj-l" id="subj-new"', ' aria-label="Subject"')


def svg(d, extra=''):
    return f'<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="{d}" fill="none" stroke="currentColor" stroke-width="1.5"/>{extra}</svg>'


def tb(label, glyph, pressed=None, first=False, extra=''):
    p = f' aria-pressed="{pressed}"' if pressed is not None else ''
    return f'<button class="tb" type="button" tabindex="{0 if first else -1}" aria-label="{label}"{p}{extra}>{glyph}</button>'


SEP = '<span class="tb-sep" aria-hidden="true"></span>'
ALIGN = {'left': 'M2 3h12M2 6.5h8M2 10h12M2 13.5h8', 'centre': 'M2 3h12M4 6.5h8M2 10h12M4 13.5h8', 'right': 'M2 3h12M6 6.5h8M2 10h12M6 13.5h8', 'justify': 'M2 3h12M2 6.5h12M2 10h12M2 13.5h12'}
BRACES = svg('M5.5 2.5C4 2.5 4 3.5 4 5s-.5 3-2 3c1.5 0 2 1.5 2 3s0 2.5 1.5 2.5M10.5 2.5C12 2.5 12 3.5 12 5s.5 3 2 3c-1.5 0-2 1.5-2 3s0 2.5-1.5 2.5')


def toolbar(attrs='', after=''):
    return f'''<div class="toolbar" role="toolbar" aria-label="Message formatting">
          <button class="tb tb--wide" type="button" tabindex="0" aria-label="Text style: Normal text" aria-haspopup="menu">Normal text <span aria-hidden="true">▾</span></button>{SEP}
          {tb('Bold', '<strong>B</strong>', 'false', extra=' aria-keyshortcuts="Meta+B"')}{tb('Italic', '<em>I</em>', 'false')}{tb('Underline', '<u>U</u>', 'false')}
          {tb('Text colour: Default', '<span class="tb-colour">A</span>', extra=' aria-haspopup="menu"')}{SEP}
          {''.join(tb(('Justify' if a == 'justify' else f'Align {a}'), svg(d), 'true' if a == 'left' else 'false') for a, d in ALIGN.items())}{SEP}
          {tb('Bulleted list', svg('M6 4h8M6 8h8M6 12h8', '<circle cx="2.5" cy="4" r="1" fill="currentColor"/><circle cx="2.5" cy="8" r="1" fill="currentColor"/><circle cx="2.5" cy="12" r="1" fill="currentColor"/>'), 'false')}{tb('Numbered list', svg('M6 4h8M6 8h8M6 12h8', '<text x="0.5" y="5.5" font-size="5" fill="currentColor">1</text><text x="0.5" y="9.5" font-size="5" fill="currentColor">2</text><text x="0.5" y="13.5" font-size="5" fill="currentColor">3</text>'), 'false')}
          {tb('Increase indent', svg('M7 4h7M7 8h7M7 12h7M2 6l2.5 2L2 10'), extra=' aria-disabled="true"')}{tb('Decrease indent', svg('M7 4h7M7 8h7M7 12h7M4.5 6 2 8l2.5 2'), extra=' aria-disabled="true"')}{SEP}
          {tb('Link', svg('M7 9.5 9.5 7M6 7.5 4.5 9a2.1 2.1 0 0 0 3 3L9 10.5M10 8.5 11.5 7a2.1 2.1 0 0 0-3-3L7 5.5'), extra=' aria-haspopup="dialog"')}{tb('Image', svg('M2 3h12v10H2zM2 11l3.5-3.5 3 3 2-2L14 12', '<circle cx="10.5" cy="6" r="1.2" fill="currentColor"/>'), extra=' aria-haspopup="dialog"')}{tb('Table', svg('M2 3h12v10H2zM2 6.5h12M2 10h12M6.5 3v10'), extra=' aria-haspopup="dialog"')}
          <span class="tb-end">
            <button class="btn btn--sm tb-insert" type="button" tabindex="-1" aria-haspopup="menu"{attrs}>{BRACES}Insert field</button>{after}
          </span>
        </div>'''


INSERT_WHY = '<span id="rte-why-insert" hidden>Choose recipients to see their fields, or type {{field}}</span>'
MENU = '''<ul class="menu" role="menu" aria-label="Insert field">
              <li role="none"><button role="menuitem" type="button" tabindex="0" class="is-active">recipient</button></li>
              <li role="none"><button role="menuitem" type="button" tabindex="-1">name</button></li>
              <li role="none"><button role="menuitem" type="button" tabindex="-1">clinic</button></li>
              <li role="none"><button role="menuitem" type="button" tabindex="-1">date</button></li>
              <li role="none" aria-hidden="true" class="menu__hint">Arrow keys to choose, Enter to insert, Escape to close.</li>
            </ul>'''
TIP = '<span class="tip" aria-hidden="true">Choose recipients to see their fields, or type {{field}}</span>'
UNAVAILABLE = ' aria-disabled="true" aria-describedby="rte-why-insert"'
TOOLBARS = {s: toolbar(UNAVAILABLE, INSERT_WHY + (TIP if s == 'field-unavailable' else '')) if s in NO_COLUMNS else
            toolbar(' aria-expanded="true"', MENU) if s == 'field-menu' else toolbar() for s in DRAFT}
TOOLBARS['conflict'] = ''
for s_ in IDLE:
    # Inert until it loads (D-121 (1), FE-82): no pressed or unavailable state on any button.
    t = TOOLBARS[s_].replace('<div class="toolbar"', '<div class="toolbar toolbar--idle"').replace(' aria-pressed="true"', '').replace(' aria-pressed="false"', '').replace(' aria-disabled="true"', '')
    TOOLBARS[s_] = t.replace('Insert field</button>', 'Insert field</button>' + ('<span class="tb-loading" role="status">Loading editor…</span>' if s_ == 'editor-loading' else ''))  # read-only: no toolbar, as RichTextEditor does when readOnly


def tbwrap(html):
    return f'<X class="tbwrap">{html}</div>' if html else '<X class="tbwrap" hidden></div>'


F = lambda n: f'<span class="field">{{{{{n}}}}}</span>'
BODY_OK = f'''<p>Dear {F('name')},</p>
          <p>Your free flu jab is ready. Your appointment is at {F('clinic')} on {F('date')}.</p>
          <h3>What to bring</h3>
          <ul><li>Your NRIC</li><li>Your appointment letter (this email is enough)</li></ul>
          <p>Ministry of Health</p>'''
BODY = {
    'new': f'<p class="placeholder">Write your email. Type {{{{ to add a field from your file, like {F("name")}.</p>',
    'flagged': BODY_OK.replace(F('clinic'), UNKNOWN),
    'field-menu': BODY_OK.replace(f'<p>Dear {F("name")},</p>', '<p>Dear <span class="caret" aria-hidden="true"></span>,</p>'),
    'body-empty': '<p class="img-only"><span class="img-box">flu-poster.png</span></p>',
}
for s in DRAFT:
    BODY.setdefault(s, BODY_OK)
RO_BODY = ' aria-readonly="true"'


def body_block(html, sts):
    if sts[0] in IDLE:  # the saved HTML, focusable; the first focus, click or key loads the editor here (D-121)
        return f'<div class="editor editor--idle" data-show="{" ".join(sts)}" role="textbox" aria-multiline="true" aria-label="Message" tabindex="0">{html}</div>'
    ro = RO_BODY if 'conflict' in sts else ''
    inv = ' aria-describedby="msg-flag-body"' if 'body-empty' in sts else ''
    return f'<div class="editor" data-show="{" ".join(sts)}" role="textbox" aria-multiline="true" aria-label="Message"{ro}{inv} contenteditable="{"false" if ro else "true"}">{html}</div>'


groups = {}
for s in DRAFT:
    groups.setdefault((BODY[s], 'ro' if s == 'conflict' else 'idle' if s in IDLE else ''), []).append(s)
editor = ''.join(body_block(h, sts) for (h, _), sts in groups.items())

# ---- Header: title, save line, Preview and test, Send --------------------------------------------------------------
SEND_WHY = {'upload-leave': 'To send: add recipients.', 'conflict': 'Load the latest version first.', 'new': 'To send: add recipients, a sender name and a message.', 'nofile': 'To send: add recipients.',
            'field-unavailable': 'To send: add recipients.', 'uploading': 'To send: add recipients.',
            'partial': 'To send: add a sender name.', 'checking': 'Wait for your recipients to be checked.', 'newer-checking': 'Wait for your recipients to be checked.',
            **{s: 'Fix the flagged section first: To.' for s in TO_ERRORS},
            'flagged': 'Fix the flagged section first: To.', 'nobody': 'Fix the flagged section first: To.',
            'from-edit': 'Save or cancel your changes to From first.', 'from-error': 'Save or cancel your changes to From first.', 'leave': 'Save or cancel your changes to From first.',
            'message-malformed': 'Fix the flagged section first: Message.', 'body-empty': 'To send: add a message.'}
why = ''.join(f'<span data-show="{s}">{w}</span>' for s, w in SEND_WHY.items())

SAVE = {'new': '<span class="muted">Draft created at 10:12 am SGT</span>', 'saving': '<span class="muted">Saving…</span>',
        'autosave-failed': f'<span class="save-err" role="alert">{WARN}We couldn’t save your changes. Check your connection. <button class="btn btn--sm" type="button">Try again</button></span>'}
for s in DRAFT:
    SAVE.setdefault(s, f'<span class="muted saved">{CHECK}Saved at 10:51 am SGT</span>')
save_line = ''.join(f'<span data-show="{" ".join(sts)}">{h}</span>' for h, sts in {h: [s for s in DRAFT if SAVE[s] == h] for h in dict.fromkeys(SAVE.values())}.items())

SK = lambda w, h='1em', cls='', show='': f'<span class="sk {cls}" style="width: {w}; height: {h}" aria-hidden="true"' + (f' data-show="{show}"' if show else '') + '></span>'
SK_ROW = f'<div class="hf"><div class="hf__row">{SK("3rem")}{SK("60%")}{SK("7rem", "32px", "sk-pill")}</div></div>'

body = f'''<main id="main" class="container">
  <a class="back link" href="list.html">Back to campaigns</a>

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

  <div class="desk" data-hide="load-error">
  <article class="letter" aria-labelledby="camp-h">
    <header class="letter__bar">
      <div class="letter__title">
        <h1 id="camp-h" data-hide="loading">Flu jab reminder, Oct 2026</h1>
        {SK('20rem', '2.2rem', 'sk-title', 'loading')}
        <p class="stamp stamp--badge" data-hide="loading"><span class="visually-hidden">Status: </span>Draft</p>
      </div>
      <p class="letter__meta" data-hide="loading">{save_line} <button class="btn btn--quiet btn--sm" type="button">Rename</button></p>
      <div class="letter__tools">
        <div class="tool__row" data-show="loading">{SK('10rem', '40px', 'sk-pill')}{SK('6rem', '40px', 'sk-pill')}</div>
        <div class="tool__row" data-hide="loading">
          <a class="btn" href="preview-test.html#preview" aria-describedby="test-line" data-hide="conflict">{EYE}Preview and test</a>
          <button class="btn" type="button" aria-disabled="true" aria-describedby="ro-why test-line" data-show="conflict">{EYE}Preview and test</button>
          <button class="btn btn--primary" type="button" aria-describedby="send-hint" data-show="{LIVE}">{PLANE}Send</button>
          <button class="btn btn--primary" type="button" aria-disabled="true" aria-describedby="send-why" data-hide="{LIVE} loading">{PLANE}Send</button>
        </div>
        <p class="visually-hidden" id="send-hint" data-show="{LIVE}">You’ll see a summary before anything is sent.</p>
        <p class="tool__line why" id="send-why" data-hide="{LIVE} loading">{why}</p>
        <p class="tool__line" id="test-line" data-hide="loading"><span data-hide="tested stale">No test sent yet. Recommended.</span><span class="done" data-show="tested">{CHECK}Tested 10:53 am SGT, row 2</span><span data-show="stale">Changed since your last test (10:42 am SGT)</span></p>
      </div>
    </header>

    <div class="fields" data-show="loading">{SK_ROW * 3}</div>
    <div class="fields" data-hide="loading">
      {hf('from', 'From', FROM)}
      {hf('to', 'To', TO)}
      <div class="msg" id="sec-message" tabindex="-1" role="group" aria-label="Message">
        {subject}
        {variants(TOOLBARS, tbwrap)}
        <p class="row-err body-err" id="msg-flag-body" tabindex="-1" data-show="body-empty">{WARN}<span>Your message has no text we can send. Add some text.</span></p>
        {editor}
      </div>
    </div>
    <div data-show="loading"><div class="toolbar">{SK('100%', '32px')}</div><div class="editor">{SK('80%')}<br>{SK('90%')}<br>{SK('60%')}</div></div>
    <p class="savenote muted" data-hide="loading">Changes save as you type.</p>
  </article>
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
  <section class="sheet sheet--narrow" role="alertdialog" aria-modal="true" aria-labelledby="tmo-h" aria-describedby="tmo-d">
    <header><h2 class="title" id="tmo-h">You’ll be signed out soon</h2><p id="tmo-d">For your security, you’ll be signed out at 3:42 pm SGT because you haven’t used Postman for a while. Your drafts are saved.</p></header>
    <div class="sheet__foot"><div class="end"><button class="btn btn--primary btn--lg" type="button">Stay signed in</button><button class="btn btn--lg" type="button">Sign out</button></div></div>
  </section>
</div>'''

CSS = '''  .back { display: inline-block; color: var(--color-muted); margin-bottom: var(--space-md); }
  .desk { display: grid; grid-template-columns: minmax(0, 60rem); justify-content: center; align-items: start; }
  main > .note, .banner, .unsaved, main > p[role=status] { max-width: 60rem; margin-inline: auto; margin-bottom: var(--space-lg); }
  .banner h2 { margin-bottom: var(--space-2xs); } .banner p { margin-bottom: var(--space-sm); }
  .unsaved { padding: var(--space-lg); display: grid; gap: var(--space-xs); justify-items: start; background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); }
  .unsaved .kept { padding: var(--space-xs) var(--space-sm); background: var(--color-paper-3); border-radius: 4px; }

  /* The letter: one sheet of paper holding the whole compose window */
  .letter { position: relative; background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: 3px; box-shadow: 0 18px 40px -22px var(--color-shadow), 0 1px 2px var(--color-shadow); }
  .letter::before { content: ""; position: absolute; inset: 0 0 auto; height: 6px; border-radius: 3px 3px 0 0; background: var(--color-kraft); }
  .letter__bar { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--space-2xs) var(--space-md); padding: var(--space-lg) var(--space-xl) var(--space-md); }
  .letter__title { grid-column: 1; grid-row: 1; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2xs) var(--space-md); min-width: 0; }
  .letter__title h1 { font-size: var(--text-2xl); }
  .letter__meta { grid-column: 1; grid-row: 2; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs); }
  .letter__tools { grid-column: 2; grid-row: 1 / span 2; align-self: start; display: grid; justify-items: end; gap: var(--space-2xs); text-align: right; }
  .saved { display: inline-flex; align-items: center; gap: var(--space-2xs); } .saved .icon { color: var(--color-ok); }
  .save-err { display: inline-flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs); color: var(--color-bad); font-weight: 600; }
  .stamp--badge { width: auto; min-height: 0; padding: var(--space-2xs) var(--space-sm); border-width: 4px; outline-offset: -7px; font-size: var(--text-sm); transform: rotate(3deg); }
  .tool__row { display: flex; gap: var(--space-xs); }
  .tool__line { font-size: var(--text-sm); color: var(--color-muted); white-space: nowrap; }
  .tool__line.why { color: var(--color-ink); font-weight: 600; white-space: normal; max-width: 22rem; }
  .done { display: inline-flex; gap: var(--space-2xs); align-items: center; color: var(--color-ok); font-weight: 600; }

  /* Header fields: label, value, actions, each in the same place */
  .fields { border-top: var(--rule-hair) solid var(--color-rule); }
  .hf { border-bottom: var(--rule-hair) solid var(--color-rule); }
  .hf__row, .mrow { display: grid; grid-template-columns: 7rem minmax(0, 1fr) auto; gap: var(--space-xs) var(--space-md); align-items: center; padding: var(--space-sm) var(--space-xl); min-height: 3.5rem; }
  .mrow { grid-template-columns: 7rem minmax(0, 1fr); align-items: start; border-bottom: var(--rule-hair) solid var(--color-rule); }
  .mrow .hf__label { padding-top: var(--space-xs); }
  .hf:focus, .msg:focus { outline: 2px solid var(--color-focus); outline-offset: -2px; }
  .hf__label { font-size: var(--text-sm); font-weight: 400; color: var(--color-muted); letter-spacing: 0; }
  .hf__label .opt { display: block; font-size: var(--text-xs); }
  .hf__value { min-width: 0; }
  .hf__value > .line, .hf__value > .hint, .hf__value > progress, .hf__value > .row-err { display: block; margin-top: var(--space-2xs); }
  .hf__value > .row-err { display: grid; }
  .hf__value .hint { color: var(--color-muted); font-size: var(--text-sm); }
  .hf__value > .muted { font-size: var(--text-sm); margin-left: var(--space-xs); }
  .hf__act { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-xs); }
  .hf__row:has(.from-edit) { grid-template-columns: 7rem minmax(0, 1fr); }
  .hf__row:has(.from-edit) .hf__act { display: none; }
  .hf__row:has(.from-edit) { align-items: start; } .hf__row:has(.from-edit) .hf__label { padding-top: var(--space-2xs); }
  .todo { color: var(--color-ink-2); }
  .busy { color: var(--color-accent); font-weight: 600; }
  .next-word { display: block; color: var(--color-accent); font-weight: 600; font-size: var(--text-sm); }
  .hf__label:has(.next-word) { color: var(--color-accent); font-weight: 600; }
  .pill { display: inline; -webkit-box-decoration-break: clone; box-decoration-break: clone; padding: var(--space-3xs) var(--space-sm); border-radius: var(--radius-pill); background: var(--color-kraft); }
  .row-err { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); color: var(--color-bad); font-weight: 600; font-size: var(--text-sm); }
  .row-err .icon { margin-top: var(--space-2xs); }
  .row-err:focus { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  .btn--next { border: 2px solid var(--color-accent); color: var(--color-accent); font-weight: 600; }
  .btn--next:hover { background: var(--color-accent-soft); }
  .from-edit { display: grid; gap: var(--space-md); max-width: 28rem; }
  .from-acts { display: flex; gap: var(--space-sm); }
  progress { appearance: none; width: 100%; height: 8px; border: 0; border-radius: 4px; background: var(--color-rule); overflow: hidden; }
  progress::-webkit-progress-bar { background: var(--color-rule); } progress::-webkit-progress-value { background: var(--color-accent); } progress::-moz-progress-bar { background: var(--color-accent); }

  /* Subject and preview text: plain inputs on the sheet */
  .input--subject { font-size: var(--text-lg); font-weight: 600; letter-spacing: -0.015em; }
  .mrow .input { margin-bottom: var(--space-2xs); }
  .mrow .row-err { margin-bottom: var(--space-xs); }

  /* Toolbar and body: the compose editor on the sheet */
  .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2xs); padding: var(--space-xs) var(--space-xl); background: var(--color-paper); border-bottom: var(--rule-hair) solid var(--color-rule); }
  .tb { min-width: 32px; height: 32px; display: inline-grid; grid-auto-flow: column; gap: var(--space-2xs); place-items: center; padding: 0 var(--space-xs); border: var(--rule-hair) solid transparent; border-radius: 4px; background: transparent; color: var(--color-ink); font: inherit; cursor: pointer; position: relative; transition: background-color var(--dur-micro) var(--ease-out); }
  .tb::after { content: ""; position: absolute; inset: -6px -2px; }
  .tb:hover { background: var(--color-paper-3); }
  .tb[aria-pressed="true"] { background: var(--color-accent-soft); color: var(--color-accent); }
  .tb[aria-disabled="true"] { color: var(--color-muted); cursor: not-allowed; background: transparent; }
  .tb:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 1px; }
  .tb--wide { font-size: var(--text-sm); }
  .tb-colour { font-weight: 700; text-decoration: underline 3px var(--color-ink); text-underline-offset: 2px; }
  .tb-sep { width: 1px; height: 20px; background: var(--color-rule); margin: 0 var(--space-2xs); }
  .tb-end { margin-left: auto; position: relative; }
  /* Before the editor loads (D-121): the same toolbar, quiet; it never looks unavailable, so nothing flashes when it wakes */
  .toolbar--idle .tb, .toolbar--idle .tb-insert { color: var(--color-ink-2); }
  .toolbar--idle .tb:hover { background: transparent; }
  .tb-loading { position: absolute; right: 0; top: calc(100% + 10px); white-space: nowrap; font-size: var(--text-xs); color: var(--color-muted); }
  .editor--idle { cursor: text; }
  .tb-insert { color: var(--color-accent); }
  .tb-insert[aria-disabled="true"] { color: var(--color-muted); }
  .tip { position: absolute; right: 0; top: calc(100% + 6px); z-index: 2; width: max-content; max-width: 16rem; padding: var(--space-2xs) var(--space-xs); border-radius: 4px; background: var(--color-ink); color: var(--color-paper-2); font-size: var(--text-xs); line-height: 1.4; }
  .menu { position: absolute; right: 0; top: calc(100% + 4px); z-index: 2; min-width: 14rem; list-style: none; margin: 0; padding: var(--space-2xs); background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule-2); border-radius: var(--radius-card); box-shadow: 0 12px 24px -12px var(--color-shadow); }
  .menu button { display: block; width: 100%; text-align: left; min-height: 32px; padding: 0 var(--space-xs); border: 0; border-radius: 4px; background: none; font: inherit; color: var(--color-ink); }
  .menu button.is-active { background: var(--color-accent-soft); color: var(--color-accent); outline: 2px solid var(--color-focus); outline-offset: -2px; }
  .menu__hint { margin-top: var(--space-2xs); padding: var(--space-2xs) var(--space-xs) 0; border-top: var(--rule-hair) solid var(--color-rule); font-size: var(--text-xs); color: var(--color-muted); }
  .editor { min-height: 18rem; padding: var(--space-lg) var(--space-xl); line-height: 1.6; outline: none; background: var(--color-paper-2); }
  .editor:focus-visible { box-shadow: inset 0 0 0 2px var(--color-focus); }
  .editor[aria-readonly="true"] { background: var(--color-paper); }
  .editor p, .editor ul { margin: 0 0 var(--space-sm); } .editor h3 { font-size: var(--text-md); margin: var(--space-md) 0 var(--space-2xs); }
  .editor .placeholder { color: var(--color-muted); }
  .field--unknown { color: var(--color-bad); background: var(--color-bad-soft); outline: 1px dashed var(--color-bad); outline-offset: -1px; }
  .caret { display: inline-block; width: 2px; height: 1.1em; vertical-align: text-bottom; background: var(--color-ink); }
  .img-box { display: inline-grid; place-items: center; width: 16rem; max-width: 100%; height: 8rem; border: var(--rule-hair) solid var(--color-rule-2); border-radius: 4px; background: var(--color-paper-3); color: var(--color-muted); font-size: var(--text-sm); }
  .body-err { padding: var(--space-sm) var(--space-xl) 0; }
  .savenote { padding: 0 var(--space-xl) var(--space-sm); font-size: var(--text-xs); }
  .sk { display: inline-block; border-radius: 4px; background: var(--color-rule); }
  .sk-pill { border-radius: var(--radius-pill); }
  .sk-title { max-width: 70vw; }

  @media (max-width: 40rem) {
    .letter__bar, .hf__row, .mrow, .toolbar, .editor, .body-err { padding-inline: var(--space-md); }
    .savenote { padding-inline: var(--space-md); }
    .hf__row, .mrow, .hf__row:has(.from-edit) { grid-template-columns: minmax(0, 1fr); gap: var(--space-2xs); }
    .mrow .hf__label { padding-top: 0; }
    .hf__value > .muted { display: block; margin-left: 0; }
    .hf__act { justify-content: flex-start; }
    .letter__bar { grid-template-columns: minmax(0, 1fr); }
    .letter__tools { grid-column: 1; grid-row: auto; justify-items: start; text-align: left; }
    .tool__row .btn { padding-inline: var(--space-sm); }
    .tool__line { white-space: normal; }
    .tb-end { margin-left: 0; }
    .menu, .tip { right: auto; left: 0; }
  }'''

# UX-62 (S-043): a campaign that sends to a mailing list. Everything but the To row is as in `ready`.
import re
LIST_TO = '<div data-show="list-ready" class="hf__row"><h2 class="hf__label">To</h2><div class="hf__value"><span class="pill"><strong>4,782 recipients</strong> from the list Flu jab reminders</span> <span class="muted">27 unsubscribed, 3 bounced before</span></div><div class="hf__act">' + btn('Review', href='recipients.html#review-list') + btn('Change recipients', href='recipients.html#choose-list') + '</div></div>'
body = re.sub(r'data-(show|hide)="([^"]*)"', lambda m: f'data-{m[1]}="' + ' '.join(t + (' list-ready' if t == 'ready' else '') for t in m[2].split()) + '"', body)
a = body.index('id="sec-to"'); b = body.index('</section>', a)
body = body[:a] + body[a:b].replace(' list-ready', '') + LIST_TO + body[b:]
STATES.append('list-ready')
page('campaign-v4.html', 'Flu jab reminder, Oct 2026', 'Campaign page v4 (D-119, D-120): the compose window on one sheet, every state of the campaign page and the message written on the sheet.', STATES, 'ready', body, CSS)

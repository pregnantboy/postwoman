"""UX-52: the message editor on the compose sheet. Toolbar states (pressed, tooltip, unavailable reason, table group,
menus, Loading editor…), the link, image and table dialogs, and an image from a host outside the allow-list (S-033, D-134).
The page around it is campaign-v4.html's ready state; the toolbar, body and dialogs are the editor's own.
Importing v4 regenerates campaign-v4.html unchanged."""
from common import *
import v4
from v4 import svg, tb, SEP, ALIGN, BRACES, EYE, PLANE, F, subject, toolbar

STATES = ['toolbar', 'toolbar-table', 'unavailable-tip', 'menu-style', 'menu-colour', 'editor-loading',
          'link-add', 'link-edit', 'link-error',
          'image-add', 'image-host', 'image-format', 'image-alt', 'image-decorative',
          'table-add', 'table-error',
          'image-flagged',
          # UX-72 (S-038, D-160): a field with a fallback; a fallback in a link or image address (dialog error, and saved content flagged)
          'fallback', 'link-fallback', 'image-fallback', 'fallback-flagged',
          # UX-72 (S-138, S-036, SA-67 §4-§5, §10): upload an image or attach a file; the virus check; what's refused
          'image-chosen', 'image-big', 'image-type', 'image-limit', 'drop', 'uploading', 'checking', 'infected', 'scan-failed',
          'attach-checking', 'attach-ready', 'attach-unsupported', 'attach-type', 'attach-big',
          # SA-70 notes: the attachment daily limit; contents not matching the type (wrong_type); a file that isn't the officer's
          'attach-limit', 'wrong-type', 'not-yours']
# D-134 (1): save never rejects; a foreign image saves and becomes a message problem that blocks test and send.
REJECTED = ['image-flagged', 'fallback-flagged', 'infected', 'scan-failed', 'attach-unsupported', 'wrong-type', 'not-yours']
# Test and send wait while a file is uploading or being checked (SA-67 §7.1, file_checking names the file)
WAITING = {'uploading': 'flu-poster.png', 'checking': 'flu-poster.png', 'attach-checking': 'clinic-map.pdf'}
ALERT = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2M8 10.6v1.2" stroke="currentColor" stroke-width="1.6"/></svg>'
HOSTS = 'file.go.gov.sg, file.for.sg, file.for.edu.sg, postman.gov.sg or api.postman.gov.sg'


def tip(html, label, text):
    """A visible tooltip under one toolbar button (as the focus-visible tip in editor.css)."""
    i = html.index(f'aria-label="{label}"')
    s = html.rindex('<button', 0, i)
    e = html.index('</button>', i) + 9
    return html[:s] + f'<span class="tb-item">{html[s:e]}<span class="tip tip--left" aria-hidden="true">{text}</span></span>' + html[e:]


def menu(html, label, items, radio=True):
    i = html.index(f'aria-label="{label}"')
    s = html.rindex('<button', 0, i)
    e = html.index('</button>', i) + 9
    role = 'menuitemradio' if radio else 'menuitem'
    lis = ''.join(f'<li role="none"><button role="{role}" type="button" tabindex="{0 if c else -1}" aria-checked="{"true" if c else "false"}" class="{"is-active" if c else ""}">{sw}{name}{CHECK if c else ""}</button></li>' for name, sw, c in items)
    btn_ = html[s:e].replace('aria-haspopup="menu"', 'aria-haspopup="menu" aria-expanded="true"')
    return html[:s] + f'<span class="tb-item">{btn_}<ul class="menu menu--left" role="menu" aria-label="{label.split(":")[0]}">{lis}</ul></span>' + html[e:]


BASE = toolbar().replace('aria-label="Bold" aria-pressed="false"', 'aria-label="Bold" aria-pressed="true"')
TABLE_GROUP = '<span class="tb-group" role="group" aria-label="Table"><span class="tb-group__lbl" aria-hidden="true">Table:</span>' + ''.join(
    f'<button class="tb tb--wide" type="button" tabindex="-1"{x}>{l}</button>' for l, x in [
        ('Add row above', ''), ('Add row below', ''), ('Add column left', ''), ('Add column right', ''), ('Delete row', ''), ('Delete column', ''),
        ('Header row', ' aria-pressed="true"'), ('Merge cells', ' aria-disabled="true" aria-describedby="rte-why-merge"'),
        ('Split cell', ' aria-disabled="true" aria-describedby="rte-why-split"'), ('Delete table', '')]) + \
    '<span id="rte-why-merge" hidden>Select 2 or more cells next to each other to merge</span><span id="rte-why-split" hidden>Put the cursor in a merged cell to split it</span></span>'
SW = lambda c: f'<span class="swatch" style="background: var(--{c})" aria-hidden="true"></span>'
COLOURS = [('Black', 'rgb(0,0,0)'), ('Grey', 'rgb(100,112,125)'), ('Blue', 'rgb(44,44,220)'), ('Teal', 'rgb(0,124,143)'), ('Dark blue', 'rgb(33,33,165)'),
           ('Dark teal', 'rgb(0,99,114)'), ('Dark red', 'rgb(175,63,74)'), ('Navy', 'rgb(4,6,81)'), ('Deep teal', 'rgb(0,74,86)'), ('Maroon', 'rgb(139,52,58)')]

TOOLBARS = {s: BASE for s in STATES}
TOOLBARS['toolbar'] = tip(BASE, 'Bold', 'Bold (Ctrl+B)').replace('aria-label="Bold"', 'aria-label="Bold" data-focus')
TOOLBARS['toolbar-table'] = toolbar().replace('</span>\n        </div>', '</span>' + TABLE_GROUP + '\n        </div>')
TOOLBARS['unavailable-tip'] = tip(toolbar(), 'Increase indent', 'Put the cursor in a list to indent it').replace('aria-label="Increase indent"', 'aria-label="Increase indent" data-focus')
TOOLBARS['menu-style'] = menu(BASE, 'Text style: Normal text', [('Normal text', '', True), ('Large heading', '', False), ('Medium heading', '', False), ('Small heading', '', False)])
TOOLBARS['menu-colour'] = menu(BASE, 'Text colour: Default', [('Default', SW('color-ink'), True)] + [(n, SW('officer-' + n.lower().replace(' ', '-')), False) for n, c in COLOURS])
TOOLBARS['editor-loading'] = v4.TOOLBARS['editor-loading']

BAD_IMG = '<span class="img-box img-box--bad" role="img" aria-label="Image from evil.example, not allowed">' + ALERT + 'Image from evil.example</span>'
BODY_OK = f'''<p><strong>Dear {F('name')},</strong></p>
          <p>Your free flu jab is ready. Your appointment is at {F('clinic')} on {F('date')}.</p>
          <h3>What to bring</h3>
          <ul><li>Your NRIC</li><li>Your appointment letter (this email is enough)</li></ul>
          <p>Ministry of Health</p>'''
BODY_TABLE = BODY_OK.replace('<p>Ministry of Health</p>', '''<h3>Clinic hours</h3>
          <table class="mtable"><tr><th>Day</th><th>Hours</th></tr><tr><td>Monday to Friday<span class="caret" aria-hidden="true"></span></td><td>8 am to 4:30 pm</td></tr><tr><td>Saturday</td><td>8 am to 12:30 pm</td></tr></table>
          <p>Ministry of Health</p>''')
BODY_BAD = BODY_OK.replace('<h3>What to bring</h3>', f'<p>{BAD_IMG}</p>\n          <h3>What to bring</h3>')
BODIES = {s: BODY_OK for s in STATES}
# The fallback is drawn inside the chip at regular weight, exactly as typed, so it reads as part of the field.
FB = '<span class="field">{{name<span class="fb">|there</span>}}</span>'
BODIES['fallback'] = BODY_OK.replace(f"Dear {F('name')},", f"Dear {FB},")
FB_LINK = 'https://go.gov.sg/flu'
BAD_LINK = f'<a class="bad-link" href="#" aria-invalid="true" title="">Book your slot</a>'
BODIES['fallback-flagged'] = BODY_OK.replace('<h3>What to bring</h3>', f'<p>{BAD_LINK} at least a day ahead.</p>\n          <h3>What to bring</h3>')
BODIES['toolbar-table'] = BODY_TABLE
BODIES['editor-loading'] = BODY_OK + '\n'
BODIES['drop'] = BODY_OK + '\n\n'  # its own block for the drop overlay  # its own block: the idle body has its own role and tabindex
BODIES['image-flagged'] = BODY_BAD
CLIP = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 4.5 5.8 9.2a1.4 1.4 0 0 0 2 2l5-5a2.8 2.8 0 0 0-4-4l-5 5a4.2 4.2 0 0 0 6 6L14 9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'
AT = '<h3>What to bring</h3>'
def with_img(box): return BODY_OK.replace(AT, f'<p>{box}</p>\n          {AT}')
def with_att(chip): return BODY_OK.replace('<p>Ministry of Health</p>', f'<p>Clinic map: {chip}</p>\n          <p>Ministry of Health</p>')
BODIES['uploading'] = with_img('<span class="img-box img-box--wait" role="img" aria-label="flu-poster.png, uploading, 60%">Uploading flu-poster.png…<span class="bar"><span style="width: 60%"></span></span></span>')
BODIES['checking'] = with_img('<span class="img-box img-box--wait" role="img" aria-label="flu-poster.png, checking for viruses">Checking flu-poster.png for viruses…</span>')
BODIES['infected'] = with_img(f'<span class="img-box img-box--bad" role="img" aria-label="flu-poster.png, has a virus">{ALERT}flu-poster.png</span>')
BODIES['scan-failed'] = with_img(f'<span class="img-box img-box--bad" role="img" aria-label="flu-poster.png, couldn’t be checked">{ALERT}flu-poster.png</span>')
BODIES['attach-checking'] = with_att(f'<span class="att att--wait">{CLIP}clinic-map.pdf, checking for viruses…</span>')
BODIES['attach-ready'] = with_att(f'<a class="att" href="#">{CLIP}clinic-map.pdf</a> (1.2 MB)')
BODIES['attach-unsupported'] = with_att(f'<span class="att att--bad">{ALERT}payslip-guide.pdf</span>')
BODIES['wrong-type'] = with_img(f'<span class="img-box img-box--bad" role="img" aria-label="flu-poster.png, not a real PNG">{ALERT}flu-poster.png</span>')
BODIES['not-yours'] = with_att(f'<span class="att att--bad">{ALERT}clinic-map.pdf</span>')


def by_look(table, wrap):
    groups = {}
    for s in STATES:
        groups.setdefault(table[s], []).append(s)
    return ''.join(wrap(h, sts) for h, sts in groups.items())


import re as _re
_ATT = tb('Attach file', CLIP, extra=' aria-haspopup="dialog"')
TOOLBARS = {k: _re.sub(r'(<button class="tb"[^>]*aria-label="Image"[^>]*>.*?</button>)', lambda m: m[1] + _ATT, v, count=1) for k, v in TOOLBARS.items()}
toolbars = by_look(TOOLBARS, lambda h, sts: f'<div class="tbwrap" data-show="{" ".join(sts)}">{h}</div>')
BAD_ATTRS = ' aria-describedby="msg-flag-message" aria-invalid="true"'
DROP = '<div class="dropzone" aria-hidden="true"><p>Drop to upload flu-poster.png</p></div>'


def body_block(h, sts):
    show = ' '.join(sts)
    if sts == ['editor-loading']:
        return f'<div class="editor editor--idle" data-show="{show}" role="textbox" aria-multiline="true" aria-label="Message" tabindex="0">{h}</div>'
    bad = BAD_ATTRS if sts[0] in REJECTED else ''
    drop = ' editor--drop' if sts == ['drop'] else ''
    return f'<div class="editor{drop}" data-show="{show}" role="textbox" aria-multiline="true" aria-label="Message" contenteditable="true"{bad}>{h}{DROP if drop else ""}</div>'


bodies = by_look(BODIES, body_block)

FLAG = {  # D-134 (4), one copy function in contracts
    'image-flagged': f'Replace the image from evil.example. Images can only come from {HOSTS}, at an address starting with https://.',
    'fallback-flagged': f'Fallbacks work in text only. Remove “|{FB_LINK}” from the link “Book your slot”.',
    'infected': 'flu-poster.png has a virus. It was deleted. Remove it from the message.',
    'scan-failed': 'flu-poster.png couldn’t be checked for viruses. Remove it and upload it again.',
    'attach-unsupported': 'payslip-guide.pdf couldn’t be checked for viruses, so it can’t be used. Password-protected files can’t be checked. Remove it from the message.',
    'attach-type': 'clinic-map.zip can’t be attached. <a class="link" href="#">See the file types you can attach</a>',
    'attach-limit': 'You’ve reached today’s limit of 20 attachments or 1 GB. Try again tomorrow.',
    'wrong-type': 'flu-poster.png isn’t really a PNG. Remove it and upload the real file.',
    'not-yours': 'clinic-map.pdf isn’t a file you uploaded. Remove it and upload your own copy.',
    'attach-big': 'site-video.mp4 is 64 MB. Attachments can be up to 50 MB.',
}
flags = '\n        '.join(f'<p class="row-err body-err" id="msg-flag-message" tabindex="-1" data-show="{s}">{WARN}<span>{t}</span></p>' for s, t in FLAG.items())

SAVED = f'<span class="muted saved">{CHECK}Saved</span>'
LIVE = ' '.join(s for s in STATES if s not in REJECTED and s not in WAITING)
WAIT_WHY = ''.join(f'<p class="tool__line why" id="send-wait-{k}" data-show="{k}">Wait for the virus check on {v}.</p>' for k, v in WAITING.items())
HEADER_ROWS = f'''<section class="hf" id="sec-from" tabindex="-1" aria-label="From"><div class="hf__row"><h2 class="hf__label">From</h2><div class="hf__value"><strong>Ministry of Health via Postman</strong> <span class="muted">Replies go to officer@example.gov.sg</span><label class="check bcc"><input type="checkbox">Email me a copy when sending starts</label></div><div class="hf__act"><button class="btn btn--sm" type="button">Edit sender</button></div></div></section>
      <section class="hf" id="sec-to" tabindex="-1" aria-label="To"><div class="hf__row"><h2 class="hf__label">To</h2><div class="hf__value"><span class="pill"><strong>4,812 recipients</strong> from flu-oct.csv</span></div><div class="hf__act"><a class="btn btn--sm" href="recipients.html#review">Review</a><a class="btn btn--sm" href="recipients.html#upload-replace">Upload a different file</a></div></div></section>'''


def fr(fid, label, hint='', err='', value='', extra='', typ='text'):
    """A dialog field: label, hint, the error above the input (DESIGN.md Inputs), then the input."""
    d = ' '.join(x for x in [hint and f'{fid}-hint', err and f'{fid}-err'] if x)
    inv = ' aria-invalid="true"' if err else ''
    return (f'<div class="field-row"><label for="{fid}">{label}</label>' + (f'<p class="hint" id="{fid}-hint">{hint}</p>' if hint else '') +
            (f'<p class="err" id="{fid}-err">{ALERT}<span>{err}</span></p>' if err else '') +
            f'<input class="input" id="{fid}" type="{typ}" value="{value}"' + (f' aria-describedby="{d}"' if d else '') + f'{inv}{extra}></div>')


def dialog(states, title, submit, body, extra=''):
    return f'''<div class="scrim" data-show="{states}">
  <section class="sheet sheet--narrow sheet--rte" role="dialog" aria-modal="true" aria-labelledby="rte-dialog-title-{states.split()[0]}">
    <header><h2 class="title" id="rte-dialog-title-{states.split()[0]}">{title}</h2></header>
    <div class="sheet__body">{body}</div>
    <div class="sheet__foot"><div class="end">{extra}<button class="btn" type="button">Cancel</button><button class="btn btn--primary" type="submit">{submit}</button></div></div>
  </section>
</div>'''


UPLOAD_HINT = 'From file.go.gov.sg or another allowed site'
ALT_HINT = 'What the image shows, for people who can’t see it'
LINK_HINT = 'A web address or a field'
SRC = 'https://file.go.gov.sg/flu-poster-2026.png'


def image(state, src='', src_err='', alt='', alt_err='', decorative=False, file='', file_err=''):
    altf = fr(f'rte-alt-{state}', 'Alt text', ALT_HINT, alt_err, alt, ' aria-disabled="true" readonly' if decorative else '')
    desc = f' aria-describedby="up-err-{state}"' if file_err else ''
    up = (f'<p class="filed">{CHECK}<span><strong>{file}</strong>, 820 KB</span> <button class="link" type="button">Choose a different image</button></p>' if file else
          (f'<p class="err" id="up-err-{state}" role="alert">{ALERT}<span>{file_err}</span></p>' if file_err else '') +
          f'<div class="zone"><p>Drag an image here, or</p><button class="btn btn--sm" type="button"{desc}>Choose image</button><p class="muted">PNG, JPEG or GIF, up to 5 MB</p></div>')
    url = f'<details class="by-url"{" open" if src else ""}><summary>Use an image address instead</summary>' + fr(f'rte-src-{state}', 'Image address', UPLOAD_HINT, src_err, src, '', 'url') + '</details>'
    return dialog(state, 'Add image', 'Insert image',
                  '<div class="field-row"><span class="lbl">Image</span>' + up + '</div>' + (url if not file else '') + altf +
                  f'<label class="check"><input type="checkbox" id="rte-dec-{state}"{" checked" if decorative else ""}>The image is decorative (no alt text)</label>' +
                  fr(f'rte-ilink-{state}', 'Link to (optional)', LINK_HINT))


DIALOGS = ''.join([
    dialog('link-add', 'Add link', 'Insert link', fr('rte-text', 'Link text', 'Leave blank to show the address', value='', extra=' autofocus') + fr('rte-url', 'Web address', 'Or a field, such as {{link}}')),
    dialog('link-edit', 'Edit link', 'Save link', fr('rte-url-e', 'Web address', 'Or a field, such as {{link}}', value='https://www.healthhub.sg') +
           '<p><button class="btn btn--sm" type="button">Remove link</button></p>'),
    dialog('link-error', 'Add link', 'Insert link', fr('rte-text-x', 'Link text', 'Leave blank to show the address', value='HealthHub') + fr('rte-url-x', 'Web address', 'Or a field, such as {{link}}', 'Enter a web address or a field.')),
    dialog('link-fallback', 'Add link', 'Insert link', fr('rte-text-f', 'Link text', 'Leave blank to show the address', value='Book your slot') + fr('rte-url-f', 'Web address', 'Or a field, such as {{link}}', 'Fallbacks work in text only. Remove “|https://go.gov.sg/flu” from the address.', '{{booking_link|https://go.gov.sg/flu}}')),
    image('image-add'),
    image('image-chosen', alt='Flu jab poster', file='flu-poster.png'),
    image('image-big', file_err='flu-poster.png is 7.2 MB. Images can be up to 5 MB.'),
    image('image-type', file_err='flu-poster.webp isn’t a PNG, JPEG or GIF.'),
    image('image-limit', file_err='You’ve uploaded 100 images today, the most for one day. Try again tomorrow, or use an image address.'),
    image('image-fallback', '{{poster|https://file.go.gov.sg/flu-poster-2026.png}}', 'Fallbacks work in text only. Remove “|https://file.go.gov.sg/flu-poster-2026.png” from the address.', 'Flu jab poster'),
    image('image-host', 'https://evil.example/poster.png', f'This image is on evil.example. Images can only come from {HOSTS}.', 'Flu jab poster'),
    image('image-format', 'flu-poster.png', 'Enter the full image address, starting with https://.', 'Flu jab poster'),
    image('image-alt', SRC, '', '', 'Describe the image, or tick “The image is decorative”.'),
    image('image-decorative', SRC, decorative=True),
    dialog('table-add', 'Add table', 'Insert table', fr('rte-rows', 'Rows', '1 to 20', value='3', typ='number', extra=' autofocus') + fr('rte-cols', 'Columns', '1 to 20', value='3', typ='number') +
           '<label class="check"><input type="checkbox">First row is a header row</label>'),
    dialog('table-error', 'Add table', 'Insert table', fr('rte-rows-x', 'Rows', '1 to 20', 'Enter a number from 1 to 20.', '30', typ='number') + fr('rte-cols-x', 'Columns', '1 to 20', value='3', typ='number') +
           '<label class="check"><input type="checkbox">First row is a header row</label>'),
])
DIALOG_STATES = [s for s in STATES if s.split('-')[0] in ('link', 'image', 'table')]

body = f'''<main id="main" class="container"{{inert_main}}>
  <a class="back link" href="list.html">Back to campaigns</a>
  <div class="desk">
  <article class="letter" aria-labelledby="camp-h">
    <header class="letter__bar">
      <div class="letter__title"><h1 id="camp-h">Flu jab reminder, Oct 2026</h1><p class="stamp stamp--badge"><span class="visually-hidden">Status: </span>Draft</p></div>
      <p class="letter__meta">{SAVED} <button class="btn btn--quiet btn--sm" type="button">Rename</button></p>
      <div class="letter__tools">
        <div class="tool__row">
          <a class="btn" href="preview-test.html#preview" aria-describedby="test-line">{EYE}Preview and test</a>
          <button class="btn btn--primary" type="button" aria-describedby="send-hint" data-show="{LIVE}">{PLANE}Send</button>
          <button class="btn btn--primary" type="button" aria-disabled="true" aria-describedby="send-why" data-show="{' '.join(REJECTED)}">{PLANE}Send</button>
          {''.join(f'<button class="btn btn--primary" type="button" aria-disabled="true" aria-describedby="send-wait-{k}" data-show="{k}">{PLANE}Send</button>' for k in WAITING)}
        </div>
        <p class="visually-hidden" id="send-hint" data-show="{LIVE}">You’ll see a summary before anything is sent.</p>
        <p class="tool__line why" id="send-why" data-show="{' '.join(REJECTED)}">Fix the flagged section first: Message.</p>
        {WAIT_WHY}
        <p class="tool__line" id="test-line">No test sent yet. Recommended.</p>
      </div>
    </header>
    <div class="fields">
      {HEADER_ROWS}
      <div class="msg" id="sec-message" tabindex="-1" role="group" aria-label="Message">
        {subject}
        {toolbars}
        {flags}
        {bodies}
      </div>
    </div>
  </article>
  </div>
</main>
{DIALOGS}'''

CSS = v4.CSS + '''
  /* Content colours, not ours: the officer's text palette (RichTextEditor.tsx COLOURS) and legacy's stored table border (word-paste.ts:13) */
  :root { ''' + ' '.join(f"--officer-{n.lower().replace(' ', '-')}: {c};" for n, c in COLOURS) + ''' --stored-table-rule: #b5c4ff; }
  /* UX-52: editor states. Live and idle toolbars share sizes (16 px icons, 400 weight, navy Insert field), so nothing moves when it wakes */
  .tb-item { position: relative; display: inline-flex; }
  .tip--left { left: 0; right: auto; }
  .tb[data-focus] { outline: 2px solid var(--color-focus); outline-offset: 1px; }
  .menu--left { left: 0; right: auto; }
  .menu [role^=menuitem] { display: flex; align-items: center; gap: var(--space-xs); }
  .menu [role^=menuitem] .icon { margin-left: auto; }
  .menu [aria-checked=true] { font-weight: 600; color: var(--color-accent); }
  .swatch { width: 16px; height: 16px; border-radius: 4px; border: var(--rule-hair) solid var(--color-rule-2); flex: none; }
  .tb-group { flex-basis: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2xs); margin-top: var(--space-2xs); padding-top: var(--space-xs); border-top: var(--rule-hair) solid var(--color-rule); }
  .tb-group__lbl { font-size: var(--text-sm); font-weight: 600; color: var(--color-muted); margin-right: var(--space-2xs); }
  .mtable { border-collapse: collapse; margin: 0 0 var(--space-sm); }
  .mtable th, .mtable td { border: 1px solid var(--stored-table-rule); padding: var(--space-2xs) var(--space-xs); text-align: left; vertical-align: top; }
  .mtable tr:nth-child(2) td:first-child { background: var(--color-accent-soft); }
  .img-box--bad { display: inline-flex; gap: var(--space-xs); width: auto; height: 6rem; padding: 0 var(--space-lg); color: var(--color-bad); background: var(--color-bad-soft); border: 1.5px dashed var(--color-bad); font-weight: 600; }
  .img-box--bad .icon { width: 16px; height: 16px; }
  /* UX-72: uploads. A placeholder of the image's size until it's clean (its URL answers 403 till then, SA-67 §5) */
  .img-box--wait { display: inline-grid; align-content: center; gap: var(--space-xs); width: 20rem; height: 10rem; padding: var(--space-md); text-align: center; border: 1.5px dashed var(--color-rule-2); color: var(--color-ink-2); }
  .img-box .bar { display: block; height: 6px; border-radius: 3px; background: var(--color-rule); overflow: hidden; } .img-box .bar span { display: block; height: 100%; background: var(--color-accent); }
  .att { display: inline-flex; align-items: center; gap: var(--space-2xs); font-weight: 600; }
  a.att { color: var(--color-accent); text-decoration: underline; text-underline-offset: 0.2em; }
  .att--wait { color: var(--color-ink-2); font-weight: 400; }
  .att--bad { color: var(--color-bad); background: var(--color-bad-soft); border: 1.5px dashed var(--color-bad); border-radius: 4px; padding: 0 var(--space-2xs); }
  .editor--drop { position: relative; }
  .dropzone { position: absolute; inset: var(--space-xs); display: grid; place-items: center; border: 2px dashed var(--color-accent); border-radius: var(--radius-card); background: color-mix(in srgb, var(--color-accent-soft) 85%, transparent); color: var(--color-accent); font-weight: 600; font-size: var(--text-lg); text-align: center; padding: var(--space-md); }
  .bcc { display: flex; min-height: 32px; margin-top: var(--space-2xs); font-size: var(--text-sm); }
  .zone { display: grid; justify-items: center; gap: var(--space-2xs); padding: var(--space-md); border: 2px dashed var(--color-rule-2); border-radius: var(--radius-card); background: var(--color-paper-2); }
  .zone p { margin: 0; }
  .lbl { font-weight: 600; }
  .filed { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs); } .filed .icon { color: var(--color-ok); }
  .by-url summary { cursor: pointer; color: var(--color-accent); font-weight: 600; }
  .by-url[open] summary { margin-bottom: var(--space-xs); }
  .field .fb { font-weight: 400; }
  .bad-link { color: var(--color-bad); text-decoration: underline wavy var(--color-bad); text-underline-offset: 0.2em; background: var(--color-bad-soft); font-weight: 600; }
  /* The editor's dialogs: a native <dialog> (focus return keeps the caret), drawn as the app's sheet */
  .sheet--rte { animation: sheet-in var(--dur-short) var(--ease-out); }
  @keyframes sheet-in { from { opacity: 0; transform: translateY(8px); } }
  .sheet--rte .sheet__body { gap: var(--space-md); }
  .sheet--rte .field-row .err { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); }
  .sheet--rte .field-row .err .icon { margin-top: var(--space-3xs); }
  .input[readonly] { background: var(--color-paper-3); }
  @media (max-width: 40rem) { .sheet__foot .end { width: 100%; } }'''

page('editor.html', 'Flu jab reminder, Oct 2026', 'The message editor (UX-52): toolbar states, the link, image and table dialogs, and a flagged image from a host outside the allow-list (S-033, D-134).', STATES, 'toolbar',
     body.replace('{inert_main}', ''), CSS)
# Dialog states: the page behind is inert, as showModal() makes it.
h = open(OUT + 'editor.html').read()
h = h.replace('<main id="main" class="container">', '<main id="main" class="container" data-inert-in="' + ' '.join(DIALOG_STATES) + '">')
h = h.replace("document.body.dataset.state = s;", "document.body.dataset.state = s;\n  document.querySelectorAll('[data-inert-in]').forEach((e) => { e.inert = e.dataset.inertIn.split(' ').includes(s); });")
open(OUT + 'editor.html', 'w').write(h)

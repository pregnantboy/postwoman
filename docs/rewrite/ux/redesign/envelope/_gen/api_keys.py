"""API keys (UX-64; S-080, F-70, J12, SA-61 §3). Legacy: `legacy/frontend/src/components/dashboard/settings/api-key/ApiKey.tsx`
(list, delete confirm), `CreateUpdateModal.tsx` (label and contacts), `CopyModal.tsx` (shown once)."""
from common import *

STATES = ['full', 'loading', 'error', 'empty', 'create', 'create-error', 'create-busy', 'created', 'created-copied', 'copy-failed', 'created-unticked',
          'created-ticked', 'edit', 'edit-error', 'delete', 'delete-busy']
DIALOGS = ' '.join(STATES[4:])
SHOWN = 'created created-copied copy-failed created-unticked created-ticked'
PLUS = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>'
TRASH = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>'
COPY = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="5" y="5" width="8.5" height="8.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3 10.5V3a.5.5 0 0 1 .5-.5H11" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'
KEY = 'pw_3f9a1c07be52d4e8_8c1e5f0a7b3d29e6c4f18a0b7d6e3c925f4a1b8e0d7c6f3a29b5e4d1c8a7f0e3b6d2'

KEYS = [
    ('Clinic appointments system, production', '3b6d2', 'warn', 'Expires in 12 days', '1 Dec 2026', '2 minutes ago', 'it-ops@example.gov.sg, vendor-support@example.com'),
    ('Clinic appointments system, staging', '4e8a1', '', 'Expires 14 Apr 2027', '14 Apr 2027', 'Yesterday, 4:12 pm SGT', 'it-ops@example.gov.sg'),
    ('Vaccination receipts', 'c09d3', '', 'Expires 2 May 2027', '2 May 2027', 'Never', 'officer@example.gov.sg'),
    ('Old receipts integration', '71fa0', 'bad', 'Expired 3 Oct 2026', '3 Oct 2026', 'Fri 2 Oct 2026, 11:58 pm SGT', 'officer@example.gov.sg'),
]


def badge(cls, text):
    icon = WARN if cls else ''
    return f'<span class="chip{" chip--warn" if cls == "warn" else ""}{" chip--bad" if cls == "bad" else ""}">{icon}{text}</span>'


rows = ''.join(f'''
          <tr role="row"><th scope="row" role="rowheader">{l}</th><td role="cell"><span class="pfx">Key </span><code>pw_…{f}</code></td><td role="cell"><span class="pfx">Expiry </span>{badge(c, t)}</td><td role="cell" class="muted"><span class="pfx">Last used </span>{u}</td><td role="cell" class="contacts"><span class="pfx">Contacts </span>{m.replace(', ', '<br>')}</td>
            <td role="cell" class="acts"><button class="btn btn--sm" type="button">Edit<span class="visually-hidden"> contacts for {l}</span></button><button class="btn btn--sm btn--quiet danger" type="button">{TRASH}Delete<span class="visually-hidden"> {l}</span></button></td></tr>''' for l, f, c, t, d, u, m in KEYS)
skel = ''.join('<tr aria-hidden="true"><td class="wide"><span class="sk" style="width: 70%"></span></td><td><span class="sk" style="width: 5rem"></span></td><td><span class="sk" style="width: 8rem"></span></td><td><span class="sk" style="width: 8rem"></span></td><td><span class="sk" style="width: 10rem"></span></td><td></td></tr>' for _ in range(3))
LIST = 'full ' + DIALOGS

body = f'''<main id="main" class="container">
  <div class="page-head">
    <h1>API keys</h1>
    <button class="btn btn--primary btn--lg" type="button" data-hide="empty">{PLUS}Create an API key</button>
  </div>
  <p class="lede" data-hide="empty">An API key lets one of your agency’s systems send email through Postman, like a receipt or a one-time password. Each key works for 6 months. <a class="link" href="#">Read the API guide</a></p>
  <p class="muted cap" data-show="loading" role="status">Loading your API keys…</p>
  <div class="note note--warn" data-show="{LIST}">{WARN}<p>1 key expires in 12 days: <strong>Clinic appointments system, production</strong>. Create a new key, switch your system to it, then delete the old one.</p></div>
  <div class="table-card" data-show="{LIST} loading">
    <table class="tbl" role="table" aria-label="Your API keys">
      <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Label</th><th scope="col" role="columnheader">Key</th><th scope="col" role="columnheader">Expiry</th><th scope="col" role="columnheader">Last used</th><th scope="col" role="columnheader">Contacts</th><th scope="col" role="columnheader"><span class="visually-hidden">Actions</span></th></tr></thead>
      <tbody role="rowgroup" data-show="{LIST}">{rows}
      </tbody>
      <tbody data-show="loading">{skel}</tbody>
    </table>
  </div>
  <p class="muted small" data-show="{LIST}">Postman shows only the last 5 characters of a key. Keep the whole key in your system’s secrets store.</p>
  <div class="note note--error" role="alert" data-show="error">{WARN}<div><p>We couldn’t load your API keys. Check your connection and try again.</p><button class="btn btn--sm" type="button">Try again</button></div></div>
  <section class="first" data-show="empty" aria-labelledby="first-h">
    <div class="envelope envelope--blank" aria-hidden="true"><p class="stamp stamp--mark">{MARK}</p></div>
    <div>
      <h2 id="first-h">Send email from your agency’s systems</h2>
      <p>An API key lets a system, like an appointments or payments system, send email through Postman without anyone signing in. Each key works for 6 months; this page warns you when one is about to expire.</p>
      <p>You only need one if a developer or vendor has asked for it. <a class="link" href="#">Read the API guide</a></p>
      <button class="btn btn--primary btn--lg" type="button">{PLUS}Create an API key</button>
    </div>
  </section>
</main>

<div class="scrim" data-show="create create-error create-busy edit edit-error">
  <section class="sheet sheet--narrow" role="dialog" aria-modal="true" aria-labelledby="ck-h">
    <header><h2 class="title" id="ck-h"><span data-show="create create-error create-busy">Create an API key</span><span data-show="edit edit-error">Edit contacts</span></h2>
      <p data-show="edit edit-error">Clinic appointments system, production</p></header>
    <form class="sheet__body" action="#" novalidate>
      <div class="field-row" data-show="create create-error create-busy">
        <label for="kl">Label</label>
        <p class="hint" id="kl-hint">So you can tell your keys apart. Name the system and where it runs, like “Clinic appointments system, production”.</p>
        <p class="err" id="kl-err" data-show="create-error">Enter a label.</p>
        <input class="input" id="kl" maxlength="255" aria-describedby="kl-hint" value="Clinic appointments system, production" data-hide="create-error">
        <input class="input" aria-label="Label" aria-invalid="true" aria-describedby="kl-hint kl-err" value="" data-show="create-error">
      </div>
      <div class="field-row">
        <label for="kc">Contacts</label>
        <p class="hint" id="kc-hint">Who looks after the system that uses this key: one email address per line, up to 10. Postman contacts them about this key.</p>
        <p class="err" id="kc-err" data-show="create-error edit-error">“vendor-support@example” isn’t a valid email address. Use the format name@example.com.</p>
        <textarea class="input" id="kc" rows="3" aria-describedby="kc-hint" data-hide="create-error edit-error">it-ops@example.gov.sg
vendor-support@example.com</textarea>
        <textarea class="input" rows="3" aria-label="Contacts" aria-invalid="true" aria-describedby="kc-hint kc-err" data-show="create-error edit-error">it-ops@example.gov.sg
vendor-support@example</textarea>
      </div>
    </form>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button" data-hide="create-busy">Cancel</button><button class="btn btn--lg" type="button" aria-disabled="true" data-show="create-busy">Cancel</button>
      <button class="btn btn--primary btn--lg" type="submit" data-show="create create-error">Create key</button>
      <button class="btn btn--primary btn--lg" type="submit" aria-disabled="true" data-show="create-busy">{SPIN}Creating…</button>
      <button class="btn btn--primary btn--lg" type="submit" data-show="edit edit-error">Save</button></div></div>
  </section>
</div>

<div class="scrim" data-show="{SHOWN}">
  <section class="sheet" role="alertdialog" aria-modal="true" aria-labelledby="sk-h" aria-describedby="sk-d">
    <header><h2 class="title" id="sk-h">Copy your new API key</h2><p>Clinic appointments system, production. Works until 19 May 2027.</p></header>
    <div class="sheet__body">
      <div class="note note--warn" id="sk-d">{WARN}<p><strong>This is the only time you’ll see this key.</strong> Put it in your system’s secrets store now, or give it to your developer through a safe channel. Don’t send it by email or chat. If you lose it, create a new key and delete this one.</p></div>
      <div class="field-row">
        <label for="kv">API key</label>
        <div class="keybox"><textarea class="input mono keyval" id="kv" readonly rows="2" spellcheck="false" autocomplete="off" autocorrect="off">{KEY}</textarea>
          <button class="btn" type="button" data-hide="created-copied created-ticked">{COPY}Copy key</button><button class="btn" type="button" data-show="created-copied created-ticked">{CHECK}Copied</button></div>
        <p class="status-line" role="status" data-show="created-copied">Copied to your clipboard.</p>
        <p class="status-line status-line--warn" role="status" data-show="copy-failed">Couldn’t copy. The key is selected: press Ctrl+C (⌘C on a Mac).</p>
      </div>
      <div class="gate">
        <p class="err" id="tick-err" data-show="created-unticked">Tick the box to show you’ve saved the key.</p>
        <label class="check"><input type="checkbox" data-hide="created-ticked created-unticked"><input type="checkbox" checked data-show="created-ticked"><input type="checkbox" aria-invalid="true" aria-describedby="tick-err" data-show="created-unticked"> I’ve saved this key somewhere safe</label>
      </div>
    </div>
    <div class="sheet__foot"><div class="end">
      <button class="btn btn--primary btn--lg" type="button" aria-disabled="true" aria-describedby="done-why" data-hide="created-ticked">Done</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="created-ticked">Done</button>
      <p class="visually-hidden" id="done-why" data-hide="created-ticked">Tick the box to continue.</p></div></div>
  </section>
</div>

<div class="scrim" data-show="delete delete-busy">
  <section class="sheet sheet--narrow" role="alertdialog" aria-modal="true" aria-labelledby="dk-h" aria-describedby="dk-d">
    <header><h2 class="title" id="dk-h">Delete “Clinic appointments system, production”?</h2></header>
    <div class="sheet__body" id="dk-d">
      <p><strong>It was last used 2 minutes ago.</strong> A system using this key stops being able to send email as soon as you delete it. You can’t undo this.</p>
      <p>To swap keys without a gap, create a new key, switch the system to it, then delete this one.</p>
    </div>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button" data-show="delete">Keep the key</button><button class="btn btn--lg" type="button" aria-disabled="true" data-show="delete-busy">Keep the key</button>
      <button class="btn btn--primary btn--lg btn--danger" type="button" data-show="delete">{TRASH}Delete key</button>
      <button class="btn btn--primary btn--lg btn--danger" type="button" aria-disabled="true" data-show="delete-busy">{SPIN}Deleting…</button></div></div>
  </section>
</div>
<script>if ('{DIALOGS}'.split(' ').includes(location.hash.slice(1))) document.querySelector('main').inert = true;</script>'''

css = '''  .lede { max-width: 72ch; color: var(--color-ink-2); margin: calc(-1 * var(--space-sm)) 0 var(--space-lg); }
  .cap { margin-bottom: var(--space-xs); font-size: var(--text-sm); }
  .note { margin-bottom: var(--space-md); }
  .tbl tbody th { font-weight: 600; }
  .tbl td { font-size: var(--text-sm); vertical-align: top; }
  .tbl code, .mono { font-family: ui-monospace, Menlo, monospace; }
  .tbl code { font-size: var(--text-sm); }
  .contacts, .tbl code, .tbl .chip { white-space: nowrap; }
  .tbl tbody th { min-width: 10rem; }
  .acts { white-space: nowrap; text-align: right; }
  .acts .btn + .btn { margin-left: var(--space-2xs); }
  .chip--bad { background: var(--color-bad-soft); border-color: var(--color-bad-rule); color: var(--color-bad); }
  .danger { color: var(--color-bad); }
  .btn--danger { background: var(--color-bad); border-color: var(--color-bad); }
  .small { font-size: var(--text-sm); margin-top: var(--space-xs); }
  .pfx { display: none; }
  .sk { display: inline-block; height: 0.9em; border-radius: 4px; background: var(--color-paper-3); vertical-align: middle; }
  .first { display: grid; grid-template-columns: 22rem minmax(0, 1fr); gap: var(--space-2xl); align-items: center; margin-top: var(--space-xl); max-width: 60rem; }
  .first h2 { font-size: var(--text-2xl); margin-bottom: var(--space-xs); }
  .first p { margin-bottom: var(--space-md); color: var(--color-ink-2); max-width: 60ch; }
  .envelope--blank { height: 14rem; padding: var(--space-md); justify-items: end; grid-template-columns: 1fr; }
  .envelope--blank .stamp { transform: rotate(4deg); }
  .stamp--mark .mark { width: 56px; height: 40px; }
  textarea.input { resize: vertical; font: inherit; }
  .sheet .err { color: var(--color-bad); font-weight: 600; }
  .keybox { display: flex; gap: var(--space-xs); align-items: center; }
  .keybox .input { flex: 1; font-size: var(--text-sm); }
  .keyval { word-break: break-all; resize: none; line-height: 1.5; }
  .status-line { color: var(--color-ok); font-size: var(--text-sm); font-weight: 600; }
  .status-line--warn { color: var(--color-warn); }
  body[data-state=copy-failed] .keyval { background: var(--color-accent-soft); outline: 2px solid var(--color-focus); }
  .gate { display: grid; gap: var(--space-xs); padding: var(--space-md); border-radius: var(--radius-card); background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); }
  .check { display: flex; gap: var(--space-xs); align-items: center; font-weight: 600; }
  .check input { accent-color: var(--color-accent); width: 20px; height: 20px; margin: 0; }
  @media (max-width: 40rem) {
    .pfx { display: inline; color: var(--color-muted); }
    .first { grid-template-columns: minmax(0, 1fr); gap: var(--space-md); } .envelope--blank { height: 9rem; }
    .table-card .tbl tr { grid-template-columns: minmax(0, 1fr); padding-block: var(--space-xs); } .table-card .tbl td, .table-card .tbl tbody th { grid-column: 1; grid-row: auto; }
    .acts { text-align: left; white-space: normal; } .contacts { white-space: normal; overflow-wrap: anywhere; } .tbl tbody th { min-width: 0; }
    .keybox { flex-direction: column; align-items: stretch; }
  }'''

page('api-keys.html', 'API keys', 'API keys: the list with each key’s last 5 characters and expiry, create, the copy-once dialog, edit expiry reminders and delete.', STATES, 'full', body, css, current='keys')

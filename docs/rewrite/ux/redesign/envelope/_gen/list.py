from common import *
CLOCK = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'
# UX-72 (S-022, SA-68): each row's Actions menu with Duplicate and Delete. Rename stays on the campaign and status pages (one path).
ACT = ['menu', 'menu-locked', 'menu-stopping', 'dup', 'dup-singpass', 'delete', 'delete-sent', 'delete-stopped', 'delete-failed', 'deleted']
F = 'full create create-error create-busy ' + ' '.join(ACT)
DOTS = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.5" cy="8" r="1.3" fill="currentColor"/><circle cx="8" cy="8" r="1.3" fill="currentColor"/><circle cx="12.5" cy="8" r="1.3" fill="currentColor"/></svg>'

ROWS = [
    ('Flu jab reminder, Oct 2026', '<span class="chip">Draft</span>', 'Fri 30 Oct 2026, 10:12 am SGT', 'Not sent'),
    ('Polling day notice', f'<span class="chip chip--live">{SEND}Sending</span>', 'Thu 29 Oct 2026, 11:20 am SGT', 'Started Fri 30 Oct, 8:00 am SGT'),
    ('School term letter', f'<span class="chip chip--warn">{WARN}Sent with problems</span>', 'Mon 26 Oct 2026, 2:15 pm SGT', 'Mon 26 Oct 2026, 5:00 pm SGT'),
    ('Flu jab reminder, Sep 2026', f'<span class="chip chip--ok">{CHECK}Sent</span>', 'Mon 14 Sep 2026, 4:40 pm SGT', 'Tue 15 Sep 2026, 8:00 am SGT'),
    ('Flu clinic change, Sep', f'<span class="chip chip--ok">{CHECK}Sent</span>', 'Tue 15 Sep 2026, 9:12 am SGT', 'Tue 15 Sep 2026, 9:30 am SGT'),
    ('Flu jab reminder, Nov 2026', '<span class="chip chip--live">Scheduled</span>', 'Thu 19 Nov 2026, 10:40 am SGT', 'Starts Fri 20 Nov, 9:00 am SGT'),
    ('Library card renewal', f'<span class="chip chip--ok">{CHECK}Sent</span>', 'Tue 8 Sep 2026, 10:20 am SGT', 'Tue 8 Sep 2026, 2:00 pm SGT'),
    ('Polling station change', '<span class="chip chip--live">Stopping</span>', 'Mon 7 Sep 2026, 4:12 pm SGT', 'Started Mon 7 Sep, 6:30 pm SGT'),
    ('Dengue cluster alert, Aug', f'<span class="chip chip--ok">{CHECK}Sent</span>', 'Fri 28 Aug 2026, 9:05 am SGT', 'Fri 28 Aug 2026, 11:00 am SGT'),
    ('Pre-school registration', '<span class="chip">Draft</span>', 'Wed 26 Aug 2026, 3:40 pm SGT', 'Not sent'),
]
MENU = '''<ul class="menu" role="menu" aria-label="Actions for {n}"{show}><li role="none"><button role="menuitem" type="button" class="is-active">Duplicate</button></li><li role="none"><button role="menuitem" type="button"{off}>Delete</button></li>{why}</ul>'''
EXP = ' aria-expanded="true"'
def acts(i, n):
    m = ''
    if i == 0:
        m = MENU.format(n=n, show=' data-show="menu"', off='', why='')
    if i == 1:
        m = MENU.format(n=n, show=' data-show="menu-locked"', off=' aria-disabled="true" aria-describedby="why-del"', why='<li role="none" class="menu__why" id="why-del">Stop sending first.</li>')
    if i == 7:
        m = MENU.format(n=n, show=' data-show="menu-stopping"', off=' aria-disabled="true" aria-describedby="why-stop"', why='<li role="none" class="menu__why" id="why-stop">Stopping. Try again in a moment.</li>')
    return f'<td role="cell" class="acts"><span class="act-wrap"><button class="btn btn--sm btn--icon" type="button" aria-haspopup="menu" aria-label="Actions for {n}"{EXP if m else ""}>{DOTS}</button>{m}</span></td>'
rows = ''.join(f'''
          <tr role="row"{' data-hide="deleted"' if i == 0 else ''}><th scope="row" role="rowheader"><a class="link" href="{'status.html#scheduled' if 'Nov' in n else 'campaign.html'}">{n}</a></th><td role="cell">{st}</td><td role="cell" class="muted"><span class="pfx">Created </span>{c}</td><td role="cell" class="muted">{'' if s.startswith(('Not', 'Started', 'Starts')) else '<span class="pfx">Sent </span>'}{s}</td>{acts(i, n)}</tr>''' for i, (n, st, c, s) in enumerate(ROWS))
skel = ''.join('<tr aria-hidden="true"><td class="wide"><span class="sk" style="width: 60%"></span></td><td><span class="sk" style="width: 5rem"></span></td><td><span class="sk" style="width: 12rem"></span></td><td><span class="sk" style="width: 10rem"></span></td><td></td></tr>' for _ in range(5))

CREATE = '''<div class="scrim" data-show="create create-error create-busy">
  <section class="sheet sheet--narrow" role="dialog" aria-modal="true" aria-labelledby="create-h">
    <header><h2 class="title" id="create-h">Create a campaign</h2></header>
    <form class="sheet__body" action="#" novalidate>
      <div class="field-row">
        <label for="cname">Campaign name</label>
        <p class="hint" id="cname-hint">Only you see this.</p>
        <p class="err" id="cname-err" data-show="create-error">Enter a campaign name.</p>
        <input class="input" id="cname" aria-describedby="cname-hint" data-hide="create-error" value="Flu jab reminder, Oct 2026">
        <input class="input" aria-invalid="true" aria-describedby="cname-hint cname-err" data-show="create-error" aria-label="Campaign name" value="">
      </div>
    </form>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Cancel</button>
      <button class="btn btn--primary btn--lg" type="submit" data-hide="create-busy">Create campaign</button>
      <button class="btn btn--primary btn--lg" type="submit" aria-disabled="true" data-show="create-busy">''' + SPIN + '''Creating…</button></div></div>
  </section>
</div>
</div>'''

DUP = ''.join(f'''<div class="scrim" data-show="{st}">
  <section class="sheet sheet--narrow" role="dialog" aria-modal="true" aria-labelledby="dup-h-{st}">
    <header><h2 class="title" id="dup-h-{st}">Duplicate campaign</h2></header>
    <div class="sheet__body">
      <div class="field-row"><label for="dn-{st}">Name of the copy</label><input class="input" id="dn-{st}" value="Copy of {name}"></div>
      <dl class="facts"><dt>Copied</dt><dd>Sender, subject, preview text and message{extra}</dd><dt>Not copied</dt><dd>{notc}</dd></dl>
    </div>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Cancel</button><button class="btn btn--primary btn--lg" type="submit">Duplicate</button></div></div>
  </section>
</div>''' for st, name, extra, notc in [
    ('dup', 'Flu jab reminder, Oct 2026', '', 'Recipients, schedule and test'),
    # D-204: password-protected email is gone (D-177); a Singpass campaign's private message is stored encrypted per person, but
    # its template never is, so the copy can't carry it
    ('dup-singpass', 'Payslip, Nov 2026', ', and that it’s Singpass-verified', 'Recipients and the private message. Write the private message again in the copy, and upload the file again.')])
DEL_BODY = {
    'delete': ('Flu jab reminder, Oct 2026', 'It’s a draft. You can’t undo this.'),
    'delete-failed': ('Flu jab reminder, Oct 2026', 'It’s a draft. You can’t undo this.'),
    'delete-sent': ('School term letter', 'Its status page and report go. Links in emails already sent, including unsubscribe, keep working. You can’t undo this.'),
    'delete-stopped': ('Polling station change', 'It was stopped with 3,550 recipients not sent to. Once deleted it can’t be resumed. You can’t undo this.'),
}
DEL = ''.join(f'''<div class="scrim" data-show="{st}">
  <section class="sheet sheet--narrow" role="alertdialog" aria-modal="true" aria-labelledby="del-h-{st}" aria-describedby="del-d-{st}">
    <header><h2 class="title" id="del-h-{st}">Delete {n}?</h2></header>
    <div class="sheet__body">
      {'<div class="note note--error" role="alert" tabindex="-1">' + WARN + '<p>We couldn’t delete it. Check your connection and try again.</p></div>' if st == 'delete-failed' else ''}
      <p id="del-d-{st}">{d}</p>
    </div>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Keep campaign</button><button class="btn btn--primary btn--lg btn--danger" type="button">{'Try again' if st == 'delete-failed' else 'Delete campaign'}</button></div></div>
  </section>
</div>''' for st, (n, d) in DEL_BODY.items())
DIALOGS = DUP + DEL

body = f'''<main id="main" class="container" {{}}>
  <div class="page-head">
    <h1>Campaigns</h1>
    <button class="btn btn--primary btn--lg" type="button" data-hide="empty">Create campaign</button>
  </div>

  <div class="tools" data-hide="empty">
    <div class="field-row"><label for="q">Search by campaign name</label><input class="input" id="q" type="search" value="" data-hide="nomatch"><input class="input" type="search" value="flu" aria-label="Search by campaign name" data-show="nomatch"></div>
    <div class="field-row"><label for="st">Status</label><select class="select" id="st"><option>All statuses</option><option>Needs attention</option><option>Draft</option><option>Scheduled</option><option>Sending</option><option>Sent</option></select></div>
    <div class="field-row"><label for="so">Sort by</label><select class="select" id="so"><option>Newest created first</option><option>Oldest created first</option><option>Most recently sent first</option><option>Least recently sent first</option></select></div>
  </div>

  <p class="status-line" role="status" data-show="deleted">{CHECK}<span>Deleted Flu jab reminder, Oct 2026.</span></p>
  <p class="muted cap" id="cap" data-show="{F}">Showing 1 to 10 of 23 campaigns</p>
  <p class="muted cap" data-show="loading" role="status">Loading campaigns…</p>

  <div class="table-card" data-show="{F} loading">
    <table class="tbl" role="table" aria-labelledby="cap">
      <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Name</th><th scope="col" role="columnheader">Status</th><th scope="col" role="columnheader">Created</th><th scope="col" role="columnheader">Sent</th><th scope="col" role="columnheader"><span class="visually-hidden">Actions</span></th></tr></thead>
      <tbody role="rowgroup" data-show="{F}">{rows}
      </tbody>
      <tbody data-show="loading">{skel}</tbody>
    </table>
  </div>
  <nav class="pager" aria-label="Pages of campaigns" data-show="{F}">
    <button class="btn btn--sm" type="button" aria-disabled="true">{PREV}Previous page</button>
    <span>Page 1 of 3</span>
    <button class="btn btn--sm" type="button">Next page{NEXT}</button>
  </nav>

  <div class="note note--error" role="alert" data-show="error">{WARN}<div><p>We couldn’t load your campaigns. Check your connection and try again.</p><button class="btn btn--sm" type="button">Try again</button></div></div>

  <div class="note" data-show="nomatch" role="status">{INFO}<div><p>No campaigns match “flu” with status Sent.</p><button class="link" type="button">Clear search and filter</button></div></div>

  <section class="first" data-show="empty" aria-labelledby="first-h">
    <div class="envelope envelope--blank" aria-hidden="true"><p class="stamp stamp--mark">{MARK}</p></div>
    <div>
      <h2 id="first-h">No campaigns yet</h2>
      <button class="btn btn--primary btn--lg" type="button">Create campaign</button>
    </div>
  </section>
</main>
{CREATE}{DIALOGS}'''

css = '''  .tools { display: grid; grid-template-columns: minmax(0, 24rem) minmax(0, 14rem) minmax(0, 16rem); gap: var(--space-md); margin-bottom: var(--space-md); }
  .tools label { font-weight: 400; font-size: var(--text-sm); color: var(--color-muted); }
  .cap { margin-bottom: var(--space-xs); font-size: var(--text-sm); }
  .tbl tbody th { font-weight: 600; }
  @media (min-width: 40.01rem) { .tbl tbody th { min-width: 13rem; } }
  .tbl tbody th .link { color: var(--color-ink); text-decoration-color: var(--color-rule-2); }
  .tbl tbody th .link:hover { color: var(--color-accent); }
  .tbl td { font-size: var(--text-sm); }
  .pfx { display: none; }
  .acts { width: 1%; text-align: right; } .act-wrap { position: relative; display: inline-block; }
  .btn--icon { padding-inline: var(--space-xs); }
  .menu { position: absolute; right: 0; top: calc(100% + 4px); z-index: 2; min-width: 12rem; list-style: none; margin: 0; padding: var(--space-2xs); background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule-2); border-radius: var(--radius-card); box-shadow: 0 12px 24px -12px var(--color-shadow); text-align: left; }
  .menu button { display: block; width: 100%; text-align: left; min-height: 32px; padding: 0 var(--space-xs); border: 0; border-radius: 4px; background: none; font: inherit; color: var(--color-ink); }
  .menu button.is-active { background: var(--color-accent-soft); color: var(--color-accent); outline: 2px solid var(--color-focus); outline-offset: -2px; }
  .menu button[aria-disabled="true"] { color: var(--color-muted); }
  .menu__why { padding: 0 var(--space-xs) var(--space-2xs); font-size: var(--text-sm); color: var(--color-muted); }
  .facts { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs) var(--space-md); margin: 0; } .facts dt { color: var(--color-muted); } .facts dd { margin: 0; }
  /* Delete is the primary action of its own confirm, danger as lists.html's Delete list */
  .btn--danger { background: var(--color-bad); border-color: var(--color-bad); }
  .status-line { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); margin-bottom: var(--space-sm); } .status-line .icon { color: var(--color-ok); margin-top: var(--space-2xs); }
  .sk { display: inline-block; height: 0.9em; border-radius: 4px; background: var(--color-paper-3); vertical-align: middle; }
  .pager { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-md); margin-top: var(--space-md); color: var(--color-muted); }
  .first { display: grid; grid-template-columns: 22rem minmax(0, 1fr); gap: var(--space-2xl); align-items: center; margin-top: var(--space-xl); max-width: 60rem; }
  .first h2 { font-size: var(--text-2xl); margin-bottom: var(--space-xs); }
  .first p { margin-bottom: var(--space-lg); color: var(--color-ink-2); }
  .envelope--blank { height: 14rem; padding: var(--space-md); justify-items: end; grid-template-columns: 1fr; }
  .envelope--blank .stamp { transform: rotate(4deg); }
  .stamp--mark .mark { width: 56px; height: 40px; }
  @media (max-width: 40rem) { .pfx { display: inline; } .tools, .first { grid-template-columns: minmax(0, 1fr); gap: var(--space-md); } .envelope--blank { height: 9rem; } .tbl tbody th { grid-column: 1; } .tbl td:nth-of-type(1) { grid-column: 2; grid-row: 1; } .tbl td:nth-of-type(2), .tbl td:nth-of-type(3) { grid-column: 1 / -1; } .tbl td.acts { grid-column: 1 / -1; width: auto; padding-top: 0; } .acts .menu { right: auto; left: 0; } }'''

STATES = ['full', 'loading', 'error', 'empty', 'nomatch', 'create', 'create-error', 'create-busy'] + ACT
page('list.html', 'Campaigns', 'Campaign list: every campaign with its status, plus first use, loading, error and the create dialog.', STATES, 'full', body.replace('{}', ''), css)

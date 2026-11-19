from common import *
CLOCK = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'
F = 'full create create-error create-busy'

ROWS = [
    ('Flu jab reminder, Oct 2026', '<span class="chip">Draft</span>', 'Fri 30 Oct 2026, 10:12 am SGT', 'Not sent'),
    ('Polling day notice', f'<span class="chip chip--live">{SEND}Sending</span>', 'Thu 29 Oct 2026, 11:20 am SGT', 'Started Fri 30 Oct, 8:00 am SGT'),
    ('School term letter', f'<span class="chip chip--warn">{WARN}Sent with problems</span>', 'Mon 26 Oct 2026, 2:15 pm SGT', 'Mon 26 Oct 2026, 5:00 pm SGT'),
    ('Flu jab reminder, Sep 2026', f'<span class="chip chip--ok">{CHECK}Sent</span>', 'Mon 14 Sep 2026, 4:40 pm SGT', 'Tue 15 Sep 2026, 8:00 am SGT'),
    ('Flu clinic change, Sep', f'<span class="chip chip--ok">{CHECK}Sent</span>', 'Tue 15 Sep 2026, 9:12 am SGT', 'Tue 15 Sep 2026, 9:30 am SGT'),
    ('Flu jab reminder, Nov 2026', f'<span class="chip chip--live">{CLOCK}Scheduled</span>', 'Thu 19 Nov 2026, 10:40 am SGT', 'Starts Fri 20 Nov, 9:00 am SGT'),
    ('Library card renewal', f'<span class="chip chip--ok">{CHECK}Sent</span>', 'Tue 8 Sep 2026, 10:20 am SGT', 'Tue 8 Sep 2026, 2:00 pm SGT'),
    ('Polling station change', f'<span class="chip chip--warn">{WARN}Sent with problems</span>', 'Mon 7 Sep 2026, 4:12 pm SGT', 'Mon 7 Sep 2026, 6:30 pm SGT'),
    ('Dengue cluster alert, Aug', f'<span class="chip chip--ok">{CHECK}Sent</span>', 'Fri 28 Aug 2026, 9:05 am SGT', 'Fri 28 Aug 2026, 11:00 am SGT'),
    ('Pre-school registration', '<span class="chip">Draft</span>', 'Wed 26 Aug 2026, 3:40 pm SGT', 'Not sent'),
]
rows = ''.join(f'''
          <tr role="row"><th scope="row" role="rowheader"><a class="link" href="{'status.html#scheduled' if 'Nov' in n else 'campaign.html'}">{n}</a></th><td role="cell">{st}</td><td role="cell" class="muted"><span class="pfx">Created </span>{c}</td><td role="cell" class="muted">{'' if s.startswith(('Not', 'Started', 'Starts')) else '<span class="pfx">Sent </span>'}{s}</td></tr>''' for n, st, c, s in ROWS)
skel = ''.join('<tr aria-hidden="true"><td class="wide"><span class="sk" style="width: 60%"></span></td><td><span class="sk" style="width: 5rem"></span></td><td><span class="sk" style="width: 12rem"></span></td><td><span class="sk" style="width: 10rem"></span></td></tr>' for _ in range(5))

CREATE = '''<div class="scrim" data-show="create create-error create-busy">
  <section class="sheet sheet--narrow" role="dialog" aria-modal="true" aria-labelledby="create-h">
    <header><h2 class="title" id="create-h">Create a campaign</h2></header>
    <form class="sheet__body" action="#" novalidate>
      <div class="field-row">
        <label for="cname">Campaign name</label>
        <p class="hint" id="cname-hint">Only you see this. For example “Flu jab reminder, Oct 2026”.</p>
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

  <p class="muted cap" id="cap" data-show="{F}">Showing 1 to 10 of 23 campaigns</p>
  <p class="muted cap" data-show="loading" role="status">Loading campaigns…</p>

  <div class="table-card" data-show="{F} loading">
    <table class="tbl" role="table" aria-labelledby="cap">
      <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Name</th><th scope="col" role="columnheader">Status</th><th scope="col" role="columnheader">Created</th><th scope="col" role="columnheader">Sent</th></tr></thead>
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
      <h2 id="first-h">Your campaigns will appear here</h2>
      <p>Create your first campaign to email citizens from a file of recipients.</p>
      <button class="btn btn--primary btn--lg" type="button">Create campaign</button>
    </div>
  </section>
</main>
{CREATE}'''

css = '''  .tools { display: grid; grid-template-columns: minmax(0, 24rem) minmax(0, 14rem) minmax(0, 16rem); gap: var(--space-md); margin-bottom: var(--space-md); }
  .tools label { font-weight: 400; font-size: var(--text-sm); color: var(--color-muted); }
  .cap { margin-bottom: var(--space-xs); font-size: var(--text-sm); }
  .tbl tbody th { font-weight: 600; }
  @media (min-width: 40.01rem) { .tbl tbody th { min-width: 13rem; } }
  .tbl tbody th .link { color: var(--color-ink); text-decoration-color: var(--color-rule-2); }
  .tbl tbody th .link:hover { color: var(--color-accent); }
  .tbl td { font-size: var(--text-sm); }
  .pfx { display: none; }
  .sk { display: inline-block; height: 0.9em; border-radius: 4px; background: var(--color-paper-3); vertical-align: middle; }
  .pager { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-md); margin-top: var(--space-md); color: var(--color-muted); }
  .first { display: grid; grid-template-columns: 22rem minmax(0, 1fr); gap: var(--space-2xl); align-items: center; margin-top: var(--space-xl); max-width: 60rem; }
  .first h2 { font-size: var(--text-2xl); margin-bottom: var(--space-xs); }
  .first p { margin-bottom: var(--space-lg); color: var(--color-ink-2); }
  .envelope--blank { height: 14rem; padding: var(--space-md); justify-items: end; grid-template-columns: 1fr; }
  .envelope--blank .stamp { transform: rotate(4deg); }
  .stamp--mark .mark { width: 56px; height: 40px; }
  @media (max-width: 40rem) { .pfx { display: inline; } .tools, .first { grid-template-columns: minmax(0, 1fr); gap: var(--space-md); } .envelope--blank { height: 9rem; } .tbl tbody th { grid-column: 1; } .tbl td:nth-of-type(1) { grid-column: 2; grid-row: 1; } .tbl td:nth-of-type(2), .tbl td:nth-of-type(3) { grid-column: 1 / -1; } }'''

STATES = ['full', 'loading', 'error', 'empty', 'nomatch', 'create', 'create-error', 'create-busy']
page('list.html', 'Campaigns', 'Campaign list: every campaign with its status, plus first use, loading, error and the create dialog.', STATES, 'full', body.replace('{}', ''), css)

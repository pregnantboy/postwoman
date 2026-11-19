"""Mailing lists (UX-62; S-042, M-01, J10): the index, a list's page, create, add or replace recipients with the change
counted before saving, and delete. New scope: legacy's "lists" were saved CSV files with no members
(`legacy/frontend/src/classes/List.ts`), dropped in `legacy/backend/src/database/migrations/20230710095720-remove-managed-list.js`."""
from common import *

INDEX = ['full', 'loading', 'error', 'empty', 'nomatch', 'create', 'create-error', 'create-busy']
DETAIL = ['detail', 'detail-loading', 'detail-empty', 'detail-unsub', 'add', 'add-paste', 'add-checking', 'add-error', 'diff-add',
          'diff-replace', 'diff-saving', 'list-changed', 'applying', 'saved', 'remove', 'diff-remove', 'delete', 'delete-busy', 'delete-blocked', 'delete-list-busy']
STATES = INDEX + DETAIL
D = ' '.join(DETAIL)
DLG_ADD = 'add add-paste add-checking add-error diff-add diff-replace diff-saving list-changed remove diff-remove'
# Each dialog sits over the page state it opens from.
OVER = {'detail-empty': 'add add-paste add-checking add-error', 'detail': 'diff-add diff-replace diff-saving list-changed remove diff-remove delete delete-busy delete-blocked delete-list-busy'}
TRASH = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>'
PLUS = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>'
UP = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 11V2.5M4.5 6 8 2.5 11.5 6M2.5 11v2.5h11V11" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'

# ---- Index ----------------------------------------------------------------------------------------------------------
LISTS = [
    ('Flu jab reminders', '4,812', '27', 'Fri 30 Oct 2026, 9:40 am SGT', 'Scheduled: Flu jab reminder, Nov 2026'),
    ('Polyclinic patients, Jurong', '12,406', '103', 'Wed 28 Oct 2026, 4:15 pm SGT', '1 draft'),
    ('Primary 1 parents, 2027', '2,150', '4', 'Mon 26 Oct 2026, 11:02 am SGT', 'Not in use'),
    ('Library members, east', '38,900', '412', 'Thu 15 Oct 2026, 2:30 pm SGT', 'Sending: Library card renewal'),
    ('Dengue cluster residents', '820', '0', 'Fri 28 Aug 2026, 8:50 am SGT', 'Not in use'),
    ('Heat advisory subscribers', '1,204', '11', 'Tue 11 Aug 2026, 3:05 pm SGT', '1 draft'),
]
rows = ''.join(f'''
          <tr role="row"><th scope="row" role="rowheader"><a class="link" href="lists.html#detail">{n}</a></th><td role="cell" class="num"><span class="pfx">Recipients </span>{r}</td><td role="cell" class="num"><span class="pfx">Unsubscribed </span>{u}</td><td role="cell" class="muted"><span class="pfx">Updated </span>{t}</td><td role="cell" class="muted"><span class="pfx">Used by </span>{b}</td></tr>''' for n, r, u, t, b in LISTS)
skel = ''.join('<tr aria-hidden="true"><td class="wide"><span class="sk" style="width: 60%"></span></td><td><span class="sk" style="width: 4rem"></span></td><td><span class="sk" style="width: 3rem"></span></td><td><span class="sk" style="width: 12rem"></span></td><td><span class="sk" style="width: 8rem"></span></td></tr>' for _ in range(5))
F = 'full create create-error create-busy'

index = f'''
  <div data-show="{' '.join(INDEX)}">
  <div class="page-head">
    <h1>Mailing lists</h1>
    <button class="btn btn--primary btn--lg" type="button" data-hide="empty">{PLUS}Create a list</button>
  </div>
  <p class="lede" data-hide="empty">Lists keep the people you email often. Each list has its own unsubscribe: someone who unsubscribes from a list gets no more emails sent to it.</p>
  <div class="tools" data-hide="empty">
    <div class="field-row"><label for="q">Search by list name</label><input class="input" id="q" type="search" value="" data-hide="nomatch"><input class="input" type="search" value="school" aria-label="Search by list name" data-show="nomatch"></div>
  </div>
  <p class="muted cap" id="cap" data-show="{F}">6 lists</p>
  <p class="muted cap" data-show="loading" role="status">Loading your lists…</p>
  <div class="table-card" data-show="{F} loading">
    <table class="tbl" role="table" aria-labelledby="cap">
      <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Name</th><th scope="col" role="columnheader" class="num">Recipients</th><th scope="col" role="columnheader" class="num">Unsubscribed</th><th scope="col" role="columnheader">Last updated</th><th scope="col" role="columnheader">Used by</th></tr></thead>
      <tbody role="rowgroup" data-show="{F}">{rows}
      </tbody>
      <tbody data-show="loading">{skel}</tbody>
    </table>
  </div>
  <div class="note note--error" role="alert" data-show="error">{WARN}<div><p>We couldn’t load your lists. Check your connection and try again.</p><button class="btn btn--sm" type="button">Try again</button></div></div>
  <div class="note" data-show="nomatch" role="status">{INFO}<div><p>No lists match “school”.</p><button class="link" type="button">Clear search</button></div></div>
  <section class="first" data-show="empty" aria-labelledby="first-h">
    <div class="envelope envelope--blank" aria-hidden="true"><p class="stamp stamp--mark">{MARK}</p></div>
    <div>
      <h2 id="first-h">Keep a list of people you email often</h2>
      <p>Upload your recipients once, then pick the list when you send a campaign. Each list has its own unsubscribe, so people who unsubscribe from a list don’t get its next email.</p>
      <button class="btn btn--primary btn--lg" type="button">{PLUS}Create a list</button>
    </div>
  </section>
  </div>'''

CREATE = f'''<div class="scrim" data-show="create create-error create-busy">
  <section class="sheet sheet--narrow" role="dialog" aria-modal="true" aria-labelledby="create-h">
    <header><h2 class="title" id="create-h">Create a list</h2></header>
    <form class="sheet__body" action="#" novalidate>
      <div class="field-row">
        <label for="lname">List name</label>
        <p class="hint" id="lname-hint">Only you see this. For example “Flu jab reminders”.</p>
        <p class="err" id="lname-err" data-show="create-error">Enter a list name.</p>
        <input class="input" id="lname" aria-describedby="lname-hint" data-hide="create-error" value="Flu jab reminders">
        <input class="input" aria-invalid="true" aria-describedby="lname-hint lname-err" data-show="create-error" aria-label="List name" value="">
      </div>
      <p class="muted">You add recipients next.</p>
    </form>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Cancel</button>
      <button class="btn btn--primary btn--lg" type="submit" data-hide="create-busy">Create list</button>
      <button class="btn btn--primary btn--lg" type="submit" aria-disabled="true" data-show="create-busy">{SPIN}Creating…</button></div></div>
  </section>
</div>'''

# ---- A list's page --------------------------------------------------------------------------------------------------
MEMBERS = [('tan.ah.kow@example.com', 'Tan Ah Kow', 'Bukit Batok Polyclinic', '24 Oct 2026, 10:00 am', 'Fri 30 Oct 2026'),
           ('lim.mei@example.com', 'Lim Mei', 'Bukit Batok Polyclinic', '24 Oct 2026, 10:30 am', 'Fri 30 Oct 2026'),
           ('siti.n@example.com', 'Siti Nurhaliza', 'Jurong Polyclinic', '25 Oct 2026, 9:00 am', 'Mon 12 Oct 2026'),
           ('raj.k@example.com', 'Raj Kumar', 'Jurong Polyclinic', '25 Oct 2026, 9:15 am', 'Mon 12 Oct 2026'),
           ('wong.mh@example.com', 'Wong Mei Hua', 'Ang Mo Kio Polyclinic', '26 Oct 2026, 2:00 pm', 'Mon 12 Oct 2026')]
members = ''.join(f'<tr role="row"><th scope="row" role="rowheader">{e}</th><td role="cell"><span class="pfx">name </span>{a}</td><td role="cell"><span class="pfx">clinic </span>{b}</td><td role="cell"><span class="pfx">date </span>{c}</td><td role="cell" class="muted"><span class="pfx">Added </span>{d}</td></tr>' for e, a, b, c, d in MEMBERS)
UNSUBS = [('ong.bk@example.com', 'Thu 29 Oct 2026, 6:12 pm SGT', 'Flu jab reminder, Oct 2026', 'I already had my jab'),
          ('h.ismail@example.com', 'Thu 29 Oct 2026, 9:40 am SGT', 'Flu jab reminder, Oct 2026', '<span class="muted">No reason given</span>'),
          ('c.lee@example.com', 'Tue 15 Sep 2026, 8:31 am SGT', 'Flu jab reminder, Sep 2026', 'Too many emails'),
          ('p.devi@example.com', 'Tue 15 Sep 2026, 8:05 am SGT', 'Flu jab reminder, Sep 2026', '<span class="muted">No reason given</span>')]
unsubs = ''.join(f'<tr role="row"><th scope="row" role="rowheader">{e}</th><td role="cell"><span class="pfx">Unsubscribed </span>{w}</td><td role="cell"><span class="pfx">From </span>{c}</td><td role="cell"><span class="pfx">Reason </span>{r}</td></tr>' for e, w, c, r in UNSUBS)
COLS = ''.join(f'<span class="field">{c}</span> ' for c in ['recipient', 'name', 'clinic', 'date'])
dskel = ''.join('<tr aria-hidden="true"><td class="wide"><span class="sk" style="width: 70%"></span></td><td><span class="sk" style="width: 6rem"></span></td><td><span class="sk" style="width: 9rem"></span></td><td><span class="sk" style="width: 8rem"></span></td><td><span class="sk" style="width: 6rem"></span></td></tr>' for _ in range(5))
NOT_EMPTY = ' '.join(s for s in DETAIL if s not in ('detail-loading', 'detail-empty', 'add', 'add-paste', 'add-checking', 'add-error'))
EMPTY = 'detail-empty add add-paste add-checking add-error'

detail = f'''
  <div data-show="{D}">
  <div class="head">
    <a class="back link" href="lists.html">Back to mailing lists</a>
    <h1>Flu jab reminders</h1>
    <button class="link quiet" type="button">Rename</button>
    <div class="head-acts" data-hide="detail-loading">
      <button class="btn btn--primary" type="button" data-show="{NOT_EMPTY}" data-hide="applying">{PLUS}Add recipients</button>
      <button class="btn" type="button" data-show="{NOT_EMPTY}" data-hide="applying">{UP}Replace all recipients</button>
      <button class="btn" type="button" data-show="{NOT_EMPTY}" data-hide="applying">Remove recipients</button>
    </div>
  </div>
  <p class="muted" data-show="detail-loading" role="status">Loading the list…</p>
  <div class="note" role="status" data-show="applying">{SPIN}<div><p><strong>Saving your changes to this list…</strong> A large list can take a minute. You can leave this page; the list shows the changes when it’s done.</p></div></div>
  <p class="status-line" role="status" data-show="saved">{CHECK}<span>Added 120 recipients. The list now has 4,932.</span></p>

  <div class="split" data-hide="detail-loading">
    <div>
      <section class="envelope envelope--to" aria-label="Who is on this list">
        <div class="envelope__to">
          <span class="lbl">On this list</span>
          <strong class="count" data-show="{NOT_EMPTY}"><span data-hide="saved">4,812</span><span data-show="saved">4,932</span> <small>recipients</small></strong>
          <strong class="count count--empty" data-show="{EMPTY}">Nobody yet</strong>
          <p data-show="{NOT_EMPTY}">27 of them unsubscribed from this list, so campaigns to it skip them.</p>
          <p data-show="{EMPTY}">Upload a CSV file with a column named recipient, or paste email addresses.</p>
          <div data-show="{EMPTY}"><button class="btn btn--primary" type="button">{PLUS}Add recipients</button></div>
        </div>
      </section>

      <div data-show="{NOT_EMPTY}">
      <div class="tabs" role="tablist" aria-label="People on this list">
        <button role="tab" type="button" id="t-rec" aria-controls="p-rec" aria-selected="true" data-hide="detail-unsub">Recipients (4,812)</button>
        <button role="tab" type="button" aria-selected="false" tabindex="-1" data-hide="detail-unsub">Unsubscribed (27)</button>
        <button role="tab" type="button" aria-selected="false" tabindex="-1" data-show="detail-unsub">Recipients (4,812)</button>
        <button role="tab" type="button" id="t-uns" aria-controls="p-uns" aria-selected="true" data-show="detail-unsub">Unsubscribed (27)</button>
      </div>
      <div role="tabpanel" id="p-rec" aria-labelledby="t-rec" data-hide="detail-unsub">
        <div class="field-row findrow"><label for="mq">Find a recipient</label><div class="addr__row"><input class="input" id="mq" type="search" placeholder="Email address"><button class="btn btn--sm" type="button">Find</button></div></div>
        <div class="table-card wide-table"><table class="tbl" role="table"><caption>Showing 1 to 5 of 4,812, newest first</caption>
          <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">recipient</th><th scope="col" role="columnheader">name</th><th scope="col" role="columnheader">clinic</th><th scope="col" role="columnheader">date</th><th scope="col" role="columnheader">Added</th></tr></thead>
          <tbody role="rowgroup">{members}</tbody></table></div>
        <nav class="pager" aria-label="Pages of recipients"><button class="btn btn--sm" type="button" aria-disabled="true">{PREV}Previous page</button><span>1 to 5 of 4,812</span><button class="btn btn--sm" type="button">Next page{NEXT}</button></nav>
      </div>
      <div role="tabpanel" id="p-uns" aria-labelledby="t-uns" data-show="detail-unsub">
        <p class="panel-intro">These people used the unsubscribe link in an email sent to this list. Campaigns to this list skip them, even if a later upload includes them. Only they can subscribe again, from the link in their email.</p>
        <div class="table-card wide-table"><table class="tbl" role="table"><caption>Showing 1 to 4 of 27, newest first</caption>
          <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">recipient</th><th scope="col" role="columnheader">Unsubscribed</th><th scope="col" role="columnheader">From</th><th scope="col" role="columnheader">Reason</th></tr></thead>
          <tbody role="rowgroup">{unsubs}</tbody></table></div>
        <nav class="pager" aria-label="Pages of unsubscribed people"><button class="btn btn--sm" type="button" aria-disabled="true">{PREV}Previous page</button><span>1 to 4 of 27</span><button class="btn btn--sm" type="button">Next page{NEXT}</button></nav>
      </div>
      </div>
    </div>

    <aside class="side" aria-label="About this list">
      <h2 class="side-h">Columns</h2>
      <p data-show="{NOT_EMPTY}">{COLS}</p>
      <p class="muted small" data-show="{NOT_EMPTY}">Campaigns to this list can use these as fields, like {{{{name}}}}.</p>
      <p class="muted" data-show="{EMPTY}">None yet. They come from your first upload.</p>

      <h2 class="side-h">Used by</h2>
      <ul class="plain" data-show="{NOT_EMPTY}">
        <li><a class="link" href="status.html#scheduled">Flu jab reminder, Nov 2026</a><br><span class="chip chip--live">Scheduled</span> <span class="muted small">Fri 20 Nov 2026, 9:00 am SGT</span></li>
        <li><a class="link" href="campaign-v4.html#list-ready">Flu jab reminder, Dec 2026</a><br><span class="chip">Draft</span></li>
      </ul>
      <p class="muted" data-show="{EMPTY}">No campaigns yet.</p>

      <h2 class="side-h" data-show="{NOT_EMPTY}">Recent campaigns</h2>
      <ul class="plain" data-show="{NOT_EMPTY}">
        <li><a class="link" href="status.html">Flu jab reminder, Oct 2026</a><br><span class="muted small">Sent Fri 30 Oct 2026 to 4,785</span></li>
        <li><a class="link" href="status.html">Flu jab reminder, Sep 2026</a><br><span class="muted small">Sent Tue 15 Sep 2026 to 4,610</span></li>
      </ul>

      <dl class="side-facts">
        <dt>Created</dt><dd>Mon 12 Oct 2026</dd>
        <dt>Updated</dt><dd data-hide="saved">Fri 30 Oct 2026, 9:40 am SGT</dd><dd data-show="saved">Fri 30 Oct 2026, 11:12 am SGT</dd>
      </dl>
      <button class="btn btn--sm btn--quiet danger" type="button">{TRASH}Delete list</button>
    </aside>
  </div>
  </div>'''

# ---- Add or replace recipients: choose, check, then the change counted before saving --------------------------------
ADD_ROWS = [('New recipients', 'Added to the list.', '120', ''),
            ('Already on the list', 'Their details are updated from your file.', '4', ''),
            ('Unsubscribed from this list', 'They stay on the list and stay unsubscribed. An upload can’t subscribe someone again.', '2', ''),
            ('Invalid addresses', 'Left out. <a class="link" href="#">Download 3 invalid rows (CSV)</a>', '3', 'warn'),
            ('Repeated in your file', 'Counted once, using the first row.', '1', '')]
REM_ROWS = [('On the list', 'Removed from the list.', '3', ''),
            ('Not on the list', 'Nothing to remove.', '2', ''),
            ('Unsubscribed from this list', '1 of the 3 had unsubscribed. They stay unsubscribed, so adding them again later won’t email them.', '1', '')]
REP_ROWS = [('Staying on the list', 'In your file and on the list now. Their details are updated from your file.', '4,600', ''),
            ('New recipients', 'Added to the list.', '350', ''),
            ('Unsubscribed from this list', 'In your file, and stay unsubscribed. An upload can’t subscribe someone again.', '20', ''),
            ('Removed from the list', 'On the list now but not in your file. <a class="link" href="#">Download 192 removed recipients (CSV)</a>', '192', 'warn'),
            ('Invalid addresses', 'Left out. <a class="link" href="#">Download 25 invalid rows (CSV)</a>', '25', 'warn'),
            ('Repeated in your file', 'Counted once, using the first row.', '5', '')]


def diff(rows, show, cap):
    body = ''.join(f'<tr class="{c}"><th scope="row">{WARN if c else ""}{l}</th><td class="means wide">{m}</td><td class="n">{n}</td></tr>' for l, m, n, c in rows)
    return f'<div class="table-card counts" data-show="{show}"><table class="tbl"><caption class="visually-hidden">{cap}</caption><tbody>{body}</tbody></table></div>'


ADD = f'''<div class="scrim" data-show="{DLG_ADD}">
  <section class="sheet sheet--add" role="dialog" aria-modal="true" aria-labelledby="add-h">
    <header>
      <h2 class="title" id="add-h"><span data-hide="diff-replace remove diff-remove">Add recipients</span><span data-show="diff-replace">Replace all recipients</span><span data-show="remove diff-remove">Remove recipients</span></h2>
      <p data-show="add add-paste add-checking add-error">To Flu jab reminders. Nothing on the list changes until you check and save.</p>
      <p data-show="remove">From Flu jab reminders. Upload a CSV file with a recipient column, or paste the addresses. Only the addresses are used.</p>
      <p data-show="diff-add diff-saving diff-remove list-changed">Check the changes to Flu jab reminders before you save. Nothing has changed yet.</p>
      <p data-show="diff-replace">Your file replaces everyone on Flu jab reminders. Check the changes before you save. Nothing has changed yet.</p>
    </header>
    <div class="sheet__body">
      <div class="field-row" data-show="remove">
        <label for="rpaste">Email addresses to remove</label>
        <p class="hint" id="rpaste-hint">One address per line. Or <button class="link" type="button">upload a CSV file</button> instead.</p>
        <textarea class="input paste" id="rpaste" rows="5" aria-describedby="rpaste-hint">ong.bk@example.com
wrong.address@example.com
c.lee@example.com
old.tenant@example.com
moved.away@example.com</textarea>
      </div>
      <div data-show="add add-paste add-checking add-error">
        <fieldset class="seg">
          <legend class="visually-hidden">How to add recipients</legend>
          <label><input type="radio" name="how1" checked data-hide="add-paste"><input type="radio" name="how2" data-show="add-paste"> Upload a CSV file</label>
          <label><input type="radio" name="how1" data-hide="add-paste"><input type="radio" name="how2" checked data-show="add-paste"> Paste email addresses</label>
        </fieldset>
        <div class="note note--error" role="alert" tabindex="-1" data-show="add-error">{WARN}<div><p><strong>We couldn’t find a recipient column</strong></p><p>Your columns are: Email, Name, Clinic, Date. Rename the column with email addresses to <strong>recipient</strong>, save the file, and upload it again.</p></div></div>
        <div data-show="add add-error">
          <p>Your file needs a column named <strong>recipient</strong> with email addresses. Other columns become fields campaigns can use, like <span class="field">name</span>.</p>
          <div class="zone"><p>Drag a CSV file here, or</p><button class="btn" type="button">Choose file</button><p class="muted">CSV files only (.csv). Up to 1,000,000 rows and 200 MB.</p></div>
        </div>
        <div class="field-row" data-show="add-paste">
          <label for="paste">Email addresses</label>
          <p class="hint" id="paste-hint">One address per line. You can copy a column from a spreadsheet. Pasted recipients have no fields, so <span class="field">{{{{name}}}}</span> shows blank for them.</p>
          <textarea class="input paste" id="paste" rows="7" aria-describedby="paste-hint">tan.ah.kow@example.com
lim.mei@example.com
siti.n@example.com</textarea>
        </div>
        <div class="checking" data-show="add-checking">
          <p><span class="busy">Checking…</span> flu-nov-additions.csv, 130 rows</p>
          <p class="line" role="status">Checking rows… 100 checked so far. Nothing on the list changes until you save.</p>
        </div>
      </div>

      <div class="note note--error" role="alert" tabindex="-1" data-show="list-changed">{WARN}<div><p><strong>This list changed after your file was checked. Nothing was saved.</strong></p><p>Someone saved other changes to it, for example in another tab. Check your file again to see what it changes now.</p></div></div>
      <div data-show="diff-remove">
        <p class="from">From 5 pasted addresses</p>
        {diff(REM_ROWS, 'diff-remove', 'What removing these addresses changes')}
        <p class="after">After this, the list has <strong>4,809 recipients</strong>.</p>
      </div>
      <div data-show="diff-add diff-replace diff-saving list-changed">
        <p class="from" data-hide="diff-replace diff-remove">From <strong>flu-nov-additions.csv</strong>, 130 rows</p><p class="from" data-show="diff-replace">From <strong>flu-nov.csv</strong>, 5,000 rows. Columns: recipient, name, clinic, ward</p>
        {diff(ADD_ROWS, 'diff-add diff-saving list-changed', 'What adding flu-nov-additions.csv changes')}
        {diff(REP_ROWS, 'diff-replace', 'What replacing the list with flu-nov.csv changes')}
        <p class="after"><span data-show="diff-add diff-saving list-changed">After this, the list has <strong>4,932 recipients</strong>. Columns stay the same: {COLS}</span><span data-show="diff-replace">After this, the list has <strong>4,970 recipients</strong>. New column: <span class="field">ward</span>. No longer on the list: <span class="field">date</span>. Campaigns to this list that use <span class="field">{{{{date}}}}</span> will be flagged.</span></p>
        <p class="muted small">Campaigns already scheduled to this list send to whoever is on it when sending starts.</p>
      </div>
    </div>
    <div class="sheet__foot">
      <button class="btn btn--lg" type="button" data-hide="add-checking diff-saving list-changed">Cancel</button>
      <button class="btn btn--lg" type="button" data-show="list-changed">Cancel</button>
      <button class="btn btn--lg" type="button" data-show="add-checking">Cancel</button>
      <button class="btn btn--lg" type="button" aria-disabled="true" data-show="diff-saving">Cancel</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="add-paste">Check 3 addresses</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="remove">Check 5 addresses</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="diff-remove">Remove 3 recipients</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="list-changed">Check the file again</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="diff-add">Add 120 recipients</button>
      <button class="btn btn--primary btn--lg" type="button" aria-disabled="true" data-show="diff-saving">{SPIN}Adding…</button>
      <p class="irrev" data-show="diff-replace">192 people will be removed from the list.</p>
      <button class="btn btn--primary btn--lg" type="button" data-show="diff-replace">Remove 192 and add 350</button>
    </div>
  </section>
</div>'''

DELETE = f'''<div class="scrim" data-show="delete delete-busy delete-blocked">
  <section class="sheet sheet--narrow" role="alertdialog" aria-modal="true" aria-labelledby="del-h" aria-describedby="del-d">
    <header><h2 class="title" id="del-h"><span data-hide="delete-blocked">Delete Flu jab reminders?</span><span data-show="delete-blocked">You can’t delete this list yet</span></h2></header>
    <div class="sheet__body" id="del-d">
      <div class="note note--error" role="alert" tabindex="-1" data-show="delete-list-busy">{WARN}<div><p><strong>This list is being updated, so it wasn’t deleted.</strong></p><p>Try again in a minute, once the changes are saved.</p></div></div>
      <div data-hide="delete-blocked">
        <p>This deletes the list and its 4,812 recipients. You can’t undo this.</p>
        <p>1 draft uses this list: <strong>Flu jab reminder, Dec 2026</strong>. It will have no recipients until you choose some.</p>
        <p class="muted">Reports of campaigns already sent to this list are kept.</p>
      </div>
      <div data-show="delete-blocked">
        <p><strong>Flu jab reminder, Nov 2026</strong> is scheduled to send to this list on Fri 20 Nov 2026, 9:00 am SGT.</p>
        <p>Cancel its schedule first, or wait until it has finished sending.</p>
      </div>
    </div>
    <div class="sheet__foot">
      <button class="btn btn--lg" type="button" data-show="delete">Keep the list</button>
      <button class="btn btn--lg" type="button" aria-disabled="true" data-show="delete-busy">Keep the list</button>
      <button class="btn btn--lg" type="button" data-show="delete-list-busy">Keep the list</button>
      <button class="btn btn--primary btn--lg btn--danger" type="button" data-show="delete">{TRASH}Delete list</button>
      <button class="btn btn--primary btn--lg btn--danger" type="button" data-show="delete-list-busy">Try again</button>
      <button class="btn btn--primary btn--lg btn--danger" type="button" aria-disabled="true" data-show="delete-busy">{SPIN}Deleting…</button>
      <button class="btn btn--lg" type="button" data-show="delete-blocked">Close</button>
      <a class="btn btn--primary btn--lg" href="status.html#scheduled" data-show="delete-blocked">Go to Flu jab reminder, Nov 2026</a>
    </div>
  </section>
</div>'''

body = f'''<main id="main" class="container">{index}{detail}
</main>
{CREATE}
{ADD}
{DELETE}
<script>if ('create create-error create-busy {DLG_ADD} delete delete-busy delete-blocked delete-list-busy'.split(' ').includes(location.hash.slice(1))) document.querySelector('main').inert = true;</script>'''

import re
body = re.sub(r'data-(show|hide)="([^"]*)"', lambda m: f'data-{m[1]}="' + ' '.join(t + (' ' + OVER[t] if t in OVER else '') for t in m[2].split()) + '"', body)

css = '''  .lede { max-width: 70ch; color: var(--color-ink-2); margin: calc(-1 * var(--space-sm)) 0 var(--space-lg); }
  .tools { display: grid; grid-template-columns: minmax(0, 24rem); gap: var(--space-md); margin-bottom: var(--space-md); }
  .tools label, .findrow label { font-weight: 400; font-size: var(--text-sm); color: var(--color-muted); }
  .cap { margin-bottom: var(--space-xs); font-size: var(--text-sm); }
  .tbl tbody th { font-weight: 600; }
  .tbl tbody th .link { color: var(--color-ink); text-decoration-color: var(--color-rule-2); }
  .tbl td { font-size: var(--text-sm); }
  .tbl .num { text-align: right; font-variant-numeric: tabular-nums; }
  .pfx { display: none; }
  .sk { display: inline-block; height: 0.9em; border-radius: 4px; background: var(--color-paper-3); vertical-align: middle; }
  .pager { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-md); margin-top: var(--space-md); color: var(--color-muted); }
  .first { display: grid; grid-template-columns: 22rem minmax(0, 1fr); gap: var(--space-2xl); align-items: center; margin-top: var(--space-xl); max-width: 60rem; }
  .first h2 { font-size: var(--text-2xl); margin-bottom: var(--space-xs); }
  .first p { margin-bottom: var(--space-lg); color: var(--color-ink-2); max-width: 60ch; }
  .envelope--blank { height: 14rem; padding: var(--space-md); justify-items: end; grid-template-columns: 1fr; }
  .envelope--blank .stamp { transform: rotate(4deg); }
  .stamp--mark .mark { width: 56px; height: 40px; }
  .head h1 { margin: 0; }
  main > div > .note { margin-bottom: var(--space-lg); }
  .quiet { color: var(--color-muted); font-size: var(--text-sm); }
  .head-acts { margin-left: auto; display: flex; flex-wrap: wrap; gap: var(--space-sm); }
  .split { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: var(--space-2xl); align-items: start; }
  .envelope--to { grid-template-columns: minmax(0, 1fr); padding: var(--space-lg) var(--space-xl); margin-bottom: var(--space-xl); }
  .envelope--to .envelope__to { justify-self: start; display: grid; gap: var(--space-xs); }
  .envelope--to .count { font-size: var(--text-5xl); }
  .count--empty { font-size: var(--text-3xl) !important; color: var(--color-ink-2) !important; }
  .tabs { display: flex; gap: var(--space-lg); border-bottom: var(--rule-hair) solid var(--color-rule); margin-bottom: var(--space-md); }
  .tabs [role=tab] { font: inherit; font-weight: 600; background: none; border: 0; padding: var(--space-xs) 0; color: var(--color-muted); cursor: pointer; }
  .tabs [aria-selected=true] { color: var(--color-ink); box-shadow: inset 0 -2px 0 var(--color-accent); }
  .panel-intro { max-width: 70ch; color: var(--color-ink-2); margin-bottom: var(--space-md); }
  .findrow { margin-bottom: var(--space-md); }
  .addr__row { display: flex; gap: var(--space-xs); align-items: center; max-width: 30rem; }
  .wide-table caption { caption-side: top; text-align: left; padding: var(--space-sm) var(--space-lg); color: var(--color-muted); font-size: var(--text-sm); }
  .wide-table td, .wide-table tbody th { font-size: var(--text-sm); }
  .side { display: grid; gap: var(--space-xs); justify-items: start; }
  .side-h { font-size: var(--text-md); margin-top: var(--space-md); }
  .side-h:first-child { margin-top: 0; }
  .side .field { margin: 0 var(--space-3xs) var(--space-3xs) 0; }
  .plain { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-sm); }
  .plain .chip { margin-top: var(--space-3xs); }
  .small { font-size: var(--text-sm); }
  .side-facts { margin: var(--space-md) 0; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs) var(--space-md); }
  .side-facts dt { color: var(--color-muted); } .side-facts dd { margin: 0; }
  .danger { color: var(--color-bad); }
  .btn--danger { background: var(--color-bad); border-color: var(--color-bad); }
  .status-line { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); margin-bottom: var(--space-md); font-weight: 600; }
  .status-line .icon { color: var(--color-ok); margin-top: var(--space-2xs); }
  .sheet--add { max-height: calc(100dvh - 48px); display: grid; grid-template-rows: auto minmax(0, 1fr) auto; }
  .sheet--add .sheet__body { overflow: auto; }
  .sheet--add .sheet__body > div { display: grid; gap: var(--space-sm); }
  .seg { display: flex; flex-wrap: wrap; gap: var(--space-xs); border: 0; padding: 0; margin: 0 0 var(--space-xs); }
  .seg label { display: inline-flex; align-items: center; gap: var(--space-xs); padding: var(--space-xs) var(--space-md); border: var(--rule-hair) solid var(--color-rule-2); border-radius: var(--radius-pill); font-weight: 600; cursor: pointer; }
  .seg label:has(input:checked) { border-color: var(--color-accent); background: var(--color-accent-soft); color: var(--color-accent); }
  .seg input { accent-color: var(--color-accent); margin: 0; }
  .zone { display: grid; justify-items: center; gap: var(--space-sm); padding: var(--space-lg); border: 2px dashed var(--color-rule-2); border-radius: var(--radius-card); background: var(--color-paper-2); text-align: center; }
  .paste { font-family: ui-monospace, Menlo, monospace; font-size: var(--text-sm); min-height: 10rem; resize: vertical; }
  .checking { padding: var(--space-md); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); background: var(--color-paper-2); }
  .busy { font-weight: 600; color: var(--color-accent); }
  .from { color: var(--color-ink-2); }
  .counts .tbl tbody th { font-weight: 600; white-space: nowrap; }
  .counts .tbl tbody th .icon { display: inline-block; vertical-align: -2px; margin-right: var(--space-xs); color: var(--color-warn); }
  .counts .means { color: var(--color-ink-2); font-size: var(--text-sm); }
  .counts .n { font-weight: 600; font-size: var(--text-lg); text-align: right; }
  .counts tr.warn > * { background: var(--color-warn-soft); }
  .after .field { margin-right: var(--space-3xs); }
  .sheet--add .sheet__foot .btn--primary { margin-left: auto; } .sheet--add .sheet__foot .irrev + .btn--primary { margin-left: 0; }
  @media (max-width: 60rem) { .split { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 40rem) {
    .sheet--add { max-height: none; display: block; }
    .pfx { display: inline; color: var(--color-muted); }
    .tbl .num { text-align: left; }
    .first { grid-template-columns: minmax(0, 1fr); gap: var(--space-md); } .envelope--blank { height: 9rem; }
    .head-acts { margin-left: 0; flex-basis: 100%; }
    .envelope--to { padding: var(--space-md); } .envelope--to .count { font-size: var(--text-4xl); }
    .tbl tbody th { overflow-wrap: anywhere; }
    .table-card:not(.counts) .tbl tr { grid-template-columns: minmax(0, 1fr); padding-block: var(--space-xs); } .table-card:not(.counts) .tbl td, .table-card:not(.counts) .tbl tbody th { grid-column: 1; grid-row: auto; }
    .wide-table caption { padding-inline: var(--space-md); }
    .counts .means { grid-row: 2; } .counts .tbl tbody th { white-space: normal; }
    .sheet__foot { flex-direction: column; } .sheet__foot .btn--primary { order: -2; } .sheet__foot .irrev { order: -3; margin-left: 0; } .sheet--add .sheet__foot .btn--primary { margin-left: 0; }
  }'''

page('lists.html', 'Mailing lists', 'Mailing lists: the index, a list with its recipients and unsubscribes, add or replace recipients with the change counted before saving, and delete.', STATES, 'full', body, css, current='lists')

from common import *

ERRS = {
    'err-excel': ('flu-oct.xlsx is an Excel file', 'Postman needs a CSV file. In Excel, choose File &gt; Save As, pick “CSV UTF-8 (Comma delimited) (.csv)”, then upload the new file.'),
    'err-type': ('report.pdf isn’t a CSV file', 'Upload a file that ends in .csv. To make one from a spreadsheet, choose File &gt; Save As (or Download) and pick CSV.'),
    'err-size': ('flu-oct.csv is 240 MB. The limit is 200 MB.', 'Delete columns your message doesn’t use, or split the rows into 2 files and create a campaign for each.'),
    'err-column': ('We couldn’t find a recipient column', 'Your columns are: Email, Name, Clinic, Date. Rename the column with email addresses to <strong>recipient</strong>, save the file, and upload it again.'),
}
STATES = ['choose-list', 'choose-loading', 'choose-error', 'choose-nolists', 'upload', 'upload-replace'] + list(ERRS) + ['review-list', 'review', 'review-invalid', 'review-zero', 'review-missing', 'review-keep-error', 'review-kept', 'review-find']
E = ' '.join(ERRS)

errs = ''.join(f'''
      <div class="note note--error" role="alert" tabindex="-1" data-show="{k}">{WARN}<div><p><strong>{t}</strong></p><p>{d}</p>{'<button class="btn btn--sm" type="button">Try again</button>' if k == 'err-network' else ''}</div></div>''' for k, (t, d) in ERRS.items())

RV = 'review-list review review-invalid review-zero review-missing review-keep-error review-kept review-find'
LEFT = [('312', 'Invalid addresses', 'We can’t send to these. Fix them in your file and upload it again, or send without them.', '<button class="link nw" type="button" aria-expanded="false" aria-controls="invalid-rows" data-hide="review-invalid">View 312 invalid addresses</button><button class="link nw" type="button" aria-expanded="true" aria-controls="invalid-rows" data-show="review-invalid">Hide the invalid addresses</button>', 'None. Every address can receive email.'),
        ('48', '<span data-hide="review-kept">Repeated addresses removed</span><span data-show="review-kept">Repeated addresses kept</span>', '<span data-hide="review-kept">Each person gets one email.</span><span data-show="review-kept">These people get one email per row.</span>', '<a class="link" href="#">Download 48 repeated rows (CSV)</a>', 'None in your file.'),
        ('27', '<span data-hide="review-list">Unsubscribed</span><span data-show="review-list">Unsubscribed from this list</span>', '<span data-hide="review-list">They unsubscribed from an email you sent before, so they won’t get this one.</span><span data-show="review-list">They used the unsubscribe link in an email sent to this list.</span>', '<a class="link" href="#">Download 27 unsubscribed rows (CSV)</a>', 'None in your file.'),
        ('3', 'Bounced or reported as spam before', 'Emails to these addresses bounced, or the person reported a government email as spam. We won’t send to them.', '<a class="link" href="#">Download 3 rows (CSV)</a>', 'None in your file.')]
HIDE_IN_LIST = {'312': ' data-hide="review-list"', '48': ' data-hide="review-list"', '27': '', '3': ''}
left = ''.join(f'''<tr role="row"{HIDE_IN_LIST[n]}><th scope="row" role="rowheader">{l}</th><td role="cell" class="wide means"><span data-hide="review-zero">{m} {a}</span><span data-show="review-zero">{z}</span></td><td role="cell" class="n"><span data-hide="review-zero">{n}</span><span data-show="review-zero" class="muted">0</span></td></tr>''' for n, l, m, a, z in LEFT)
INVALID = [('14', 'tan.ah.kow@exmaple', 'Not a valid email address'), ('207', 'lim mei@example.com', 'Not a valid email address'), ('1,033', '', 'No email address'), ('2,410', 'siti@@example.com', 'Not a valid email address'), ('3,987', 'raj.kumar@example', 'Not a valid email address')]
invalid = ''.join(f'<tr role="row"><td role="cell" class="n"><span class="pfx">Row </span>{r}</td><td role="cell">{e or "<span class=muted>(empty)</span>"}</td><td role="cell" class="means">{w}</td></tr>' for r, e, w in INVALID)
FIRST = [('2', 'tan.ah.kow@example.com', 'Tan Ah Kow', 'Bukit Batok Polyclinic', '24 Oct 2026, 10:00 am'), ('3', 'lim.mei@example.com', 'Lim Mei', 'Bukit Batok Polyclinic', '24 Oct 2026, 10:30 am'), ('4', 'siti.n@example.com', 'Siti Nurhaliza', 'Jurong Polyclinic', '25 Oct 2026, 9:00 am'), ('5', 'raj.k@example.com', 'Raj Kumar', 'Jurong Polyclinic', '25 Oct 2026, 9:15 am'), ('6', 'wong.mh@example.com', 'Wong Mei Hua', 'Ang Mo Kio Polyclinic', '26 Oct 2026, 2:00 pm')]
first = ''.join(f'<tr role="row"><td role="cell" class="n"><span class="pfx">Row </span>{r}</td><th scope="row" role="rowheader">{e}</th><td role="cell"><span class="pfx">name </span>{a}</td><td role="cell"><span class="pfx">clinic </span>{b}</td><td role="cell"><span class="pfx">date </span>{c}</td></tr>' for r, e, a, b, c in FIRST)


main, bcss = behind('campaign-v4.html')
CH = 'choose-list choose-loading choose-error choose-nolists'
FILE = f'upload upload-replace {E}'
PICK = [('Flu jab reminders', '4,812', 'recipient, name, clinic, date', '', True),
        ('Polyclinic patients, Jurong', '12,406', 'recipient, name, clinic, date, ward', '', False),
        ('Primary 1 parents, 2027', '2,150', 'recipient, parent_name, school', 'No <span class="field">name</span>, <span class="field">clinic</span> or <span class="field">date</span> column', False),
        ('Heat advisory subscribers', '1,204', 'recipient', 'No <span class="field">name</span>, <span class="field">clinic</span> or <span class="field">date</span> column', False)]
pick = ''.join(f'''<tr role="row"><td role="cell" class="r"><input type="radio" name="pick" id="pk{i}" aria-describedby="pkc{i}"{' checked' if c else ''}></td><th scope="row" role="rowheader"><label for="pk{i}">{n}</label></th><td role="cell" class="num"><span class="pfx">Recipients </span>{r}</td><td role="cell" id="pkc{i}"><span class="muted">{cols}</span>{f'<span class="miss">{WARN}<span>{m}</span></span>' if m else ''}</td></tr>''' for i, (n, r, cols, m, c) in enumerate(PICK))
pskel = ''.join('<tr aria-hidden="true"><td class="r"></td><td class="wide"><span class="sk" style="width: 60%"></span></td><td><span class="sk" style="width: 4rem"></span></td><td><span class="sk" style="width: 12rem"></span></td></tr>' for _ in range(4))

dialog = f'''<div class="scrim" data-show="{CH} {FILE}">
  <section class="sheet sheet--choose" role="dialog" aria-modal="true" aria-labelledby="up-h" aria-describedby="up-d">
    <header>
      <h2 class="title" id="up-h"><span data-hide="upload-replace">Choose recipients</span><span data-show="upload-replace">Change recipients</span></h2>
      <p id="up-d">Pick who should get this email.</p>
    </header>
    <div class="sheet__body">
      <fieldset class="src">
        <legend class="visually-hidden">Where the recipients come from</legend>
        <label class="src__opt"><input type="radio" name="src1" data-show="choose-list choose-loading choose-error" checked><input type="radio" name="src2" data-hide="choose-list choose-loading choose-error"><span><strong>A mailing list</strong><small data-hide="choose-nolists">Your saved lists. Each has its own unsubscribe.</small><small data-show="choose-nolists">You don’t have any lists yet.</small></span></label>
        <label class="src__opt"><input type="radio" name="src1" data-show="choose-list choose-loading choose-error"><input type="radio" name="src2" checked data-hide="choose-list choose-loading choose-error"><span><strong>A CSV file, for this campaign only</strong><small>Upload a file with a recipient column.</small></span></label>
      </fieldset>

      <div class="pick" data-show="choose-list choose-loading choose-error">
        <div class="field-row"><label for="lq">Search your lists</label><input class="input" id="lq" type="search"></div>
        <p class="muted cap" data-show="choose-loading" role="status">Loading your lists…</p>
        <div class="note note--error" role="alert" data-show="choose-error">{WARN}<div><p>We couldn’t load your lists. Check your connection and try again.</p><button class="btn btn--sm" type="button">Try again</button></div></div>
        <div class="table-card" data-hide="choose-error"><table class="tbl" role="table"><caption class="visually-hidden">Your mailing lists. Your message uses name, clinic and date.</caption>
          <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" class="r"><span class="visually-hidden">Choose</span></th><th scope="col" role="columnheader">List</th><th scope="col" role="columnheader" class="num">Recipients</th><th scope="col" role="columnheader">Columns</th></tr></thead>
          <tbody role="rowgroup" data-show="choose-list">{pick}</tbody><tbody data-show="choose-loading">{pskel}</tbody></table></div>
        <p class="muted small" data-show="choose-list">Your message uses <span class="field">name</span> <span class="field">clinic</span> <span class="field">date</span>. This campaign sends to whoever is on the list when sending starts. <a class="link" href="lists.html">Manage your lists</a></p>
      </div>

      <div class="file" data-hide="choose-list choose-loading choose-error">
        <p class="muted small" data-show="choose-nolists">To reuse recipients across campaigns, <a class="link" href="lists.html#empty">create a mailing list</a> first.</p>
        <div class="note" data-show="upload-replace">{INFO}<p>This campaign keeps using <strong>flu-oct.csv</strong> (4,812 recipients) until your new file is checked. If the new file has a problem, flu-oct.csv stays.</p></div>
        {errs}
        <p>Your file needs a column named <strong>recipient</strong> with email addresses, and a column for each field in your message: <span class="field">name</span> <span class="field">clinic</span> <span class="field">date</span>.</p>
        <div class="zone">
          <p>Drag a CSV file here, or</p>
          <button class="btn" type="button">Choose file</button>
          <p class="muted">CSV files only (.csv). Up to 1,000,000 rows and 200 MB.</p>
        </div>
        <p><a class="link" href="#">Download a sample file with your columns (CSV)</a></p>
        <p class="muted">Choosing a file starts the upload and closes this. The To row shows its progress.</p>
      </div>
    </div>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Cancel</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="choose-list">Use Flu jab reminders</button>
      <button class="btn btn--primary btn--lg" type="button" aria-disabled="true" data-show="choose-loading choose-error">Use this list</button></div></div>
  </section>
</div>
<div class="scrim scrim--drawer" data-show="{RV}">
  <section class="drawer" role="dialog" aria-modal="true" aria-labelledby="rv-title" tabindex="-1">
    <header class="drawer__head">
      <h2 class="title" id="rv-title">Recipients</h2>
      <button class="btn btn--sm" type="button">Close</button>
    </header>
    <div class="drawer__body">
      <div class="review">
        <div class="envelope envelope--to">
          <div class="envelope__to">
            <span class="lbl" id="rv-h">Will receive this email</span>
            <strong class="count"><span data-hide="review-kept review-list">4,812</span><span data-show="review-list">4,782</span><span data-show="review-kept">4,860</span> <small>recipients</small></strong>
            <p data-show="review-kept">Valid addresses. 48 repeated rows get their own email.</p>
            <p data-hide="review-list">from flu-oct.csv, 5,202 rows <button class="link" type="button">Change recipients</button></p><p data-show="review-list">from the mailing list <a class="link" href="lists.html#detail">Flu jab reminders</a>, 4,812 people <button class="link" type="button">Change recipients</button></p>
          </div>
        </div>

        <h2 data-hide="review-zero review-kept review-list">Left out (390)</h2><h2 data-show="review-list">Left out (30)</h2><h2 data-show="review-kept">Left out (342)</h2><h2 data-show="review-zero">Left out (0)</h2>
        <div class="table-card"><table class="tbl" role="table"><caption class="visually-hidden">Rows that won’t get this email, and why</caption><tbody role="rowgroup">{left}</tbody></table></div>
        <section class="invalid" id="invalid-rows" aria-labelledby="inv-h" data-show="review-invalid">
          <h3 id="inv-h">312 invalid addresses</h3>
          <div class="table-card"><table class="tbl" role="table"><caption class="visually-hidden">Invalid addresses. Row numbers match your spreadsheet: row 1 is the header.</caption>
            <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" class="n">Row</th><th scope="col" role="columnheader">recipient</th><th scope="col" role="columnheader">Why we can’t send</th></tr></thead>
            <tbody role="rowgroup">{invalid}</tbody></table></div>
          <p class="muted">Showing the first 5 of 312. The download has all of them, with a “reason” column. <a class="link" href="#">Download 312 invalid rows (CSV)</a></p>
          <p>To send to them, fix the addresses in your file and upload it again. If you don’t, they’re left out and everyone else still gets the email.</p>
        </section>
        <p class="muted" data-hide="review-list">Each row is counted once. We check unsubscribes and bounces again when you send, so these numbers can go down a little.</p><p class="snap" data-show="review-list">{INFO}<span>This campaign sends to whoever is on the list when sending starts. If you add or remove people before then, the count changes. We check unsubscribes and bounces again at that moment too.</span></p>

        <div class="keep" data-hide="review-list">
          <input type="checkbox" id="keep" aria-describedby="keep-hint" data-hide="review-kept"><input type="checkbox" aria-label="Keep repeated addresses" aria-describedby="keep-hint" checked data-show="review-kept">
          <div>
            <label for="keep">Keep repeated addresses</label>
            <p class="muted" id="keep-hint">Send one email per row, even when an address appears more than once. Turn this on only if each row is a different message, for example one row per appointment.</p>
            <p class="err" role="alert" data-show="review-keep-error">We couldn’t save this. Check your connection and try again.</p>
          </div>
        </div>

        <h2>Fields in your message</h2>
        <ul class="fields">
          <li>{CHECK}<span><span class="field">{{{{name}}}}</span> found. Every row has a value.</span></li>
          <li>{CHECK}<span><span class="field">{{{{clinic}}}}</span> found. Every row has a value.</span></li>
          <li class="warn" data-hide="review-missing">{WARN}<span><span class="field">{{{{date}}}}</span> found, but <strong>41 rows are empty</strong>. Their email will show nothing where {{{{date}}}} is. <a class="link" href="#">Download 41 rows with an empty date (CSV)</a></span></li>
          <li class="bad" data-show="review-missing">{WARN}<span><span class="field">date</span> <strong>missing</strong>. Your message uses <span class="field">{{{{date}}}}</span>, but your file has no <span class="field">date</span> column. Add the column and upload the file again, or <a class="link" href="#">edit the message</a>. You can’t send until this is fixed.</span></li>
        </ul>
        <p class="muted" data-show="review review-missing">Other columns in your file, not used in the message: phone, nric_last4.</p>

        <h2>Check a few recipients</h2>
        <div class="field-row findrow"><label for="rq">Find a recipient</label><p class="hint" id="rq-h">Email address or row number</p><div class="addr__row"><input class="input" id="rq" aria-describedby="rq-h" data-hide="review-find"><input class="input" aria-label="Find a recipient" value="Lim.Mei@example.com" data-show="review-find"><button class="btn btn--sm" type="button">Find</button></div></div>
        <p role="status" data-show="review-find">2 rows match “Lim.Mei@example.com”. <button class="link" type="button">Clear search</button></p>
        <div class="table-card wide-table" data-show="review-find"><table class="tbl" role="table"><caption class="visually-hidden">Rows matching “Lim.Mei@example.com”, with their status. Row numbers match your spreadsheet.</caption>
          <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" class="n">Row</th><th scope="col" role="columnheader">recipient</th><th scope="col" role="columnheader">Status</th><th scope="col" role="columnheader">name</th><th scope="col" role="columnheader">date</th></tr></thead>
          <tbody role="rowgroup">
            <tr role="row"><td role="cell" class="n"><span class="pfx">Row </span>3</td><th scope="row" role="rowheader">lim.mei@example.com</th><td role="cell"><span class="pfx">Status </span>Will receive</td><td role="cell"><span class="pfx">name </span>Lim Mei</td><td role="cell"><span class="pfx">date </span>24 Oct 2026, 10:30 am</td></tr>
            <tr role="row"><td role="cell" class="n"><span class="pfx">Row </span>2,940</td><th scope="row" role="rowheader">LIM.MEI@example.com</th><td role="cell"><span class="pfx">Status </span>Repeated, removed</td><td role="cell"><span class="pfx">name </span>Lim Mei</td><td role="cell"><span class="pfx">date </span>31 Oct 2026, 9:00 am</td></tr>
          </tbody></table></div>
        <button class="btn btn--sm only-phone" data-hide="review-find" type="button" aria-expanded="false" aria-controls="first5">View the first 5 recipients</button>
        <div class="table-card wide-table phone-collapsed" id="first5" data-hide="review-find"><table class="tbl" role="table"><caption>First 5 of 4,812 recipients, with the columns your message uses. Row numbers match your spreadsheet: row 1 is the header.</caption>
          <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" class="n">Row</th><th scope="col" role="columnheader">recipient</th><th scope="col" role="columnheader">name</th><th scope="col" role="columnheader">clinic</th><th scope="col" role="columnheader">date</th></tr></thead>
          <tbody role="rowgroup">{first}</tbody></table></div>
        <p class="muted"><span>Searches every row in your file.</span><span data-hide="review-find"> Before searching, this shows the first 5 recipients.</span></p>

        
      </div>
    </div>
    <div class="sheet__foot"><div class="end"><button class="btn btn--primary btn--lg" type="button">Done</button></div></div>
  </section>
</div>'''

body = main + dialog
BEHIND = '{"upload": "new", "upload-replace": "ready", "choose-list": "new", "choose-loading": "new", "choose-error": "new", "choose-nolists": "new", "review-list": "list-ready"' + ''.join(f', "{k}": "new"' for k in ERRS) + '}'
CSS = bcss + '''
  .sheet--choose { max-height: calc(100dvh - 48px); display: grid; grid-template-rows: auto minmax(0, 1fr) auto; }
  .sheet--choose .sheet__body { overflow: auto; }
  .file, .pick { display: grid; gap: var(--space-sm); }
  .src { border: 0; padding: 0; margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-sm); }
  .src__opt { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-sm); align-items: start; padding: var(--space-md); border: var(--rule-hair) solid var(--color-rule-2); border-radius: var(--radius-card); background: var(--color-paper-2); cursor: pointer; }
  .src__opt:has(input:checked:not([hidden])) { border: 2px solid var(--color-accent); background: var(--color-accent-soft); }
  .src__opt input, .pick input { accent-color: var(--color-accent); width: 18px; height: 18px; margin: var(--space-3xs) 0 0; }
  .src__opt small { display: block; color: var(--color-muted); font-size: var(--text-sm); }
  .pick .tbl td, .pick .tbl th { font-size: var(--text-sm); }
  .pick .r { width: 2.5rem; padding-right: 0; }
  .pick label { cursor: pointer; }
  .pick .input { width: 100%; max-width: 24rem; }
  .num { text-align: right; }
  .miss { display: flex; gap: var(--space-2xs); color: var(--color-warn); font-weight: 600; margin-top: var(--space-3xs); }
  .miss .icon { flex: none; margin-top: var(--space-3xs); }
  .small { font-size: var(--text-sm); }
  .snap { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); padding: var(--space-sm) var(--space-md); border-radius: var(--radius-card); background: var(--color-accent-soft); color: var(--color-accent); }
  .snap .icon { margin-top: var(--space-3xs); }
  .sk { display: inline-block; height: 0.9em; border-radius: 4px; background: var(--color-paper-3); vertical-align: middle; }
  @media (max-width: 40rem) { .sheet--choose { max-height: none; display: block; } .src { grid-template-columns: minmax(0, 1fr); } .num { text-align: left; } .pick .tbl tr { grid-template-columns: auto minmax(0, 1fr); column-gap: var(--space-xs); } .pick .tbl td.r { grid-row: 1 / span 3; } .pick .tbl tbody th, .pick .tbl td:not(.r) { grid-column: 2; } }
  .sheet--upload { max-height: calc(100dvh - 48px); display: grid; grid-template-rows: auto minmax(0, 1fr) auto; }
  .sheet--upload .sheet__body { gap: var(--space-sm); overflow: auto; }
  .zone { display: grid; justify-items: center; gap: var(--space-sm); padding: var(--space-lg); border: 2px dashed var(--color-rule-2); border-radius: var(--radius-card); background: var(--color-paper-2); text-align: center; }
  .scrim--drawer { place-items: stretch end; padding: 0; }
  .drawer { width: min(100%, 50rem); height: 100dvh; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; background: var(--color-paper); border: var(--rule-hair) solid transparent; box-shadow: -20px 0 50px -20px var(--color-shadow); }
  .drawer__head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); padding: var(--space-lg) var(--space-xl) var(--space-md); border-bottom: var(--rule-hair) solid var(--color-rule); }
  .drawer__body { overflow: auto; padding: var(--space-lg) var(--space-xl); }
  .drawer:focus { outline: none; }
  .review h2 { font-size: var(--text-lg); }
  .envelope--to { grid-template-columns: minmax(0, 1fr); padding: var(--space-lg) var(--space-xl); }
  .envelope--to .envelope__to { justify-self: start; }
  .review { display: grid; gap: var(--space-md); }
  .review h2 { margin: var(--space-md) 0 0; }
  .envelope--to { grid-template-columns: minmax(0, 1fr); padding: var(--space-lg) var(--space-xl); }
  .envelope--to .envelope__to { justify-self: start; }
  .tbl th { font-weight: 600; white-space: nowrap; }
  .tbl .means { color: var(--color-ink-2); font-size: var(--text-sm); }
  .tbl .n { font-weight: 600; font-size: var(--text-lg); }
  .nw { white-space: nowrap; }
  .invalid { display: grid; gap: var(--space-xs); }
  .invalid h3 { font-size: var(--text-md); }
  .keep { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-sm); align-items: start; padding: var(--space-md); background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); }
  .keep input { accent-color: var(--color-accent); width: 20px; height: 20px; margin: var(--space-3xs) 0 0; }
  .keep label { font-weight: 600; }
  .keep .err { color: var(--color-bad); font-weight: 600; margin-top: var(--space-xs); }
  .fields li.bad .icon { color: var(--color-bad); }
  .findrow label { font-size: var(--text-sm); font-weight: 400; }
  .addr__row { display: flex; gap: var(--space-xs); align-items: center; max-width: 30rem; }
  .wide-table caption { caption-side: top; text-align: left; padding: var(--space-sm) var(--space-lg); color: var(--color-muted); font-size: var(--text-sm); }
  .wide-table td, .wide-table tbody th { font-size: var(--text-sm); font-weight: 400; }
  .pfx { display: none; }
  @media (max-width: 40rem) {
    .pfx { display: inline; color: var(--color-muted); }
    .invalid .tbl tr, .wide-table .tbl tr { grid-template-columns: auto minmax(0, 1fr); column-gap: var(--space-sm); padding-block: var(--space-xs); }
    .invalid .tbl td, .wide-table .tbl td, .wide-table .tbl tbody th { grid-column: 1 / -1; text-align: left; }
    .invalid .tbl td.n, .wide-table .tbl td.n { grid-column: 1; font-weight: 600; font-size: var(--text-sm); }
    .invalid .tbl td.n + td, .wide-table .tbl td.n + th { grid-column: 2; grid-row: 1; overflow-wrap: anywhere; }
    .wide-table caption { padding-inline: var(--space-md); }
  }
  .fields { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-xs); }
  .fields li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); align-items: baseline; }
  .fields li .icon { color: var(--color-ok); transform: translateY(2px); }
  .fields li.warn .icon { color: var(--color-warn); }
  @media (max-width: 40rem) { .zone { padding: var(--space-xl) var(--space-md); } .envelope--to { padding: var(--space-md); } .envelope--to .count { font-size: var(--text-4xl); } .tbl .means { grid-row: 2; } .tbl th { white-space: normal; } }
  .only-phone { display: none; }
  .wide-table .n, .invalid .n { font-size: var(--text-sm); font-weight: 600; }
  @media (max-width: 40rem) { .only-phone { display: inline-flex; justify-self: start; } .phone-collapsed { display: none; } .drawer { width: 100%; } .drawer__head, .drawer__body { padding-inline: var(--space-md); } .scrim--drawer { padding: 0; } }'''

page('recipients.html', 'Recipients', 'Recipients on the campaign page (D-118): choosing a mailing list or a CSV file, every file error, and the review in a side panel.', STATES, 'choose-list', body, CSS, inert_shell=True, body_attrs=f" data-behind='{BEHIND}'")

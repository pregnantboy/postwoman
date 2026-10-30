from common import *

ERRS = {
    'err-excel': ('flu-oct.xlsx is an Excel file', 'Postman needs a CSV file. In Excel, choose File &gt; Save As, pick “CSV UTF-8 (Comma delimited) (.csv)”, then upload the new file.'),
    'err-type': ('report.pdf isn’t a CSV file', 'Upload a file that ends in .csv. To make one from a spreadsheet, choose File &gt; Save As (or Download) and pick CSV.'),
    'err-size': ('flu-oct.csv is 240 MB. The limit is 200 MB.', 'Delete columns your message doesn’t use, or split the rows into 2 files and create a campaign for each.'),
    'err-column': ('We couldn’t find a recipient column', 'Your columns are: Email, Name, Clinic, Date. Rename the column with email addresses to <strong>recipient</strong>, save the file, and upload it again.'),
    'err-rows': ('flu-oct.csv has more than 1,000,000 rows', 'That’s the limit for one file. Split it into files of up to 1,000,000 rows each, and create a campaign for each file.'),
    'err-malformed': ('We couldn’t read flu-oct.csv', 'It may have a missing closing quote mark or a very long row. Open it in Excel, choose File &gt; Save As &gt; CSV UTF-8, then upload the new file.'),
    'err-utf8': ('flu-oct.csv isn’t saved as CSV UTF-8', 'In Excel, choose File &gt; Save As, pick “CSV UTF-8 (Comma delimited) (.csv)”, then upload the new file.'),
    'err-empty': ('flu-oct.csv has no recipients', 'We found the column names but no rows under them. Check that you saved and picked the right file.'),
    'err-network': ('The upload stopped', 'Check your connection, then try again. flu-oct.csv is still selected.'),
    'err-server': ('We couldn’t check flu-oct.csv', 'Something went wrong on our side, not in your file. Upload it again. If it keeps happening, <a class="link" href="#">contact us</a>.'),
}
STATES = ['upload', 'uploading', 'checking'] + list(ERRS) + ['review', 'review-invalid', 'review-zero', 'review-missing', 'review-keep-error']
E = ' '.join(ERRS)

errs = ''.join(f'''
      <div class="note note--error" role="alert" tabindex="-1" data-show="{k}">{WARN}<div><p><strong>{t}</strong></p><p>{d}</p>{'<button class="btn btn--sm" type="button">Try again</button>' if k == 'err-network' else ''}</div></div>''' for k, (t, d) in ERRS.items())

RV = 'review review-invalid review-zero review-missing review-keep-error'
LEFT = [('312', 'Invalid addresses', 'We can’t send to these. Fix them in your file and upload it again, or send without them.', '<button class="link nw" type="button" aria-expanded="false" aria-controls="invalid-rows" data-hide="review-invalid">View 312 invalid addresses</button><button class="link nw" type="button" aria-expanded="true" aria-controls="invalid-rows" data-show="review-invalid">Hide the invalid addresses</button>', 'None. Every address can receive email.'),
        ('48', 'Repeated addresses removed', 'Each person gets one email.', '<a class="link" href="#">Download 48 repeated rows (CSV)</a>', 'None in your file.'),
        ('27', 'Unsubscribed', 'They unsubscribed from an email you sent before, so they won’t get this one.', '<a class="link" href="#">Download 27 unsubscribed rows (CSV)</a>', 'None in your file.'),
        ('3', 'Bounced or reported as spam before', 'Emails to these addresses bounced, or the person reported a government email as spam. We won’t send to them.', '<a class="link" href="#">Download 3 rows (CSV)</a>', 'None in your file.')]
left = ''.join(f'''<tr role="row"><th scope="row" role="rowheader">{l}</th><td role="cell" class="wide means"><span data-hide="review-zero">{m} {a}</span><span data-show="review-zero">{z}</span></td><td role="cell" class="n"><span data-hide="review-zero">{n}</span><span data-show="review-zero" class="muted">0</span></td></tr>''' for n, l, m, a, z in LEFT)
INVALID = [('14', 'tan.ah.kow@exmaple', 'Not a valid email address'), ('207', 'lim mei@example.com', 'Not a valid email address'), ('1,033', '', 'No email address'), ('2,410', 'siti@@example.com', 'Not a valid email address'), ('3,987', 'raj.kumar@example', 'Not a valid email address')]
invalid = ''.join(f'<tr role="row"><td role="cell" class="n"><span class="pfx">Row </span>{r}</td><td role="cell">{e or "<span class=muted>(empty)</span>"}</td><td role="cell" class="means">{w}</td></tr>' for r, e, w in INVALID)
FIRST = [('2', 'tan.ah.kow@example.com', 'Tan Ah Kow', 'Bukit Batok Polyclinic', '24 Oct 2026, 10:00 am'), ('3', 'lim.mei@example.com', 'Lim Mei', 'Bukit Batok Polyclinic', '24 Oct 2026, 10:30 am'), ('4', 'siti.n@example.com', 'Siti Nurhaliza', 'Jurong Polyclinic', '25 Oct 2026, 9:00 am'), ('5', 'raj.k@example.com', 'Raj Kumar', 'Jurong Polyclinic', '25 Oct 2026, 9:15 am'), ('6', 'wong.mh@example.com', 'Wong Mei Hua', 'Ang Mo Kio Polyclinic', '26 Oct 2026, 2:00 pm')]
first = ''.join(f'<tr role="row"><td role="cell" class="n"><span class="pfx">Row </span>{r}</td><th scope="row" role="rowheader">{e}</th><td role="cell"><span class="pfx">name </span>{a}</td><td role="cell"><span class="pfx">clinic </span>{b}</td><td role="cell"><span class="pfx">date </span>{c}</td></tr>' for r, e, a, b, c in FIRST)

body = f'''<main id="main" class="container">
  <div class="head">
    <a class="back link" href="campaign.html">Back to Flu jab reminder, Oct 2026</a>
    <h1>Recipients</h1>
  </div>

  <div class="split">
    <div class="main-col">
      <section class="drop" data-show="upload {E}" aria-labelledby="up-h">
        <h2 id="up-h">Upload a CSV file with the people who should get this email</h2>
        {errs}
        <div class="zone">
          <p>Drag a CSV file here, or</p>
          <button class="btn" type="button">Choose file</button>
          <p class="muted">CSV files only (.csv). Up to 1,000,000 rows and 200 MB.</p>
        </div>
      </section>

      <section class="drop" data-show="uploading" aria-labelledby="ul-h">
        <h2 id="ul-h">Uploading your file</h2>
        <div class="zone zone--busy">
          <p><strong>flu-oct.csv</strong>, 2.1 MB</p>
          <progress value="60" max="100" aria-label="Upload progress">60%</progress>
          <p role="status">60% uploaded</p>
          <button class="btn btn--sm" type="button">Cancel upload</button>
        </div>
        <p class="muted">Keep this page open until the upload finishes. After that you can leave while we check the rows.</p>
      </section>

      <section class="drop" data-show="checking" aria-labelledby="ck-h">
        <h2 id="ck-h">Checking your file</h2>
        <div class="zone zone--busy">
          <p><strong>flu-oct.csv</strong>, 2.1 MB, uploaded</p>
          <p role="status">{SPIN} Checking rows… 7,100 checked so far</p>
        </div>
        <p class="muted">You can leave this page or work on other steps. We’ll keep checking and show the results here. Large files can take a few minutes.</p>
      </section>

      <section data-show="{RV}" aria-labelledby="rv-h" class="review">
        <div class="envelope envelope--to">
          <div class="envelope__to">
            <span class="lbl" id="rv-h">Will receive this email</span>
            <strong class="count">4,812 <small>recipients</small></strong>
            <p>from flu-oct.csv, 5,202 rows <button class="link" type="button">Upload a different file</button></p>
          </div>
        </div>

        <h2 data-hide="review-zero">Left out (390)</h2><h2 data-show="review-zero">Left out (0)</h2>
        <div class="table-card"><table class="tbl" role="table"><caption class="visually-hidden">Rows that won’t get this email, and why</caption><tbody role="rowgroup">{left}</tbody></table></div>
        <section class="invalid" id="invalid-rows" aria-labelledby="inv-h" data-show="review-invalid">
          <h3 id="inv-h">312 invalid addresses</h3>
          <div class="table-card"><table class="tbl" role="table"><caption class="visually-hidden">Invalid addresses. Row numbers match your spreadsheet: row 1 is the header.</caption>
            <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" class="n">Row</th><th scope="col" role="columnheader">recipient</th><th scope="col" role="columnheader">Why we can’t send</th></tr></thead>
            <tbody role="rowgroup">{invalid}</tbody></table></div>
          <p class="muted">Showing the first 5 of 312. The download has all of them, with a “reason” column. <a class="link" href="#">Download 312 invalid rows (CSV)</a></p>
          <p>To send to them, fix the addresses in your file and upload it again. If you don’t, they’re left out and everyone else still gets the email.</p>
        </section>
        <p class="muted">Each row is counted once. We check unsubscribes and bounces again when you send, so these numbers can go down a little.</p>

        <div class="keep">
          <input type="checkbox" id="keep" aria-describedby="keep-hint">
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
        <div class="field-row findrow"><label for="rq">Find a recipient</label><p class="hint" id="rq-h">Email address or row number</p><div class="addr__row"><input class="input" id="rq" aria-describedby="rq-h"><button class="btn btn--sm" type="button">Find</button></div></div>
        <div class="table-card wide-table"><table class="tbl" role="table"><caption>First 5 of 4,812 recipients, with the columns your message uses. Row numbers match your spreadsheet: row 1 is the header.</caption>
          <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" class="n">Row</th><th scope="col" role="columnheader">recipient</th><th scope="col" role="columnheader">name</th><th scope="col" role="columnheader">clinic</th><th scope="col" role="columnheader">date</th></tr></thead>
          <tbody role="rowgroup">{first}</tbody></table></div>
        <p class="muted">Searches every row in your file. Before searching, this shows the first 5 recipients.</p>

        <div class="foot-done"><button class="btn btn--primary btn--lg" type="button">Done</button></div>
      </section>
    </div>

    <aside class="side" aria-labelledby="needs-h" data-hide="{RV}">
      <h2 id="needs-h">What your file needs</h2>
      <p>A column named <strong>recipient</strong> with email addresses, and a column for each field in your message: <span class="field">name</span> <span class="field">clinic</span> <span class="field">date</span>.</p>
      <a class="link" href="#">Download a sample file with your columns (CSV)</a>
    </aside>
  </div>
</main>'''

CSS = '''  .head .done { margin-left: auto; }
  .split { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: var(--space-2xl); align-items: start; }
  .main-col h2 { margin-bottom: var(--space-md); }
  .drop { display: grid; gap: var(--space-md); }
  .drop h2 { margin: 0; }
  .zone { display: grid; justify-items: center; gap: var(--space-sm); padding: var(--space-2xl) var(--space-lg); border: 2px dashed var(--color-rule-2); border-radius: var(--radius-card); background: var(--color-paper-2); text-align: center; }
  .zone--busy { border-style: solid; border-color: var(--color-rule); }
  .zone--busy [role="status"] { display: inline-flex; align-items: center; gap: var(--space-xs); }
  progress { appearance: none; width: min(100%, 24rem); height: 8px; border: 0; border-radius: 4px; background: var(--color-rule); overflow: hidden; }
  progress::-webkit-progress-bar { background: var(--color-rule); } progress::-webkit-progress-value { background: var(--color-accent); } progress::-moz-progress-bar { background: var(--color-accent); }
  .side { display: grid; gap: var(--space-sm); justify-items: start; padding: var(--space-lg); background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); }
  .side .btn { white-space: normal; text-align: left; padding-block: var(--space-xs); line-height: 1.3; }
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
  .foot-done { display: flex; justify-content: flex-end; padding-top: var(--space-md); border-top: var(--rule-hair) solid var(--color-rule); }
  .fields { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-xs); }
  .fields li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); align-items: baseline; }
  .fields li .icon { color: var(--color-ok); transform: translateY(2px); }
  .fields li.warn .icon { color: var(--color-warn); }
  @media (max-width: 40rem) { .zone { padding: var(--space-xl) var(--space-md); } .envelope--to { padding: var(--space-md); } .envelope--to .count { font-size: var(--text-4xl); } .tbl .means { grid-row: 2; } .tbl th { white-space: normal; } }'''

page('recipients.html', 'Recipients', 'The To view: upload a recipients file, its progress and every error, then the review of who will get the email.', STATES, 'upload', body, CSS)

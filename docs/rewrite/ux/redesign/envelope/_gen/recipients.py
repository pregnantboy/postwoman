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
STATES = ['upload', 'uploading', 'checking'] + list(ERRS) + ['review']
E = ' '.join(ERRS)

errs = ''.join(f'''
      <div class="note note--error" role="alert" tabindex="-1" data-show="{k}">{WARN}<div><p><strong>{t}</strong></p><p>{d}</p>{'<button class="btn btn--sm" type="button">Try again</button>' if k == 'err-network' else ''}</div></div>''' for k, (t, d) in ERRS.items())

LEFT = [('312', 'Invalid addresses', 'We can’t send to these. Fix them in your file and upload it again, or send without them.', 'View 312 invalid addresses'),
        ('48', 'Repeated addresses removed', 'Each person gets one email.', 'Download 48 repeated rows (CSV)'),
        ('27', 'Unsubscribed', 'They unsubscribed from an email you sent before, so they won’t get this one.', 'Download 27 unsubscribed rows (CSV)'),
        ('3', 'Bounced or reported as spam before', 'Emails to these addresses bounced, or the person reported a government email as spam. We won’t send to them.', 'Download 3 rows (CSV)')]
left = ''.join(f'<tr><th scope="row">{l}</th><td class="wide means">{m} <a class="link" href="#">{a}</a></td><td class="n">{n}</td></tr>' for n, l, m, a in LEFT)

body = f'''<main id="main" class="container">
  <div class="head">
    <a class="back link" href="campaign.html">Back to Flu jab reminder, Oct 2026</a>
    <h1>Recipients</h1>
    <button class="btn btn--primary btn--lg done" type="button" data-show="review">Done</button>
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

      <section data-show="review" aria-labelledby="rv-h" class="review">
        <div class="envelope envelope--to">
          <div class="envelope__to">
            <span class="lbl" id="rv-h">Will receive this email</span>
            <strong class="count">4,812 <small>recipients</small></strong>
            <p>from flu-oct.csv, 5,202 rows <button class="link" type="button">Upload a different file</button></p>
          </div>
        </div>
        <h2>Left out (390)</h2>
        <div class="table-card"><table class="tbl"><caption class="visually-hidden">Rows that won’t get this email, and why</caption><tbody>{left}</tbody></table></div>
        <p class="muted">Each row is counted once. We check unsubscribes and bounces again when you send, so these numbers can go down a little.</p>
        <h2>Fields in your message</h2>
        <ul class="fields">
          <li>{CHECK}<span><span class="field">{{{{name}}}}</span> found. Every row has a value.</span></li>
          <li>{CHECK}<span><span class="field">{{{{clinic}}}}</span> found. Every row has a value.</span></li>
          <li class="warn">{WARN}<span><span class="field">{{{{date}}}}</span> found, but 41 rows are empty. Their email will show nothing where {{{{date}}}} is. <a class="link" href="#">Download 41 rows with an empty date (CSV)</a></span></li>
        </ul>
      </section>
    </div>

    <aside class="side" aria-labelledby="needs-h" data-hide="review">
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
  .fields { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-xs); }
  .fields li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); align-items: baseline; }
  .fields li .icon { color: var(--color-ok); transform: translateY(2px); }
  .fields li.warn .icon { color: var(--color-warn); }
  @media (max-width: 40rem) { .zone { padding: var(--space-xl) var(--space-md); } .envelope--to { padding: var(--space-md); } .envelope--to .count { font-size: var(--text-4xl); } .tbl .means { grid-row: 2; } .tbl th { white-space: normal; } }'''

page('recipients.html', 'Recipients', 'The To view: upload a recipients file, its progress and every error, then the review of who will get the email.', STATES, 'upload', body, CSS)

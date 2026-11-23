from common import *

# UX-58 (S-055, S-057, S-062; SA-54): Stop, Stopping, Stopped, Resume, Halted, Download report. Dialog states sit over the
# page state they open from (EXPAND), so the page behind them is the real one.
STATES = ['loading', 'firstfail', '9a', '9a-slow', '9b', '9c', '9d', '9e', '9e-problems', '9f',
          'stop-confirm', 'stop-failed', 'stopping', 'stopped', 'resume-confirm', 'resume-failed', 'halting', 'halted',
          'report-downloading', 'report-deleted', 'stop-noreply',
          # UX-63 (S-054, SA-60): scheduled, change the time, cancel back to draft
          'scheduled', 'scheduled-list', 'reschedule', 'reschedule-past', 'cancel-confirm', 'cancel-failed', 'cancel-too-late', 'reschedule-too-late',
          # UX-70 (S-064, S-065): Refresh pressed, and Sending as reduced motion shows it (nothing moves)
          'refreshing', 'reduced',
          # UX-72 (S-056, SA-68 §6): retry failed and unsent emails after Sent; unconfirmed is opt-in
          'retry-confirm', 'retry-unconfirmed', 'retry-failed', 'unconf-only', 'retry-unconf-only']
EXPAND = {'scheduled': 'reschedule reschedule-past cancel-confirm cancel-failed', '9a': 'cancel-too-late reschedule-too-late', 'stopping': 'stop-noreply', '9b': 'stop-confirm stop-failed refreshing reduced', 'stopped': 'resume-confirm resume-failed', '9e-problems': 'report-downloading report-deleted retry-confirm retry-unconfirmed retry-failed unconf-only retry-unconf-only'}
DIALOG = 'retry-confirm retry-unconfirmed retry-failed retry-unconf-only stop-confirm stop-failed resume-confirm resume-failed reschedule reschedule-past cancel-confirm cancel-failed'
SCHED = 'scheduled scheduled-list'
CLOCK = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'
STOP = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="3.5" width="9" height="9" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
ALERT = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2M8 10.6v1.2" stroke="currentColor" stroke-width="1.6"/></svg>'
REPORT_OK = '9d 9e 9e-problems stopped halted halting'
FILE = 'flu-jab-reminder-oct-2026-report-30-oct-2026-1120.csv'
SENT = '9d 9e 9e-problems 9f stopped halted halting'
MEANING = [
    ('delivered', 'Delivered', 'The recipient’s email provider accepted it.', False),
    ('accepted', 'Waiting for a result', 'Handed over for delivery. The recipient’s email provider hasn’t replied yet.', False),
    ('queued', 'Waiting to send', 'Waiting its turn.', False),
    ('unsent', 'Not sent', 'Held when sending stopped. Resume sends these.', False),
    ('bounced', 'Bounced', 'The address doesn’t exist or the mailbox refused it. Postman won’t email this address again.', True),
    ('complained', 'Reported as spam', 'Delivered, then the recipient marked it as spam. Postman won’t email them again.', True),
    ('failed', 'Failed', 'Postman couldn’t send it, or the email service refused it. It didn’t reach the recipient. Resume tries these again.', True),
    ('unconfirmed', 'Unconfirmed', 'Handed over, but no result came back, so it may have arrived. Postman doesn’t send these again, so nobody gets it twice.', True),
]
SENDING = dict(delivered=1180, accepted=62, queued=3562, bounced=6, complained=0, failed=0, unconfirmed=2)
CLEAN = dict(delivered=4790, accepted=22, bounced=0, complained=0, failed=0, unconfirmed=0)
BELOW = dict(delivered=4778, accepted=22, bounced=12, complained=0, failed=0, unconfirmed=0)
PROB = dict(delivered=4770, accepted=24, bounced=12, complained=1, failed=3, unconfirmed=2)
STOPPING = dict(delivered=1200, accepted=54, unsent=3550, bounced=6, complained=0, failed=0, unconfirmed=2)
STOPPED = dict(delivered=1248, accepted=6, unsent=3550, bounced=6, complained=0, failed=0, unconfirmed=2)
HALTED = dict(delivered=210, accepted=16, unsent=4572, bounced=14, complained=0, failed=0, unconfirmed=0)


MEANS = ''.join(f'<dt>{l}</dt><dd>{m}</dd>' for k, l, m, _ in MEANING) + '<dt>Not sent to</dt><dd>Decided when sending started: addresses that aren’t valid, and people who unsubscribed or whose earlier email bounced or was reported as spam.</dd>'


def tbody(c, show, resume=False):
    """resume: Stopped and Halted, where Resume retries Failed rows too (D-147 (6))."""
    rows = ''
    for k, label, means, problem in MEANING:
        if k not in c:
            continue
        n = c[k]
        cls = 'warn' if problem and n else ('zero' if not n else '')
        icon = WARN if cls == 'warn' else ''
        if resume and k == 'failed':
            pass
        rows += f'<tr class="{cls}"><th scope="row">{icon}{label}</th><td class="n">{n:,}</td></tr>'
    rows += f'<tr class="total"><th scope="row">Total</th><td class="n">{sum(c.values()):,}</td></tr>'
    return f'<tbody data-show="{show}">{rows}</tbody>'


def postmark(show, cls, main, sub):
    waves = '<svg class="waves" viewBox="0 0 64 44" aria-hidden="true"><path d="M0 8c8-6 16 6 24 0s16 6 24 0 12 4 16 2M0 22c8-6 16 6 24 0s16 6 24 0 12 4 16 2M0 36c8-6 16 6 24 0s16 6 24 0 12 4 16 2" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>'
    return f'<p class="postmark {cls}" data-show="{show}">{waves}<span><span class="visually-hidden">Status: </span><strong>{main}</strong>{sub}</span></p>'


SYNC = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 6.5A5.2 5.2 0 0 0 3.4 5M3 9.5A5.2 5.2 0 0 0 12.6 11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M3 2.5V5.3h2.8M13 13.5v-2.8h-2.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>'
LETTER = '<svg viewBox="0 0 16 11"><rect x="0.75" y="0.75" width="14.5" height="9.5" rx="1" fill="var(--color-paper-2)" stroke="currentColor" stroke-width="1.5"/><path d="m1.5 1.5 6.5 5 6.5-5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'
REFRESH = '<button class="btn btn--sm" type="button">Refresh</button>'
# One slot under the run, above the counts it describes. Live: 5 s polls (RunStatus.tsx:23); after: 60 s for 24 h (:24-25).
LIVE_SYNC = [('9a 9a-slow', '10:56:04'), ('9b', '10:58:05'), ('stopping', '10:58:07'), ('halting', '10:59:02')]
AFTER_SYNC = [('9d 9e 9e-problems', '11:20:14'), ('stopped', '11:02:10'), ('halted', '11:03:40')]
SYNC_LINE = ''.join(f'<p class="sync" data-show="{st}" data-hide="refreshing report-deleted">{SYNC}<span>Updates every 5 seconds. Updated {t} am SGT</span>{REFRESH}</p>' for st, t in LIVE_SYNC)
# D-161: after Sent the late-results sentence joins the sync line, so the fact is said once.
SYNC_LINE += ''.join(f'<p class="sync" data-show="{st}" data-hide="report-deleted report-downloading">{SYNC}<span>{"Results can take a few hours to arrive. " if st.startswith("9d") else ""}Updates every minute. Updated {t} am SGT</span>{REFRESH}</p>' for st, t in AFTER_SYNC)
SYNC_LINE += f'<p class="sync" data-show="refreshing">{SYNC}<span>Updates every 5 seconds. Updated 10:58:05 am SGT</span><button class="btn btn--sm" type="button" aria-disabled="true">{SPIN}Refreshing…</button></p>'
# 9c and firstfail fold into the same slot and the same Refresh button.
SYNC_LINE += f'<p class="sync note note--error" data-show="9c">{WARN}<span>Couldn’t refresh at 10:58:35 am SGT. Showing numbers from 10:58:05 am SGT. Retrying…</span>{REFRESH}</p>'
SYNC_LINE += f'<p class="sync note note--error" data-show="firstfail">{WARN}<span>Couldn’t refresh at 10:57:03 am SGT. Retrying…</span>{REFRESH}</p>'

body = f'''<main id="main" class="container">
  <div class="head">
    <a class="back link" href="list.html">Back to campaigns</a>
    <h1>Flu jab reminder, Oct 2026 <button class="btn btn--quiet btn--sm rename" type="button" data-hide="loading">Rename</button></h1>
  </div>
  <p class="muted" data-show="loading">Loading sending status…</p>

  <div class="split" data-hide="loading">
    <div>
      <section class="envelope" aria-label="What you sent">
        {env_from()}
        <div class="envelope__to" data-hide="9f scheduled-list">
          <span class="lbl">To</span>
          <strong class="count">4,812 <small>recipients</small></strong>
          <p>from flu-oct.csv</p>
        </div>
        <div class="envelope__to" data-show="scheduled-list">
          <span class="lbl">To</span>
          <strong class="count">4,782 <small>recipients now</small></strong>
          <p>from the list Flu jab reminders, counted again at the start</p>
        </div>
        <div class="envelope__to" data-show="9f">
          <span class="lbl">To</span>
          <strong class="count count--empty">Nobody</strong>
          <p>flu-oct.csv, nobody left to send to</p>
        </div>
        {postmark(SCHED, 'postmark--live', 'Scheduled', '20 Nov 2026<br>9:00 am SGT')}
        {postmark('9a 9a-slow', 'postmark--live', 'Starting', '30 Oct 2026<br>10:56 am SGT')}
        {postmark('9b 9c', 'postmark--live', 'Sending', '30 Oct 2026<br>from 10:56 am SGT')}
        {postmark('9d', 'postmark--ok is-landing', 'Sent', '30 Oct 2026<br>11:04 am SGT')}{postmark('9e', 'postmark--ok', 'Sent', '30 Oct 2026<br>11:04 am SGT')}
        {postmark('9f', 'postmark--ok', 'Sent', '30 Oct 2026<br>10:56 am SGT')}
        {postmark('9e-problems', '', 'Sent with problems', '30 Oct 2026<br>11:04 am SGT')}
        {postmark('stopping', 'postmark--live', 'Stopping', '30 Oct 2026<br>10:58 am SGT')}
        {postmark('stopped', '', 'Stopped', '30 Oct 2026<br>10:58 am SGT')}
        {postmark('halting halted', '', 'Halted', '30 Oct 2026<br>10:59 am SGT')}
      </section>

      <div class="result">
        <h2 data-show="{SCHED}">Scheduled for Fri 20 Nov 2026, 9:00 am SGT</h2>
        <p data-show="{SCHED}">To edit the email, cancel the schedule first.</p>
        <div class="acts" data-show="{SCHED}"><button class="btn" type="button">{CLOCK}Change time</button><button class="btn" type="button">Cancel schedule</button></div>
        <div class="note" id="toolate" tabindex="-1" data-show="cancel-too-late">{INFO}<p>Sending started before your cancel reached us, so the schedule wasn’t cancelled. You can stop sending once it’s under way.</p></div>
        <div class="note" tabindex="-1" data-show="reschedule-too-late">{INFO}<p>Sending started before your new time reached us, so it’s sending now. You can stop sending once it’s under way.</p></div>
        <h2 id="run-h" tabindex="-1" data-show="9a 9a-slow">Starting…</h2>
        <h2 data-show="9b 9c">Sending: 1,250 of 4,812 done</h2>
        <h2 data-show="9d">Sent to 4,812 of 4,812</h2>
        <h2 data-show="9e">Sent to 4,800 of 4,812</h2>
        <h2 data-show="9e-problems">Sent to 4,795 of 4,812</h2>
        <h2 data-show="9f">Nobody was left to send to</h2>
        <h2 data-show="stopping">Stopping…</h2>
        <div class="note" id="noreply" tabindex="-1" data-show="stop-noreply">{INFO}<p>We didn’t hear back. Check the status below before trying again.</p></div>
        <h2 data-show="stopped">Stopped: sent to 1,262 of 4,812</h2>
        <h2 data-show="halting halted">Halted: too many emails bounced</h2>

        <p data-show="9a 9a-slow">Sending begins in a few seconds. You can leave this page.</p>
        <p data-show="9a-slow"><strong>This is taking longer than usual.</strong> You don’t need to do anything, and nobody gets the email twice. If it’s still starting at 11:11 am SGT, <a class="link" href="#">contact us</a>.</p>
        <div class="run" data-show="9b 9c" style="--p: 26%"><span class="flight" aria-hidden="true"><i>{LETTER}</i><i>{LETTER}</i><i>{LETTER}</i></span><progress value="1250" max="4812" aria-label="Sending progress">1,250 of 4,812 done</progress></div>
        <p data-show="9b 9c">You can leave this page. Sending carries on.</p>
        <div class="acts" data-show="9b 9c"><button class="btn" type="button">{STOP}Stop sending</button></div>
        <p data-show="stopping">No new emails go out. Emails already handed over finish in a few seconds.</p>
        <p data-show="halting halted">14 of the first 240 emails bounced. That usually means old or mistyped addresses.</p>
        <div class="note note--warn next" data-show="halting halted">{WARN}<div><p><strong>What to do next</strong></p><ol>
          <li>Download the report and filter Status for Bounced.</li>
          <li>If the rest of your file is right, resume. Bounced addresses are skipped. If not, leave this campaign stopped and send a new campaign with a corrected file.</li>
        </ol></div></div>
        <div class="acts" data-show="{REPORT_OK}">
          <button class="btn btn--primary" type="button" data-show="stopped">Resume sending</button>
          <a class="btn" href="#" download data-hide="halting halted">Download report</a>
          <a class="btn btn--primary" href="#" download data-show="halting halted">Download report</a>
          <button class="btn" type="button" data-show="9e-problems" data-hide="report-deleted unconf-only retry-unconf-only">Retry 3 failed emails</button>
          <button class="btn" type="button" data-show="unconf-only retry-unconf-only">Retry 2 unconfirmed emails</button>
          <button class="btn" type="button" data-show="halted">Resume sending</button>
          <button class="btn" type="button" aria-disabled="true" aria-describedby="resume-why" data-show="halting">Resume sending</button>
          <p class="muted small" id="resume-why" data-show="halting">You can resume in a few seconds, once the last emails finish.</p>
        </div>
        <p class="muted small" data-show="{REPORT_OK}">Available until 29 Nov 2026</p>
        <p class="status-line" role="status" data-show="report-downloading">{CHECK}<span>Downloading {FILE}. A large file can take a minute.</span></p>
        <p class="muted small" data-show="report-deleted">The report and recipient details were deleted on 29 Nov 2026, 30 days after sending. The counts below stay.</p>
        <p data-show="9f">Everyone unsubscribed or bounced before sending started, so nothing was sent.</p>
{SYNC_LINE}
      </div>

      <div class="table-card counts" data-show="9b 9c 9d 9e 9e-problems stopping stopped halting halted">
        <table class="tbl">
          <caption class="visually-hidden">What happened to each email, with the number of emails in each state</caption>
          <thead><tr><th scope="col">Status</th><th scope="col" class="n">Emails</th></tr></thead>
          {tbody(SENDING, '9b 9c')}{tbody(CLEAN, '9d')}{tbody(BELOW, '9e')}{tbody(PROB, '9e-problems')}{tbody(STOPPING, 'stopping')}{tbody(STOPPED, 'stopped', True)}{tbody(HALTED, 'halting halted', True)}
        </table>
      </div>

      <div class="table-card counts left" data-show="9b 9c 9d 9e 9e-problems stopping stopped halting halted">
        <table class="tbl">
          <caption>Not sent to</caption>
          <tbody>
            <tr><th scope="row">Invalid address</th><td class="n">312</td></tr>
            <tr><th scope="row">Unsubscribed or bounced before</th><td class="n">30</td></tr>
          </tbody>
        </table>
      </div>

      <details class="meanings" data-show="9b 9c 9d 9e 9e-problems stopping stopped halting halted"><summary>What each status means</summary><dl>{MEANS}</dl></details>

      <section class="letter sent-preview" aria-labelledby="wys-h">
        <div class="letter__head">
          <h2 id="wys-h"><span data-hide="{SCHED}">What you sent</span><span data-show="{SCHED}">What you’re sending</span></h2>
          <p class="muted" data-hide="report-deleted {SCHED}">Row 2</p>
          <p class="muted" data-show="scheduled">Row 2</p>
          <p class="muted" data-show="scheduled-list">tan.ah.kow@example.com</p>
          
        </div>
        <div class="mail">
          <div class="mail__mast">Singapore Government emails are sent from .gov.sg addresses</div>
          <div class="mail__body">
            <p><strong>Your free flu jab is ready, Tan Ah Kow</strong></p>
            <p>Dear Tan Ah Kow,</p>
            <p>Your free flu jab is ready. Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am.</p>
          </div>
        </div>
      </section>
    </div>

    <aside class="side" aria-label="Details">
      <dl>
        <dt data-hide="firstfail {SCHED}">Started</dt><dd data-hide="firstfail {SCHED}">Fri 30 Oct 2026, 10:56 am SGT</dd>
        
        
        <dt data-show="stopping stopped">Stopped</dt><dd data-show="stopping stopped">10:58 am SGT</dd>
        <dt data-show="halting halted">Halted</dt><dd data-show="halting halted">10:59 am SGT</dd>
        
      </dl>
      <a class="btn btn--sm" href="#" target="_blank" rel="noopener" data-show="{SENT}">Tell us how this went<span class="visually-hidden"> (opens a form in a new tab)</span></a>
    </aside>
  </div>
<p class="visually-hidden" role="status"><span data-show="cancel-too-late">Sending started before your cancel reached us.</span><span data-show="reschedule-too-late">Sending started before your new time reached us.</span><span data-show="9b">Sending started.</span><span data-show="9c firstfail">Couldn’t refresh. Retrying.</span><span data-show="9d">Sending finished. Sent to 4,812 of 4,812.</span><span data-show="9e">Sending finished. Sent to 4,800 of 4,812.</span><span data-show="9e-problems">Sending finished. Sent to 4,795 of 4,812.</span><span data-show="9f">Sending finished. Nobody was left to send to.</span><span data-show="stopping">Stopping.</span><span data-show="stopped">Sending stopped. Sent to 1,262 of 4,812.</span><span data-show="halting">Sending halted: too many emails bounced.</span><span data-show="halted">You can resume sending now.</span><span data-show="report-downloading">Downloading the report.</span></p>
</main>
<div class="scrim" data-show="{DIALOG}">
  <section class="sheet" role="alertdialog" aria-modal="true" aria-labelledby="retry-h" aria-describedby="retry-sum" data-show="retry-confirm retry-unconfirmed retry-failed retry-unconf-only">
    <header><h2 class="title" id="retry-h"><span data-hide="retry-unconf-only">Retry failed emails?</span><span data-show="retry-unconf-only">Retry unconfirmed emails?</span></h2></header>
    <div class="sheet__body">
      <div class="note note--error" role="alert" tabindex="-1" data-show="retry-failed">{ALERT}<div><p><strong>We couldn’t start the retry. Nothing was sent.</strong></p><p>Try again in a minute. If it keeps happening, <a class="link" href="#">contact us</a>.</p></div></div>
      <div id="retry-sum">
        <div class="envelope">
          {env_from()}
          <p class="stamp stamp--live" aria-hidden="true">Starts<small>now</small></p>
          <dl class="envelope__to">
            <dt class="lbl">To</dt>
            <dd data-hide="retry-unconfirmed retry-unconf-only"><strong class="count">3 <small>recipients</small></strong><p>Emails that failed</p></dd>
            <dd data-show="retry-unconf-only"><strong class="count">2 <small>recipients</small></strong><p>Unconfirmed emails</p></dd>
            <dd data-show="retry-unconfirmed"><strong class="count">5 <small>recipients</small></strong><p>Emails that failed, and 2 unconfirmed</p></dd>
          </dl>
        </div>
        <p class="unconf-only" data-show="retry-unconf-only">{WARN}<span>These emails may have arrived, so some people could get it twice.</span></p>
        <label class="check unconf" data-hide="retry-unconf-only"><input type="checkbox" data-hide="retry-unconfirmed" aria-describedby="unconf-d"><input type="checkbox" checked data-show="retry-unconfirmed" aria-label="Also retry 2 unconfirmed emails" aria-describedby="unconf-d"><span>Also retry 2 unconfirmed emails<small id="unconf-d">They may have arrived, so these people could get it twice.</small></span></label>
        <dl class="facts"><dt>Not sent again</dt><dd>Delivered, bounced, reported as spam, and refused by the email service</dd></dl>
      </div>
    </div>
    <div class="sheet__foot">
      <button class="btn btn--lg" type="button">Go back</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="retry-confirm">Send to 3 recipients</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="retry-unconfirmed">Send to 5 recipients</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="retry-unconf-only">Send to 2 recipients</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="retry-failed">Try again</button>
    </div>
  </section>
  <section class="sheet sheet--narrow" role="alertdialog" aria-modal="true" aria-labelledby="stop-h" aria-describedby="stop-d" data-show="stop-confirm stop-failed">
    <header><h2 class="title" id="stop-h">Stop sending?</h2></header>
    <div class="sheet__body">
      <div class="note note--error" role="alert" tabindex="-1" data-show="stop-failed">{ALERT}<div><p><strong>We couldn’t stop sending. Sending carries on.</strong></p><p>Check your connection, then try again.</p></div></div>
      <dl class="facts"><dt>Campaign</dt><dd>Flu jab reminder, Oct 2026</dd><dt>Sent so far</dt><dd>1,250 of 4,812</dd></dl>
      <div id="stop-d">
        <p>Emails already sent can’t be taken back. The rest are held until you resume.</p>
      </div>
    </div>
    <div class="sheet__foot">
      <button class="btn btn--lg" type="button">Keep sending</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="stop-confirm">{STOP}Stop sending</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="stop-failed">Try again</button>
    </div>
  </section>
  <section class="sheet sheet--narrow" role="dialog" aria-modal="true" aria-labelledby="rs-h" data-show="reschedule reschedule-past">
    <header><h2 class="title" id="rs-h">Change the send time</h2><p>Flu jab reminder, Oct 2026. Now Fri 20 Nov 2026, 9:00 am SGT.</p></header>
    <div class="sheet__body">
      <p class="err" id="rs-err" data-show="reschedule-past">Choose a time after 10:52 am SGT today.</p>
      <div class="when__inputs">
        <div class="field-row"><label for="rd">Date</label><input class="input" id="rd" type="date" value="2026-11-21" data-hide="reschedule-past"><input class="input" type="date" aria-label="Date" value="2026-11-19" aria-invalid="true" aria-describedby="rs-err" data-show="reschedule-past"></div>
        <div class="field-row"><label for="rt">Time (SGT)</label><input class="input" id="rt" type="time" step="60" value="08:30" data-hide="reschedule-past"><input class="input" type="time" aria-label="Time (SGT)" value="08:00" aria-invalid="true" aria-describedby="rs-err" data-show="reschedule-past"></div>
      </div>
      <p class="when__say" role="status" data-show="reschedule">{CLOCK}<span>Starts <strong>Sat 21 Nov 2026, 8:30 am SGT</strong>, in 1 day.</span></p>
    </div>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Go back</button><button class="btn btn--primary btn--lg" type="button">Save new time</button></div></div>
  </section>
  <section class="sheet sheet--narrow" role="alertdialog" aria-modal="true" aria-labelledby="cs-h" aria-describedby="cs-d" data-show="cancel-confirm cancel-failed">
    <header><h2 class="title" id="cs-h">Cancel the schedule?</h2></header>
    <div class="sheet__body">
      <div class="note note--error" role="alert" tabindex="-1" data-show="cancel-failed">{ALERT}<div><p><strong>We couldn’t cancel the schedule. It still sends on Fri 20 Nov 2026, 9:00 am SGT.</strong></p><p>Check your connection, then try again.</p></div></div>
      <p id="cs-d">It won’t send on Fri 20 Nov 2026, 9:00 am SGT. It goes back to draft.</p>
    </div>
    <div class="sheet__foot"><div class="end"><button class="btn btn--lg" type="button">Keep the schedule</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="cancel-confirm">Cancel schedule</button><button class="btn btn--primary btn--lg" type="button" data-show="cancel-failed">Try again</button></div></div>
  </section>
  <section class="sheet" role="alertdialog" aria-modal="true" aria-labelledby="resume-h" aria-describedby="resume-sum" data-show="resume-confirm resume-failed">
    <header><h2 class="title" id="resume-h">Resume sending?</h2></header>
    <div class="sheet__body">
      <div class="note note--error" role="alert" tabindex="-1" data-show="resume-failed">{ALERT}<div><p><strong>We couldn’t resume sending. Nothing was sent.</strong></p><p>Try again in a minute. If it keeps happening, <a class="link" href="#">contact us</a>.</p></div></div>
      <div id="resume-sum">
        <div class="envelope">
          {env_from()}
          <p class="stamp stamp--live" aria-hidden="true">Starts<small>now</small></p>
          <dl class="envelope__to">
            <dt class="lbl">To</dt>
            <dd><strong class="count">3,550 <small>recipients</small></strong><p>Everyone not sent yet, and emails that failed</p></dd>
          </dl>
        </div>
        <dl class="facts">
          <dt>Campaign</dt><dd>Flu jab reminder, Oct 2026</dd>
          <dt>Left out</dt><dd>1,262 already sent, and 2 unconfirmed (they may have arrived)</dd>
          <dt>Skipped</dt><dd>Anyone who unsubscribed, bounced or reported spam since sending started</dd>
          <dt>Starts</dt><dd>Now</dd>
        </dl>
      </div>
    </div>
    <div class="sheet__foot">
      <button class="btn btn--lg" type="button">Go back</button>
      <p class="irrev">Emails already sent can’t be taken back. You can stop again.</p>
      <button class="btn btn--primary btn--lg" type="button" data-show="resume-confirm">Send to 3,550 recipients</button>
      <button class="btn btn--primary btn--lg" type="button" data-show="resume-failed">Try again</button>
    </div>
  </section>
</div>
<script>if ('{DIALOG}'.split(' ').includes(location.hash.slice(1))) document.querySelector('main').inert = true;
  /* The app sets this from the run's status (Starting, Sending) and the last poll succeeding. */
  if ('9a 9a-slow 9b refreshing stop-confirm stop-failed'.split(' ').includes(location.hash.slice(1) || document.body.dataset.default)) document.body.classList.add('moving');</script>'''

import re
body = re.sub(r'data-(show|hide)="([^"]*)"', lambda m: f'data-{m[1]}="' + ' '.join(t + (' ' + EXPAND[t] if t in EXPAND else '') for t in m[2].split()) + '"', body)

CSS = '''  :root { --color-mail-paper: #fffefa; --color-mail-ink: #222222; --color-mail-band: #f0f0f0; --font-mail: Arial, Helvetica, sans-serif; }
  .sent-preview { margin-top: var(--space-xl); }
  .left { margin-top: var(--space-md); }
  .meanings { margin-top: var(--space-sm); font-size: var(--text-sm); }
  .meanings summary { cursor: pointer; color: var(--color-accent); font-weight: 600; }
  .meanings dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-2xs) var(--space-md); margin: var(--space-sm) 0 0; }
  .meanings dt { font-weight: 600; } .meanings dd { margin: 0; color: var(--color-ink-2); }
  @media (max-width: 40rem) { .meanings dl { grid-template-columns: minmax(0, 1fr); } .meanings dd { margin-bottom: var(--space-xs); } }
  .left caption { caption-side: top; text-align: left; padding: var(--space-sm) var(--space-lg); color: var(--color-muted); font-size: var(--text-sm); }
  .when__inputs { display: flex; flex-wrap: wrap; gap: var(--space-md); }
  .when__inputs .input { width: 12rem; }
  .sheet .err { color: var(--color-bad); font-weight: 600; }
  .when__say { display: flex; gap: var(--space-xs); align-items: center; color: var(--color-accent); }
  .sent-preview .letter__head { padding: var(--space-md) var(--space-lg); border-bottom: var(--rule-hair) solid var(--color-rule); }
  .sent-preview .mail { padding: var(--space-md) var(--space-lg) var(--space-lg); }
  .mail__mast { background: var(--color-mail-band); color: var(--color-mail-ink); font: var(--text-xs)/1.6 var(--font-mail); padding: var(--space-2xs) var(--space-md); }
  .mail__body { background: var(--color-mail-paper); color: var(--color-mail-ink); font-family: var(--font-mail); line-height: 1.55; padding: var(--space-md); border: var(--rule-hair) solid var(--color-rule); }
  .mail__body p { margin: 0 0 var(--space-sm); }
  .split { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: var(--space-2xl); align-items: start; }
  .envelope { grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr) auto; align-items: center; padding: var(--space-lg) var(--space-xl); }
  .envelope__to { grid-column: 2; grid-row: 1; padding-top: 0; justify-self: stretch; min-width: 0; }
  .envelope__to .count { font-size: var(--text-5xl); }
  .count--empty { font-size: var(--text-3xl) !important; color: var(--color-ink-2) !important; }
  .postmark { grid-column: 3; grid-row: 1; position: relative; width: 132px; height: 132px; display: grid; place-items: center; text-align: center; border: 3px double var(--color-warn); border-radius: 50%; color: var(--color-warn); background: var(--color-warn-soft); transform: rotate(-8deg); font-size: var(--text-sm); line-height: 1.2; padding: var(--space-sm); }
  .postmark strong { display: block; font-size: var(--text-md); }
  .postmark--live { border-color: var(--color-accent); color: var(--color-accent); background: var(--color-accent-soft); }
  .postmark--ok { border-color: var(--color-ok); color: var(--color-ok); background: var(--color-ok-soft); }
  .postmark .waves { position: absolute; left: -60px; top: 18px; width: 64px; height: 44px; }
  .result { margin-block: var(--space-xl) var(--space-md); display: grid; gap: var(--space-xs); }
  .result h2 { font-size: var(--text-3xl); letter-spacing: -0.03em; max-width: none; }
  .result p { max-width: 64ch; color: var(--color-ink-2); }
  progress { appearance: none; width: 100%; height: 8px; border: 0; border-radius: 4px; background: var(--color-rule); overflow: hidden; }
  progress::-webkit-progress-bar { background: var(--color-rule); } progress::-webkit-progress-value { background: var(--color-accent); } progress::-moz-progress-bar { background: var(--color-accent); }
  /* S-065: the sync line. Not a live region; the status paragraph still announces state changes only (D-102). */
  .sync { display: grid; grid-template-columns: auto auto auto; justify-content: start; gap: var(--space-xs) var(--space-sm); align-items: center; margin-top: var(--space-sm); font-size: var(--text-sm); color: var(--color-muted); }
  .sync:not(.note) { padding: var(--space-2xs) 0; }
  .sync .icon { color: var(--color-muted); }
  .sync.note .icon { color: var(--color-bad); }
  .sync.note { color: var(--color-ink); }
  .sync .btn[aria-disabled="true"] { cursor: progress; }
  /* S-064: letters leave along the filled part of the bar; the postmark's cancellation lines flow. Decorative, aria-hidden,
     CSS only, and only while the run is moving (Starting, Sending). 9c pauses it: we can't confirm sending is moving. */
  .run { position: relative; padding-top: var(--space-md); }
  .flight { position: absolute; left: 0; top: 0; width: var(--p); height: 12px; overflow: visible; pointer-events: none; color: var(--color-accent); display: none; }
  .flight i { position: absolute; inset: 0; }
  .flight svg { position: absolute; left: -8px; top: 0; width: 16px; height: 11px; }
  @media (prefers-reduced-motion: no-preference) {
    body.moving .flight { display: block; }
    body.moving .flight i { animation: fly 3.6s linear infinite both; }
    body.moving .flight i:nth-child(2) { animation-delay: -1.2s; } body.moving .flight i:nth-child(3) { animation-delay: -2.4s; }
    body.moving .postmark--live .waves path { stroke-dasharray: 6 4; animation: flow 1.2s linear infinite; }
    .postmark.is-landing { animation: land 260ms ease-out both; }
    @keyframes fly { 0% { transform: translateX(0); opacity: 0; } 12% { opacity: 1; } 85% { opacity: 1; } 100% { transform: translateX(100%); opacity: 0; } }
    @keyframes flow { to { stroke-dashoffset: -20; } }
    @keyframes land { from { transform: scale(1.15) rotate(-8deg); opacity: 0; } }
  }
  /* The reduced state draws what prefers-reduced-motion shows: Sending, still. */
  body[data-state="reduced"] .flight { display: none !important; }
  body[data-state="reduced"] .postmark .waves path { animation: none !important; stroke-dasharray: none !important; }
  .counts .tbl tbody th { font-weight: 600; white-space: nowrap; }
  .counts .tbl tbody th .icon { display: inline-block; vertical-align: -2px; margin-right: var(--space-xs); color: var(--color-warn); }
  .counts .means { color: var(--color-muted); font-size: var(--text-sm); }
  .counts .n { font-weight: 600; font-size: var(--text-lg); }
  .counts thead .n { font-size: inherit; font-weight: inherit; }
  .counts tr.warn > * { background: var(--color-warn-soft); }
  .counts tr.zero th, .counts tr.zero .n { color: var(--color-muted); font-weight: 400; }
  .acts { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs) var(--space-sm); margin-top: var(--space-xs); }
  .small { font-size: var(--text-sm); }
  .next { margin-top: var(--space-xs); }
  .next ol { margin: var(--space-2xs) 0 0; padding-left: var(--space-lg); display: grid; gap: var(--space-2xs); }
  .status-line { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); font-size: var(--text-sm); }
  .status-line .icon { color: var(--color-ok); margin-top: var(--space-2xs); }
  #resume-sum { display: grid; gap: var(--space-sm); }
  dl.envelope__to { margin: 0; } dl.envelope__to dd { margin: 0; }
  .sheet .stamp { width: 84px; min-height: 92px; }
  #retry-sum { display: grid; gap: var(--space-sm); }
  .unconf { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); align-items: start; font-weight: 600; }
  .unconf-only { display: flex; gap: var(--space-xs); align-items: start; font-weight: 600; } .unconf-only .icon { color: var(--color-warn); margin-top: var(--space-2xs); }
  .unconf small { display: block; font-weight: 400; color: var(--color-ink-2); }
  .rename { vertical-align: middle; margin-left: var(--space-xs); }
  .sheet__body > div > p + p { margin-top: var(--space-xs); }
  .side { display: grid; gap: var(--space-md); justify-items: start; }
  .side dl { margin: 0; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs) var(--space-md); }
  .side dt { color: var(--color-muted); } .side dd { margin: 0; }
  @media (max-width: 60rem) { .envelope { grid-template-columns: minmax(0, 1fr); } .envelope__to, .postmark { grid-column: 1; grid-row: auto; } .postmark { justify-self: end; } .postmark .waves { display: none; } }
  @media (max-width: 40rem) { .sheet .envelope .stamp { display: none; } .sheet__foot { flex-direction: column; } .sheet__foot .btn--primary { order: -2; } .sheet__foot .irrev { order: -3; } .counts .means { grid-row: 2; } .envelope { padding: var(--space-md); } .envelope__to .count { font-size: var(--text-4xl); } .result h2 { font-size: var(--text-2xl); } .counts .tbl tbody th { white-space: normal; } .sync { grid-template-columns: auto minmax(0, 1fr); justify-content: stretch; } .sync .btn { grid-column: 2; justify-self: start; } }'''

page('status.html', 'Flu jab reminder, Oct 2026: sending status', 'The status page: the envelope postmarked with the outcome, and what happened to each email, from starting to sent, stopped or halted.', STATES, '9e-problems', body, CSS)

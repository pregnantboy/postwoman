from common import *

STATES = ['loading', 'firstfail', '9a', '9a-slow', '9b', '9c', '9d', '9e', '9e-problems', '9f']
SENT = '9d 9e 9e-problems 9f'
MEANING = [
    ('delivered', 'Delivered', 'The recipient’s email provider accepted it.', False),
    ('accepted', 'Waiting for a result', 'Handed over for delivery. The recipient’s email provider hasn’t replied yet.', False),
    ('queued', 'Not sent yet', 'Waiting its turn.', False),
    ('bounced', 'Bounced', 'The address doesn’t exist or the mailbox refused it. Postman won’t email this address again.', True),
    ('complained', 'Reported as spam', 'Delivered, then the recipient marked it as spam. Postman won’t email them again.', True),
    ('failed', 'Failed', 'Postman couldn’t send it, or the email service refused it. It didn’t reach the recipient.', True),
    ('unconfirmed', 'Unconfirmed', 'Handed over, but no result came back, so it may have arrived. Postman doesn’t send these again, so nobody gets it twice.', True),
]
SENDING = dict(delivered=1180, accepted=62, queued=3562, bounced=6, complained=0, failed=0, unconfirmed=2)
CLEAN = dict(delivered=4790, accepted=22, bounced=0, complained=0, failed=0, unconfirmed=0)
BELOW = dict(delivered=4778, accepted=22, bounced=12, complained=0, failed=0, unconfirmed=0)
PROB = dict(delivered=4770, accepted=24, bounced=12, complained=1, failed=3, unconfirmed=2)


def tbody(c, show):
    rows = ''
    for k, label, means, problem in MEANING:
        if k not in c:
            continue
        n = c[k]
        cls = 'warn' if problem and n else ('zero' if not n else '')
        icon = WARN if cls == 'warn' else ''
        rows += f'<tr class="{cls}"><th scope="row">{icon}{label}</th><td class="means wide">{means}</td><td class="n">{n:,}</td></tr>'
    rows += f'<tr class="total"><th scope="row">Total</th><td class="wide"></td><td class="n">{sum(c.values()):,}</td></tr>'
    return f'<tbody data-show="{show}">{rows}</tbody>'


def postmark(show, cls, main, sub):
    waves = '<svg class="waves" viewBox="0 0 64 44" aria-hidden="true"><path d="M0 8c8-6 16 6 24 0s16 6 24 0 12 4 16 2M0 22c8-6 16 6 24 0s16 6 24 0 12 4 16 2M0 36c8-6 16 6 24 0s16 6 24 0 12 4 16 2" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>'
    return f'<p class="postmark {cls}" data-show="{show}">{waves}<span><span class="visually-hidden">Status: </span><strong>{main}</strong>{sub}</span></p>'


body = f'''<main id="main" class="container">
  <div class="head">
    <a class="back link" href="list.html">Back to campaigns</a>
    <h1>Flu jab reminder, Oct 2026</h1>
  </div>
  <p class="muted" data-show="loading">Loading sending status…</p>

  <div class="split" data-hide="loading">
    <div>
      <section class="envelope" aria-label="What you sent">
        {env_from()}
        <div class="envelope__to" data-hide="9f">
          <span class="lbl">To</span>
          <strong class="count">4,812 <small>recipients</small></strong>
          <p>from flu-oct.csv</p><p>390 left out when you reviewed it</p>
        </div>
        <div class="envelope__to" data-show="9f">
          <span class="lbl">To</span>
          <strong class="count count--empty">Nobody</strong>
          <p>flu-oct.csv, nobody left to send to</p>
        </div>
        {postmark('9a 9a-slow', 'postmark--live', 'Starting', '30 Oct 2026<br>10:56 am SGT')}
        {postmark('9b 9c', 'postmark--live', 'Sending', '30 Oct 2026<br>from 10:56 am SGT')}
        {postmark('9d 9e', 'postmark--ok', 'Sent', '30 Oct 2026<br>11:04 am SGT')}
        {postmark('9f', 'postmark--ok', 'Sent', '30 Oct 2026<br>10:56 am SGT')}
        {postmark('9e-problems', '', 'Sent with problems', '30 Oct 2026<br>11:04 am SGT')}
      </section>

      <div class="result">
        <h2 id="run-h" tabindex="-1" data-show="9a 9a-slow">Starting…</h2>
        <h2 data-show="9b 9c">Sending: 1,250 of 4,812 done</h2>
        <h2 data-show="9d">Sent to 4,812 of 4,812</h2>
        <h2 data-show="9e">Sent to 4,800 of 4,812</h2>
        <h2 data-show="9e-problems">Sent to 4,795 of 4,812</h2>
        <h2 data-show="9f">Nobody was left to send to</h2>

        <p data-show="9a 9a-slow">Postman has your campaign and is getting 4,812 emails ready. Sending begins in a few seconds.</p>
        <p data-show="9a-slow"><strong>This is taking longer than usual.</strong> You don’t need to do anything, and nobody gets the email twice. If it’s still starting at 11:11 am SGT, <a class="link" href="#">contact us</a>.</p>
        <progress value="1250" max="4812" aria-label="Sending progress" data-show="9b 9c">1,250 of 4,812 done</progress>
        <p data-show="9b 9c">Started at 10:56 am SGT. You can leave this page. Sending carries on.</p>
        <p data-show="9a 9a-slow">You can leave this page. Sending carries on.</p>
        <p data-show="9e">12 bounced. What each means is below.</p>
        <p data-show="9e-problems">12 bounced, 3 failed, 2 are unconfirmed and 1 was reported as spam. What each means is below.</p>
        <p data-show="9d">Finished at 11:04 am SGT. Results from email providers can keep arriving for a few hours, so the numbers below may still change.</p>
        <p data-show="9e 9e-problems">Finished at 11:04 am SGT. Results from email providers can keep arriving for a few hours, so these numbers may still change.</p>
        <p data-show="9f">Between your review and the start of sending, everyone who was going to get this email either unsubscribed or had an earlier email bounce or get reported as spam. Postman didn’t send any emails.</p>
        <p data-show="9f">Finished at 10:56 am SGT. To send this message to other people, create a new campaign.</p>
        <p class="note note--error stale" data-show="9c">{WARN}<span>Couldn’t refresh at 10:58:35 am SGT. Showing numbers from 10:58:05 am SGT. Retrying…</span><button class="btn btn--sm" type="button">Refresh now</button></p>
        <p class="note note--error stale" data-show="firstfail">{WARN}<span>Couldn’t refresh at 10:57:03 am SGT. Retrying…</span><button class="btn btn--sm" type="button">Refresh now</button></p>
      </div>

      <div class="table-card counts" data-show="9b 9c 9d 9e 9e-problems">
        <table class="tbl">
          <caption class="visually-hidden">What happened to each email, with the number of emails in each state</caption>
          <thead><tr><th scope="col">Status</th><th scope="col">What it means</th><th scope="col" class="n">Emails</th></tr></thead>
          {tbody(SENDING, '9b 9c')}{tbody(CLEAN, '9d')}{tbody(BELOW, '9e')}{tbody(PROB, '9e-problems')}
        </table>
      </div>

      <section class="letter sent-preview" aria-labelledby="wys-h">
        <div class="letter__head">
          <h2 id="wys-h">What you sent</h2>
          <p class="muted">As row 2 of 4,812 saw it, tan.ah.kow@example.com</p>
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
        <dt>Subject</dt><dd>Your free flu jab is ready, {FIELD}</dd>
        <dt>Last test</dt><dd>None</dd>
        <dt data-hide="firstfail">Started</dt><dd data-hide="firstfail">Fri 30 Oct 2026, 10:56 am SGT</dd>
        <dt data-show="9d 9e 9e-problems">Finished</dt><dd data-show="9d 9e 9e-problems">11:04 am SGT</dd>
        <dt data-show="9f">Finished</dt><dd data-show="9f">10:56 am SGT</dd>
        <dt data-hide="firstfail">Updated</dt><dd data-show="9a 9a-slow">10:56:04 am SGT</dd><dd data-show="9b 9c">10:58:05 am SGT</dd><dd data-show="9d 9e 9e-problems">11:20:12 am SGT</dd><dd data-show="9f">10:56:09 am SGT</dd>
      </dl>
      <a class="btn btn--sm" href="#" target="_blank" rel="noopener" data-show="{SENT}">Tell us how this went<span class="visually-hidden"> (opens a form in a new tab)</span></a>
    </aside>
  </div>
<p class="visually-hidden" role="status"><span data-show="9b">Sending started.</span><span data-show="9c firstfail">Couldn’t refresh. Retrying.</span><span data-show="9d">Sending finished. Sent to 4,812 of 4,812.</span><span data-show="9e">Sending finished. Sent to 4,800 of 4,812.</span><span data-show="9e-problems">Sending finished. Sent to 4,795 of 4,812.</span><span data-show="9f">Sending finished. Nobody was left to send to.</span></p>
</main>'''

CSS = '''  :root { --color-mail-paper: #fffefa; --color-mail-ink: #222222; --color-mail-band: #f0f0f0; --font-mail: Arial, Helvetica, sans-serif; }
  .sent-preview { margin-top: var(--space-xl); }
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
  .stale { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; }
  .counts .tbl tbody th { font-weight: 600; white-space: nowrap; }
  .counts .tbl tbody th .icon { display: inline-block; vertical-align: -2px; margin-right: var(--space-xs); color: var(--color-warn); }
  .counts .means { color: var(--color-muted); font-size: var(--text-sm); }
  .counts .n { font-weight: 600; font-size: var(--text-lg); }
  .counts tr.warn > * { background: var(--color-warn-soft); }
  .counts tr.zero th, .counts tr.zero .n { color: var(--color-muted); font-weight: 400; }
  .side { display: grid; gap: var(--space-md); justify-items: start; }
  .side dl { margin: 0; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs) var(--space-md); }
  .side dt { color: var(--color-muted); } .side dd { margin: 0; }
  @media (max-width: 60rem) { .envelope { grid-template-columns: minmax(0, 1fr); } .envelope__to, .postmark { grid-column: 1; grid-row: auto; } .postmark { justify-self: end; } .postmark .waves { display: none; } }
  @media (max-width: 40rem) { .counts .means { grid-row: 2; } .envelope { padding: var(--space-md); } .envelope__to .count { font-size: var(--text-4xl); } .result h2 { font-size: var(--text-2xl); } .counts .tbl tbody th { white-space: normal; } .stale { grid-template-columns: auto minmax(0, 1fr); } .stale .btn { grid-column: 2; justify-self: start; } }'''

page('status.html', 'Flu jab reminder, Oct 2026: sending status', 'The status page: the envelope postmarked with the outcome, and what happened to each email, from starting to sent.', STATES, '9e-problems', body, CSS)

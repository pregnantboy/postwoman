"""UX-74: who opened a Singpass-verified message (S-151, D-188), on the sent campaign's status page. Officers see, by email,
whether each person opened their message and when they first did; never an NRIC or FIN (D-180) and never a private link
(D-184 (1)). "Opened" means the person logged in with Singpass and their message was shown (ADR 0006 §6, updated for D-188).
The delivery part repeats status.html's report in short; this page adds the Opened section. App look, no mascot (D-118).

States: opened (sent, some opened), none (sent, nobody yet), sending (still sending), stopped (opens after the officer
stopped) are the first 30 days after the last run, with the list; removed (after the 30-day redaction, D-022, D-190, D-191: the
count only, still counting while messages can be opened) and expired (the messages expired; the final count stays for the
campaign's life, ADR 0006 §6a)."""
from common import *

STATES = ['opened', 'none', 'sending', 'stopped', 'removed', 'expired']
ds = lambda s: f' data-show="{s}"'
IDC = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="3" width="13" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="5.5" cy="7" r="1.6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M3 11c.6-1.4 1.5-2 2.5-2s1.9.6 2.5 2M9.5 6.5h3M9.5 9h3" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>'
SYNC = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 6.5A5.2 5.2 0 0 0 3.4 5M3 9.5A5.2 5.2 0 0 0 12.6 11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M3 2.5V5.3h2.8M13 13.5v-2.8h-2.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>'

# (state, run heading, delivery counts)
RUNS = [('opened none removed expired', 'Sent to 4,800 of 4,812', [('Delivered', '4,778'), ('Waiting for a result', '22'), ('Bounced', '12')]),
        ('sending', 'Sending: 1,240 of 4,812 done', [('Delivered', '1,180'), ('Waiting for a result', '60'), ('Waiting to send', '3,572')]),
        ('stopped', 'Stopped: sent to 1,254 of 4,812', [('Delivered', '1,248'), ('Waiting for a result', '6'), ('Not sent', '3,558')])]
heads = ''.join(f'<h2 class="run__h"{ds(s)}>{h}</h2>' for s, h, _ in RUNS)
tables = ''.join(f'''<div class="table-card counts"{ds(s)}><table class="tbl"><caption class="visually-hidden">What happened to each email</caption>
          <thead><tr><th scope="col">Status</th><th scope="col" class="n">Emails</th></tr></thead>
          <tbody>{''.join(f'<tr><th scope="row">{a}</th><td class="n">{b}</td></tr>' for a, b in rows)}</tbody></table></div>''' for s, _, rows in RUNS)

# The Opened count, per state
COUNT = [
    ('opened', '412', 'of 4,800 opened', 'People can open their message until the end of 24 Nov 2027.'),
    ('none', '0', 'of 4,800 opened', 'Nobody has opened theirs yet. This updates as people do.'),
    ('sending', '38', 'opened so far, of 1,240 sent so far', 'It updates as sending goes on and as people open.'),
    ('stopped', '96', 'of 1,254 opened', 'Sending stopped at 10:58 am SGT on 24 Nov 2026. People who got the email can still open their message until the end of 24 Nov 2027. 3 opened after you stopped.'),
    ('removed', '1,950', 'of 4,800 opened', 'Emails are removed 30 days after sending, so the list of who opened is gone. People can still open their message until the end of 24 Nov 2027, and this count keeps updating.'),
    ('expired', '2,310', 'of 4,800 opened before the messages expired', 'The messages expired at the end of 24 Nov 2027. Nobody can open them now. Emails are removed 30 days after sending, so the list of who opened is gone.'),
]
counts = ''.join(f'<p class="oc"{ds(s)}><strong>{n}</strong> <span>{t}</span></p><p class="oc__sub"{ds(s)}>{sub}</p>' for s, n, t, sub in COUNT)

# The list: email, opened or not, first opened (SGT). Example data only.
ROWS = {
    'opened': [('tan.ah.kow@example.com', '25 Nov 2026, 8:14 am'), ('lim.mei@example.com', '24 Nov 2026, 9:31 am'), ('raj.kumar@example.com', ''),
               ('siti.nur@example.com', '24 Nov 2026, 12:02 pm'), ('ong.bee@example.com', ''), ('chua.lp@example.com', '26 Nov 2026, 7:45 pm'),
               ('goh.kc@example.com', ''), ('wong.sy@example.com', '24 Nov 2026, 9:06 am')],
    'none': [(e, '') for e in ('tan.ah.kow@example.com', 'lim.mei@example.com', 'raj.kumar@example.com', 'siti.nur@example.com', 'ong.bee@example.com')],
    'sending': [('tan.ah.kow@example.com', '24 Nov 2026, 9:04 am'), ('lim.mei@example.com', ''), ('raj.kumar@example.com', ''), ('siti.nur@example.com', '24 Nov 2026, 9:02 am'), ('ong.bee@example.com', '')],
    'stopped': [('tan.ah.kow@example.com', '24 Nov 2026, 10:41 am'), ('lim.mei@example.com', '24 Nov 2026, 11:20 am'), ('raj.kumar@example.com', ''),
                ('siti.nur@example.com', '24 Nov 2026, 2:15 pm'), ('ong.bee@example.com', ''), ('chua.lp@example.com', '24 Nov 2026, 10:12 am')],
}
FILTER = {'opened': ('4,800', '412', '4,388'), 'none': ('4,800', '0', '4,800'), 'sending': ('1,240', '38', '1,202'), 'stopped': ('1,254', '96', '1,158')}


def listing(s):
    a, o, n = FILTER[s]
    rows = ''.join(f'<tr><td class="em">{e}</td><td>{"<span class=" + chr(34) + "chip chip--ok" + chr(34) + ">Opened</span>" if t else "<span class=" + chr(34) + "muted" + chr(34) + ">Not opened</span>"}</td><td>{t + " SGT" if t else "<span class=" + chr(34) + "muted" + chr(34) + ">–</span>"}</td></tr>' for e, t in ROWS[s])
    return f'''<div class="ol"{ds(s)}>
          <div class="ol__tools">
            <fieldset class="seg"><legend class="visually-hidden">Show</legend>
              <label><input type="radio" name="f-{s}" checked><span>Everyone <small>{a}</small></span></label>
              <label><input type="radio" name="f-{s}"><span>Opened <small>{o}</small></span></label>
              <label><input type="radio" name="f-{s}"><span>Not opened <small>{n}</small></span></label>
            </fieldset>
            <div class="ol__find"><label class="visually-hidden" for="q-{s}">Find an email address</label><input class="input" id="q-{s}" type="search" placeholder="Find an email address"></div>
          </div>
          <div class="table-card"><table class="tbl ol__t"><caption class="visually-hidden">Who opened their message, by email</caption>
            <thead><tr><th scope="col">Email</th><th scope="col">Opened</th><th scope="col">First opened</th></tr></thead>
            <tbody>{rows}</tbody></table></div>
          <p class="ol__page"><span class="muted">Showing 1 to {len(ROWS[s])} of {a}</span><button class="btn btn--sm" type="button">Next page</button></p>
          <p class="dl"><button class="btn" type="button">Download this list (CSV)</button><span class="muted">Email, opened or not, and first-opened time only. No NRICs, FINs, links or messages.</span></p>
        </div>'''


lists = ''.join(listing(s) for s in FILTER)

body = f'''<main id="main" class="container">
  <div class="head">
    <a class="back link" href="list.html">Back to campaigns</a>
    <h1>Payslip, Nov 2026 <span class="kind">{IDC}Singpass-verified</span></h1>
  </div>
  <div class="cols">
    <div class="run">
      {heads}
      <p class="sync"{ds('sending')}>{SYNC}<span>Updates every 5 seconds. Updated 9:06:04 am SGT</span><button class="btn btn--sm" type="button">Refresh</button></p>
      <section class="envelope" aria-label="What you sent">
        <div class="envelope__to"><span class="lbl">To</span><strong class="count">4,812 <small>recipients</small></strong><p>from staff-payslips.csv</p></div>
      </section>
      {tables}
    </div>
    <section class="opens" aria-labelledby="op-h">
      <h2 id="op-h">Opened</h2>
      {counts}
      <p class="oc__what">Opened means the person logged in with Singpass and saw their message. Each person counts once, at their first open. Opening the email in their inbox doesn’t count.</p>
      <p class="note" data-show="opened none sending stopped">{INFO}<span><strong>Emails are removed 30 days after sending, on 24 Dec 2026.</strong> After that you’ll see the count only. Download the list before then if you need it.</span></p>
      {lists}
      <p class="note"{ds('removed expired')}>{INFO}<span>Postman removes recipients’ emails 30 days after sending, with the rest of the delivery report. The count of who opened stays with the campaign.</span></p>
    </section>
  </div>
</main>'''

CSS = '''  .head h1 { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs) var(--space-sm); }
  .kind { display: inline-flex; align-items: center; gap: var(--space-2xs); font-size: var(--text-sm); font-weight: 600; letter-spacing: 0; color: var(--color-accent); background: var(--color-accent-soft); border-radius: var(--radius-pill); padding: var(--space-3xs) var(--space-sm); }
  .cols { display: grid; grid-template-columns: minmax(0, 22rem) minmax(0, 1fr); gap: var(--space-xl); align-items: start; margin-top: var(--space-md); }
  .run { display: grid; gap: var(--space-md); }
  .run__h { font-size: var(--text-2xl); }
  .envelope { grid-template-columns: minmax(0, 1fr); }
  .sync { display: flex; flex-wrap: wrap; gap: var(--space-xs); align-items: center; font-size: var(--text-sm); color: var(--color-muted); margin: 0; }
  .counts .n { text-align: right; font-weight: 600; }
  .opens { display: grid; gap: var(--space-sm); background: var(--color-paper-2); border: var(--rule-hair) solid var(--color-rule); border-radius: var(--radius-card); padding: var(--space-lg); }
  .opens h2 { font-size: var(--text-xl); }
  .oc { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2xs) var(--space-xs); margin: 0; }
  .oc strong { font-size: var(--text-5xl); letter-spacing: -0.04em; line-height: 1; }
  .oc span { font-size: var(--text-lg); font-weight: 600; }
  .oc__sub { margin: 0; color: var(--color-ink-2); }
  .oc__what { margin: 0; font-size: var(--text-sm); color: var(--color-muted); padding-bottom: var(--space-sm); border-bottom: var(--rule-hair) solid var(--color-rule); }
  .ol { display: grid; gap: var(--space-sm); }
  .ol__tools { display: flex; flex-wrap: wrap; gap: var(--space-sm); align-items: center; justify-content: space-between; }
  .seg { display: inline-flex; flex-wrap: wrap; border: 0; padding: 0; margin: 0; gap: var(--space-2xs); }
  .seg label { cursor: pointer; } .seg input { position: absolute; opacity: 0; }
  .seg span { display: inline-flex; align-items: center; gap: var(--space-2xs); min-height: 36px; padding: 0 var(--space-sm); border: var(--rule-hair) solid var(--color-rule-2); border-radius: var(--radius-pill); font-weight: 600; font-size: var(--text-sm); background: var(--color-paper-2); }
  .seg input:checked + span { background: var(--color-accent-soft); border-color: var(--color-accent); color: var(--color-accent); }
  .seg input:focus-visible + span { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  .seg small { font-weight: 400; color: var(--color-ink-2); }
  .ol__find { flex: 0 1 16rem; } .ol__find .input { width: 100%; }
  .ol__t td { vertical-align: top; } .ol__t .em { overflow-wrap: anywhere; }
  .ol__page { display: flex; justify-content: space-between; align-items: center; margin: 0; font-size: var(--text-sm); }
  .dl { display: flex; flex-wrap: wrap; gap: var(--space-xs) var(--space-sm); align-items: center; margin: 0; }
  @media (max-width: 64rem) { .cols { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 40rem) {
    .oc strong { font-size: var(--text-4xl); }
    .opens { padding: var(--space-md); }
    .ol__find { flex-basis: 100%; }
    /* the list stacks: email on its own line, then opened and when */
    .ol__t thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .ol__t tr { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-2xs) var(--space-sm); padding: var(--space-xs) var(--space-sm); border-bottom: var(--rule-hair) solid var(--color-rule); }
    .ol__t td { display: block; border: 0; padding: 0; } .ol__t .em { grid-column: 1 / -1; font-weight: 600; }
  }'''

page('singpass-opens.html', 'Payslip, Nov 2026', 'Who opened a Singpass-verified message (UX-74, S-151, D-188): the Opened count and the list by email on the sent campaign, while sending, after stopping, and after the messages expire.', STATES, 'opened', body, CSS)

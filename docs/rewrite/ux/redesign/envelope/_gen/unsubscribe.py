"""UX-57 (S-070, D-022, D-146 (4)): the citizen unsubscribe page. Signed-out shell with the gov.sg masthead (V-6).
Legacy: legacy/frontend/src/components/unsubscribe/Unsubscribe.tsx (reason before, then "Proceed to unsubscribe";
"Excellent choice!" on subscribe back; one "Invalid unsubscribe request" error). New: unsubscribe first, the reason
is optional and asked after (D-022). Every action is a plain <form method="post">, so it works without JS or cookies
and each result is a full page of its own (SA-56). Copy is new; the README lists it.
D-147: the api serves it as plain HTML with no JS and inline CSS; system fonts, no web font. The hash switch below is the
mockup's only script. URLs are /unsubscribe?t=<token> (the token in the query, SA-53); the test page is /unsubscribe/test."""
from common import MARK, INFO, CHECK
from signedout import page, CREST

STATES = ['landing', 'identify', 'unsubscribed', 'reason', 'reason-error', 'reason-none', 'reason-thanks', 'reason-failed',
          'subscribed', 'back-failed', 'already', 'invalid', 'rate-limited', 'error', 'load-failed', 'test']
SENDER = 'Ministry of Health'
TOKEN = '/unsubscribe?t=7kQ2xVb9'  # opaque token (S-070); never the citizen's address
ALERT = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2M8 10.6v1.2" stroke="currentColor" stroke-width="1.6"/></svg>'
ds = lambda sts: f' data-show="{" ".join(sts)}"'

OUT = ['unsubscribed', 'reason', 'reason-error', 'reason-none', 'reason-thanks', 'reason-failed', 'back-failed', 'already']
FORM_STATES = ['unsubscribed', 'reason-none', 'reason', 'reason-error', 'reason-failed']
SCOPE = f'You won’t get more emails through Postman from the {SENDER} team that sent this one.'

REASONS = [
    ('none', 'I don’t want these emails any more'),
    ('never', 'I never signed up for these emails'),
    ('inappropriate', 'The emails are inappropriate'),
    ('spam', 'The emails look like spam'),
    ('other', 'Another reason'),
]


def radios():
    """Nothing picked in `unsubscribed`; "Another reason" picked, its box open, in the other form states."""
    out = ''.join(f'<label class="check radio"><input type="radio" name="reason" value="{v}"><span>{t}</span></label>' for v, t in REASONS[:-1])
    v, t = REASONS[-1]
    out += f'<label class="check radio"{ds(FORM_STATES[:2])}><input type="radio" name="reason" value="{v}"><span>{t}</span></label>'
    out += f'<label class="check radio"{ds(FORM_STATES[2:])}><input type="radio" name="reason" value="{v}" checked><span>{t}</span></label>'
    return out


def other_box():
    return f'''<div class="field-row other"{ds(['reason', 'reason-error', 'reason-failed'])}>
          <label for="other">Tell us more</label>
          <p class="hint" id="other-hint">Up to 500 characters. Don’t include personal details.</p>
          <p class="err" id="other-err" role="alert"{ds(['reason-error'])}>{ALERT}<span>Write your reason, or choose another option.</span></p>
          <textarea class="input" id="other" name="other" rows="3" maxlength="500" aria-describedby="other-hint"{ds(['reason', 'reason-failed'])}>You email me twice a week.</textarea>
          <textarea class="input" name="other" rows="3" maxlength="500" aria-label="Tell us more" aria-invalid="true" aria-describedby="other-err other-hint"{ds(['reason-error'])}></textarea>
        </div>'''


body = f'''<main id="main" class="so">
  <div class="so__col">
    <p class="wordmark so__mark">{MARK}Postman</p>

    <form class="card" method="post" action="{TOKEN}"{ds(['landing', 'identify'])}><input type="hidden" name="action" value="unsubscribe">
      <h1>Unsubscribe from these emails?</h1>
      <p>You’ll stop getting emails from the {SENDER} team that sent you this one. Other government emails aren’t affected.</p>
      <button class="btn btn--primary btn--lg btn--block" type="submit">Unsubscribe</button>
      <p class="muted small">Changed your mind? Close this page. Nothing changes until you press Unsubscribe.</p>
    </form>

    <div class="card"{ds(OUT)}>
      <div class="done"><span class="tick">{CHECK}</span><h1{ds([s for s in OUT if s != 'already'])}>You’re unsubscribed</h1><h1{ds(['already'])}>You’re already unsubscribed</h1></div>
      <p>{SCOPE}</p>

      <form class="reason" method="post" action="{TOKEN}" novalidate{ds(FORM_STATES)}><input type="hidden" name="action" value="reason">
        <div class="note note--error" role="alert"{ds(['reason-failed'])}>{ALERT}<p>We couldn’t send your reason. You’re still unsubscribed. Try again, or leave it.</p></div>
        <fieldset>
          <legend>Tell us why <span class="muted">(optional)</span></legend>
          <p class="hint">It helps {SENDER} send better emails. You don’t have to answer.</p>
          <p class="err" role="alert"{ds(['reason-none'])}>{ALERT}<span>Choose a reason, or leave this. You’re already unsubscribed.</span></p>
          {radios()}
        </fieldset>
        {other_box()}
        <button class="btn btn--primary" type="submit">Send reason</button>
      </form>
      <p class="note note--ok"{ds(['reason-thanks'])}>{CHECK}<span>Thanks for telling us.</span></p>

      <form class="back" method="post" action="{TOKEN}"{ds(OUT)}><input type="hidden" name="action" value="resubscribe">
        <div class="note note--error" role="alert"{ds(['back-failed'])}>{ALERT}<p>We couldn’t subscribe you back. You’re still unsubscribed. Try again in a few minutes.</p></div>
        <p class="muted small">Unsubscribed by mistake?</p>
        <button class="btn btn--sm" type="submit">Subscribe me back</button>
      </form>
    </div>

    <form class="card" method="post" action="{TOKEN}"{ds(['subscribed'])}><input type="hidden" name="action" value="unsubscribe">
      <div class="done"><span class="tick">{CHECK}</span><h1>You’re subscribed again</h1></div>
      <p>You’ll keep getting emails from the {SENDER} team that sent you this one.</p>
      <button class="btn btn--sm" type="submit">Unsubscribe</button>
    </form>

    <div class="card"{ds(['invalid'])}>
      <h1>This link doesn’t work</h1>
      <p>It may be incomplete, or only part of it was copied. Nothing was changed.</p>
      <p>To unsubscribe, use the Unsubscribe link in the latest email you got. Or reply to that email and ask the sender to stop emailing you.</p>
    </div>

    <div class="card"{ds(['rate-limited'])}>
      <h1>Too many tries</h1>
      <div class="note note--error" role="alert">{ALERT}<p>Too many requests came from your network. Wait a few minutes, then try again.</p></div>
      <a class="btn btn--primary btn--lg btn--block" href="{TOKEN}">Try again</a>
    </div>

    <div class="card"{ds(['error'])}>
      <h1>Something went wrong</h1>
      <div class="note note--error" role="alert">{ALERT}<p>We couldn’t unsubscribe you. Try again in a few minutes.</p></div>
      <form method="post" action="{TOKEN}"><input type="hidden" name="action" value="unsubscribe"><button class="btn btn--primary btn--lg btn--block" type="submit">Try again</button></form>
    </div>

    <div class="card"{ds(['load-failed'])}>
      <h1>We couldn’t load this page</h1>
      <div class="note note--error" role="alert">{ALERT}<p>Try again in a few minutes.</p></div>
      <a class="btn btn--primary btn--lg btn--block" href="{TOKEN}">Try again</a>
    </div>

    <div class="card"{ds(['test'])}>
      <h1>This is a test email</h1>
      <div class="note">{INFO}<p>Unsubscribe links in test emails don’t change anything. People who get the real email can unsubscribe from it.</p></div>
    </div>

    <p class="tagline muted">Postman is how Singapore government agencies email the public.</p>
  </div>
</main>'''

CSS = '''  .card { display: grid; gap: var(--space-md); justify-items: start; }
  .card h1 { margin-bottom: 0; }
  .card > p, .card form > p { max-width: 60ch; }
  .card > .note { justify-self: stretch; }
  .card > form:not(.reason):not(.back) { display: contents; }
  .btn--block { width: 100%; }
  /* D-147: system fonts, no web font (the app's Bricolage latin file is 77 kB, about 5x this page) */
  :root { --font-display: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; }
  .masthead__how { display: block; width: 100%; color: inherit; border: 0; padding: 0; background: none; text-decoration: none; }
  .masthead__how summary { display: inline-flex; flex-wrap: wrap; align-items: center; gap: var(--space-2xs) var(--space-xs); min-height: 28px; cursor: pointer; list-style: none; }
  .masthead__how summary::-webkit-details-marker { display: none; }
  .masthead__how summary:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  .masthead__link { color: var(--color-accent); text-decoration: underline; text-underline-offset: 0.2em; }
  .masthead__how[open] .masthead__link span { display: inline-block; transform: rotate(180deg); }
  .masthead__panel { display: grid; gap: var(--space-sm); grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); padding-block: var(--space-sm) var(--space-md); max-width: 60rem; }
  .masthead__panel strong { display: block; }
  .masthead__panel a { color: var(--color-accent); }
  .so__mark { margin: 0; }
  .small { font-size: var(--text-sm); }
  /* The outcome line: a tick in the ok tone beside the h1, so it isn't colour alone */
  .done { display: flex; align-items: center; gap: var(--space-sm); }
  .done .tick { display: inline-grid; place-items: center; width: 32px; height: 32px; flex: none; border-radius: 50%; background: var(--color-ok-soft); border: var(--rule-hair) solid var(--color-ok-rule); color: var(--color-ok); }
  .done h1:focus { outline: none; }
  /* The optional reason, ruled off below the outcome */
  .reason { display: grid; gap: var(--space-sm); justify-items: start; width: 100%; padding-top: var(--space-md); border-top: var(--rule-hair) solid var(--color-rule); }
  .reason fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 0; }
  .reason legend { font-weight: 600; padding: 0; }
  .reason .hint { color: var(--color-muted); font-size: var(--text-sm); margin: var(--space-3xs) 0 var(--space-2xs); }
  .radio { font-weight: 400; align-items: start; padding-block: var(--space-2xs); min-height: 44px; }
  .radio input { margin-top: var(--space-3xs); flex: none; }
  .other { width: 100%; }
  .other textarea { min-height: 5.5rem; padding-block: var(--space-xs); resize: vertical; }
  .reason .err { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); color: var(--color-bad); font-size: var(--text-sm); font-weight: 600; margin-bottom: var(--space-2xs); }
  .field-row .err { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-xs); }
  .field-row .err .icon { margin-top: var(--space-3xs); }
  .note--ok { display: grid; grid-template-columns: auto minmax(0, 1fr); width: 100%; }
  .back { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2xs) var(--space-sm); width: 100%; padding-top: var(--space-md); border-top: var(--rule-hair) solid var(--color-rule); }
  .back .note { flex-basis: 100%; }
  .tagline { text-align: center; font-size: var(--text-sm); }'''

# The gov.sg masthead as a <details> disclosure, so "How to identify" works with no JS (SA-56 (b)). Panel copy from
# legacy/frontend/src/components/landing/banner/Banner.tsx.
PANEL = '''<div class="masthead__panel">
        <p><strong>Official website links end with .gov.sg</strong>Government agencies communicate via .gov.sg websites (e.g. go.gov.sg/open). <a href="https://go.gov.sg/trusted-sites">Trusted websites</a></p>
        <p><strong>Secure websites use HTTPS</strong>Look for a lock or https:// as an added precaution. Share sensitive information only on official, secure websites.</p>
      </div>'''
SUMMARY = f'<summary><span class="masthead__id">{CREST}A Singapore Government Agency Website</span><span class="masthead__link">How to identify <span aria-hidden="true">▾</span></span></summary>'
MASTHEAD = f'''<header class="masthead">
  <div class="container"><details class="masthead__how" data-hide="identify">{SUMMARY}{PANEL}</details><details class="masthead__how" open data-show="identify">{SUMMARY}{PANEL}</details></div>
</header>'''

page('unsubscribe.html', 'Unsubscribe', 'The citizen unsubscribe page (UX-57, S-070): every state, signed out with the gov.sg masthead.',
     STATES, 'landing', body, CSS, masthead=MASTHEAD, font='')

"""UX-52 (D-133 (2), (5)): not found (signed in and signed out), something went wrong, campaign not found, the campaign
load error and the session check failure. Copy from routes.tsx:16-36, CampaignLayout.tsx:98-112 and
RequireSession.tsx:51-66, unless the README lists it as new."""
from common import WARN, MARK
from signedout import page

OUT_STATES = ['notfound-out', 'error']
IN_STATES = ['notfound-in', 'campaign-missing', 'load-error']
STATES = ['notfound-in', 'notfound-out', 'error', 'campaign-missing', 'load-error', 'session-error']
ALERT = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2M8 10.6v1.2" stroke="currentColor" stroke-width="1.6"/></svg>'
ds = lambda sts: f' data-show="{" ".join(sts)}"'
NOT_FOUND = '<p>Check the address, or go to the <a class="link" href="#">home page</a>.</p>'

body = f'''<main id="main">
<div class="container signed-in"{ds(IN_STATES)}>
  <div{ds(['notfound-in'])}><h1>Page not found</h1>{NOT_FOUND}</div>
  <div{ds(['campaign-missing'])}>
    <a class="back link" href="list.html">Back to campaigns</a>
    <h1>Campaign not found</h1>
    <p>We can’t find this campaign. Check the link, or go to your campaigns.</p>
    <a class="btn" href="list.html">Go to campaigns</a>
  </div>
  <div{ds(['load-error'])}>
    <a class="back link" href="list.html">Back to campaigns</a>
    <h1 class="visually-hidden">Campaign</h1>
    <div class="note note--error" role="alert">{ALERT}<div><p>We couldn’t load this campaign. Check your connection and try again.</p><button class="btn btn--sm" type="button">Try again</button></div></div>
  </div>
</div>
<div class="so"{ds(OUT_STATES + ['session-error'])}>
  <div class="so__col">
    <a class="wordmark so__mark" href="#">{MARK}Postman</a>
    <div class="card"{ds(['notfound-out'])}><h1>Page not found</h1>{NOT_FOUND}</div>
    <div class="card"{ds(['error'])}>
      <h1>Something went wrong</h1>
      <div class="note note--error" role="alert">{ALERT}<p>Sorry, this page could not be shown. Try again, or go to the <a class="link" href="#">home page</a>.</p></div>
      <button class="btn btn--primary" type="button">Try again</button>
    </div>
    <div class="card"{ds(['session-error'])}>
      <h1 class="visually-hidden">Postman</h1>
      <div class="note note--error" role="alert">{ALERT}<p>We couldn’t load Postman. Check your connection and try again.</p></div>
      <button class="btn btn--primary" type="button" autofocus>Try again</button>
    </div>
  </div>
</div>
</main>'''

CSS = '''  main:has(.so:not([hidden])) { padding: 0; }
  .signed-in { padding-block: var(--space-lg) var(--space-2xl); }
  .signed-in > div { display: grid; gap: var(--space-md); justify-items: start; max-width: 40rem; }
  .signed-in h1 { font-size: var(--text-3xl); }
  .back { color: var(--color-muted); }
  .card { display: grid; gap: var(--space-md); justify-items: start; }
  .note--error .icon { color: var(--color-bad); }
  .note > div { display: grid; gap: var(--space-sm); justify-items: start; }'''

page('errors.html', 'Errors', 'Error and not-found pages (UX-52, D-133 (2), (5)): signed in and signed out.', STATES, 'notfound-in', body, CSS,
     shells={'out': OUT_STATES, 'in': IN_STATES})

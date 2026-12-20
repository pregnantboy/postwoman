// The citizen unsubscribe page (S-070, UX-57, D-147 (1), D-148): plain HTML with no JS, from
// docs/rewrite/ux/redesign/envelope/unsubscribe.html. Every answer is one state as a full page, its
// outcome in the <title> and the h1. Forms POST to the same URL with a hidden `action`. The stylesheet
// and texture are same-origin files (unsubscribe-assets.ts), so the CSP needs no inline style or script.
// The citizen's address is never shown; the sender's From name is escaped. Legacy:
// legacy/frontend/src/components/unsubscribe/Unsubscribe.tsx.

export type PageState =
  | 'landing'
  | 'already'
  | 'unsubscribed'
  | 'reason-none'
  | 'reason-error'
  | 'reason-thanks'
  | 'reason-failed'
  | 'subscribed'
  | 'back-failed'
  | 'error'
  | 'load-failed'
  | 'invalid'
  | 'rate-limited'
  | 'test';

export interface PageModel {
  state: PageState;
  /** The form action and the "Try again" link: `/unsubscribe?t=<token>`. Absent for invalid and test. */
  url?: string;
  /** The campaign's From name; blank drops it from the sentences (D-148 (2)). */
  sender?: string | null;
  /** What the reason form sent, kept on a re-render. */
  reason?: string;
  other?: string;
  links: { contact: string; terms: string; privacy: string };
  /** The stylesheet's URL, versioned by its content. */
  css: string;
  /** The Vercel demo (S-163, UX-75 §1): the demo notice instead of the gov.sg masthead, and "Demo · " in the title. */
  demo?: boolean;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const TITLES: Record<PageState, string> = {
  landing: 'Unsubscribe from these emails?',
  already: 'You’re already unsubscribed',
  unsubscribed: 'You’re unsubscribed',
  'reason-none': 'You’re unsubscribed',
  'reason-error': 'You’re unsubscribed',
  'reason-thanks': 'You’re unsubscribed',
  'reason-failed': 'You’re unsubscribed',
  'back-failed': 'You’re unsubscribed',
  subscribed: 'You’re subscribed again',
  error: 'Something went wrong',
  'load-failed': 'We couldn’t load this page',
  invalid: 'This link doesn’t work',
  'rate-limited': 'Too many tries',
  test: 'This is a test email',
};

const ERROR_ICON =
  '<svg class="icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2M8 10.6v1.2" stroke="currentColor" stroke-width="1.6"/></svg>';
const TICK = '<svg class="icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8.5 3 3 7-7" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
const INFO_ICON =
  '<svg class="icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 7v4.5M8 4.5v1.2" stroke="currentColor" stroke-width="1.4"/></svg>';
// The stamp mark as the app draws it (apps/web/src/shell.tsx Mark): presentation attributes, no style="".
const MARK =
  '<svg class="mark" width="45" height="32" viewBox="0 0 56 40" aria-hidden="true"><rect x="3" y="6" width="26" height="30" rx="1" fill="#c8402a"/><rect x="3" y="6" width="26" height="30" rx="1" fill="none" stroke="#f6f1e7" stroke-width="3" stroke-dasharray="0 4.35" stroke-linecap="round"/><path d="M9 15h14v11H9z m0 0 7 6 7-6" fill="none" stroke="#fffcf6" stroke-width="2" stroke-linejoin="round"/><circle cx="31" cy="15" r="10" fill="none" stroke="#1f2f5c" stroke-width="2.5"/><path d="M43 10c2-1.6 4 1.6 6 0s4 1.6 6 0M43 15c2-1.6 4 1.6 6 0s4 1.6 6 0M43 20c2-1.6 4 1.6 6 0s4 1.6 6 0" fill="none" stroke="#1f2f5c" stroke-width="2" stroke-linecap="round"/></svg>';

const errorNote = (text: string) => `<div class="note note--error" role="alert">${ERROR_ICON}<p>${text}</p></div>`;
const done = (h1: string) => `<div class="done"><span class="tick">${TICK}</span><h1>${h1}</h1></div>`;
const hidden = (url: string, action: string) => `<form method="post" action="${escape(url)}"><input type="hidden" name="action" value="${action}">`;

const REASONS: [string, string][] = [
  ['none', 'I don’t want these emails any more'],
  ['never', 'I never signed up for these emails'],
  ['inappropriate', 'The emails are inappropriate'],
  ['spam', 'The emails look like spam'],
  ['other', 'Another reason'],
];

function reasonForm(m: PageModel, url: string): string {
  const s = m.state;
  const radios = REASONS.map(
    ([value, label]) =>
      `<label class="check radio"><input type="radio" name="reason" value="${value}"${m.reason === value ? ' checked' : ''}><span>${label}</span></label>`,
  ).join('');
  const invalid = s === 'reason-error';
  const hint = m.sender ? `It helps ${escape(m.sender)} send better emails.` : 'It helps the sender send better emails.';
  return `<form class="reason" method="post" action="${escape(url)}" novalidate><input type="hidden" name="action" value="reason">
${s === 'reason-failed' ? errorNote('We couldn’t send your reason. You’re still unsubscribed. Try again, or leave it.') : ''}
<fieldset>
<legend>Tell us why <span class="muted">(optional)</span></legend>
<p class="hint">${hint} You don’t have to answer.</p>
${s === 'reason-none' ? `<p class="err" role="alert">${ERROR_ICON}<span>Choose a reason, or leave this. You’re already unsubscribed.</span></p>` : ''}
${radios}
</fieldset>
<div class="field-row other">
<label for="other">Tell us more</label>
<p class="hint" id="other-hint">Up to 500 characters. Don’t include personal details.</p>
${invalid ? `<p class="err" id="other-err" role="alert">${ERROR_ICON}<span>Write your reason, or choose another option.</span></p>` : ''}
<textarea class="input" id="other" name="other" rows="3" maxlength="500" aria-describedby="${invalid ? 'other-err other-hint' : 'other-hint'}"${invalid ? ' aria-invalid="true"' : ''}>${escape(m.other ?? '')}</textarea>
</div>
<button class="btn btn--primary" type="submit">Send reason</button>
</form>`;
}

function card(m: PageModel): string {
  const url = m.url ?? '';
  const team = m.sender ? `the ${escape(m.sender)} team` : 'the team';
  switch (m.state) {
    case 'landing':
      return `<form class="card" method="post" action="${escape(url)}"><input type="hidden" name="action" value="unsubscribe">
<h1>Unsubscribe from these emails?</h1>
<p>You’ll stop getting emails from ${team} that sent you this one. Other government emails aren’t affected.</p>
<button class="btn btn--primary btn--lg btn--block" type="submit">Unsubscribe</button>
<p class="muted small">Changed your mind? Close this page. Nothing changes until you press Unsubscribe.</p>
</form>`;
    case 'subscribed':
      return `<form class="card" method="post" action="${escape(url)}"><input type="hidden" name="action" value="unsubscribe">
${done('You’re subscribed again')}
<p>You’ll keep getting emails from ${team} that sent you this one.</p>
<button class="btn btn--sm" type="submit">Unsubscribe</button>
</form>`;
    case 'invalid':
      return `<div class="card">
<h1>This link doesn’t work</h1>
<p>It may be incomplete, or only part of it was copied. Nothing was changed.</p>
<p>To unsubscribe, use the Unsubscribe link in the latest email you got. Or reply to that email and ask the sender to stop emailing you.</p>
</div>`;
    case 'rate-limited':
      return `<div class="card">
<h1>Too many tries</h1>
${errorNote('Too many requests came from your network. Wait a few minutes, then try again.')}
${url ? `<a class="btn btn--primary btn--lg btn--block" href="${escape(url)}">Try again</a>` : ''}
</div>`;
    case 'error':
      return `<div class="card">
<h1>Something went wrong</h1>
${errorNote('We couldn’t unsubscribe you. Try again in a few minutes.')}
${url ? `${hidden(url, 'unsubscribe')}<button class="btn btn--primary btn--lg btn--block" type="submit">Try again</button></form>` : ''}
</div>`;
    case 'load-failed':
      // The GET failed before anything was pressed: Try again only reloads, never unsubscribes (SA-57, FE-105).
      return `<div class="card">
<h1>We couldn’t load this page</h1>
${errorNote('Try again in a few minutes.')}
${url ? `<a class="btn btn--primary btn--lg btn--block" href="${escape(url)}">Try again</a>` : ''}
</div>`;
    case 'test':
      return `<div class="card">
<h1>This is a test email</h1>
<div class="note">${INFO_ICON}<p>Unsubscribe links in test emails don’t change anything.</p></div>
</div>`;
    default: {
      // unsubscribed, already, the reason states and back-failed: one card.
      const s = m.state;
      const askReason = s === 'unsubscribed' || s === 'reason-none' || s === 'reason-error' || s === 'reason-failed';
      return `<div class="card">
${done(s === 'already' ? 'You’re already unsubscribed' : 'You’re unsubscribed')}
<p>You won’t get more emails through Postman from ${team} that sent this one.</p>
${askReason ? reasonForm(m, url) : ''}
${s === 'reason-thanks' ? `<p class="note note--ok">${TICK}<span>Thanks for telling us.</span></p>` : ''}
<form class="back" method="post" action="${escape(url)}"><input type="hidden" name="action" value="resubscribe">
${s === 'back-failed' ? errorNote('We couldn’t subscribe you back. You’re still unsubscribed. Try again in a few minutes.') : ''}
<p class="muted small">Unsubscribed by mistake?</p>
<button class="btn btn--sm" type="submit">Subscribe me back</button>
</form>
</div>`;
    }
  }
}

const PANEL = `<div class="masthead__panel">
<p><strong>Official website links end with .gov.sg</strong>Government agencies communicate via .gov.sg websites (e.g. go.gov.sg/open). <a href="https://go.gov.sg/trusted-sites">Trusted websites</a></p>
<p><strong>Secure websites use HTTPS</strong>Look for a lock or https:// as an added precaution. Share sensitive information only on official, secure websites.</p>
</div>`;

const MASTHEAD = `<header class="masthead">
<div class="container"><details class="masthead__how"><summary><span class="masthead__id"><img src="/email/sg-crest-red-32.png" width="16" height="16" alt="">A Singapore Government Agency Website</span><span class="masthead__link">How to identify <span aria-hidden="true">▾</span></span></summary>${PANEL}</details></div>
</header>`;
// The demo's notice (UX-75 §1, D-220): no gov.sg masthead on a vercel.app copy; a labelled region, not announced.
const DEMO_NOTICE = `<section class="demo" aria-label="Demo notice">
<div class="container">${INFO_ICON}<p><span class="demo__tag">Demo</span>This is not the real Postman. No email is sent, and all data is wiped every night at 3:00 am SGT.</p></div>
</section>`;

/** The citizen page shell (masthead, wordmark, footer) around one card; unlock's Singpass pages use it too (S-146). */
export function shell(p: { title: string; state: string; css: string; links: PageModel['links']; card: string; tagline?: boolean; script?: string; wide?: boolean; demo?: boolean }): string {
  const links = [
    ['Contact us', p.links.contact],
    ['Terms of Use', p.links.terms],
    ['Privacy Policy', p.links.privacy],
    ['Report Vulnerability', 'https://www.tech.gov.sg/report-vulnerability/'],
  ]
    .map(([label, href]) => `<a href="${escape(href!)}">${label}</a>`)
    .join('');
  return `<!DOCTYPE html>
<html lang="en-SG">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${p.demo ? 'Demo · ' : ''}${p.title} - Postman</title>
<link rel="stylesheet" href="${escape(p.css)}">
${p.script ? `<script type="module" src="${escape(p.script)}"></script>\n` : ''}</head>
<body data-state="${escape(p.state)}">
<a class="skip" href="#main">Skip to main content</a>
${p.demo ? DEMO_NOTICE : MASTHEAD}
<main id="main" class="so">
<div class="so__col${p.wide ? ' so__col--wide' : ''}">
<p class="wordmark so__mark">${MARK}Postman</p>
${p.card}
${p.tagline === false ? '' : '<p class="tagline muted">Postman is how Singapore government agencies email the public.</p>'}
</div>
</main>
<footer class="footer">
<div class="container">${links}<span class="built">Built by Open Government Products</span></div>
</footer>
</body>
</html>
`;
}

/** One state as a full page. */
export function renderPage(m: PageModel): string {
  return shell({ title: TITLES[m.state], state: m.state, css: m.css, links: m.links, card: card(m), demo: m.demo });
}

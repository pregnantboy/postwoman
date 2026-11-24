import { shell } from '../unsubscribe-page.js';

// The citizen's Singpass pages (S-146, UX-73 singpass-open.html; ADR 0006 §6): server HTML in the citizen page shell, no
// script but the message page's frame sizing, every action a form. Unknown id, malformed id and a mismatch are one page
// (N3). No page names the sender, campaign or recipient, or shows an NRIC, FIN or link.

export type UnlockState = 'login' | 'test' | 'message' | 'notsent' | 'delegated' | 'expired' | 'unfinished' | 'down' | 'rate' | 'timeout' | 'cantopen';

export interface UnlockPage {
  state: UnlockState;
  /** The link id the forms post back (login, try again, log out); never shown. */
  id?: string;
  /** message: the srcdoc already sanitised and wrapped (letter()). */
  srcdoc?: string;
  /** message: "You can open this message until the end of …", as the last full day. */
  openUntil?: string;
  /** message: the first page after logging in carries the one-time line (§6 `welcomed`). */
  welcome?: boolean;
}

export interface Assets {
  css: string;
  /** The built frame-sizing script and its stylesheet (apps/web unlock build), under /p/assets/. */
  script?: string;
  frameCss?: string;
  /** The postie's pose files (S-154, UX-73; mascot round 2 c), versioned URLs under /p/assets/. */
  postie?: Record<'wave' | 'waveStill' | 'puzzled' | 'rest', string>;
  links: { contact: string; terms: string; privacy: string };
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ERROR_ICON =
  '<svg class="icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2M8 10.6v1.2" stroke="currentColor" stroke-width="1.6"/></svg>';
const INFO_ICON =
  '<svg class="icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 7v4.5M8 4.5v1.2" stroke="currentColor" stroke-width="1.4"/></svg>';

const TITLES: Record<UnlockState, string> = {
  login: 'Log in with Singpass to open your message',
  test: 'Log in with Singpass to open your message',
  message: 'Your message',
  notsent: 'This message wasn’t sent to this Singpass account',
  delegated: 'Log in with your own Singpass account',
  expired: 'This message has expired',
  unfinished: 'You didn’t finish logging in',
  down: 'Singpass isn’t available right now',
  rate: 'Too many tries',
  timeout: 'You were logged out',
  cantopen: 'We can’t open messages right now',
};

const form = (action: string, id: string | undefined, label: string, primary = true) =>
  `<form method="post" action="${action}">${id ? `<input type="hidden" name="id" value="${escape(id)}">` : ''}<button class="btn ${primary ? 'btn--primary btn--lg btn--block' : 'btn--sm'}" type="submit">${label}</button></form>`;
const login = (id?: string, label = 'Log in with Singpass') => form('/p/login', id, label);
const logout = (id?: string) => form('/p/logout', id, 'Log out', false);
const noSingpass = '<p>No Singpass? Contact the agency that sent you the email.</p>';
const note = (text: string, error = false) => `<div class="note${error ? ' note--error' : ''}"${error ? ' role="alert"' : ''}>${error ? ERROR_ICON : INFO_ICON}<p>${text}</p></div>`;

function card(p: UnlockPage): string {
  const h1 = `<h1>${TITLES[p.state]}</h1>`;
  switch (p.state) {
    case 'login':
      return `<div class="card">${h1}<p>Only the person this message was sent to can open it.</p>${login(p.id)}<p class="muted small">You’ll confirm it in the Singpass app on your phone.</p>${noSingpass}</div>`;
    case 'test':
      return `<div class="card">${note('<strong>This is a test page.</strong> In the real email, this link opens a page like this one. The person logs in with Singpass and sees only their own message. Tests never open a real message.')}
${h1}<p>Only the person this message was sent to can open it.</p>
<button class="btn btn--primary btn--lg btn--block" type="button" aria-disabled="true" aria-describedby="test-why">Log in with Singpass</button>
<p class="muted small" id="test-why">Not available on the test page.</p>${noSingpass}</div>`;
    case 'message':
      return `<div class="card card--message">
${p.welcome ? note('You’re logged in. For the next 15 minutes you can open other messages sent to you without logging in again.') : ''}
<div class="logged"><p class="muted small">Logged in with Singpass</p>${logout(p.id)}</div>
<h1 class="sr-only">${TITLES.message}</h1>
<p class="un-trust"><strong>Only trust links that end in .gov.sg.</strong> Don’t share the link to this page.</p>
<iframe id="frame" title="Your message" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcdoc="${escape(p.srcdoc ?? '')}"></iframe>
${p.openUntil ? `<p class="muted small">You can open this message until the end of ${escape(p.openUntil)}.</p>` : ''}
</div>`;
    case 'notsent':
      return `<div class="card">${h1}<p>Check that it’s the link from your own email. If someone else is logged in on this device, log out and log in as yourself.</p>${logout(p.id)}
<p>Think it’s yours? Contact the agency that sent the email. They may have a different NRIC or FIN for you.</p></div>`;
    case 'delegated':
      return `<div class="card">${h1}<p>Only the person this message was sent to can open it, with their own Singpass. It can’t be opened by someone acting for them.</p>${login(p.id, 'Try again')}</div>`;
    case 'expired':
      return `<div class="card">${h1}<p>It can’t be opened any more. Contact the agency that sent it if you still need it.</p>${logout(p.id)}</div>`;
    case 'unfinished':
      return `<div class="card">${h1}<p>Nothing was opened.</p>${login(p.id, 'Try again')}<p class="muted small">If you opened the link inside an email app, try your phone’s browser instead.</p></div>`;
    case 'down':
      return `<div class="card">${h1}${note('Your message is safe. Try again in a few minutes.')}${login(p.id, 'Try again')}</div>`;
    case 'rate':
      return `<div class="card">${h1}${note('Wait a few minutes, then try again.', true)}</div>`;
    case 'timeout':
      return `<div class="card">${h1}<p>To keep your messages safe, you’re logged out 15 minutes after you log in.</p>${login(p.id)}</div>`;
    case 'cantopen':
      return `<div class="card">${h1}${note('Your message is safe. Try again later.')}${p.id ? `<a class="btn btn--primary btn--lg btn--block" href="/p?id=${escape(p.id)}">Try again</a>` : ''}</div>`;
  }
}

/** The pose for each state (UX-73): decoration, never the only sign of a state (the heading says it). None on the message. */
const POSE: Partial<Record<UnlockState, 'wave' | 'puzzled' | 'rest'>> = {
  login: 'wave',
  test: 'wave',
  notsent: 'puzzled',
  delegated: 'puzzled',
  unfinished: 'puzzled',
  cantopen: 'puzzled',
  expired: 'rest',
  down: 'rest',
  rate: 'rest',
  timeout: 'rest',
};

/** The postie standing on the card's top edge; the animated wave only where motion is welcome (D-168, the <picture> twin). */
function art(state: UnlockState, postie: Assets['postie']): string {
  const pose = POSE[state];
  if (!pose || !postie) return '';
  const img = (src: string) => `<img src="${escape(src)}" alt="" width="160" height="200">`;
  return `<div class="un__art" aria-hidden="true">${
    pose === 'wave' ? `<picture><source srcset="${escape(postie.wave)}" media="(prefers-reduced-motion: no-preference)">${img(postie.waveStill)}</picture>` : img(postie[pose])
  }</div>`;
}

export function renderUnlockPage(p: UnlockPage, a: Assets): string {
  const message = p.state === 'message';
  const html = shell({ title: TITLES[p.state], state: p.state, css: a.css, links: a.links, card: art(p.state, a.postie) + card(p), tagline: !message, script: message ? a.script : undefined, wide: message });
  return message && a.frameCss ? html.replace('</head>', `<link rel="stylesheet" href="${escape(a.frameCss)}">\n</head>`) : html;
}

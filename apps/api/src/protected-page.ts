import { IMAGE_HOSTS } from '@postwoman/contracts';

// The citizen message page's own policy (SA-66 §6.3, D-165), kept for `unlock` (ADR 0006 §6, §9; it moves there in S-146)
// and in its own file so the web e2e serves the page with it. Its script and CSS from this origin under /p/assets/; the
// message in a srcdoc frame, which inherits this as well as its own stricter one, so inline styles, the hosts a message
// may load images from and uploaded images (FILES_PUBLIC_ORIGIN, SA-67 §6.1; a path locally, hence the slash) are
// allowed. No data: images (S-033). No Worker and no fetch now the password derivation is gone (S-149): its pages are
// forms.
export const unlockCsp = (filesOrigin: string, singpassOrigin?: string) =>
  [
    "default-src 'none'",
    "script-src 'self'",
    "font-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' ${IMAGE_HOSTS.map((h) => `https://${h}`).join(' ')} ${filesOrigin}/`,
    "frame-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    // Log in with Singpass posts here and is sent on to Singpass: Chromium checks form-action on that redirect too.
    `form-action 'self'${singpassOrigin ? ` ${singpassOrigin}` : ''}`,
  ].join('; ');

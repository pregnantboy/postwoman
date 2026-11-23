import { IMAGE_HOSTS } from '@postwoman/contracts';

// The unlock page's own policy (SA-66 §6.3, D-165), in its own file so the web e2e serves the page with it. Its script and
// Worker from this origin; the message in a srcdoc frame, which inherits this as well as its own stricter one, so inline
// styles, the hosts a message may load images from and uploaded images (FILES_PUBLIC_ORIGIN, SA-67 §6.1; a path locally,
// hence the slash) are allowed. No data: images (S-033).
export const unlockCsp = (filesOrigin: string) =>
  [
    "default-src 'none'",
    "script-src 'self'",
    "worker-src 'self'",
    "connect-src 'self'",
    "font-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' ${IMAGE_HOSTS.map((h) => `https://${h}`).join(' ')} ${filesOrigin}/`,
    "frame-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');

/** unlock.html with FILES_PUBLIC_ORIGIN in its `pw-files-origin` meta, which the page reads (no inline script under this CSP). */
export const withFilesOrigin = (html: string, filesOrigin: string) =>
  html.replace('content="%FILES_ORIGIN%"', `content="${filesOrigin.replace(/[&"<>]/g, '')}"`);

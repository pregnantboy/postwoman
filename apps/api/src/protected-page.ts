import { IMAGE_HOSTS } from '@postwoman/contracts';

// The unlock page's own policy (SA-66 §6.3), in its own file so the web e2e serves the page with it. Its script and
// Worker from this origin; the message in a srcdoc frame, which inherits this, so inline styles and the hosts a message
// may load images from are allowed there.
export const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "worker-src 'self'",
  "connect-src 'self'",
  "font-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: ${IMAGE_HOSTS.map((h) => `https://${h}`).join(' ')}`,
  "frame-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

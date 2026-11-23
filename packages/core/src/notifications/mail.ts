import type { Mail } from '../providers/index.js';

// Plain system mail from "Postman" (S-058, S-081; UX-72 system-emails.html), as the weekly digest (delivery/digest.ts).

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** "Fri 30 Oct 2026, 11:04 am SGT". */
export const when = (d: Date) =>
  `${new Intl.DateTimeFormat('en-SG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Singapore' })
    .format(d)
    .replace(/^(\w+),/, '$1')} SGT`;

/** A paragraph, or a link under its own line. */
export type Block = string | { intro?: string; href: string };

/** The blocks, then "Postman". Every paragraph is escaped whole, so names and labels can't add markup. */
export function systemMail(to: string, subject: string, blocks: Block[], tags: Record<string, string>): Mail {
  const html = blocks.map((b) =>
    typeof b === 'string' ? `<p>${esc(b)}</p>` : `<p>${b.intro ? `${esc(b.intro)}<br>` : ''}<a href="${b.href}">${esc(b.href.replace(/^https?:\/\//, ''))}</a></p>`,
  );
  const text = blocks.map((b) => (typeof b === 'string' ? b : [b.intro, b.href].filter(Boolean).join('\n')));
  return { to, subject, displayName: 'Postman', html: [...html, '<p>Postman</p>'].join('\n'), text: [...text, 'Postman'].join('\n\n'), tags };
}

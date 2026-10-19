import { SENDER_NAME_PATTERN, type CampaignMessage } from '@postwoman/contracts';

// Things that stop a send (J5 blocker list, D-067: drafts save anything, problems block sending).
// Each one is worded as its fix and points at the field that fixes it.
export interface Blocker {
  text: string;
  step: 'message' | 'recipients' | 'test';
  field?: 'fromName' | 'subject' | 'bodyHtml' | 'replyTo';
}

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const textOf = (html: string) => new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? '';

/**
 * The editor emits HTML already through the server's sanitiser (SA J3), so the client's body is
 * what the server stores: "Write your message" also covers a body that was only invalid HTML
 * (legacy email-template.service.ts:178-184), without waiting for a save.
 */
export function blockersFor(message: CampaignMessage): Blocker[] {
  const out: Blocker[] = [];
  const fromName = message.fromName?.trim() ?? '';
  if (!fromName) out.push({ text: 'Add a sender name', step: 'message', field: 'fromName' });
  else if (!SENDER_NAME_PATTERN.test(fromName)) {
    out.push({ text: 'Fix the sender name: use only letters, numbers, spaces, dashes and underscores', step: 'message', field: 'fromName' });
  }
  if (!message.subject?.trim()) out.push({ text: 'Add a subject', step: 'message', field: 'subject' });
  if (!textOf(message.bodyHtml ?? '')) out.push({ text: 'Write your message', step: 'message', field: 'bodyHtml' });
  const replyTo = message.replyTo?.trim() ?? '';
  if (replyTo && !EMAIL.test(replyTo)) out.push({ text: "Fix the reply-to address: it isn't a valid email address", step: 'message', field: 'replyTo' });
  // Recipients and test sending arrive with later stories; until then they always block (J5).
  out.push({ text: 'Choose recipients', step: 'recipients' });
  out.push({ text: 'Send a test email', step: 'test' });
  return out;
}

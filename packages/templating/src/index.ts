// Byte-compatible port of legacy templating (legacy/shared/src/templating/), shared by api and web.
import { TemplateClient } from './template-client.js';
import { XSS_EMAIL_OPTION } from './xss-options.js';

export { TemplateClient, TemplateError } from './template-client.js';
export { XSS_EMAIL_OPTION } from './xss-options.js';
export { imageSrcs } from './images.js';
export { attributeFallback, type AttributeFallback } from './fallbacks.js';

/** The email client legacy used (legacy/backend/src/email/services/email-template.service.ts:22). */
export const emailTemplateClient = new TemplateClient(XSS_EMAIL_OPTION);

/**
 * A protected campaign's Message A rules (SA-66 §3.2, M7; legacy protected.middleware.ts#verifyTemplate): the body needs
 * {{protectedlink}}, and subject, preview text and body may use only recipient and protectedlink, fallbacks included
 * (any other column would reach the server in plain text). Null when the fields don't parse (template_invalid says so).
 */
export function protectedFieldProblems(message: { subject?: string | null; previewText?: string | null; bodyHtml?: string | null }): { linkMissing: boolean; notAllowed: string[] } | null {
  try {
    const all = (t: string) => {
      const { variables, fallbacks } = emailTemplateClient.parseTemplate(t);
      return [...variables, ...fallbacks];
    };
    const body = all(message.bodyHtml ?? '');
    const used = new Set([...all(message.subject ?? ''), ...all(message.previewText ?? ''), ...body]);
    return { linkMissing: !body.includes('protectedlink'), notAllowed: [...used].filter((f) => f !== 'recipient' && f !== 'protectedlink') };
  } catch {
    return null;
  }
}

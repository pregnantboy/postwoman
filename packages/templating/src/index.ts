// Byte-compatible port of legacy templating (legacy/shared/src/templating/), shared by api and web.
import { TemplateClient } from './template-client.js';
import { XSS_EMAIL_OPTION } from './xss-options.js';

export { TemplateClient, TemplateError } from './template-client.js';
export { XSS_EMAIL_OPTION } from './xss-options.js';
export { imageSrcs } from './images.js';
export { attributeFallback, type AttributeFallback } from './fallbacks.js';

/** The email client legacy used (legacy/backend/src/email/services/email-template.service.ts:22). */
export const emailTemplateClient = new TemplateClient(XSS_EMAIL_OPTION);

import { emailTemplateClient } from '@postwoman/templating';

// The email allowlist the api applies on save (legacy XSS_EMAIL_OPTION + D-048 + D-068), from
// @postwoman/templating, so the editor's property tests run against exactly the server's (SA J1).
export const sanitise = (html: string): string => emailTemplateClient.filterXSS(html);

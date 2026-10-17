// Public interface of the providers module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';
import type { Config } from '../config.js';

export interface Mailer {
  send(mail: { to: string; subject: string; html: string; tags?: Record<string, string> }): Promise<void>;
}

/**
 * System mail (OTP for now) from the one Postwoman sender (D-052). Region, credentials and the
 * local endpoint come from the SDK's own env vars (AWS_REGION, task role, AWS_ENDPOINT_URL_SESV2).
 * ponytail: no rl:ses:other bucket yet; OTP volume is capped by the D-056 ceiling. Add it with S-082.
 */
export function createSesMailer(config: Pick<Config, 'MAIL_FROM'>, ses = new SESv2Client({})): Mailer {
  return {
    async send({ to, subject, html, tags = {} }) {
      await ses.send(
        new SendEmailCommand({
          FromEmailAddress: config.MAIL_FROM,
          Destination: { ToAddresses: [to] },
          Content: { Simple: { Subject: { Data: subject }, Body: { Html: { Data: html } } } },
          EmailTags: Object.entries(tags).map(([Name, Value]) => ({ Name, Value })),
        }),
      );
    },
  };
}

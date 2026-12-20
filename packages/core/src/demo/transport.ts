import type { SendEmailCommand } from '@aws-sdk/client-sesv2';
import type { DemoMailStatus } from '@postwoman/contracts';
import type { Redis } from 'ioredis';
import { OTP_ALPHABET, OTP_LENGTH } from '../identity/index.js';
import { sesEvents, storedMessage, type SendEmailRequest } from './fake-ses.js';

// The Vercel demo's email transport (S-161, SA-72 §3.2): what SES would do, kept in Redis. Under DEMO_MODE both SES
// factories hand this out instead of an SESv2Client, so no mail can leave. Each send:
// 1. goes to the demo outbox (`demo:mail`, newest first, 2,000 kept) that the demo inbox reads (S-163);
// 2. for a sign-in code, keeps the code by address (`demo:otp:<email>`) for the login page (S-163);
// 3. with a configuration set, as real SES needs, queues the SES events the fake makes, for the events consumer (S-162).
// Every key has a TTL: Redis is noeviction (BullMQ).

/** What the SES factories hand out: the one call the app makes. SESv2Client fits it, and so does the demo client. */
export interface SesSender {
  send(command: SendEmailCommand): Promise<{ MessageId?: string }>;
}

export const DEMO_MAIL_KEY = 'demo:mail';
export const DEMO_SES_EVENTS_KEY = 'demo:q:ses-events';
export const demoOtpKey = (email: string) => `demo:otp:${email.toLowerCase()}`;
const OUTBOX_MAX = 2000;
const WEEK_S = 7 * 24 * 3600;
/** Campaign mail keeps its HTML for the first 50 of each run: 10,000 rows of ~50 KB would fill a 250 MB Redis. */
const HTML_PER_RUN = 50;
const OTP_TTL_S = 600; // the code's own life (identity/otp.ts)
const OTP_SUBJECT = new RegExp(`- ([${OTP_ALPHABET}]{${OTP_LENGTH}})$`);

/** One outbox entry: the message as sent, its HTML dropped past a run's first 50. */
export interface DemoMail {
  messageId: string;
  receivedAt: string;
  from?: string;
  to: string[];
  cc: string[];
  bcc: string[];
  subject?: string;
  html?: string;
  headers: { Name: string; Value: string }[];
  tags: { Name: string; Value: string }[];
  /** What its SES events say, known at send: the simulator decides them (the inbox's Status, S-163). */
  status: DemoMailStatus;
}

export function createDemoSes(redis: Redis): SesSender {
  return {
    async send(command) {
      const message = storedMessage(command.input as SendEmailRequest);
      if (!message) throw new Error('demo SES: Content.Simple only');
      const tag = (name: string) => message.tags.find((t) => t.Name === name)?.Value;
      const runId = tag('run_id');
      let keepHtml = true;
      if (runId) {
        const counter = `demo:run:${runId}:html`;
        const [[, n]] = (await redis.multi().incr(counter).expire(counter, WEEK_S).exec()) as [[null, number], unknown];
        keepHtml = n <= HTML_PER_RUN;
      }
      // Real SES publishes events only through a configuration set (infra.md §6).
      const events = message.configurationSet ? sesEvents(message) : [];
      const has = (type: string) => events.some((e) => e.eventType === type);
      const mail: DemoMail = {
        messageId: message.messageId,
        receivedAt: message.receivedAt,
        from: message.from,
        to: message.to,
        cc: message.cc,
        bcc: message.bcc,
        subject: message.subject,
        ...(keepHtml && { html: message.html }),
        headers: message.headers,
        tags: message.tags,
        status: has('Complaint') ? 'complained' : has('Bounce') ? 'bounced' : has('Delivery') ? 'delivered' : 'sent',
      };
      const tx = redis.multi().lpush(DEMO_MAIL_KEY, JSON.stringify(mail)).ltrim(DEMO_MAIL_KEY, 0, OUTBOX_MAX - 1).expire(DEMO_MAIL_KEY, WEEK_S);
      const otp = tag('kind') === 'otp' ? OTP_SUBJECT.exec(message.subject ?? '')?.[1] : undefined;
      if (otp && message.to[0]) tx.set(demoOtpKey(message.to[0]), otp, 'EX', OTP_TTL_S);
      // LPUSH here, BRPOP there (S-162): first in, first out.
      if (events.length) tx.lpush(DEMO_SES_EVENTS_KEY, ...events.map((e) => JSON.stringify(e))).expire(DEMO_SES_EVENTS_KEY, WEEK_S);
      await tx.exec();
      return { MessageId: message.messageId };
    },
  };
}

import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

// Moved from packages/testkit (S-161, D-216 (2)): the demo's transport (./transport.ts) reuses its message
// mapping and sesEvents in production, which installs no dev dependencies.
// Local SES v2 stand-in (FE-5, infra.md §12): accepts SendEmail, stores messages in memory and lists
// them. FE-53 (S-060): when a ConfigurationSetName is sent it publishes SES events (event-publishing JSON, as
// SNS raw delivery puts them on SQS) to `eventsQueueUrl`; simulator-style recipients produce Bounce, Complaint
// and Reject; a throttle hook returns TooManyRequestsException; `/stats` counts every send and duplicate
// `delivery_id` tags while only the latest messages are kept.

export interface StoredMessage {
  messageId: string;
  receivedAt: string;
  from?: string;
  to: string[];
  cc: string[];
  bcc: string[];
  replyTo: string[];
  subject?: string;
  html?: string;
  text?: string;
  headers: { Name: string; Value: string }[];
  tags: { Name: string; Value: string }[];
  configurationSet?: string;
}

export interface SendEmailRequest {
  FromEmailAddress?: string;
  Destination?: { ToAddresses?: string[]; CcAddresses?: string[]; BccAddresses?: string[] };
  ReplyToAddresses?: string[];
  Content?: {
    Simple?: {
      Subject?: { Data?: string };
      Body?: { Html?: { Data?: string }; Text?: { Data?: string } };
      Headers?: { Name: string; Value: string }[];
    };
  };
  EmailTags?: { Name: string; Value: string }[];
  ConfigurationSetName?: string;
}

export interface FakeSesStats {
  accepted: number;
  throttled: number;
  duplicateDeliveryIds: string[];
  eventsPublished: number;
}

export interface FakeSesOptions {
  /** SQS queue URL for events (ElasticMQ locally); unset = no events. */
  eventsQueueUrl?: string;
  /** Throttle start value: SendEmail calls allowed per second; undefined = off, 0 = throttle everything. */
  maxPerSecond?: number;
}

interface ThrottleHook {
  maxPerSecond?: number;
  /** Every SendEmail fails with the daily-quota error (SA-30 P-11 classifies it `account_blocked`). */
  dailyQuotaExceeded?: boolean;
  /** Accepted calls answer this many ms after they're recorded: a slow SES for the Stop measurement (SA-54 §3.4). */
  latencyMs?: number;
}

const MAX_MESSAGES = 1000; // ponytail: in-memory, oldest dropped; enough for local dev

// Mailbox-simulator recipients (docs.aws.amazon.com/ses/latest/dg/send-an-email-from-console.html#send-email-simulator),
// `+label` allowed like the real simulator. `transientbounce`, `complaintnotype` and `reject` are fake-only: the
// simulator has no address for a Transient bounce, a complaint without a feedback type, or a Reject (SA-30 E3).
const SIMULATOR = /^(bounce|transientbounce|complaint|complaintnotype|suppressionlist|reject)(\+[^@]*)?@simulator\.amazonses\.com$/i;

export function createFakeSes(options: FakeSesOptions = {}): {
  server: Server;
  messages: StoredMessage[];
  stats: FakeSesStats;
  /** Sends any buffered events now; resolves when the queue has them. */
  flushEvents: () => Promise<void>;
} {
  const messages: StoredMessage[] = [];
  const stats: FakeSesStats = { accepted: 0, throttled: 0, duplicateDeliveryIds: [], eventsPublished: 0 };
  // ponytail: grows with distinct delivery ids (~100 bytes each, ~10 MB at 100k); fine for local load tests.
  const seenDeliveryIds = new Set<string>();
  let throttle: ThrottleHook = { maxPerSecond: options.maxPerSecond };
  let window = { second: 0, count: 0 };
  const events = createEventPublisher(options.eventsQueueUrl, stats);

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (req.method === 'POST' && url.pathname === '/v2/email/outbound-emails') {
      const second = Math.floor(Date.now() / 1000);
      if (window.second !== second) window = { second, count: 0 };
      if (throttle.dailyQuotaExceeded) {
        stats.throttled++;
        res.setHeader('x-amzn-ErrorType', 'LimitExceededException');
        return json(res, 400, { message: 'Daily message quota exceeded.' });
      }
      if (throttle.maxPerSecond !== undefined && window.count++ >= throttle.maxPerSecond) {
        stats.throttled++;
        res.setHeader('x-amzn-ErrorType', 'TooManyRequestsException');
        return json(res, 429, { message: 'Maximum sending rate exceeded.' });
      }
      let body: SendEmailRequest;
      try {
        body = JSON.parse((await readBody(req)) || '{}') as SendEmailRequest;
      } catch {
        res.setHeader('x-amzn-ErrorType', 'BadRequestException');
        return json(res, 400, { message: 'invalid JSON' });
      }
      return sendEmail(body, res);
    }
    if (req.method === 'GET' && url.pathname === '/messages') return json(res, 200, messages);
    if (req.method === 'DELETE' && url.pathname === '/messages') {
      messages.length = 0;
      seenDeliveryIds.clear();
      Object.assign(stats, { accepted: 0, throttled: 0, duplicateDeliveryIds: [], eventsPublished: 0 });
      res.writeHead(204).end();
      return;
    }
    if (req.method === 'GET' && url.pathname === '/stats') return json(res, 200, stats);
    if (req.method === 'PUT' && url.pathname === '/hooks/throttle') {
      let body: Record<string, unknown>;
      try {
        body = JSON.parse((await readBody(req)) || '{}') as Record<string, unknown>;
      } catch {
        return json(res, 400, { message: 'invalid JSON' });
      }
      const { maxPerSecond, dailyQuotaExceeded, latencyMs } = body;
      if (maxPerSecond !== undefined && !(Number.isInteger(maxPerSecond) && (maxPerSecond as number) >= 0)) {
        return json(res, 400, { message: 'maxPerSecond must be a non-negative integer or absent' });
      }
      if (dailyQuotaExceeded !== undefined && typeof dailyQuotaExceeded !== 'boolean') {
        return json(res, 400, { message: 'dailyQuotaExceeded must be a boolean or absent' });
      }
      if (latencyMs !== undefined && !(Number.isInteger(latencyMs) && (latencyMs as number) >= 0)) {
        return json(res, 400, { message: 'latencyMs must be a non-negative integer or absent' });
      }
      throttle = { maxPerSecond: maxPerSecond as number | undefined, dailyQuotaExceeded, latencyMs: latencyMs as number | undefined };
      window = { second: 0, count: 0 };
      return json(res, 200, throttle);
    }
    const html = /^\/messages\/([\w-]+)\/html$/.exec(url.pathname);
    if (req.method === 'GET' && html) {
      const message = messages.find((m) => m.messageId === html[1]);
      if (!message) return json(res, 404, { message: 'Not found' });
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(message.html ?? '');
      return;
    }
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(indexPage(messages, stats));
      return;
    }
    json(res, 404, { message: 'Not found' });
  });

  // Never close an idle connection: Node's default (5 s) can close one just as the sender reuses it, and that
  // ECONNRESET is an ambiguous send, so the email is left `unconfirmed`.
  server.keepAliveTimeout = 0;

  function sendEmail(body: SendEmailRequest, res: ServerResponse) {
    const message = storedMessage(body);
    if (!message) {
      // Real SES error shape: x-amzn-ErrorType header plus { message }.
      res.setHeader('x-amzn-ErrorType', 'BadRequestException');
      return json(res, 400, { message: 'fake SES supports Content.Simple only' });
    }
    messages.unshift(message);
    messages.length = Math.min(messages.length, MAX_MESSAGES);
    stats.accepted++;
    const deliveryId = message.tags.find((t) => t.Name === 'delivery_id')?.Value;
    if (deliveryId !== undefined) {
      if (seenDeliveryIds.has(deliveryId)) stats.duplicateDeliveryIds.push(deliveryId);
      else seenDeliveryIds.add(deliveryId);
    }
    if (throttle.latencyMs) setTimeout(() => json(res, 200, { MessageId: message.messageId }), throttle.latencyMs);
    else json(res, 200, { MessageId: message.messageId });
    // Real SES publishes events only through a configuration set's event destinations (infra.md §6).
    if (message.configurationSet) events.add(...sesEvents(message));
  }

  return { server, messages, stats, flushEvents: events.flush };
}

/** A SendEmail request as the fake (and the demo transport) keeps it; null if it isn't Content.Simple, which is all we send. */
export function storedMessage(body: SendEmailRequest): StoredMessage | null {
  const simple = body.Content?.Simple;
  if (!simple) return null;
  return {
    messageId: randomUUID(),
    receivedAt: new Date().toISOString(),
    from: body.FromEmailAddress,
    to: body.Destination?.ToAddresses ?? [],
    cc: body.Destination?.CcAddresses ?? [],
    bcc: body.Destination?.BccAddresses ?? [],
    replyTo: body.ReplyToAddresses ?? [],
    subject: simple.Subject?.Data,
    html: simple.Body?.Html?.Data,
    text: simple.Body?.Text?.Data,
    headers: simple.Headers ?? [],
    tags: body.EmailTags ?? [],
    configurationSet: body.ConfigurationSetName,
  };
}

type SesEvent = Record<string, unknown> & { eventType: string };

/**
 * SES event-publishing records for one accepted message, as SNS raw delivery puts them on SQS
 * (docs.aws.amazon.com/ses/latest/dg/event-publishing-retrieving-sns-contents.html). Per recipient, like
 * the simulator: bounce → Bounce only, complaint → Delivery then Complaint, suppressionlist → Bounce
 * (Suppressed), reject → Reject, anything else → Delivery.
 */
export function sesEvents(message: StoredMessage): SesEvent[] {
  const now = new Date().toISOString();
  const recipients = [...message.to, ...message.cc, ...message.bcc];
  const tags: Record<string, string[]> = { 'ses:configuration-set': [message.configurationSet ?? ''] };
  for (const t of message.tags) tags[t.Name] = [t.Value];
  const fromDomain = /@([^>\s]+)>?$/.exec(message.from ?? '')?.[1];
  if (fromDomain) tags['ses:from-domain'] = [fromDomain];
  // infra.md §6.1 (IE-25): headers may be just From, To and Subject; the ingest reads none of them.
  const mail = {
    timestamp: message.receivedAt,
    source: message.from,
    sourceArn: 'arn:aws:ses:ap-southeast-1:000000000000:identity/mail.postman.gov.sg',
    sendingAccountId: '000000000000',
    messageId: message.messageId,
    destination: recipients,
    headersTruncated: false,
    headers: [
      { name: 'From', value: message.from ?? '' },
      { name: 'To', value: message.to.join(', ') },
      { name: 'Subject', value: message.subject ?? '' },
    ],
    commonHeaders: { from: [message.from ?? ''], to: message.to, messageId: message.messageId, subject: message.subject ?? '' },
    tags,
  };
  const delivery = (to: string): SesEvent => ({
    eventType: 'Delivery',
    mail,
    delivery: {
      timestamp: now,
      processingTimeMillis: 100,
      recipients: [to],
      smtpResponse: '250 2.6.0 Message received',
      reportingMTA: 'a8-1.smtp-out.ap-southeast-1.amazonses.com',
    },
  });
  const bounce = (to: string, bounceType: string, bounceSubType: string, status: string, diagnosticCode: string): SesEvent => ({
    eventType: 'Bounce',
    mail,
    bounce: {
      feedbackId: `${randomUUID()}-000000`,
      bounceType,
      bounceSubType,
      bouncedRecipients: [{ emailAddress: to, action: 'failed', status, diagnosticCode }],
      timestamp: now,
      reportingMTA: 'dsn; a8-1.smtp-out.ap-southeast-1.amazonses.com',
    },
  });
  return recipients.flatMap((to): SesEvent[] => {
    switch (SIMULATOR.exec(to)?.[1]?.toLowerCase()) {
      case 'bounce':
        return [bounce(to, 'Permanent', 'General', '5.1.1', 'smtp; 550 5.1.1 user unknown')];
      case 'transientbounce':
        return [bounce(to, 'Transient', 'MailboxFull', '4.2.2', 'smtp; 452 4.2.2 mailbox full')];
      case 'suppressionlist':
        return [bounce(to, 'Permanent', 'Suppressed', '5.1.1', 'Amazon SES has suppressed sending to this address because it has a recent history of bouncing as an invalid address.')];
      case 'complaint':
      case 'complaintnotype':
        return [
          delivery(to),
          {
            eventType: 'Complaint',
            mail,
            complaint: {
              feedbackId: `${randomUUID()}-000000`,
              complainedRecipients: [{ emailAddress: to }],
              ...(to.toLowerCase().startsWith('complaintnotype') ? {} : { complaintFeedbackType: 'abuse' }),
              userAgent: 'Amazon SES Mailbox Simulator',
              arrivalDate: now,
              timestamp: now,
            },
          },
        ];
      case 'reject':
        return [{ eventType: 'Reject', mail, reject: { reason: 'Bad content' } }];
      default:
        return [delivery(to)];
    }
  });
}

/**
 * Buffers events and sends them in SendMessageBatch calls of 10 (SQS JSON protocol, which ElasticMQ
 * speaks), so a 360/s send rate is ~36 calls/s. A failed batch is logged and retried on the next tick;
 * it never fails a SendEmail.
 */
function createEventPublisher(queueUrl: string | undefined, stats: FakeSesStats) {
  const buffer: SesEvent[] = [];
  let sending: Promise<void> | undefined;

  async function flush(): Promise<void> {
    if (!queueUrl) return;
    while (sending) await sending;
    if (buffer.length === 0) return;
    sending = (async () => {
      const batches: SesEvent[][] = [];
      for (let i = 0; i < buffer.length; i += 10) batches.push(buffer.slice(i, i + 10));
      buffer.length = 0;
      await Promise.all(
        batches.map(async (batch) => {
          try {
            const res = await fetch(new URL('/', queueUrl), {
              method: 'POST',
              headers: { 'content-type': 'application/x-amz-json-1.0', 'x-amz-target': 'AmazonSQS.SendMessageBatch' },
              body: JSON.stringify({
                QueueUrl: queueUrl,
                Entries: batch.map((e, i) => ({ Id: String(i), MessageBody: JSON.stringify(e) })),
              }),
            });
            const body = (await res.json()) as { Successful?: unknown[]; Failed?: { Id: string }[] };
            if (!res.ok) throw new Error(`SQS ${res.status}: ${JSON.stringify(body)}`);
            stats.eventsPublished += body.Successful?.length ?? 0;
            const failed = new Set(body.Failed?.map((f) => Number(f.Id)));
            buffer.push(...batch.filter((_, i) => failed.has(i)));
          } catch (err) {
            console.error('fake SES: publishing events failed, retrying', err);
            buffer.push(...batch);
          }
        }),
      );
    })();
    try {
      await sending;
    } finally {
      sending = undefined;
    }
  }

  if (queueUrl) setInterval(() => void flush(), 200).unref();
  return {
    add: (...events: SesEvent[]) => buffer.push(...events),
    flush,
  };
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
}

const escape = (s = '') =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function indexPage(messages: StoredMessage[], stats: FakeSesStats): string {
  const rows = messages
    .map(
      (m) => `<tr><td>${escape(m.receivedAt)}</td><td>${escape(m.from)}</td><td>${escape(m.to.join(', '))}</td>
        <td><a href="/messages/${m.messageId}/html">${escape(m.subject) || '(no subject)'}</a></td></tr>`,
    )
    .join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fake SES · Postwoman</title></head>
<body><main><h1>Fake SES: ${messages.length} message(s)</h1>
<p>Since start: ${stats.accepted} accepted, ${stats.throttled} throttled, ${stats.duplicateDeliveryIds.length} duplicate delivery id(s),
${stats.eventsPublished} event(s) published (<a href="/stats">/stats</a>). Showing the latest ${MAX_MESSAGES} at most.</p>
<p>Events need a configuration set. Send to <code>bounce@</code>, <code>transientbounce@</code>, <code>complaint@</code>,
<code>complaintnotype@</code>, <code>suppressionlist@</code> or <code>reject@simulator.amazonses.com</code> (a <code>+label</code> is
allowed) for Bounce, Complaint or Reject; anything else is delivered. Throttle: <code>PUT /hooks/throttle {"maxPerSecond": 0}</code>
or <code>{"dailyQuotaExceeded": true}</code>; <code>{}</code> turns it off.</p>
<table><thead><tr><th>Received</th><th>From</th><th>To</th><th>Subject</th></tr></thead><tbody>${rows}</tbody></table>
<p>JSON: <a href="/messages">/messages</a></p></main></body></html>`;
}

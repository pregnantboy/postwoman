import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

// Local SES v2 stand-in (FE-5, infra.md §12): accepts SendEmail, stores messages in memory and lists
// them. Event emission to ElasticMQ and force-bounce hooks come with S-060.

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

interface SendEmailRequest {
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

const MAX_MESSAGES = 1000; // ponytail: in-memory, oldest dropped; enough for local dev

export function createFakeSes(): { server: Server; messages: StoredMessage[] } {
  const messages: StoredMessage[] = [];

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (req.method === 'POST' && url.pathname === '/v2/email/outbound-emails') {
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
    const html = /^\/messages\/([\w-]+)\/html$/.exec(url.pathname);
    if (req.method === 'GET' && html) {
      const message = messages.find((m) => m.messageId === html[1]);
      if (!message) return json(res, 404, { message: 'Not found' });
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(message.html ?? '');
      return;
    }
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(indexPage(messages));
      return;
    }
    json(res, 404, { message: 'Not found' });
  });

  function sendEmail(body: SendEmailRequest, res: ServerResponse) {
    const simple = body.Content?.Simple;
    if (!simple) {
      // Real SES error shape: x-amzn-ErrorType header plus { message }.
      res.setHeader('x-amzn-ErrorType', 'BadRequestException');
      return json(res, 400, { message: 'fake SES supports Content.Simple only' });
    }
    const message: StoredMessage = {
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
    messages.unshift(message);
    messages.length = Math.min(messages.length, MAX_MESSAGES);
    json(res, 200, { MessageId: message.messageId });
  }

  return { server, messages };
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

function indexPage(messages: StoredMessage[]): string {
  const rows = messages
    .map(
      (m) => `<tr><td>${escape(m.receivedAt)}</td><td>${escape(m.from)}</td><td>${escape(m.to.join(', '))}</td>
        <td><a href="/messages/${m.messageId}/html">${escape(m.subject) || '(no subject)'}</a></td></tr>`,
    )
    .join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fake SES · Postwoman</title></head>
<body><main><h1>Fake SES: ${messages.length} message(s)</h1>
<table><thead><tr><th>Received</th><th>From</th><th>To</th><th>Subject</th></tr></thead><tbody>${rows}</tbody></table>
<p>JSON: <a href="/messages">/messages</a></p></main></body></html>`;
}

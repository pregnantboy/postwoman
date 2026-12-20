import type { Express } from 'express';
import { z } from 'zod';
import { IMAGE_HOSTS, type DemoMailDetail, type DemoMailItem, type DemoMailPage, type DemoMailSource } from '@postwoman/contracts';
import { AppError, DEMO_MAIL_KEY, demoMailSources, demoOtpKey, identity, type Config, type DemoMail, type DbWriter, type Redis } from '@postwoman/core';
import { logRateLimit } from './metrics.js';
import { type AccessPolicy, noBody, noParams, noQuery, publicAccess, route } from './route.js';

// The Vercel demo's own routes (S-163, SA-72 §3.3, UX-75 docs/rewrite/ux/demo-screens.md). Registered only under
// DEMO_MODE (app.ts), so they don't exist anywhere else. The inbox is one shared outbox for every tester (D-214): any
// signed-in officer reads all of it, by design, and it only ever holds demo mail.

const signedIn: AccessPolicy = (_i, req) => !!req.user;
const LIST_MAX = 200;
const id = z.strictObject({ id: z.uuid() });

const listed = (m: DemoMail) => m.tags.find((t) => t.Name === 'kind')?.Value !== 'otp'; // codes show on the login page; here they'd be noise

const item = (m: DemoMail, source: DemoMailSource | null): DemoMailItem => ({
  id: m.messageId,
  sentAt: m.receivedAt,
  to: [...m.to, ...m.cc].join(', '),
  subject: m.subject ?? '',
  source,
  status: m.status,
});

async function outbox(redis: Redis): Promise<DemoMail[]> {
  return (await redis.lrange(DEMO_MAIL_KEY, 0, -1)).map((s) => JSON.parse(s) as DemoMail).filter(listed);
}
async function find(redis: Redis, messageId: string): Promise<DemoMail> {
  const m = (await outbox(redis)).find((x) => x.messageId === messageId);
  if (!m) throw new AppError(404, 'not_found', 'Not found');
  return m;
}

/** The first https link in List-Unsubscribe, if it is the app's own unsubscribe page. */
function unsubscribeUrl(m: DemoMail, appOrigin: string): string | null {
  const header = m.headers.find((h) => h.Name.toLowerCase() === 'list-unsubscribe')?.Value ?? '';
  const url = /<(https?:\/\/[^>]+)>/.exec(header)?.[1];
  return url && url.startsWith(`${appOrigin}/`) ? url : null;
}

// As the campaign preview's document (campaigns.ts previewCsp): no scripts, no connections, inline styles, framed only by the app.
/** `"MOH via Postman" <a@b>` as `MOH via Postman <a@b>`: the quoted-string unwrapped for reading (buildEmail quotes it). */
const readableFrom = (from: string) => from.replace(/^"((?:[^"\\]|\\.)*)"(\s*<)/, (_m, name: string, rest: string) => name.replace(/\\(.)/g, '$1') + rest);

const frameCsp = (appOrigin: string, filesOrigin: string) =>
  `default-src 'none'; img-src ${[appOrigin, ...IMAGE_HOSTS.map((h) => `https://${h}`), `${filesOrigin}/`].join(' ')}; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`;
const NOT_KEPT = '<p style="font-family: sans-serif">This email’s content isn’t kept. The demo keeps the content of the first 50 emails of each send.</p>';

export function demoRoutes(app: Express, { db, redis, config }: { db: DbWriter; redis: Redis; config: Config }) {
  // The sign-in code for the login page (UX-75 §2): public, as the login is, and rate-limited per IP like code checks.
  route(app, {
    method: 'get', path: '/api/demo/otp', auth: 'public', access: publicAccess,
    params: noParams, query: z.strictObject({ email: z.string().max(254) }), body: noBody,
    handler: async ({ query }, req, res) => {
      await identity.hit(redis, `rl:demo:otp:ip:${req.ip ?? ''}`, config.OTP_IP_VERIFIES_PER_15_MIN, 15 * 60_000).catch((err: unknown) => {
        logRateLimit(req, err);
        throw err;
      });
      const email = identity.normaliseEmail(query.email);
      const code = email ? await redis.get(demoOtpKey(email)) : null;
      if (!code) throw new AppError(404, 'not_found', 'Not found');
      res.set('Cache-Control', 'no-store').json({ code });
    },
  });

  route(app, {
    method: 'get', path: '/api/demo/mail', auth: 'session', access: signedIn, touch: false,
    params: noParams, query: noQuery, body: noBody,
    handler: async (_i, _req, res) => {
      const all = await outbox(redis);
      const page = all.slice(0, LIST_MAX);
      const names = await demoMailSources(db, page);
      res.set('Cache-Control', 'no-store').json({ items: page.map((m) => item(m, names.get(m) ?? null)), more: all.length > LIST_MAX } satisfies DemoMailPage);
    },
  });

  route(app, {
    method: 'get', path: '/api/demo/mail/:id', auth: 'session', access: signedIn, touch: false,
    params: id, query: noQuery, body: noBody,
    handler: async ({ params }, _req, res) => {
      const m = await find(redis, params.id);
      const names = await demoMailSources(db, [m]);
      const detail: DemoMailDetail = { ...item(m, names.get(m) ?? null), from: m.from ?? '', unsubscribeUrl: unsubscribeUrl(m, config.APP_ORIGIN), hasHtml: m.html !== undefined };
      detail.from = readableFrom(detail.from);
      res.set('Cache-Control', 'no-store').json(detail);
    },
  });

  // The email as its own document for the sandboxed frame, with its own CSP, as the campaign preview does (SA-29).
  route(app, {
    method: 'get', path: '/api/demo/mail/:id/html', auth: 'session', access: signedIn, touch: false,
    params: id, query: noQuery, body: noBody,
    handler: async ({ params }, _req, res) => {
      const m = await find(redis, params.id);
      res
        .set('Cache-Control', 'no-store')
        .set('Content-Security-Policy', frameCsp(config.APP_ORIGIN, config.FILES_PUBLIC_ORIGIN))
        .type('html')
        .send(m.html ?? NOT_KEPT);
    },
  });
}

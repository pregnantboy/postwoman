import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Express, Request, Response } from 'express';
import { z } from 'zod';
import { suppression, type DbWriter, type Redis } from '@postwoman/core';
import { metric } from './metrics.js';
import { noBody, noParams, publicAccess, route } from './route.js';
import { renderPage, type PageModel, type PageState } from './unsubscribe-page.js';

// The citizen unsubscribe URL (S-070, D-147 (1), SA-53 §4-§6): one URL for the footer link, the
// List-Unsubscribe header, the page and RFC 8058 one-click. Plain HTML from the api, no JS, no cookie,
// no CSRF token: the token is the capability. GET only shows (link scanners GET every link); the
// page's own forms POST `action=…`; any other POST is one-click. Every answer is a page (or, for
// one-click, text), never the JSON error body, whatever fails (SA-57). Legacy:
// legacy/backend/src/core/routes/unsubscriber.routes.ts.

const ACTIONS = ['unsubscribe', 'reason', 'resubscribe'] as const;
type Action = (typeof ACTIONS)[number];
// Mail clients and safe-link proxies add their own query params; a multipart one-click leaves no body.
const anyQuery = z.looseObject({});
const anyBody = z.unknown();
const field = (body: unknown, key: string) => (body && typeof body === 'object' ? (body as Record<string, unknown>)[key] : undefined);

// The page's stylesheet and paper textures (D-148): same-origin files, cacheable; the stylesheet's URL
// carries its content hash, so a deploy is picked up at once. From the mockup CSS, pruned to this page.
const DIR = new URL('../public/unsubscribe/', import.meta.url);
const ASSETS = Object.fromEntries(
  (
    [
      ['page.css', 'text/css; charset=utf-8'],
      ['fibre.svg', 'image/svg+xml'],
      ['grain.svg', 'image/svg+xml'],
    ] as const
  ).map(([name, type]) => [name, { body: readFileSync(new URL(name, DIR)), type }]),
);
const CSS_URL = `/unsubscribe/page.css?v=${createHash('sha256').update(ASSETS['page.css']!.body).digest('hex').slice(0, 12)}`;
// No inline style or script anywhere; forms post only to this origin.
const CSP = "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
const NO_STORE = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };

/** A write or a limiter failed: logged without the error itself, whose SQL parameters hold the address. */
function failed(req: Request, err: unknown, what: string) {
  req.log.error({ errName: (err as { name?: unknown })?.name, errCode: (err as { code?: unknown })?.code }, `unsubscribe: ${what} failed`);
}
const text = (res: Response, status: number, body: string) => res.status(status).set(NO_STORE).type('text/plain').send(body);
const isLimited = (err: unknown): err is { extra: { retryAfterSeconds: number } } =>
  typeof (err as { extra?: { retryAfterSeconds?: unknown } })?.extra?.retryAfterSeconds === 'number';
/** The page a failed action answers with: nothing was changed (one transaction per action, SA-53 §5). */
const FAILED: Record<Action | 'show', PageState> = { show: 'load-failed', unsubscribe: 'error', reason: 'reason-failed', resubscribe: 'back-failed' };

export function unsubscribeRoutes(
  app: Express,
  { db, redis, tokenKeys, links }: { db: DbWriter; redis: Redis; tokenKeys: string; links: PageModel['links'] },
) {
  const keys = suppression.parseTokenKeys(tokenKeys);
  const page = (res: Response, status: number, model: Omit<PageModel, 'links' | 'css'>) =>
    res
      .status(status)
      .set({ ...NO_STORE, 'Content-Security-Policy': CSP })
      .type('html')
      .send(renderPage({ ...model, links, css: CSS_URL }));

  /** Counts against a per-IP limit; over it, answers the 429 (page or text) with Retry-After and returns false. */
  const within = async (req: Request, res: Response, limit: (r: Redis, ip: string) => Promise<void>, asPage: boolean, url?: string) => {
    try {
      await limit(redis, req.ip ?? 'unknown');
      return true;
    } catch (err) {
      if (!isLimited(err)) throw err;
      metric(req, 'unsubscribe_rate_limited');
      res.set('Retry-After', String(err.extra.retryAfterSeconds));
      if (asPage) page(res, 429, { state: 'rate-limited', url });
      else text(res, 429, 'Too many requests');
      return false;
    }
  };
  /** Reads the token; a bad one counts against the IP (best effort if Redis is down) and answers `invalid`. */
  const tokenOf = async (req: Request, res: Response, query: Record<string, unknown>, asPage: boolean) => {
    const t = suppression.readToken(keys, query.t);
    if (t) return t;
    let counted = true;
    try {
      counted = await within(req, res, suppression.limitBadToken, asPage);
    } catch (err) {
      failed(req, err, 'bad-token limit');
    }
    if (counted) {
      if (asPage) page(res, 400, { state: 'invalid' });
      else text(res, 400, 'This link does not work');
    }
    return null;
  };

  for (const name of Object.keys(ASSETS)) {
    route(app, {
      method: 'get', path: `/unsubscribe/${name}`, auth: 'public', access: publicAccess, params: noParams, query: anyQuery, body: noBody,
      handler: (_input, _req, res) => {
        const asset = ASSETS[name]!;
        res.set('Cache-Control', name === 'page.css' ? 'public, max-age=31536000, immutable' : 'public, max-age=86400').type(asset.type).send(asset.body);
      },
    });
  }

  route(app, {
    method: 'get', path: '/unsubscribe/test', auth: 'public', access: publicAccess, params: noParams, query: anyQuery, body: noBody,
    // Test emails link here: no token, nothing written (legacy Unsubscribe.tsx:48-50).
    handler: (_input, _req, res) => page(res, 200, { state: 'test' }),
  });

  // Singpass-verified test emails link here (S-147, ADR 0006 §8): fixed, nothing read or written, the same page shell.
  // `unlock` serves /p/* once it exists (S-146); until then the api answers this one path.
  route(app, {
    method: 'get', path: '/p/test', auth: 'public', access: publicAccess, params: noParams, query: anyQuery, body: noBody,
    handler: (_input, _req, res) => page(res, 200, { state: 'singpass-test' }),
  });

  route(app, {
    method: 'get', path: '/unsubscribe', auth: 'public', access: publicAccess, params: noParams, query: anyQuery, body: noBody,
    handler: async ({ query }, req, res) => {
      const t = await tokenOf(req, res, query, true);
      if (!t) return;
      const url = `/unsubscribe?t=${query.t as string}`;
      try {
        const [unsubscribed, sender] = await Promise.all([suppression.isUnsubscribed(db, t), suppression.senderName(db, t.campaignId)]);
        page(res, 200, { state: unsubscribed ? 'already' : 'landing', url, sender });
      } catch (err) {
        failed(req, err, 'show');
        page(res, 500, { state: FAILED.show, url });
      }
    },
  });

  route(app, {
    method: 'post', path: '/unsubscribe', auth: 'public', access: publicAccess, params: noParams, query: anyQuery, body: anyBody,
    handler: async ({ query, body }, req, res) => {
      const action = ACTIONS.find((a) => a === field(body, 'action'));
      const t = await tokenOf(req, res, query, !!action);
      if (!t) return;
      const ip = req.ip ?? null;

      // RFC 8058 one-click: whatever the body; never per-IP limited (Gmail and Yahoo post from shared IPs); a repeat is 200.
      if (!action) {
        try {
          metric(req, 'unsubscribe', { via: 'one_click', result: await suppression.unsubscribe(db, t, 'one_click', ip) });
        } catch (err) {
          failed(req, err, 'one-click');
          metric(req, 'unsubscribe', { via: 'one_click', result: 'error' });
          return text(res, 500, 'Something went wrong. Try again later.');
        }
        return text(res, 200, 'You are unsubscribed.');
      }

      const url = `/unsubscribe?t=${query.t as string}`;
      const other = field(body, 'other');
      const kept = { reason: String(field(body, 'reason') ?? ''), other: typeof other === 'string' ? other : '' };
      let sender: string | null = null;
      try {
        if (!(await within(req, res, suppression.limitPageAction, true, url))) return;
        sender = await suppression.senderName(db, t.campaignId);
        const show = (status: number, state: PageState) => page(res, status, { state, url, sender, ...kept });
        if (action === 'unsubscribe') {
          // unsubscribe{via, result} (D-147 (9), infra.md §1.3 item 9): counts only, never the address or token.
          const result = await suppression.unsubscribe(db, t, 'link', ip);
          metric(req, 'unsubscribe', { via: 'link', result });
          return show(200, result);
        }
        if (action === 'resubscribe') {
          await suppression.resubscribe(db, t, ip);
          return show(200, 'subscribed');
        }
        // The optional reason (D-022): one code; "Another reason" needs its text, at most 500 characters.
        const reason = suppression.UNSUBSCRIBE_REASONS.find((r) => r === kept.reason);
        const detail = kept.other.trim();
        if (!reason) return show(400, 'reason-none');
        if (reason === 'other' && (!detail || detail.length > 500)) return show(400, 'reason-error');
        const saved = await suppression.setReason(db, t, reason, reason === 'other' ? detail : null);
        // Subscribed again in another tab, then sent the old form: `subscribed`, nothing saved (D-148 (4)).
        return saved === 'saved' ? show(200, 'reason-thanks') : show(409, 'subscribed');
      } catch (err) {
        failed(req, err, action);
        if (action === 'unsubscribe') metric(req, 'unsubscribe', { via: 'link', result: 'error' });
        return page(res, 500, { state: FAILED[action], url, sender, ...kept });
      }
    },
  });
}

import type { Express, Request, Response } from 'express';
import { z } from 'zod';
import { suppression, type DbWriter, type Redis } from '@postwoman/core';
import { metric } from './metrics.js';
import { noBody, noParams, publicAccess, route } from './route.js';

// The citizen unsubscribe URL (S-070, D-147 (1), SA-53 §4-§6): one URL for the footer link, the
// List-Unsubscribe header, the page and RFC 8058 one-click. Plain HTML from the api, no JS, no cookie,
// no CSRF token: the token is the capability. GET only shows (link scanners GET every link); the
// page's own forms POST `action=…`; any other POST is one-click. Every answer is a page (or, for
// one-click, text), never the JSON error body. The page template itself is FE-104; until then each
// state is a bare page carrying its name. Legacy: legacy/backend/src/core/routes/unsubscriber.routes.ts.

export type PageState =
  | 'landing'
  | 'already'
  | 'unsubscribed'
  | 'reason-none'
  | 'reason-error'
  | 'reason-thanks'
  | 'reason-failed'
  | 'subscribed'
  | 'back-failed'
  | 'error'
  | 'invalid'
  | 'rate-limited'
  | 'test';

const ACTIONS = ['unsubscribe', 'reason', 'resubscribe'] as const;
// Mail clients and safe-link proxies add their own query params; a multipart one-click leaves no body.
const anyQuery = z.looseObject({});
const anyBody = z.unknown();
const field = (body: unknown, key: string) => (body && typeof body === 'object' ? (body as Record<string, unknown>)[key] : undefined);

function page(res: Response, status: number, state: PageState) {
  res
    .status(status)
    .set({
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
      'Content-Security-Policy': "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    })
    .type('html')
    .send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Unsubscribe - Postman</title></head><body><main data-state="${state}"></main></body></html>`);
}

const text = (res: Response, status: number, body: string) => res.status(status).set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }).type('text/plain').send(body);

/** A write failed: logged without the error itself, whose SQL parameters hold the address. */
function failed(req: Request, err: unknown, what: string) {
  req.log.error({ errName: (err as { name?: unknown })?.name, errCode: (err as { code?: unknown })?.code }, `unsubscribe: ${what} failed`);
}

export function unsubscribeRoutes(app: Express, { db, redis, tokenKeys }: { db: DbWriter; redis: Redis; tokenKeys: string }) {
  const keys = suppression.parseTokenKeys(tokenKeys);

  /** Runs a limit; over it, answers the 429 (page or text) with Retry-After and returns false. */
  const within = async (req: Request, res: Response, limit: (r: Redis, ip: string) => Promise<void>, asPage: boolean) => {
    try {
      await limit(redis, req.ip ?? 'unknown');
      return true;
    } catch (err) {
      const retry = (err as { extra?: { retryAfterSeconds?: number } }).extra?.retryAfterSeconds;
      if (!retry) throw err;
      metric(req, 'unsubscribe_rate_limited');
      res.set('Retry-After', String(retry));
      if (asPage) page(res, 429, 'rate-limited');
      else text(res, 429, 'Too many requests');
      return false;
    }
  };
  /** Reads the token; a bad one counts against the IP and answers `invalid`. */
  const tokenOf = async (req: Request, res: Response, query: Record<string, unknown>, asPage: boolean) => {
    const t = suppression.readToken(keys, query.t);
    if (t) return t;
    if (await within(req, res, suppression.limitBadToken, asPage)) {
      if (asPage) page(res, 400, 'invalid');
      else text(res, 400, 'This link does not work');
    }
    return null;
  };

  route(app, {
    method: 'get', path: '/unsubscribe/test', auth: 'public', access: publicAccess, params: noParams, query: anyQuery, body: noBody,
    // Test emails link here: no token, nothing written (legacy Unsubscribe.tsx:48-50).
    handler: (_input, _req, res) => page(res, 200, 'test'),
  });

  route(app, {
    method: 'get', path: '/unsubscribe', auth: 'public', access: publicAccess, params: noParams, query: anyQuery, body: noBody,
    handler: async ({ query }, req, res) => {
      const t = await tokenOf(req, res, query, true);
      if (t) page(res, 200, (await suppression.isUnsubscribed(db, t)) ? 'already' : 'landing');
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
          await suppression.unsubscribe(db, t, 'one_click', ip);
        } catch (err) {
          failed(req, err, 'one-click');
          return text(res, 500, 'Something went wrong. Try again later.');
        }
        return text(res, 200, 'You are unsubscribed.');
      }

      if (!(await within(req, res, suppression.limitPageAction, true))) return;
      if (action === 'unsubscribe') {
        try {
          return page(res, 200, (await suppression.unsubscribe(db, t, 'link', ip)) === 'already' ? 'already' : 'unsubscribed');
        } catch (err) {
          failed(req, err, 'unsubscribe');
          return page(res, 500, 'error');
        }
      }
      if (action === 'resubscribe') {
        try {
          await suppression.resubscribe(db, t, ip);
          return page(res, 200, 'subscribed');
        } catch (err) {
          failed(req, err, 'resubscribe');
          return page(res, 500, 'back-failed');
        }
      }
      // The optional reason (D-022): one code; "Another reason" needs its text, at most 500 characters.
      const reason = suppression.UNSUBSCRIBE_REASONS.find((r) => r === field(body, 'reason'));
      const other = field(body, 'other');
      const detail = typeof other === 'string' ? other.trim() : '';
      if (!reason) return page(res, 400, 'reason-none');
      if (reason === 'other' && (!detail || detail.length > 500)) return page(res, 400, 'reason-error');
      try {
        const saved = await suppression.setReason(db, t, reason, reason === 'other' ? detail : null);
        // Subscribed again in another tab, then sent the old form (SA-53 §5).
        return saved === 'saved' ? page(res, 200, 'reason-thanks') : page(res, 409, 'subscribed');
      } catch (err) {
        failed(req, err, 'reason');
        return page(res, 500, 'reason-failed');
      }
    },
  });
}

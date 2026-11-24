import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Express, Request, Response } from 'express';
import { z } from 'zod';
import { frameCsp, letter, sanitiseUnlocked } from '@postwoman/templating/unlock';
import { identity, singpass, type DbWriter, type Redis } from '@postwoman/core';
import { unlockCsp } from '../protected-page.js';
import { noBody, noParams, publicAccess, route } from '../route.js';
import { renderUnlockPage, type Assets, type UnlockPage } from './pages.js';
import { seal, unseal } from './seal.js';
import type { Binding, SingpassRp } from './singpass.js';

// The unlock service's routes (S-146, ADR 0006 §6): Singpass login, the citizen session as a sealed cookie, and the open,
// which compares the session's MAC with the row's before any Decrypt (N3). Every page: no-store, no-referrer, noindex,
// frame-ancestors 'none'. The id travels in the query or the form, never a path (IE-59), and is never logged.

const BINDING = '__Secure-pw_spl';
const SESSION = '__Secure-pw_cit';
const COOKIE = { httpOnly: true, secure: true, sameSite: 'lax', path: '/p' } as const;
const SESSION_MS = 15 * 60_000;
const WINDOW_MS = 15 * 60_000;
const LOGINS_PER_IP = 300;
const FAILED_CALLBACKS_PER_IP = 300;
const OPENS_PER_SESSION = 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const anyQuery = z.looseObject({});
const idBody = z.looseObject({ id: z.string().max(100).optional() });

interface Session {
  sid: string;
  macs: Record<string, string>;
  exp: number;
  welcomed: boolean;
}

export interface UnlockDeps {
  db: DbWriter;
  redis: Redis;
  kms: singpass.SingpassKms;
  rp: SingpassRp;
  sessionKey: Buffer;
  appOrigin: string;
  filesOrigin: string;
  /** Singpass's origin, where Log in with Singpass's form is sent on to (form-action). */
  singpassOrigin: string;
  links: Assets['links'];
  /** apps/web/dist: the frame-sizing script and its CSS (the unlock build). */
  webDist?: string;
  /** Counts for the singpass_login and singpass_open metrics; never an id. */
  metric?: (req: Request, name: 'singpass_login' | 'singpass_open', result: string) => void;
}

const cookieOf = (req: Request, name: string) => {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return undefined;
};
const idOf = (v: unknown) => (typeof v === 'string' && v.length <= 100 ? v : '');

export function unlockRoutes(app: Express, deps: UnlockDeps) {
  const csp = unlockCsp(deps.filesOrigin, deps.singpassOrigin);
  const css = readFileSync(new URL('../../public/unsubscribe/page.css', import.meta.url));
  // The postie's pose files (S-154), versioned by content so they can be cached for good.
  const POSES = { wave: 'postie-wave.svg', waveStill: 'postie-wave-still.svg', puzzled: 'postie-puzzled.svg', rest: 'postie-rest.svg' } as const;
  const svgs = new Map<string, Buffer>(Object.values(POSES).map((name) => [name, readFileSync(new URL(`../../public/unlock/${name}`, import.meta.url))]));
  const version = (body: Buffer) => createHash('sha256').update(body).digest('hex').slice(0, 12);
  const postie = Object.fromEntries(Object.entries(POSES).map(([k, name]) => [k, `/p/assets/${name}?v=${version(svgs.get(name)!)}`])) as Assets['postie'];
  // The unlock build's hashed script and stylesheet, from its own unlock.html (vite.unlock.config.ts).
  const built = deps.webDist && existsSync(join(deps.webDist, 'unlock.html')) ? readFileSync(join(deps.webDist, 'unlock.html'), 'utf8') : '';
  const script = /src="\/assets\/(unlock-[\w-]+\.js)"/.exec(built)?.[1];
  const frameCss = /href="\/assets\/(unlock-[\w-]+\.css)"/.exec(built)?.[1];
  const assets: Assets = { postie, css: `/p/assets/page.css?v=${version(css)}`, script: script && `/p/assets/${script}`, frameCss: frameCss && `/p/assets/${frameCss}`, links: deps.links };
  const metric = (req: Request, name: 'singpass_login' | 'singpass_open', result: string) => deps.metric?.(req, name, result);

  const page = (res: Response, status: number, p: UnlockPage) =>
    res
      .status(status)
      .set({ 'Content-Security-Policy': csp, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' })
      .type('html')
      .send(renderUnlockPage(p, assets));

  /** Counts one hit; over the limit, the "Too many tries" page (429) and false. */
  const within = async (req: Request, res: Response, key: string, limit: number) => {
    try {
      await identity.hit(deps.redis, key, limit, WINDOW_MS);
      return true;
    } catch (err) {
      const retry = (err as { extra?: { retryAfterSeconds?: number } }).extra?.retryAfterSeconds;
      if (retry === undefined) throw err;
      res.set('Retry-After', String(retry));
      page(res, 429, { state: 'rate' });
      return false;
    }
  };
  const ip = (req: Request) => req.ip ?? 'unknown';

  // Static: the page stylesheet and the unlock build's assets, under /p/ so the ALB rule and script-src 'self' cover them.
  route(app, {
    method: 'get', path: '/p/assets/:name', auth: 'public', access: publicAccess, params: z.strictObject({ name: z.string().regex(/^[\w.-]+$/) }), query: anyQuery, body: noBody,
    handler: ({ params }, _req, res) => {
      if (params.name === 'page.css') return res.set('Cache-Control', 'public, max-age=31536000, immutable').type('text/css').send(css);
      const svg = svgs.get(params.name);
      if (svg) return res.set('Cache-Control', 'public, max-age=31536000, immutable').type('image/svg+xml').send(svg);
      if (!deps.webDist || (params.name !== script && params.name !== frameCss)) return res.status(404).end();
      res.set('Cache-Control', 'public, max-age=31536000, immutable').sendFile(join(deps.webDist, 'assets', params.name));
    },
  });

  route(app, {
    method: 'get', path: '/.well-known/jwks.json', auth: 'public', access: publicAccess, params: noParams, query: anyQuery, body: noBody,
    handler: async (_i, _req, res) => {
      res.set('Cache-Control', 'public, max-age=300').json(await deps.rp.publicJwks());
    },
  });

  // Test emails link here (§8): fixed, nothing read or written.
  route(app, {
    method: 'get', path: '/p/test', auth: 'public', access: publicAccess, params: noParams, query: anyQuery, body: noBody,
    handler: (_i, _req, res) => page(res, 200, { state: 'test' }),
  });

  route(app, {
    method: 'get', path: '/p', auth: 'public', access: publicAccess, params: noParams, query: anyQuery, body: noBody,
    handler: async ({ query }, req, res) => {
      const id = idOf(query.id);
      const raw = cookieOf(req, SESSION);
      const session = unseal<Session>(deps.sessionKey, 'pw-cit-v1', raw);
      // No session (or one that won't open): the same login page for every id, with no lookup.
      if (!session) return page(res, 200, { state: 'login', id });
      if (session.exp < Date.now()) {
        res.clearCookie(SESSION, COOKIE);
        return page(res, 200, { state: 'timeout', id });
      }
      if (!(await within(req, res, `rl:open:sess:${session.sid}`, OPENS_PER_SESSION))) return;
      const row = UUID.test(id) ? await singpass.messageByLink(deps.db, id) : null;
      const mine = row && session.macs[String(row.mac_key)];
      const match = !!row && !!mine && timingSafeEqual(Buffer.from(mine, 'base64'), row.id_mac.length === 32 ? row.id_mac : Buffer.alloc(32));
      // N3: unknown, malformed and someone else's are one page, one status, and no Decrypt.
      if (!row || !match) {
        metric(req, 'singpass_open', 'mismatch');
        return page(res, 200, { state: 'notsent', id });
      }
      if (!row.ciphertext || !row.wrapped_key) {
        metric(req, 'singpass_open', 'expired');
        return page(res, 200, { state: 'expired', id });
      }
      let html: string;
      try {
        html = await singpass.openMessage(deps.kms, { id: Number(row.id), linkId: row.link_id, macKey: row.mac_key, mac: row.id_mac }, row.ciphertext, row.wrapped_key);
      } catch {
        metric(req, 'singpass_open', 'kms_error');
        return page(res, 503, { state: 'cantopen', id });
      }
      metric(req, 'singpass_open', 'ok');
      // The first open (§6a): bookkeeping, so a failed write never stops the citizen seeing their message.
      await singpass
        .recordFirstOpen(deps.db, row.id)
        .catch(() => req.log.warn({ event: 'singpass_open_record_failed' }, 'first open not recorded'));
      const welcome = !session.welcomed;
      if (welcome) res.cookie(SESSION, seal(deps.sessionKey, 'pw-cit-v1', { ...session, welcomed: true }), COOKIE);
      const srcdoc = letter(sanitiseUnlocked(html, deps.filesOrigin), deps.appOrigin, frameCsp(deps.appOrigin, deps.filesOrigin));
      page(res, 200, { state: 'message', id, srcdoc, welcome, openUntil: row.open_until ?? undefined });
    },
  });

  // Step 1 (§6): POST, so link scanners never start a billed login.
  route(app, {
    method: 'post', path: '/p/login', auth: 'public', access: publicAccess, params: noParams, query: anyQuery, body: idBody,
    handler: async ({ body }, req, res) => {
      const id = idOf(body.id);
      if (!(await within(req, res, `rl:singpass:login:ip:${ip(req)}`, LOGINS_PER_IP))) return;
      const started = await deps.rp.start(id);
      if (!started) {
        metric(req, 'singpass_login', 'unavailable');
        return page(res, 503, { state: 'down', id });
      }
      res.cookie(BINDING, seal(deps.sessionKey, 'pw-spl-v1', started.binding), COOKIE).redirect(303, started.url.href);
    },
  });

  // Steps 2 to 5: the binding first, then Singpass's answer; the session holds only the MACs.
  route(app, {
    method: 'get', path: '/p/callback', auth: 'public', access: publicAccess, params: noParams, query: anyQuery, body: noBody,
    handler: async ({ query }, req, res) => {
      const binding = unseal<Binding>(deps.sessionKey, 'pw-spl-v1', cookieOf(req, BINDING));
      res.clearCookie(BINDING, COOKIE);
      const failed = async (state: 'unfinished' | 'notsent' | 'delegated' | 'down', result: string) => {
        metric(req, 'singpass_login', result);
        if (!(await within(req, res, `rl:singpass:callback:ip:${ip(req)}`, FAILED_CALLBACKS_PER_IP))) return;
        page(res, state === 'down' ? 503 : 200, { state, id: binding?.linkId });
      };
      if (!binding || binding.exp < Date.now() || query.state !== binding.state) return failed('unfinished', query.error ? 'cancelled' : 'error');
      const result = await deps.rp.finish(new URL(req.originalUrl, deps.appOrigin), binding);
      if (result.kind === 'unavailable') return failed('down', 'unavailable');
      if (result.kind === 'unfinished') return failed('unfinished', query.error ? 'cancelled' : 'error');
      if (result.kind === 'delegated') return failed('delegated', 'refused');
      if (result.kind === 'refused') return failed('notsent', 'refused');
      // One MAC per active key (rotation, §4); the NRIC or FIN goes no further than this function.
      const macs: Record<string, string> = {};
      for (const n of deps.kms.macKeys.keys()) macs[String(n)] = (await singpass.macOf(deps.kms, result.identity, n)).mac.toString('base64');
      const session: Session = { sid: randomBytes(16).toString('base64url'), macs, exp: Date.now() + SESSION_MS, welcomed: false };
      metric(req, 'singpass_login', 'ok');
      res.cookie(SESSION, seal(deps.sessionKey, 'pw-cit-v1', session), COOKIE).redirect(303, `/p?id=${encodeURIComponent(binding.linkId)}`);
    },
  });

  route(app, {
    method: 'post', path: '/p/logout', auth: 'public', access: publicAccess, params: noParams, query: anyQuery, body: idBody,
    handler: ({ body }, _req, res) => {
      res.clearCookie(SESSION, COOKIE).redirect(303, `/p?id=${encodeURIComponent(idOf(body.id))}`);
    },
  });
}

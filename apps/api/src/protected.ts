import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Express } from 'express';
import { z } from 'zod';
import type { ProtectedKdf, ProtectedUnlocked } from '@postwoman/contracts';
import { protectedEmail, type DbWriter, type Redis } from '@postwoman/core';
import { metric } from './metrics.js';
import { unlockCsp, withFilesOrigin } from './protected-page.js';
import { noBody, noParams, publicAccess, route } from './route.js';

// The citizen unlock (S-044, S-072; SA-66 §6). Public, on APP_ORIGIN like /unsubscribe; both calls are POSTs under /api/,
// so route()'s CSRF header check applies (the page sends it). The id is in the body or `?id=`, never a path (IE-59), and
// pino drops query strings and bodies. No audit rows (citizen reads).

const body = z.strictObject({ id: z.string().max(100) });
const unlockBody = z.strictObject({ id: z.string().max(100), key: z.string().max(100) });
// Mail clients and safe-link proxies add their own params.
const anyQuery = z.looseObject({});

export function protectedRoutes(app: Express, { db, redis, spaDir, filesOrigin }: { db: DbWriter; redis: Redis; spaDir?: string; filesOrigin: string }) {
  const deps = { db, redis };
  const csp = unlockCsp(filesOrigin);

  route(app, {
    method: 'post', path: '/api/protected/kdf', auth: 'public', access: publicAccess,
    params: noParams, query: anyQuery, body,
    handler: async ({ body: b }, req, res) => {
      res.set('Cache-Control', 'no-store').json({ kdf: await protectedEmail.kdf(deps, { id: b.id, ip: req.ip ?? 'unknown' }) } satisfies ProtectedKdf);
    },
  });

  route(app, {
    method: 'post', path: '/api/protected/unlock', auth: 'public', access: publicAccess,
    params: noParams, query: anyQuery, body: unlockBody,
    handler: async ({ body: b }, req, res) => {
      const out = await protectedEmail.unlock(deps, { id: b.id, key: b.key, ip: req.ip ?? 'unknown' }, (result) => metric(req, 'protected_unlock', { result }));
      res.set('Cache-Control', 'no-store').json(out satisfies ProtectedUnlocked);
    },
  });

  // The unlock page, a separate small build (vite.unlock.config.ts) beside the officer app: the same page for any id,
  // so it says nothing about whether one exists.
  let page: string | null | undefined; // read once, on first request
  const unlockHtml = () => {
    if (page === undefined) {
      try {
        page = spaDir ? withFilesOrigin(readFileSync(join(spaDir, 'unlock.html'), 'utf8'), filesOrigin) : null;
      } catch {
        page = null;
      }
    }
    return page;
  };
  route(app, {
    method: 'get', path: '/p', auth: 'public', access: publicAccess,
    params: noParams, query: anyQuery, body: noBody,
    handler: (_i, _req, res) => {
      const html = unlockHtml();
      if (!html) return res.status(404).json({ code: 'not_found', message: 'Not found' });
      res.set({ 'Content-Security-Policy': csp, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' }).type('html').send(html);
    },
  });
}

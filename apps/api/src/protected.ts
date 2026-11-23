import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Express } from 'express';
import { z } from 'zod';
import { IMAGE_HOSTS, type ProtectedKdf, type ProtectedUnlocked } from '@postwoman/contracts';
import { protectedEmail, type DbWriter, type Redis } from '@postwoman/core';
import { metric } from './metrics.js';
import { noBody, noParams, publicAccess, route } from './route.js';

// The citizen unlock (S-044, S-072; SA-66 §6). Public, on APP_ORIGIN like /unsubscribe; both calls are POSTs under /api/,
// so route()'s CSRF header check applies (the page sends it). The id is in the body or `?id=`, never a path (IE-59), and
// pino drops query strings and bodies. No audit rows (citizen reads).

// The page's own policy (SA-66 §6.3): its script and Worker from this origin; the message in a srcdoc frame, which
// inherits this, so inline styles and the hosts a message may load images from are allowed there.
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "worker-src 'self'",
  "connect-src 'self'",
  "font-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: ${IMAGE_HOSTS.map((h) => `https://${h}`).join(' ')}`,
  "frame-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

const body = z.strictObject({ id: z.string().max(100) });
const unlockBody = z.strictObject({ id: z.string().max(100), key: z.string().max(100) });
// Mail clients and safe-link proxies add their own params.
const anyQuery = z.looseObject({});

export function protectedRoutes(app: Express, { db, redis, spaDir }: { db: DbWriter; redis: Redis; spaDir?: string }) {
  const deps = { db, redis };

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
  const page = spaDir && join(spaDir, 'unlock.html');
  route(app, {
    method: 'get', path: '/p', auth: 'public', access: publicAccess,
    params: noParams, query: anyQuery, body: noBody,
    handler: (_i, _req, res) => {
      if (!page || !existsSync(page)) return res.status(404).json({ code: 'not_found', message: 'Not found' });
      res.set({ 'Content-Security-Policy': CSP, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' }).sendFile(page);
    },
  });
}

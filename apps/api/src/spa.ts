import { join, sep } from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { middleware } from './route.js';

// The api serves the built web app (S-014, D-027), mounted after helmet so every page gets the CSP
// and the other security headers. Vite puts content-hashed files under /assets/: those are cached
// for a year; everything else (index.html above all) is revalidated on every load, so a deploy is
// picked up at once.
const IMMUTABLE = 'public, max-age=31536000, immutable';
const NO_CACHE = 'no-cache';
/** Images linked from sent emails (D-111 (3)): a day, not immutable, because their names aren't hashes. */
const EMAIL = 'public, max-age=86400';

/** Paths that are never the SPA: the JSON 404 answers them, not index.html (/email/: images in emails; /unsubscribe: the api's citizen page, D-147). */
const NOT_SPA = /^\/(api|v1|assets|email|unsubscribe)(\/|$)|^\/health$/;

/** Static files from `dir`, then index.html for client routes (GET and HEAD only). */
export function serveSpa(dir: string) {
  const files = express.static(dir, {
    index: false, // `/` goes through the fallback, so it gets the same no-cache header
    setHeaders: (res, path) => {
      const email = path.startsWith(join(dir, 'email') + sep);
      res.setHeader('Cache-Control', path.startsWith(join(dir, 'assets') + sep) ? IMMUTABLE : email ? EMAIL : NO_CACHE);
      // Email images (the crest) are loaded by mail clients and the sandboxed preview from other
      // origins; helmet's Cross-Origin-Resource-Policy: same-origin would block them.
      if (email) res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    },
  });
  const fallback = (req: Request, res: Response, next: NextFunction) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || NOT_SPA.test(req.path)) return next();
    res.setHeader('Cache-Control', NO_CACHE);
    res.sendFile(join(dir, 'index.html'), (err) => err && next(err));
  };
  return [middleware(files), middleware(fallback)];
}

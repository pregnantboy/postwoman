import { existsSync, readFileSync } from 'node:fs';
import { extname, join, sep } from 'node:path';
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

/**
 * IE-51 (a): a hashed asset as the .br or .gz the web build wrote beside it, when the browser takes one (D-075's
 * budgets are gzip; this makes the wire match). Static assets only: no JSON, index.html, report CSV or token pages,
 * so no secret is ever compressed beside attacker text (BREACH). Without a match, express.static sends the raw file.
 */
function precompressed(dir: string) {
  const assets = join(dir, 'assets') + sep;
  return (req: Request, res: Response, next: NextFunction) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || !req.path.startsWith('/assets/')) return next();
    res.setHeader('Vary', 'Accept-Encoding'); // raw or not, a cache must key on it
    let file: string;
    try {
      file = join(dir, decodeURIComponent(req.path));
    } catch {
      return next(); // a malformed escape (/assets/%E0): express.static answers it, not a 500 (SA-57)
    }
    const encoding = req.acceptsEncodings('br', 'gzip');
    const ext = encoding === 'br' ? '.br' : encoding === 'gzip' ? '.gz' : null;
    if (!ext || !file.startsWith(assets) || !existsSync(file + ext)) return next();
    res.setHeader('Content-Encoding', encoding as string);
    res.setHeader('Cache-Control', IMMUTABLE);
    res.type(extname(file)); // the original's type, not the .br's
    res.sendFile(file + ext, (err) => err && next(err));
  };
}

/** Static files from `dir` (assets precompressed where the browser allows), then index.html for client routes (GET and HEAD only).
 *  `demo`: the Vercel demo's tab says "Demo" before any script runs (S-163, UX-75 §1). */
export function serveSpa(dir: string, { demo = false }: { demo?: boolean } = {}) {
  const demoIndex = demo ? readFileSync(join(dir, 'index.html'), 'utf8').replace('<title>Postman</title>', '<title>Demo · Postman</title>') : null;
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
    if (demoIndex !== null) return void res.type('html').send(demoIndex);
    res.sendFile(join(dir, 'index.html'), (err) => err && next(err));
  };
  return [middleware(precompressed(dir)), middleware(files), middleware(fallback)];
}

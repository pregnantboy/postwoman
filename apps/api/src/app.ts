import { randomUUID } from 'node:crypto';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import { IMAGE_HOSTS, type ApiErrorBody } from '@postwoman/contracts';
import { AppError, type FileUploads, type JobsQueue, type Uploads } from '@postwoman/core';
import { apiKeyRoutes, createAuthenticateApiKey } from './api-keys.js';
import { authRoutes, createAuthenticate, type AuthDeps } from './auth.js';
import { campaignRoutes } from './campaigns.js';
import { demoRoutes } from './demo.js';
import { fileRoutes } from './files.js';
import { recipientRoutes } from './recipients.js';
import { runRoutes } from './run.js';
import { sendRoutes } from './send.js';
import { transactionalRoutes } from './transactional.js';
import { serveSpa } from './spa.js';
import { unsubscribeRoutes } from './unsubscribe.js';
import { unlockRoutes, type UnlockDeps } from './unlock/routes.js';
import { middleware, noBody, noParams, noQuery, publicAccess, route } from './route.js';

// Legacy sets this well above the 1 MB transactional body cap so oversize bodies fail validation
// (api_validation) rather than the body parser (legacy/backend/src/core/loaders/express.loader.ts).
const BODY_LIMIT = '10mb';

/**
 * `auth` wires sessions and the login routes (left out by tests that don't need Redis or the DB).
 * `uploads` (the S3 uploads bucket) and `jobs` (the BullMQ jobs queue) wire the CSV upload routes, and `jobs` the
 * send route; they need `auth`.
 * `spa` serves the built web app from `dir` (S-014); `uploadsOrigin` is the S3 host the browser PUTs
 * CSVs to, allowed in connect-src (infra.md §1.1).
 * `routes` registers extra routes before the 404 and error handlers (used by tests).
 */
export function createApp({
  logger,
  auth,
  uploads,
  files,
  jobs,
  spa,
  unlock,
  routes,
}: {
  logger: Logger;
  auth?: AuthDeps;
  uploads?: Uploads;
  /** The attachments bucket (S-036, S-138): file uploads and attachment downloads; needs `auth`. */
  files?: FileUploads;
  jobs?: JobsQueue;
  spa?: { dir: string; uploadsOrigin?: string; filesUploadOrigin?: string };
  routes?: (app: Express) => void;
  /** The citizen Singpass routes (S-146): the unlock service's own app, or the api's locally (UNLOCK_IN_API). */
  unlock?: UnlockDeps;
}): Express {
  const app = express();
  // req.ip is the client, not the ALB, so per-IP limits and audit IPs are real (SA F6).
  app.set('trust proxy', auth?.config.TRUST_PROXY_HOPS ?? 0);
  // Bodies, query strings and params are never logged: citizen URLs carry emails
  // (`/unsubscribe/v1?r=`, architecture.md §8.2). Request headers are kept, credentials redacted;
  // response headers (Set-Cookie) are not logged.
  const logging = pinoHttp({
    logger,
    genReqId: () => randomUUID(),
    serializers: {
      req: (req: { id: string; method: string; url: string; headers: object; remoteAddress: string }) => ({
        id: req.id,
        method: req.method,
        url: req.url.split('?')[0],
        headers: req.headers,
        remoteAddress: req.remoteAddress,
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
    // Referer can carry a citizen URL with its query string (`/unsubscribe/v1?r=<email>`).
    redact: ['req.headers.authorization', 'req.headers.cookie', 'req.headers.referer'],
  });

  // Fonts are self-hosted (FE-25), so no `https:` / `data:` fonts. style-src stays helmet's default:
  // the editor stores inline style attributes (infra.md §1). connect-src adds the uploads bucket, which
  // the browser PUTs CSVs to directly (infra.md §1.1). img-src adds the hosts a message may use, so the
  // compose sheet shows a body's images (D-127); data: stays for the paper texture.
  // S-036, S-138 (SA-67 §6.1): the browser PUTs files to the attachments bucket, and the editor shows uploaded images
  // from FILES_PUBLIC_ORIGIN (a path locally, so the trailing / makes it a prefix).
  const connectSrc = ["'self'", ...new Set([spa?.uploadsOrigin, spa?.filesUploadOrigin].filter((o): o is string => !!o))];
  const imgSrc = ["'self'", 'data:', ...IMAGE_HOSTS.map((h) => `https://${h}`), ...(auth ? [`${auth.config.FILES_PUBLIC_ORIGIN}/`] : [])];
  app.use(middleware(helmet({ contentSecurityPolicy: { directives: { fontSrc: ["'self'"], connectSrc, imgSrc } } })));
  app.use(middleware(logging));
  app.use(middleware(express.json({ limit: BODY_LIMIT })));
  app.use(middleware(express.urlencoded({ extended: false, limit: BODY_LIMIT })));

  route(app, {
    method: 'get',
    path: '/health',
    auth: 'public',
    access: publicAccess,
    params: noParams,
    query: noQuery,
    body: noBody,
    handler: (_input, _req, res) => res.json({ status: 'ok' }),
  });

  if (auth) {
    app.set('authenticate', createAuthenticate(auth));
    app.set('authenticateApiKey', createAuthenticateApiKey(auth));
    app.set('db', auth.db); // for owner policies (access.ts)
    authRoutes(app, auth);
    // The demo's inbox and sign-in code (S-163): only under DEMO_MODE, so nowhere else has them.
    if (auth.config.DEMO_MODE) demoRoutes(app, { db: auth.db, redis: auth.redis, config: auth.config });
    apiKeyRoutes(app, auth);
    transactionalRoutes(app, { db: auth.db, redis: auth.redis, mailer: auth.mailer, allowlist: auth.config.RECIPIENT_ALLOWLIST });
    campaignRoutes(app, auth);
    runRoutes(app, { db: auth.db, dbRead: auth.dbRead, jobs, singpass: auth.config.SINGPASS_VERIFIED_EMAIL });
    if (uploads && jobs) recipientRoutes(app, { db: auth.db, uploads, jobs });
    if (jobs) sendRoutes(app, { db: auth.db, jobs, allowlist: auth.config.RECIPIENT_ALLOWLIST, origins: { files: auth.config.FILES_PUBLIC_ORIGIN, app: auth.config.APP_ORIGIN } });
    if (files) fileRoutes(app, { db: auth.db, redis: auth.redis, files, origins: { files: auth.config.FILES_PUBLIC_ORIGIN, app: auth.config.APP_ORIGIN } });
    unsubscribeRoutes(app, {
      db: auth.db,
      redis: auth.redis,
      tokenKeys: auth.config.UNSUBSCRIBE_TOKEN_KEYS,
      links: { contact: auth.config.CONTACT_URL, terms: auth.config.TERMS_URL, privacy: auth.config.PRIVACY_URL },
      demo: auth.config.DEMO_MODE,
    });
  }
  if (unlock) unlockRoutes(app, unlock);
  routes?.(app);
  // Last before the 404, so no API path can fall through to index.html.
  if (spa) app.use(...serveSpa(spa.dir, { demo: auth?.config.DEMO_MODE }));

  app.use(
    middleware((_req: Request, res: Response) => {
      res.status(404).json({ code: 'not_found', message: 'Not found' } satisfies ApiErrorBody);
    }),
  );
  app.use(middleware(errorHandler));
  return app;
}

// Body-parser error types, as listed in legacy/backend/src/core/loaders/express.loader.ts.
const BODY_PARSER_ERRORS = new Set([
  'encoding.unsupported',
  'entity.parse.failed',
  'entity.verify.failed',
  'request.aborted',
  'request.size.invalid',
  'stream.encoding.set',
  'parameters.too.many',
  'charset.unsupported',
  'entity.too.large',
]);

/** One `{ code, message }` shape everywhere, as legacy's restApiErrorMiddleware. */
function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) return next(err);
  const type = (err as { type?: unknown } | null)?.type;
  if (typeof type === 'string' && BODY_PARSER_ERRORS.has(type)) {
    err = new AppError(400, 'malformed', 'Malformed request body');
  }
  // A page load (the preview iframe, a link opened in a tab) asks for HTML first: one line of text, never raw JSON.
  // fetch() sends */*, so the web app's calls still get the JSON body.
  if (!req.originalUrl.startsWith('/v1') && req.accepts(['json', 'html']) === 'html') {
    if (!(err instanceof AppError)) req.log.error({ err }, 'Unexpected error');
    const [status, text] = err instanceof AppError ? [err.status, err.message] : [500, `Something went wrong. Reload the page to try again. Tracking ID ${String(req.id)}.`];
    const esc = text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
    res.status(status).type('html').send(`<p style="font-family: sans-serif">${esc}</p>`);
    return;
  }
  if (err instanceof AppError) {
    let body: ApiErrorBody = { code: err.code, message: err.message };
    // The public /v1 contract keeps legacy's two-key body.
    if (!req.originalUrl.startsWith('/v1')) {
      if (err.fields) body.fields = err.fields;
      body = { ...body, ...err.extra };
    }
    if (err.extra?.retryAfterSeconds) res.set('Retry-After', String(err.extra.retryAfterSeconds));
    res.status(err.status).json(body);
    return;
  }
  req.log.error({ err }, 'Unexpected error');
  res.status(500).json({
    code: 'internal_server',
    message: `Internal Server Error. Please reach out to us with tracking ID ${String(req.id)} for more info.`,
  } satisfies ApiErrorBody);
}

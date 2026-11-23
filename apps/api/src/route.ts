import type { Express, Request, Response, Router } from 'express';
import { z } from 'zod';
import { AppError } from '@postwoman/core';

export type Auth = 'session' | 'apiKey' | 'public';

export interface RouteInput<P, Q, B> {
  params: P;
  query: Q;
  body: B;
}

/** `canAccess`-style policy, run after validation so it can use parsed params. */
export type AccessPolicy<P = unknown, Q = unknown, B = unknown> = (
  input: RouteInput<P, Q, B>,
  req: Request,
) => boolean | Promise<boolean>;

/** Named allow-all policy for public routes, so "no policy" is never the default. */
export const publicAccess: AccessPolicy = () => true;

// Owner policies (S-013, access.ts). A route with one of these params must use one, so a new
// campaign, list, key or file route can't forget the check (legacy's /campaigns/:id/cancel did, SA-1 §6).
const ownerPolicies = new WeakSet<object>();
export const OWNED_PARAM = /:(campaignId|listId|keyId|fileId)\b/;
export function ownerPolicy<P extends AccessPolicy>(policy: P): P {
  ownerPolicies.add(policy);
  return policy;
}

/** Schemas for routes with no input. Express 5 leaves `req.body` undefined when no parser ran. */
export const noParams = z.strictObject({});
export const noQuery = z.strictObject({});
// A JSON POST with nothing in it parses to {}, so that counts as no body too.
export const noBody = z.union([z.undefined(), z.strictObject({})]);

/**
 * Every route is declared through this helper (architecture.md §4.2). All fields are required.
 * Schemas are applied as given: use `z.strictObject` to reject unknown keys, as legacy celebrate/Joi
 * did by default. Order: auth, then validation (params, query, body), then access, then handler.
 * Express 5 forwards rejected promises to the error middleware, so no async wrapper is needed.
 */
export interface RouteDef<P extends z.ZodType, Q extends z.ZodType, B extends z.ZodType> {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string;
  auth: Auth;
  access: AccessPolicy<z.output<P>, z.output<Q>, z.output<B>>;
  params: P;
  query: Q;
  body: B;
  handler: (
    input: RouteInput<z.output<P>, z.output<Q>, z.output<B>>,
    req: Request,
    res: Response,
  ) => unknown;
  /** Session routes only: false for requests that must not count as activity, like the timeout poll (D-054 (3)). */
  touch?: boolean;
}

/** Resolves the session for `auth: 'session'`, or the key for `auth: 'apiKey'` (sets req.user), or throws 401; installed by createApp. */
export type Authenticate = (req: Request, res: Response, opts: { touch: boolean }) => Promise<void>;

/**
 * Custom header on every state-changing /api request (arch §4.2). A cross-site form or fetch
 * can't set it without a CORS preflight, which /api never answers, so SameSite=Lax plus this
 * header stops CSRF, including on the pre-session OTP routes.
 */
export const CSRF_HEADER = 'x-postwoman-csrf';

const guarded = new WeakSet<object>();
const allowedMiddleware = new WeakSet<object>();

/**
 * Marks app-wide middleware (parsers, logging, 404, error handler) as allowed. Anything else
 * mounted with `app.use()` is reported by findUnguardedRoutes, since it could answer requests.
 */
export function middleware<T extends object>(fn: T): T {
  allowedMiddleware.add(fn);
  return fn;
}
const AUTHS: readonly Auth[] = ['session', 'apiKey', 'public'];

export function route<P extends z.ZodType, Q extends z.ZodType, B extends z.ZodType>(
  router: Router,
  def: RouteDef<P, Q, B>,
): void {
  // Types alone don't stop JS callers or `as any`.
  if (!AUTHS.includes(def.auth)) throw new Error(`${def.path}: auth is required`);
  if (typeof def.access !== 'function') throw new Error(`${def.path}: access is required`);
  if (OWNED_PARAM.test(def.path) && (def.auth !== 'session' || !ownerPolicies.has(def.access))) {
    throw new Error(`${def.path}: needs a session and an owner policy (access.ts)`);
  }
  for (const key of ['params', 'query', 'body'] as const) {
    if (!(def[key] instanceof z.ZodType)) throw new Error(`${def.path}: ${key} schema is required`);
  }

  const handle = async (req: Request, res: Response) => {
    if (def.method !== 'get' && req.originalUrl.startsWith('/api/') && req.get(CSRF_HEADER) !== '1') {
      throw new AppError(403, 'csrf', 'Missing CSRF header');
    }
    if (def.auth === 'session') {
      const authenticate = req.app.get('authenticate') as Authenticate | undefined;
      if (!authenticate) throw new AppError(401, 'unauthenticated', 'Unauthenticated');
      await authenticate(req, res, { touch: def.touch ?? true });
    } else if (def.auth === 'apiKey') {
      const authenticate = req.app.get('authenticateApiKey') as Authenticate | undefined;
      if (!authenticate) throw new AppError(401, 'unauthenticated', 'Unauthenticated');
      await authenticate(req, res, { touch: false }); // sets req.user and req.apiKeyId (api-keys.ts)
    }
    const input = {
      params: parse(def.params, req.params, 'params'),
      query: parse(def.query, req.query, 'query'),
      body: parse(def.body, req.body, 'body'),
    };
    if (!(await def.access(input, req))) throw new AppError(403, 'unauthorized', 'Unauthorized');
    await def.handler(input, req, res);
  };
  guarded.add(handle);
  router[def.method](def.path, handle);
}

function parse<S extends z.ZodType>(schema: S, value: unknown, segment: string): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const fields = result.error.issues.map((i) => ({
    path: [segment, ...i.path.map(String)].join('.'),
    message: i.message,
  }));
  // Mirrors Joi's `"field" message` text; exact legacy wording per field is S-082's contract tests.
  const first = result.error.issues[0];
  const name = first?.path.length ? first.path.map(String).join('.') : segment;
  throw new AppError(400, 'api_validation', `"${name}" ${first?.message ?? 'is invalid'}`, fields);
}

interface Layer {
  name: string;
  route?: { path: string; methods: Record<string, boolean>; stack: { handle: object }[] };
  handle: { stack?: Layer[] };
}

/**
 * Lists handlers registered around `route()`: a raw `app.get()`, or a responder mounted with
 * `app.use()` that isn't marked with middleware().
 */
export function findUnguardedRoutes(app: Express): string[] {
  const found: string[] = [];
  const walk = (stack: Layer[]) => {
    for (const layer of stack) {
      if (layer.route) {
        const last = layer.route.stack.at(-1);
        if (layer.route.stack.length !== 1 || !last || !guarded.has(last.handle)) {
          const methods = Object.keys(layer.route.methods);
          found.push(`${methods.length === 1 ? methods[0] : 'all'} ${layer.route.path}`);
        }
      } else if (layer.handle.stack) {
        walk(layer.handle.stack);
      } else if (!allowedMiddleware.has(layer.handle)) {
        found.push(`use ${layer.name}`);
      }
    }
  };
  walk((app.router as unknown as { stack: Layer[] }).stack);
  return found;
}

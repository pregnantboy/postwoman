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

/** Schemas for routes with no input. Express 5 leaves `req.body` undefined when no parser ran. */
export const noParams = z.strictObject({});
export const noQuery = z.strictObject({});
export const noBody = z.undefined();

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
}

const guarded = new WeakSet<object>();
const AUTHS: readonly Auth[] = ['session', 'apiKey', 'public'];

export function route<P extends z.ZodType, Q extends z.ZodType, B extends z.ZodType>(
  router: Router,
  def: RouteDef<P, Q, B>,
): void {
  // Types alone don't stop JS callers or `as any`.
  if (!AUTHS.includes(def.auth)) throw new Error(`${def.path}: auth is required`);
  if (typeof def.access !== 'function') throw new Error(`${def.path}: access is required`);
  for (const key of ['params', 'query', 'body'] as const) {
    if (!(def[key] instanceof z.ZodType)) throw new Error(`${def.path}: ${key} schema is required`);
  }

  const handle = async (req: Request, res: Response) => {
    // Session and API-key auth land in S-010/S-070; until then they deny.
    if (def.auth !== 'public') throw new AppError(401, 'unauthenticated', 'Unauthenticated');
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
  route?: { path: string; stack: { method?: string; handle: object }[] };
  handle: { stack?: Layer[] };
}

/** Lists routes that were registered around `route()`, e.g. a raw `app.get()`. */
export function findUnguardedRoutes(app: Express): string[] {
  const found: string[] = [];
  const walk = (stack: Layer[]) => {
    for (const layer of stack) {
      if (layer.route) {
        const last = layer.route.stack.at(-1);
        if (layer.route.stack.length !== 1 || !last || !guarded.has(last.handle)) {
          found.push(`${last?.method ?? '?'} ${layer.route.path}`);
        }
      } else if (layer.handle.stack) {
        walk(layer.handle.stack);
      }
    }
  };
  walk((app.router as unknown as { stack: Layer[] }).stack);
  return found;
}

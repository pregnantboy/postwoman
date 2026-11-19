import type { Express, Request } from 'express';
import { z } from 'zod';
import { API_KEY_CONTACTS_MAX, API_KEY_LABEL_MAX, normaliseEmail, type ApiKey, type CreatedApiKey } from '@postwoman/contracts';
import { AppError, apiKeys, type DbWriter, type Redis } from '@postwoman/core';
import { idParam, ownApiKey } from './access.js';
import { metric } from './metrics.js';
import { type AccessPolicy, type Authenticate, noBody, noParams, noQuery, route } from './route.js';

// S-080 officer routes (SA-61 §3.2) and the `auth: 'apiKey'` check (§3.1). Legacy:
// legacy/backend/src/core/routes/api-key.routes.ts, core/middlewares/auth.middleware.ts:192-200.

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Express's own extension point
  namespace Express {
    interface Request {
      /** The key that authenticated a /v1 request (audit actor_api_key_id). */
      apiKeyId?: number;
    }
  }
}

const signedIn: AccessPolicy = (_i, req) => !!req.user;

// 1 to 10 addresses, normalised and de-duplicated; any domain (D-155 (4) Q-A4).
const contacts = z
  .array(z.string().max(254))
  .min(1, 'Add at least one contact')
  .max(API_KEY_CONTACTS_MAX, `Add up to ${API_KEY_CONTACTS_MAX} contacts`)
  .transform((list, ctx) => {
    const out = new Set<string>();
    list.forEach((raw, i) => {
      const email = normaliseEmail(raw);
      if (email) out.add(email);
      else ctx.addIssue({ code: 'custom', path: [i], message: 'Enter a valid email address' });
    });
    return [...out];
  });
const createBody = z.strictObject({
  label: z.string().trim().min(1, 'Enter a label').max(API_KEY_LABEL_MAX, `Labels can be up to ${API_KEY_LABEL_MAX} characters`).refine((s) => !s.includes('\u0000')),
  notificationContacts: contacts,
});
const contactsBody = z.strictObject({ notificationContacts: contacts });

const view = (k: apiKeys.ApiKeyRow): ApiKey => ({
  id: k.id,
  label: k.label,
  lastFive: k.lastFive,
  createdAt: new Date(k.createdAt).toISOString(),
  validUntil: new Date(k.validUntil).toISOString(),
  lastUsedAt: k.lastUsedAt && new Date(k.lastUsedAt).toISOString(),
  notificationContacts: k.notificationContacts,
});
const ip = (req: Request) => req.ip ?? null;

export function apiKeyRoutes(app: Express, { db }: { db: DbWriter }) {
  route(app, {
    method: 'get', path: '/api/api-keys', auth: 'session', access: signedIn, params: noParams, query: noQuery, body: noBody,
    handler: async (_i, req, res) => {
      const keys: ApiKey[] = (await apiKeys.list(db, req.user!.id)).map(view);
      res.json(keys);
    },
  });

  route(app, {
    method: 'post', path: '/api/api-keys', auth: 'session', access: signedIn, params: noParams, query: noQuery, body: createBody,
    handler: async ({ body }, req, res) => {
      const { key, ...row } = await apiKeys.create(db, { userId: req.user!.id, label: body.label, contacts: body.notificationContacts, ip: ip(req) });
      // Shown once (L19): never cached, never stored or logged.
      res.status(201).set('Cache-Control', 'no-store').json({ ...view(row), key } satisfies CreatedApiKey);
    },
  });

  route(app, {
    method: 'put', path: '/api/api-keys/:keyId/contacts', auth: 'session', access: ownApiKey, params: idParam('keyId'), query: noQuery, body: contactsBody,
    handler: async ({ params, body }, req, res) => {
      const row = await apiKeys.setContacts(db, { userId: req.user!.id, keyId: params.keyId, contacts: body.notificationContacts, ip: ip(req) });
      if (!row) throw new AppError(404, 'not_found', 'Not found');
      res.json(view(row));
    },
  });

  route(app, {
    method: 'delete', path: '/api/api-keys/:keyId', auth: 'session', access: ownApiKey, params: idParam('keyId'), query: noQuery, body: noBody,
    handler: async ({ params }, req, res) => {
      if (!(await apiKeys.remove(db, { userId: req.user!.id, keyId: params.keyId, ip: ip(req) }))) throw new AppError(404, 'not_found', 'Not found');
      res.status(204).end();
    },
  });
}

/**
 * `auth: 'apiKey'`: the bearer key or 401 `unauthenticated` with legacy's message, whatever failed (SA-61 §3.1).
 * Cookies are ignored. A client id that failed 30 times from this IP in 15 min is refused before the database read.
 */
export function createAuthenticateApiKey({ db, redis }: { db: DbWriter; redis: Redis }): Authenticate {
  const refuse = () => new AppError(401, 'unauthenticated', 'Unauthenticated request. Please try again with correct authentication');
  return async (req) => {
    const from = req.ip ?? 'unknown';
    const header = req.get('authorization');
    const clientId = apiKeys.clientIdOf(header);
    if (clientId && (await apiKeys.overBadKeyLimit(redis, from, clientId))) {
      metric(req, 'api_key_auth', { result: 'limited' });
      throw refuse();
    }
    const auth = await apiKeys.authenticate(db, header);
    metric(req, 'api_key_auth', { result: auth.result });
    if (auth.result !== 'ok') {
      req.log.info({ apiKeyId: auth.keyId ?? null, result: auth.result }, 'api key refused');
      if (clientId) await apiKeys.countBadKey(redis, from, clientId).catch(() => {}); // best effort; this request is a 401 anyway
      throw refuse();
    }
    req.user = auth.user;
    req.apiKeyId = auth.keyId;
    // Bookkeeping, best effort (main's ruling): a Redis or DB hiccup here never fails the request.
    await apiKeys.recordUse(db, redis, { keyId: auth.keyId, userId: auth.user.id, ip: from }).catch((err: unknown) =>
      req.log.warn({ errName: (err as { name?: unknown })?.name, apiKeyId: auth.keyId }, 'api key: last-used bookkeeping failed'),
    );
  };
}

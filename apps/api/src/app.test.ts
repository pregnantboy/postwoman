import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express, { type Express } from 'express';
import { pino } from 'pino';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { ApiErrorBody } from '@postwoman/contracts';
import { createApp } from './app.js';
import { idParam, ownCampaign } from './access.js';
import { findUnguardedRoutes, noBody, noParams, noQuery, publicAccess, route } from './route.js';

let server: Server | undefined;
afterEach(() => server?.close());

function start(routes?: (app: Express) => void) {
  const lines: string[] = [];
  const logger = pino({ level: 'info' }, { write: (s: string) => lines.push(s) });
  const app = createApp({ logger, routes });
  server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { app, base, logs: () => lines.join('') };
}

const sendSchemas = {
  params: noParams,
  query: noQuery,
  body: z.strictObject({ recipient: z.email() }),
};

function testRoutes(app: Express) {
  for (const path of ['/v1/send', '/api/send']) {
    route(app, {
      method: 'post', path, auth: 'public', access: publicAccess, ...sendSchemas,
      handler: (_i, _req, res) => res.cookie('s', 'set-cookie-secret').json({ ok: true }),
    });
  }
  route(app, {
    method: 'get', path: '/boom', auth: 'public', access: publicAccess,
    params: noParams, query: noQuery, body: noBody,
    handler: async () => { throw new Error('db password=hunter2 leaked'); },
  });
  route(app, {
    method: 'get', path: '/private', auth: 'session', access: publicAccess,
    params: noParams, query: noQuery, body: noBody, handler: (_i, _req, res) => res.json({}),
  });
  route(app, {
    method: 'get', path: '/denied', auth: 'public', access: () => false,
    params: noParams, query: noQuery, body: noBody, handler: (_i, _req, res) => res.json({}),
  });
}

const post = (url: string, body: string) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-postwoman-csrf': '1' }, body });

describe('route enforcement', () => {
  it('every route in the real app goes through route()', () => {
    const { app } = start();
    expect(findUnguardedRoutes(app)).toEqual([]);
  });

  it('catches routes registered around the helper', () => {
    const app = express();
    route(app, {
      method: 'get', path: '/ok', auth: 'public', access: publicAccess,
      params: noParams, query: noQuery, body: noBody, handler: () => undefined,
    });
    app.get('/raw', (_req, res) => res.send('x'));
    const router = express.Router();
    router.post('/nested-raw', (_req, res) => res.send('x'));
    app.use('/v1', router);
    app.use('/v1/sneaky', function sneaky(_req, res) {
      res.send('x');
    });
    app.all('/every', (_req, res) => res.send('x'));
    expect(findUnguardedRoutes(app)).toEqual(['get /raw', 'post /nested-raw', 'use sneaky', 'all /every']);
  });

  it('refuses an owned route without a session and an owner policy (S-013)', () => {
    const app = express();
    const def = { method: 'get', path: '/api/campaigns/:campaignId', params: idParam('campaignId'), query: noQuery, body: noBody, handler: () => undefined } as const;
    for (const path of ['/api/campaigns/:campaignId', '/api/campaigns/:campaignId/cancel', '/api/lists/:listId', '/api/keys/:keyId']) {
      expect(() => route(app, { ...def, path, auth: 'session', access: publicAccess }), path).toThrow(/owner policy/);
    }
    expect(() => route(app, { ...def, auth: 'public', access: ownCampaign })).toThrow(/owner policy/);
    expect(() => route(app, { ...def, auth: 'session', access: ownCampaign })).not.toThrow();
  });

  it('refuses a route without access policy or schemas', () => {
    const app = express();
    const base = { method: 'get', path: '/x', auth: 'public', access: publicAccess, params: noParams, query: noQuery, body: noBody, handler: () => undefined } as const;
    expect(() => route(app, { ...base, access: undefined } as never)).toThrow(/access is required/);
    expect(() => route(app, { ...base, body: undefined } as never)).toThrow(/body schema is required/);
    expect(() => route(app, { ...base, auth: undefined } as never)).toThrow(/auth is required/);
  });
});

describe('responses', () => {
  it('health', async () => {
    const { base } = start();
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('CSP allows only self-hosted fonts and keeps the inline-style default', async () => {
    const { base } = start();
    const csp = (await fetch(`${base}/health`)).headers.get('content-security-policy') ?? '';
    expect(csp.split(';')).toContain("font-src 'self'");
    // Exactly helmet's default: the redesign adds no stylesheet host (SA-37 H3).
    expect(csp.split(';')).toContain("style-src 'self' https: 'unsafe-inline'");
    // The paper texture is a data: SVG; the message's allowed image hosts, so the compose sheet shows them (D-127).
    expect(csp.split(';')).toContain("img-src 'self' data: https://file.go.gov.sg https://file.for.sg https://file.for.edu.sg https://postman.gov.sg https://api.postman.gov.sg");
  });

  it('/v1 validation error has exactly the legacy celebrate shape', async () => {
    const { base } = start(testRoutes);
    const res = await post(`${base}/v1/send`, JSON.stringify({ recipient: 'nope' }));
    expect(res.status).toBe(400);
    const body = (await res.json()) as ApiErrorBody;
    expect(Object.keys(body)).toEqual(['code', 'message']);
    expect(body.code).toBe('api_validation');
    expect(body.message).toMatch(/^"recipient" /);
  });

  it('/api validation error adds fields', async () => {
    const { base } = start(testRoutes);
    const res = await post(`${base}/api/send`, JSON.stringify({ recipient: 'a@b.sg', extra: 1 }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'api_validation', fields: [{ path: 'body' }] });
  });

  it('malformed JSON body', async () => {
    const { base } = start(testRoutes);
    const res = await post(`${base}/v1/send`, '{not json');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: 'malformed', message: 'Malformed request body' });
  });

  it('async handler throw reaches the error handler without leaking internals', async () => {
    const { base, logs } = start(testRoutes);
    const res = await fetch(`${base}/boom`);
    expect(res.status).toBe(500);
    const body = (await res.json()) as ApiErrorBody;
    expect(body.code).toBe('internal_server');
    expect(JSON.stringify(body)).not.toContain('hunter2');
    const id = /tracking ID (\S+) /.exec(body.message)?.[1];
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(logs()).toContain(id);
    expect(logs()).toContain('hunter2'); // full error is logged, only the body hides it
  });

  it('a state-changing /api request without the CSRF header is 403, /v1 needs none', async () => {
    const { base } = start(testRoutes);
    const body = JSON.stringify({ recipient: 'a@b.sg' });
    const bare = (path: string) => fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    const res = await bare('/api/send');
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ code: 'csrf', message: 'Missing CSRF header' });
    expect((await bare('/v1/send')).status).toBe(200);
    expect((await post(`${base}/api/send`, body)).status).toBe(200);
  });

  it('session auth without a session is 401; access false is 403', async () => {
    const { base } = start(testRoutes);
    expect((await fetch(`${base}/private`)).status).toBe(401);
    const denied = await fetch(`${base}/denied`);
    expect(denied.status).toBe(403);
    expect(await denied.json()).toEqual({ code: 'unauthorized', message: 'Unauthorized' });
  });

  it('unknown route is a JSON 404', async () => {
    const { base } = start();
    const res = await fetch(`${base}/nope`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ code: 'not_found', message: 'Not found' });
  });
});

describe('request logging', () => {
  it('redacts credentials, bodies and citizen query strings', async () => {
    const { base, logs } = start(testRoutes);
    await fetch(`${base}/v1/send`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer auth-secret',
        cookie: 's=cookie-secret',
        referer: 'https://legacy.postman.gov.sg/unsubscribe/v1?c=1&r=referer-citizen@example.com',
      },
      body: JSON.stringify({ recipient: 'body-marker@example.com' }),
    });
    await fetch(`${base}/unsubscribe/v1?c=1&r=citizen@example.com&h=abc`);
    const out = logs();
    expect(out).toContain('/unsubscribe/v1');
    for (const secret of ['auth-secret', 'cookie-secret', 'set-cookie-secret', 'body-marker', 'citizen@example.com', 'r=', 'referer-citizen']) {
      expect(out).not.toContain(secret);
    }
  });
});

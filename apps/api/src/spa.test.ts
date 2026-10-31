import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pino } from 'pino';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { findUnguardedRoutes } from './route.js';

// S-014: a stand-in for apps/web/dist.
const dir = mkdtempSync(join(tmpdir(), 'pw-spa-'));
mkdirSync(join(dir, 'assets'));
writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Postman</title>');
writeFileSync(join(dir, 'assets', 'index-abc123.js'), 'console.log(1)');
writeFileSync(join(dir, 'favicon.svg'), '<svg/>');
mkdirSync(join(dir, 'email'));
writeFileSync(join(dir, 'email', 'sg-crest-red-32.png'), 'png');
writeFileSync(join(dir, 'assets-manifest.json'), '{}'); // not under /assets/, so not immutable

let server: Server | undefined;
afterEach(() => server?.close());

function start() {
  const app = createApp({ logger: pino({ level: 'silent' }), spa: { dir, uploadsOrigin: 'https://uploads.example.test' } });
  server = app.listen(0);
  return { app, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

describe('built web app (S-014)', () => {
  it('serves index.html for / and client routes, uncached, with the security headers', async () => {
    const { base } = start();
    for (const path of ['/', '/login', '/campaigns/42/message']) {
      const res = await fetch(`${base}${path}`);
      expect(res.status, path).toBe(200);
      expect(await res.text(), path).toContain('<title>Postman</title>');
      expect(res.headers.get('cache-control'), path).toBe('no-cache');
      const csp = (res.headers.get('content-security-policy') ?? '').split(';');
      expect(csp, path).toContain("font-src 'self'");
      expect(csp, path).toContain("connect-src 'self' https://uploads.example.test");
      expect(res.headers.get('x-content-type-options'), path).toBe('nosniff');
    }
  });

  it('caches hashed assets for a year; other files are revalidated', async () => {
    const { base } = start();
    const asset = await fetch(`${base}/assets/index-abc123.js`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect((await fetch(`${base}/favicon.svg`)).headers.get('cache-control')).toBe('no-cache');
    expect((await fetch(`${base}/assets-manifest.json`)).headers.get('cache-control')).toBe('no-cache');
    // Email images load in mail clients and the sandboxed preview (other origins): not same-origin only.
    const crest = await fetch(`${base}/email/sg-crest-red-32.png`);
    expect(crest.headers.get('cross-origin-resource-policy')).toBe('cross-origin');
    // A day, not immutable: the names aren't hashes, and files there are only ever added (D-111 (3)).
    expect(crest.headers.get('cache-control')).toBe('public, max-age=86400');
    expect((await fetch(`${base}/favicon.svg`)).headers.get('cross-origin-resource-policy')).toBe('same-origin');
  });

  it('never answers /api, /v1, /health or a missing asset with index.html', async () => {
    const { base } = start();
    for (const path of ['/api', '/api/nope', '/v1/nope', '/assets/missing.js', '/email/missing.png']) {
      const res = await fetch(`${base}${path}`);
      expect(res.status, path).toBe(404);
      expect(await res.json(), path).toEqual({ code: 'not_found', message: 'Not found' });
    }
    expect(await (await fetch(`${base}/health`)).json()).toEqual({ status: 'ok' });
    const post = await fetch(`${base}/login`, { method: 'POST', headers: { 'x-postwoman-csrf': '1' } });
    expect(post.status).toBe(404);
  });

  it('adds nothing the route guard would flag', () => {
    expect(findUnguardedRoutes(start().app)).toEqual([]);
  });
});

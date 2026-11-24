import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createDb, createRedis, createWriterDb, loadConfig, runMigrations, singpass } from '@postwoman/core';
import { createFakeKms, createFakeSingpass, startPostgres, startRedis, type FakeKmsCall, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { unlockDeps } from './unlock/deps.js';

// The citizen flow (S-146, ADR 0006 §6, N3, N5, N7) end to end over HTTP: the unlock routes, the fake Singpass (S-142,
// FAPI 2.0) and the fake KMS (S-152), against Postgres and Redis. A small browser: manual redirects, a cookie jar per host.
// NRIC-shaped values are shapes only (D-192).

let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let db: ReturnType<typeof createDb>;
let app: Server;
let idp: Server;
let base: string;
let issuer: string;
let kmsUrl: string;
let jobs: singpass.SingpassKms;
const logs: string[] = [];
const kms = createFakeKms();
const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;

beforeAll(async () => {
  pgc = await startPostgres();
  const r = await startRedis();
  stopRedis = () => r.container.stop();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  db = createDb({ DATABASE_URL: pgc.url('server_user'), DATABASE_READ_URL: pgc.url('server_user'), DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1 });
  kms.server.listen(0);
  kmsUrl = `http://127.0.0.1:${(kms.server.address() as AddressInfo).port}`;
  // Both servers listen first, so each can be told the other's address.
  app = createServer().listen(0);
  idp = createServer().listen(0);
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
  issuer = `http://127.0.0.1:${(idp.address() as AddressInfo).port}`;
  const config = loadConfig({ DATABASE_URL: pgc.url('server_user'), APP_ORIGIN: base, SINGPASS_ISSUER: issuer, KMS_ENDPOINT: kmsUrl, AWS_REGION: 'ap-southeast-1' }, 'unlock');
  const logger = pino({ level: 'info' }, { write: (line: string) => void logs.push(line) });
  const handler = createApp({ logger, unlock: unlockDeps(config, db.db, createRedis(r.url)) });
  app.on('request', handler);
  const fake = await createFakeSingpass({ issuer, clients: [{ client_id: config.SINGPASS_CLIENT_ID, redirect_uris: [`${base}/p/callback`], jwks_uri: `${base}/.well-known/jwks.json` }] });
  idp.on('request', fake.handler);
  jobs = singpass.createSingpassKms(config, 'worker-jobs');
  [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
});

afterAll(async () => {
  app?.close();
  idp?.close();
  kms.server.close();
  await db?.end();
  await stopRedis?.();
  await pgc?.container.stop();
});

let owner: number;
beforeEach(() => fetch(`${kmsUrl}/hooks/reset`, { method: 'POST' }));

/** One message for `nric`, sealed as the import does (S-145), in a campaign sent on 24 Nov 2026 with 1 year. */
async function message(nric: string, html: string) {
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, kind, singpass_retention_days, status, sent_at) VALUES ($1, 'Pay', 'singpass', 365, 'sent', '2026-11-24T02:00:00Z') RETURNING id`, [owner]);
  const [{ id: imp }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status) VALUES ($1, $2, 'p.csv', 'ready') RETURNING id`, [campaign, crypto.randomUUID()]);
  const [{ id }] = await q(`SELECT nextval(pg_get_serial_sequence('singpass_messages', 'id'))::bigint AS id`);
  const linkId = crypto.randomUUID();
  const { macKey, mac } = await singpass.macOf(jobs, nric);
  const { ciphertext, wrappedKey } = await singpass.sealMessage(jobs, { id: Number(id), linkId, macKey, mac }, html);
  await q(`INSERT INTO singpass_messages (id, link_id, campaign_id, import_id, row_no, id_mac, mac_key, ciphertext, wrapped_key) VALUES ($1, $2, $3, $4, 2, $5, $6, $7, $8)`, [id, linkId, campaign, imp, mac, macKey, ciphertext, wrappedKey]);
  return { linkId, id: Number(id) };
}

/** A browser: cookies per host, redirects by hand, the fake Singpass's login form filled with `as`. */
function browser() {
  const jars = new Map<string, Map<string, string>>();
  async function go(url: string, init: { method?: string; form?: Record<string, string> } = {}, as: Record<string, string> = {}): Promise<{ status: number; url: string; html: string }> {
    let method = init.method ?? 'GET';
    let body = init.form ? new URLSearchParams(init.form) : undefined;
    for (let hops = 0; hops < 12; hops++) {
      const host = new URL(url).host;
      const jar = jars.get(host) ?? new Map<string, string>();
      jars.set(host, jar);
      const res = await fetch(url, { method, body, redirect: 'manual', headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...(body && { 'content-type': 'application/x-www-form-urlencoded' }) } });
      for (const c of res.headers.getSetCookie()) {
        const [pair = ''] = c.split(';');
        const i = pair.indexOf('=');
        const [k, v] = [pair.slice(0, i), pair.slice(i + 1)];
        if (v && !/expires=Thu, 01 Jan 1970/i.test(c)) jar.set(k, v);
        else jar.delete(k);
      }
      const location = res.headers.get('location');
      if (location) {
        url = new URL(location, url).href;
        method = 'GET';
        body = undefined;
        continue;
      }
      const html = await res.text();
      const action = url.startsWith(issuer) ? /<form method="post" action="([^"]+)"/.exec(html)?.[1] : undefined;
      if (action) {
        url = new URL(action, url).href;
        method = 'POST';
        body = new URLSearchParams(as);
        continue;
      }
      return { status: res.status, url, html };
    }
    throw new Error('too many redirects');
  }
  return {
    go,
    jar: (host: string) => jars.get(host),
    /** Open the link, log in with Singpass as `as`, and land back on the link. */
    login: async (linkId: string, as: Record<string, string>) => {
      await go(`${base}/p?id=${linkId}`);
      return go(`${base}/p/login`, { method: 'POST', form: { id: linkId } }, as);
    },
  };
}
const stateOf = (html: string) => /data-state="([^"]+)"/.exec(html)?.[1];
const decrypts = async () => ((await (await fetch(`${kmsUrl}/calls`)).json()) as FakeKmsCall[]).filter((c) => c.op === 'Decrypt').length;

describe('citizen open (ADR 0006 §6)', () => {
  it('the link shows the login page with no lookup; the right person sees the message once logged in, then without the welcome line', async () => {
    const { linkId, id } = await message('S0000000A', '<p>Your payslip: $3,360</p><script>x()</script>');
    const b = browser();
    const first = await b.go(`${base}/p?id=${linkId}`);
    expect([first.status, stateOf(first.html)]).toEqual([200, 'login']);
    const opened = await b.login(linkId, { identity_number: 's 0000000 a' });
    expect([opened.status, stateOf(opened.html)]).toEqual([200, 'message']);
    expect(opened.html).toContain('You’re logged in. For the next 15 minutes');
    expect(opened.html).toContain('Your payslip: $3,360');
    expect(opened.html).not.toContain('<script>x()');
    expect(opened.html).toContain('sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"');
    expect(opened.html).toContain('You can open this message until the end of 24 Nov 2027.');
    expect(await q(`SELECT first_opened_at IS NOT NULL AS opened FROM singpass_messages WHERE id = $1`, [id])).toEqual([{ opened: true }]);
    const again = await b.go(`${base}/p?id=${linkId}`);
    expect(stateOf(again.html)).toBe('message');
    expect(again.html).not.toContain('You’re logged in.');
  });

  it('N3: unknown, malformed and someone else\'s message are one page and status, and never Decrypt', async () => {
    const { linkId } = await message('S0000000A', '<p>Ann’s</p>');
    const b = browser();
    const other = await b.login(linkId, { identity_number: 'S0000001B' });
    const unknown = await b.go(`${base}/p?id=${crypto.randomUUID()}`);
    const malformed = await b.go(`${base}/p?id=not-a-uuid`);
    expect([other.status, unknown.status, malformed.status]).toEqual([200, 200, 200]);
    expect(stateOf(other.html)).toBe('notsent');
    // Byte-identical apart from the id the Log out form posts back.
    const strip = (h: string) => h.replace(/name="id" value="[^"]*"/, '');
    expect(strip(unknown.html)).toBe(strip(other.html));
    expect(strip(malformed.html)).toBe(strip(other.html));
    expect(await decrypts()).toBe(0);
  });

  it('N7: an expired message says expired only to its person; anyone else sees not sent', async () => {
    const { linkId, id } = await message('S0000000A', '<p>old</p>');
    await q(`UPDATE singpass_messages SET ciphertext = NULL, wrapped_key = NULL, expired_at = now() WHERE id = $1`, [id]);
    expect(stateOf((await browser().login(linkId, { identity_number: 'S0000000A' })).html)).toBe('expired');
    expect(stateOf((await browser().login(linkId, { identity_number: 'S0000001B' })).html)).toBe('notsent');
    expect(await decrypts()).toBe(0);
  });

  it('N5: a foreign account, another country, a delegated login or a cancelled one never get a session', async () => {
    const { linkId } = await message('S0000000A', '<p>x</p>');
    for (const [as, state] of [
      [{ identity_number: 'S0000000A', account_type: 'foreign' }, 'notsent'],
      [{ identity_number: 'S0000000A', identity_coi: 'MY' }, 'notsent'],
      [{ identity_number: 'K1234567' }, 'notsent'],
      [{ identity_number: 'S0000000A', act: 'someone-else' }, 'delegated'],
      [{ error: 'access_denied' }, 'unfinished'],
      [{ error: 'temporarily_unavailable' }, 'down'],
    ] as const) {
      const b = browser();
      const res = await b.login(linkId, as);
      expect(stateOf(res.html), JSON.stringify(as)).toBe(state);
      expect(b.jar(new URL(base).host)?.has('__Secure-pw_cit') ?? false).toBe(false);
    }
  });

  it('a callback without its binding, or with another login\'s state, is unfinished; a forged or expired session is logged out', async () => {
    const { linkId } = await message('S0000000A', '<p>x</p>');
    const stray = await browser().go(`${base}/p/callback?code=abc&state=xyz&iss=${encodeURIComponent(issuer)}`);
    expect(stateOf(stray.html)).toBe('unfinished');
    const forged = await fetch(`${base}/p?id=${linkId}`, { headers: { cookie: '__Secure-pw_cit=AAAA' } });
    expect(stateOf(await forged.text())).toBe('login');
    // A binding cookie can't stand in for a session (different AAD).
    const b = browser();
    await b.go(`${base}/p?id=${linkId}`);
    const started = await fetch(`${base}/p/login`, { method: 'POST', body: new URLSearchParams({ id: linkId }), redirect: 'manual' });
    const spl = /__Secure-pw_spl=([^;]+)/.exec(started.headers.get('set-cookie') ?? '')![1];
    expect(stateOf(await (await fetch(`${base}/p?id=${linkId}`, { headers: { cookie: `__Secure-pw_cit=${spl}` } })).text())).toBe('login');
  });

  it('every page is no-store, no-referrer, noindex and framed by nobody; logs carry no NRIC, link, MAC or code', async () => {
    const { linkId } = await message('S0000000A', '<p>x</p>');
    logs.length = 0;
    const b = browser();
    await b.login(linkId, { identity_number: 'S0000000A' });
    const res = await fetch(`${base}/p/test`);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('content-security-policy')).toContain(`form-action 'self' ${issuer}`);
    expect(stateOf(await res.text())).toBe('test');
    const text = logs.join('\n');
    expect(text).not.toMatch(/S0000000A|code=|state=/);
    expect(text).not.toContain(linkId);
    expect(text).toContain('"event":"singpass_login"');
  });

  it('/.well-known/jwks.json publishes only public keys', async () => {
    const { keys } = (await (await fetch(`${base}/.well-known/jwks.json`)).json()) as { keys: Record<string, string>[] };
    expect(keys.map((k) => [k.use, k.kty, 'd' in k])).toEqual([
      ['sig', 'EC', false],
      ['enc', 'EC', false],
    ]);
  });
});

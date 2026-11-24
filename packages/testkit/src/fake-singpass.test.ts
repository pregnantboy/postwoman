import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { exportJWK, generateKeyPair } from 'jose';
import * as client from 'openid-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFakeSingpass } from './fake-singpass.js';

// The relying party side is openid-client 6 (ADR 0006: Singpass's own Node demo uses it), so these round trips prove the
// fake speaks Singpass's FAPI 2.0 flow: PAR, PKCE, DPoP, private_key_jwt and a JWE ID token.

const CLIENT_ID = 'postwoman-test';
const server = createServer();
let issuer: string;
let redirect: string;
let config: client.Configuration;

beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  redirect = `${issuer}/rp/callback`; // never served; the test reads the redirect's Location

  const sig = await generateKeyPair('ES256', { extractable: true });
  const enc = await generateKeyPair('ECDH-ES+A256KW', { crv: 'P-256', extractable: true });
  const jwks = {
    keys: [
      { ...(await exportJWK(sig.publicKey)), kid: 'rp-sig', use: 'sig', alg: 'ES256' },
      { ...(await exportJWK(enc.publicKey)), kid: 'rp-enc', use: 'enc', alg: 'ECDH-ES+A256KW' },
    ],
  };
  const fake = await createFakeSingpass({ issuer, clients: [{ client_id: CLIENT_ID, redirect_uris: [redirect], jwks }] });
  server.on('request', fake.handler);

  config = await client.discovery(new URL(issuer), CLIENT_ID, undefined, client.PrivateKeyJwt(sig.privateKey), {
    execute: [client.allowInsecureRequests],
  });
  client.enableDecryptingResponses(config, ['A256CBC-HS512'], { key: enc.privateKey, alg: 'ECDH-ES+A256KW', kid: 'rp-enc' });
});
afterAll(() => server.close());

/** Follows redirects by hand with a cookie jar, posting the login form, until Singpass sends the browser back to the RP. */
async function browse(start: URL, identity: Record<string, string>): Promise<URL> {
  const jar = new Map<string, string>();
  let url = start.href;
  let body: URLSearchParams | undefined;
  for (let hops = 0; hops < 10; hops++) {
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      body,
      redirect: 'manual',
      headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') },
    });
    for (const c of res.headers.getSetCookie()) {
      const pair = c.split(';')[0] ?? '';
      const i = pair.indexOf('=');
      jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    body = undefined;
    const location = res.headers.get('location');
    if (location) {
      url = new URL(location, url).href;
      if (url.startsWith(redirect)) return new URL(url);
      continue;
    }
    const html = await res.text();
    const action = /<form method="post" action="([^"]+)"/.exec(html)?.[1];
    if (!action) throw new Error(`no redirect and no form at ${url}: ${res.status} ${html.slice(0, 200)}`);
    url = new URL(action, url).href;
    body = new URLSearchParams(identity);
  }
  throw new Error('too many redirects');
}

async function login(identity: Record<string, string>, params: Record<string, string> = {}) {
  const verifier = client.randomPKCECodeVerifier();
  const state = client.randomState();
  const nonce = client.randomNonce();
  const dpop = client.getDPoPHandle(config, await client.randomDPoPKeyPair('ES256'));
  const authUrl = await client.buildAuthorizationUrlWithPAR(
    config,
    {
      redirect_uri: redirect,
      scope: 'openid user.identity',
      code_challenge: await client.calculatePKCECodeChallenge(verifier),
      code_challenge_method: 'S256',
      state,
      nonce,
      authentication_context_type: 'APP_AUTHENTICATION_DEFAULT',
      ...params,
    },
    { DPoP: dpop },
  );
  const callback = await browse(authUrl, identity);
  return { callback, verifier, state, nonce, dpop };
}

describe('fake Singpass, FAPI 2.0 round trip', () => {
  it('logs in as the typed NRIC and returns a DPoP-bound token with an encrypted ID token', async () => {
    const { callback, verifier, state, nonce, dpop } = await login({ identity_number: 'S0000001I' });
    expect(callback.searchParams.get('iss')).toBe(issuer);
    const tokens = await client.authorizationCodeGrant(config, callback, { pkceCodeVerifier: verifier, expectedState: state, expectedNonce: nonce }, undefined, { DPoP: dpop });
    expect(tokens.token_type).toBe('dpop');
    expect(tokens.id_token?.split('.')).toHaveLength(5); // compact JWE
    expect(tokens.claims()).toMatchObject({
      iss: issuer,
      aud: CLIENT_ID,
      nonce,
      sub: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/),
      sub_type: 'user',
      acr: 'urn:singpass:authentication:loa:2',
      amr: ['pwd', 'swk'],
      sub_attributes: { account_type: 'standard', identity_number: 'S0000001I', identity_coi: 'SG' },
    });
  });

  it('passes the chosen account type, country and acr through, and keeps sub stable per identity', async () => {
    const first = await login({ identity_number: 'K1234567', account_type: 'foreign', identity_coi: 'TK', acr: 'urn:singpass:authentication:loa:1' });
    const a = await client.authorizationCodeGrant(config, first.callback, { pkceCodeVerifier: first.verifier, expectedState: first.state, expectedNonce: first.nonce }, undefined, { DPoP: first.dpop });
    expect(a.claims()).toMatchObject({ acr: 'urn:singpass:authentication:loa:1', sub_attributes: { account_type: 'foreign', identity_number: 'K1234567', identity_coi: 'TK' } });
    const again = await login({ identity_number: 'K1234567', account_type: 'foreign', identity_coi: 'TK' });
    const b = await client.authorizationCodeGrant(config, again.callback, { pkceCodeVerifier: again.verifier, expectedState: again.state, expectedNonce: again.nonce }, undefined, { DPoP: again.dpop });
    expect(b.claims()?.sub).toBe(a.claims()?.sub);
  });

  it('leaves sub_attributes out without the user.identity scope', async () => {
    const { callback, verifier, state, nonce, dpop } = await login({ identity_number: 'S0000001I' }, { scope: 'openid' });
    const tokens = await client.authorizationCodeGrant(config, callback, { pkceCodeVerifier: verifier, expectedState: state, expectedNonce: nonce }, undefined, { DPoP: dpop });
    expect(tokens.claims()).not.toHaveProperty('sub_attributes');
  });

  it('refuses the token call without a DPoP proof', async () => {
    const { callback, verifier, state, nonce } = await login({ identity_number: 'S0000001I' });
    await expect(client.authorizationCodeGrant(config, callback, { pkceCodeVerifier: verifier, expectedState: state, expectedNonce: nonce })).rejects.toMatchObject({ error: 'invalid_grant' });
  });

  it('refuses PAR without authentication_context_type', async () => {
    const dpop = client.getDPoPHandle(config, await client.randomDPoPKeyPair('ES256'));
    const challenge = await client.calculatePKCECodeChallenge(client.randomPKCECodeVerifier());
    await expect(
      client.buildAuthorizationUrlWithPAR(config, { redirect_uri: redirect, scope: 'openid', code_challenge: challenge, code_challenge_method: 'S256', nonce: 'n' }, { DPoP: dpop }),
    ).rejects.toMatchObject({ error: 'invalid_request', error_description: expect.stringContaining('authentication_context_type') });
  });

  it('refuses an authorization request that skips PAR', async () => {
    const url = client.buildAuthorizationUrl(config, {
      redirect_uri: redirect,
      scope: 'openid',
      code_challenge: await client.calculatePKCECodeChallenge(client.randomPKCECodeVerifier()),
      code_challenge_method: 'S256',
      authentication_context_type: 'APP_AUTHENTICATION_DEFAULT',
    });
    const res = await fetch(url, { redirect: 'manual' });
    const location = res.headers.get('location');
    expect(location ? new URL(location).searchParams.get('code') : null).toBeNull();
    expect(location ? new URL(location).searchParams.get('error') : String(res.status)).toMatch(/invalid_request|400/);
  });
});

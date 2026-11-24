import { exportJWK, generateKeyPair, importJWK, type JWK } from 'jose';
import * as client from 'openid-client';
import { normaliseNricFin } from '@postwoman/contracts';
import type { Config } from '@postwoman/core';

// Singpass Login as a FAPI 2.0 relying party (ADR 0006 §6 "Login transaction"; Singpass's FAPI integration guide, read
// 2026-11-24): PAR with PKCE S256, a fresh ES256 DPoP key per login, private_key_jwt, a JWE ID token decrypted with our
// `enc` key. openid-client 6 does the protocol checks (iss, aud, exp, iat, nonce, state, PKCE, DPoP); ours are step 4.
// Nothing from the ID token is kept but the normalised NRIC or FIN, which the caller turns into MACs and drops.

export const SCOPE = 'openid user.identity';
const CONTEXT_TYPE = 'APP_AUTHENTICATION_DEFAULT';
const CONTEXT_MESSAGE = 'Open a message sent to you through Postman';
const TIMEOUT_MS = 5_000;
const PAR_BACKOFF_MS = [500, 1_000, 2_000];
const DISCOVERY_TTL_MS = 60 * 60_000;
/** Singpass's own errors that mean "try later" (ADR §6 step 1). */
const UNAVAILABLE = new Set(['server_error', 'temporarily_unavailable', 'upstream_dependency_error']);

/** What the binding cookie holds between the start and the callback (ADR §6 step 1). */
export interface Binding {
  state: string;
  nonce: string;
  codeVerifier: string;
  dpop: { privateKey: JWK; publicKey: JWK };
  linkId: string;
  exp: number;
}

export type LoginResult =
  | { kind: 'ok'; identity: string }
  /** Any check of step 4 failed: the "not sent to this account" page. */
  | { kind: 'refused' }
  /** `act` present: someone acting for another (Q-S4). */
  | { kind: 'delegated' }
  /** Singpass said try later, or didn't answer. */
  | { kind: 'unavailable' }
  /** Anything else unfinished (a cancel, a used or wrong state): "You didn't finish logging in". */
  | { kind: 'unfinished' };

export type SingpassRp = ReturnType<typeof createSingpassRp>;

export function createSingpassRp(config: Pick<Config, 'SINGPASS_ISSUER' | 'SINGPASS_CLIENT_ID' | 'SINGPASS_CLIENT_JWKS' | 'SINGPASS_ENV' | 'SINGPASS_FETCH_REWRITE' | 'APP_ORIGIN'>) {
  const redirectUri = `${config.APP_ORIGIN}/p/callback`;
  // Locally, the server's calls go where the container can reach the fake; the issuer keeps the name the browser uses.
  const [from, to] = config.SINGPASS_FETCH_REWRITE?.split('=') ?? [];
  const customFetch: client.CustomFetch = (url, options) =>
    fetch(from && to && url.startsWith(from) ? to + url.slice(from.length) : url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) } as RequestInit);

  const keys = (async () => {
    if (config.SINGPASS_CLIENT_JWKS) {
      const { keys: list } = JSON.parse(config.SINGPASS_CLIENT_JWKS) as { keys: (JWK & { status?: string })[] };
      return list;
    }
    // Local and tests: a key pair of each kind per start; the fake Singpass reads them from /.well-known/jwks.json.
    const sig = await generateKeyPair('ES256', { extractable: true });
    const enc = await generateKeyPair('ECDH-ES+A256KW', { crv: 'P-256', extractable: true });
    return [
      { ...(await exportJWK(sig.privateKey)), kid: 'local-sig', use: 'sig', alg: 'ES256', status: 'active' },
      { ...(await exportJWK(enc.privateKey)), kid: 'local-enc', use: 'enc', alg: 'ECDH-ES+A256KW', status: 'active' },
    ] as (JWK & { status?: string })[];
  })();
  const active = async (use: 'sig' | 'enc') => (await keys).find((k) => k.use === use && (k.status ?? 'active') === 'active')!;

  let discovered: { at: number; config: Promise<client.Configuration> } | null = null;
  async function rp(): Promise<client.Configuration> {
    if (!discovered || Date.now() - discovered.at > DISCOVERY_TTL_MS) {
      const at = Date.now();
      const made = (async () => {
        const sig = await active('sig');
        const options: client.DiscoveryRequestOptions = { [client.customFetch]: customFetch, ...(config.SINGPASS_ISSUER.startsWith('http:') && { execute: [client.allowInsecureRequests] }) };
        const c = await client.discovery(
          new URL(config.SINGPASS_ISSUER),
          config.SINGPASS_CLIENT_ID,
          { id_token_signed_response_alg: 'ES256' },
          client.PrivateKeyJwt({ key: (await importJWK(sig, 'ES256')) as client.CryptoKey, kid: sig.kid }),
          options,
        );
        c[client.customFetch] = customFetch;
        const enc = await active('enc');
        client.enableDecryptingResponses(c, ['A256CBC-HS512', 'A256GCM'], { key: (await importJWK(enc, enc.alg)) as client.CryptoKey, alg: enc.alg!, kid: enc.kid });
        return c;
      })();
      discovered = { at, config: made };
      made.catch(() => (discovered = null)); // a failed discovery is tried again on the next login
    }
    return discovered.config;
  }

  /** The public halves for /.well-known/jwks.json, with each key's status (ADR §6). */
  async function publicJwks() {
    return {
      // Every private member out (d for EC); only the public halves are published.
      keys: (await keys).map((k) => Object.fromEntries(Object.entries(k).filter(([name]) => !['d', 'p', 'q', 'dp', 'dq', 'qi', 'k'].includes(name)))),
    };
  }

  /** Step 1: PAR, retried on Singpass's "try later" and connection errors; null when Singpass isn't available. */
  async function start(linkId: string): Promise<{ url: URL; binding: Binding } | null> {
    const state = client.randomState();
    const nonce = client.randomNonce();
    const codeVerifier = client.randomPKCECodeVerifier();
    const pair = await generateKeyPair('ES256', { extractable: true });
    const binding: Binding = {
      state,
      nonce,
      codeVerifier,
      dpop: { privateKey: await exportJWK(pair.privateKey), publicKey: await exportJWK(pair.publicKey) },
      linkId,
      exp: Date.now() + 10 * 60_000,
    };
    for (let attempt = 0; ; attempt++) {
      try {
        const c = await rp();
        const url = await client.buildAuthorizationUrlWithPAR(
          c,
          {
            redirect_uri: redirectUri,
            scope: SCOPE,
            state,
            nonce,
            code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
            code_challenge_method: 'S256',
            authentication_context_type: CONTEXT_TYPE,
            authentication_context_message: CONTEXT_MESSAGE,
          },
          { DPoP: client.getDPoPHandle(c, pair) },
        );
        // The fake answers with endpoints under the host it was asked on; the browser needs the name it knows (local only).
        if (from && to && url.href.startsWith(to)) return { url: new URL(from + url.href.slice(to.length)), binding };
        return { url, binding };
      } catch (err) {
        const code = (err as { error?: string }).error;
        const retryable = !code || UNAVAILABLE.has(code);
        if (!retryable || attempt >= PAR_BACKOFF_MS.length) return null;
        await new Promise((r) => setTimeout(r, PAR_BACKOFF_MS[attempt]));
      }
    }
  }

  /** Steps 2 to 4 for the callback URL (with its code or error), against the opened binding. Never retried. */
  async function finish(callback: URL, binding: Binding): Promise<LoginResult> {
    const error = callback.searchParams.get('error');
    if (error) return UNAVAILABLE.has(error) ? { kind: 'unavailable' } : { kind: 'unfinished' };
    let claims: client.IDToken | undefined;
    try {
      const c = await rp();
      const pair = {
        privateKey: (await importJWK(binding.dpop.privateKey, 'ES256')) as client.CryptoKey,
        publicKey: (await importJWK(binding.dpop.publicKey, 'ES256')) as client.CryptoKey,
      };
      const tokens = await client.authorizationCodeGrant(c, callback, { pkceCodeVerifier: binding.codeVerifier, expectedState: binding.state, expectedNonce: binding.nonce, idTokenExpected: true }, undefined, {
        DPoP: client.getDPoPHandle(c, pair),
      });
      claims = tokens.claims();
    } catch (err) {
      const code = (err as { error?: string; cause?: { name?: string } }).error;
      if (code && UNAVAILABLE.has(code)) return { kind: 'unavailable' };
      if ((err as { name?: string }).name === 'TimeoutError' || (err as { cause?: { name?: string } }).cause?.name === 'TimeoutError') return { kind: 'unavailable' };
      return { kind: 'unfinished' };
    }
    if (!claims) return { kind: 'unfinished' };
    const attrs = (claims.sub_attributes ?? {}) as { account_type?: string; identity_coi?: string; identity_number?: string };
    if (claims.act !== undefined) return { kind: 'delegated' };
    const loa1 = claims.acr === 'urn:singpass:authentication:loa:1';
    const acrOk = loa1 ? config.SINGPASS_ENV !== 'production' : ['urn:singpass:authentication:loa:2', 'urn:singpass:authentication:loa:3'].includes(String(claims.acr));
    const identity = normaliseNricFin(attrs.identity_number ?? '');
    if (claims.sub_type !== 'user' || attrs.account_type !== 'standard' || attrs.identity_coi !== 'SG' || !acrOk || !identity) return { kind: 'refused' };
    return { kind: 'ok', identity };
  }

  return { start, finish, publicJwks, redirectUri };
}

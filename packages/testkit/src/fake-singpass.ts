import { createHash, randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { exportJWK, generateKeyPair, type JWK } from 'jose';
import Provider, { errors, type Account } from 'oidc-provider';

// Fake Singpass for local dev and CI (S-142, ADR 0006 §6 and §9 "Tests"). A real FAPI 2.0 authorization server
// (panva's oidc-provider) set up the way Singpass's FAPI integration guide describes, checked 2026-11-25 at
// https://docs.developer.singpass.gov.sg/docs/technical-specifications/integration-guide/ (pages 1, 3 and 4):
// - PAR required ("1. The Authorization Request"), PKCE S256 only, DPoP-bound codes and tokens, `private_key_jwt`
//   client assertions, `authentication_context_type` required (Login apps).
// - The ID token is an ES256 JWS inside a JWE, `ECDH-ES+A256KW` / `A256CBC-HS512` (the guide's sample header),
//   encrypted to the client's `enc` key from its registered JWKS ("4. Parsing the ID Token").
// - Claims: `sub` (a UUID, stable per person), `sub_type: "user"`, `acr`, `amr`, and with scope `user.identity`
//   `sub_attributes { account_type, identity_number, identity_coi }`.
// The login page is a plain form: the tester types the NRIC or FIN to log in as. `identity_number` is passed through as
// typed (Singpass also issues foreign IDs), so the relying party's own checks are what get tested.

export interface FakeSingpassClient {
  client_id: string;
  redirect_uris: string[];
  /** The relying party's public JWKS (one `sig`, one `enc` key), inline or by URL, as registered with Singpass. */
  jwks?: { keys: JWK[] };
  jwks_uri?: string;
}

export interface FakeSingpassIdentity {
  identity_number: string;
  account_type: string;
  identity_coi: string;
  acr: string;
  /** Delegation (Singpass's `act`, "currently unused"): set to log in as someone acting for another (ADR 0006 Q-S4). */
  act?: string;
}

export const LOA_2 = 'urn:singpass:authentication:loa:2';
const ACRS = ['urn:singpass:authentication:loa:1', LOA_2];

/** Singpass's `sub` is a UUID per person; here it's derived from the identity, so the same NRIC logs in as the same `sub`. */
const subFor = (identity: string) => {
  const h = createHash('sha256').update(`fake-singpass:${identity}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function formBody(req: IncomingMessage): Promise<URLSearchParams> {
  let body = '';
  for await (const chunk of req) body += chunk;
  return new URLSearchParams(body);
}

function loginPage(uid: string, clientId: string): string {
  const field = (name: string, label: string, value: string) =>
    `<p><label>${label} <input name="${name}" value="${escape(value)}"></label></p>`;
  return `<!doctype html><meta charset="utf-8"><title>Fake Singpass</title>
<h1>Fake Singpass</h1><p>Logging in to ${escape(clientId)}. Local and CI only.</p>
<form method="post" action="/interaction/${uid}/login">
${field('identity_number', 'NRIC or FIN', '')}
${field('account_type', 'Account type', 'standard')}
${field('identity_coi', 'Identity country', 'SG')}
${field('acr', 'acr', LOA_2)}
${field('act', 'Acting for (delegation, leave empty)', '')}
${field('error', 'Or end with this error (server_error, temporarily_unavailable, access_denied)', '')}
<button>Log in</button></form>`;
}

export async function createFakeSingpass({ issuer, clients }: { issuer: string; clients: FakeSingpassClient[] }) {
  const { privateKey } = await generateKeyPair('ES256', { extractable: true });
  const signing = { ...(await exportJWK(privateKey)), kid: 'fake-singpass-sig', use: 'sig', alg: 'ES256' };
  const people = new Map<string, FakeSingpassIdentity>();

  const provider = new Provider(issuer, {
    jwks: { keys: [signing] },
    cookies: { keys: [randomBytes(32).toString('hex')] },
    clients: clients.map((c) => ({
      ...c,
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'private_key_jwt',
      token_endpoint_auth_signing_alg: 'ES256',
      id_token_signed_response_alg: 'ES256',
      id_token_encrypted_response_alg: 'ECDH-ES+A256KW',
      id_token_encrypted_response_enc: 'A256CBC-HS512',
    })),
    scopes: ['openid', 'user.identity'],
    // acr and amr ride on openid, so every ID token has them as Singpass's do.
    claims: { openid: ['sub', 'sub_type', 'acr', 'amr', 'act'], 'user.identity': ['sub_attributes'] },
    // Singpass puts sub_attributes in the ID token; Login apps never call userinfo.
    conformIdTokenClaims: false,
    acrValues: ACRS,
    extraParams: {
      authentication_context_type(_ctx, value) {
        if (!value) throw new errors.InvalidRequest('authentication_context_type is required for Login apps');
      },
      authentication_context_message: null,
    },
    features: {
      fapi: { enabled: true, profile: '2.0' },
      pushedAuthorizationRequests: { enabled: true, requirePushedAuthorizationRequests: true },
      dPoP: { enabled: true },
      encryption: { enabled: true },
      devInteractions: { enabled: false },
    },
    enabledJWA: {
      idTokenEncryptionAlgValues: ['ECDH-ES+A256KW', 'ECDH-ES+A192KW', 'ECDH-ES+A128KW'],
      idTokenEncryptionEncValues: ['A256CBC-HS512', 'A256GCM'],
    },
    pkce: { required: () => true },
    // The relying party's jwks_uri is on localhost or the compose network, which oidc-provider's SSRF guard refuses. A
    // local fake fetches only the JWKS it was configured with, so the guard (a custom dispatcher) is dropped here.
    fetch: (url, init) => globalThis.fetch(url, { ...init, dispatcher: undefined } as RequestInit),
    ttl: { PushedAuthorizationRequest: 60, AuthorizationCode: 60, IdToken: 600, AccessToken: 600, Interaction: 600, Session: 600, Grant: 600 },
    interactions: { url: (_ctx, interaction) => `/interaction/${interaction.uid}` },
    async findAccount(_ctx, sub): Promise<Account | undefined> {
      const person = people.get(sub);
      if (!person) return undefined;
      const { identity_number, account_type, identity_coi } = person;
      return { accountId: sub, claims: () => ({ sub, sub_type: 'user', sub_attributes: { account_type, identity_number, identity_coi }, ...(person.act && { act: { sub: person.act } }) }) };
    },
  });
  provider.proxy = issuer.startsWith('https:');
  const oidc = provider.callback();

  async function interaction(req: IncomingMessage, res: ServerResponse) {
    const details = await provider.interactionDetails(req, res);
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(loginPage(details.uid, String(details.params.client_id)));
    }
    const form = await formBody(req);
    // A login that ends in Singpass's error redirect instead (server_error, temporarily_unavailable, or a cancel).
    const error = form.get('error');
    if (error) return provider.interactionFinished(req, res, { error, error_description: 'fake Singpass' }, { mergeWithLastSubmission: false });
    const person: FakeSingpassIdentity = {
      identity_number: form.get('identity_number') ?? '',
      account_type: form.get('account_type') || 'standard',
      identity_coi: form.get('identity_coi') || 'SG',
      acr: form.get('acr') || LOA_2,
      act: form.get('act') || undefined,
    };
    const accountId = subFor(person.identity_number);
    people.set(accountId, person);
    // Singpass shows no consent screen: grant the requested scopes with the login, in one step.
    const grant = new provider.Grant({ accountId, clientId: String(details.params.client_id) });
    grant.addOIDCScope(String(details.params.scope));
    const grantId = await grant.save();
    await provider.interactionFinished(req, res, { login: { accountId, acr: person.acr, amr: ['pwd', 'swk'] }, consent: { grantId } }, { mergeWithLastSubmission: false });
  }

  return {
    provider,
    handler(req: IncomingMessage, res: ServerResponse) {
      if (req.url?.startsWith('/interaction/')) {
        interaction(req, res).catch((err: unknown) => {
          res.writeHead(400, { 'Content-Type': 'text/plain' });
          res.end(err instanceof Error ? err.message : 'interaction failed');
        });
        return;
      }
      void oidc(req, res);
    },
  };
}

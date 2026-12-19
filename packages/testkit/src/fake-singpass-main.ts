import { createServer } from 'node:http';
import { createFakeSingpass, type FakeSingpassClient } from './fake-singpass.js';

// The fake Singpass in compose (S-142). Runs from the build-stage image, since oidc-provider is a dev dependency and
// never reaches the app image.
// FAKE_SINGPASS_ISSUER: the issuer URL, which must be the address both the browser and the relying party reach
//   (compose sets http://localhost:$SINGPASS_HOST_PORT; the default suits running this outside compose).
// FAKE_SINGPASS_CLIENT_ID, FAKE_SINGPASS_REDIRECT_URIS (comma-separated), FAKE_SINGPASS_CLIENT_JWKS_URI: the one
//   registered client. Without a JWKS URI no client is registered and only discovery answers.
const PORT = 8006;
const issuer = process.env.FAKE_SINGPASS_ISSUER || `http://localhost:${PORT}`;
const jwksUri = process.env.FAKE_SINGPASS_CLIENT_JWKS_URI;
const clients: FakeSingpassClient[] = jwksUri
  ? [{
      client_id: process.env.FAKE_SINGPASS_CLIENT_ID || 'postwoman-local',
      redirect_uris: (process.env.FAKE_SINGPASS_REDIRECT_URIS || 'http://localhost:3000/p/callback').split(','),
      jwks_uri: jwksUri,
    }]
  : [];

const { handler } = await createFakeSingpass({ issuer, clients });
const server = createServer(handler);
server.listen(PORT, () => console.log(`fake Singpass listening on :${PORT}, issuer ${issuer}, ${clients.length} client(s)`));
process.on('SIGTERM', () => server.close());

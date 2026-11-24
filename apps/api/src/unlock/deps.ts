import { fileURLToPath } from 'node:url';
import { singpass, type Config, type DbWriter, type Redis } from '@postwoman/core';
import { unlockMetric } from '../metrics.js';
import type { UnlockDeps } from './routes.js';
import { createSingpassRp } from './singpass.js';

/** The unlock routes' dependencies from config: KMS as `unlock` (Decrypt and the MAC, ADR 0006 §5), Singpass, the cookie key. */
export function unlockDeps(config: Config, db: DbWriter, redis: Redis): UnlockDeps {
  return {
    db,
    redis,
    kms: singpass.createSingpassKms(config, 'unlock'),
    rp: createSingpassRp(config),
    sessionKey: Buffer.from(config.CITIZEN_SESSION_KEY, 'base64'),
    appOrigin: config.APP_ORIGIN,
    filesOrigin: config.FILES_PUBLIC_ORIGIN,
    singpassOrigin: new URL(config.SINGPASS_ISSUER).origin,
    links: { contact: config.CONTACT_URL, terms: config.TERMS_URL, privacy: config.PRIVACY_URL },
    webDist: fileURLToPath(new URL('../../../web/dist', import.meta.url)),
    metric: (req, name, result) => unlockMetric(req.log, name, result),
  };
}

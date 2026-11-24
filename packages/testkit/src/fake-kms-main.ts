import { createFakeKms } from './fake-kms.js';

// The fake KMS in compose (S-152, ADR 0006 §9a). FAKE_KMS_SECRET: the local seed for the keys' material (any string;
// changing it makes every local message unreadable, as a lost key would). Key ARNs: FAKE_KMS_KEYS in fake-kms.ts.
const PORT = 8007;
const { server } = createFakeKms({ secret: process.env.FAKE_KMS_SECRET || undefined });
server.listen(PORT, () => console.log(`fake KMS listening on :${PORT}`));
process.on('SIGTERM', () => server.close());

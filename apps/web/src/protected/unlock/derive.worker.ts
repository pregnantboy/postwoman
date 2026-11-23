import { deriveKeys, type KdfParams } from '@postwoman/crypto-protected';

// The 600k-iteration derivation off the main thread, so the page stays responsive on a slow phone (D-023, SA-66 §6.3).
// Answers K_auth (base64url, for the server) and K_enc (a non-extractable CryptoKey, for opening the payload), or null.
self.onmessage = async (e: MessageEvent<{ password: string; kdf: KdfParams }>) => {
  try {
    self.postMessage(await deriveKeys(e.data.password, e.data.kdf));
  } catch {
    self.postMessage(null);
  }
};

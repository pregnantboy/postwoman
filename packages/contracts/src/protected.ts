// Protected email unlock (S-044, SA-66 §6.1). The id travels in the body, never a path (WAF logs keep paths, IE-59).

/** POST /api/protected/kdf. 404 `not_found`; 429 `rate_limited`. */
export interface ProtectedKdfBody {
  id: string;
}
export interface ProtectedKdf {
  kdf: { alg: 'PBKDF2-SHA256'; iterations: number; salt: string };
}

/** POST /api/protected/unlock: `key` is base64url K_auth. 403 `wrong_password` { triesLeft }; 429 `locked` or `rate_limited` { retryAt }; 404. */
export interface ProtectedUnlockBody {
  id: string;
  key: string;
}
export interface ProtectedUnlocked {
  payload: string;
}

/** Rows a protected campaign may have (D-164 Q-P2). */
export const PROTECTED_MAX_ROWS = 10_000;

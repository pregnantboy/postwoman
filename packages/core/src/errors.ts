// Typed errors that domain and app code throw; the api error middleware maps them to
// `{ code, message }`. Codes follow legacy/backend/src/core/errors/rest-api.errors.ts.
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** Per-field details for officer forms. Never sent on /v1 (legacy shape has two keys). */
    readonly fields?: { path: string; message: string }[],
    /** Officer /api only: what the page needs to word the error (J13, J4). `retryAfterSeconds` also sets Retry-After. */
    readonly extra?: {
      triesLeft?: number;
      retryAfterSeconds?: number;
      expiresAt?: number;
      currentVersion?: number;
      updatedAt?: string;
      retryAt?: number;
      used?: number;
      limit?: number;
      blockers?: unknown[];
      failed?: unknown[];
      /** already_sent: the campaign's status now. */
      status?: string;
    },
  ) {
    super(message);
  }
}

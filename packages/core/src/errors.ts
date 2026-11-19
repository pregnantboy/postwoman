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
      /** list_in_use: the scheduled or sending campaigns that use the list (SA-59 §8). */
      campaigns?: unknown[];
      /** already_sent, already_started, not_scheduled: the campaign's status now. */
      status?: string;
      /** schedule_too_far: the latest time allowed, ISO 8601 (D-155 (2)). */
      latest?: string;
    },
  ) {
    super(message);
  }
}

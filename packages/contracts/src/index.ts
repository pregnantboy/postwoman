/** Error body for every API response, officer `/api` and public `/v1` alike. */
export interface ApiErrorBody {
  code: string;
  message: string;
  /** Officer `/api` validation errors only. */
  fields?: { path: string; message: string }[];
  /** Officer `/api` only (login, J13). */
  triesLeft?: number;
  retryAfterSeconds?: number;
  expiresAt?: number;
}

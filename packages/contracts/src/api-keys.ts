// API keys (S-080, SA-61 §3.2, D-155 (4)). Shapes shared by apps/api and apps/web.

export const API_KEY_LABEL_MAX = 255; // legacy api-key.routes.ts
export const API_KEY_CONTACTS_MAX = 10;

/** GET /api/api-keys item. Expired keys stay listed until deleted (legacy). */
export interface ApiKey {
  id: number;
  label: string;
  /** The key's last 5 characters. */
  lastFive: string;
  createdAt: string;
  validUntil: string;
  /** Null shows as "Never" (D-155 (4)). */
  lastUsedAt: string | null;
  notificationContacts: string[];
}

/** POST /api/api-keys answer: the only time `key` is ever returned. */
export interface CreatedApiKey extends ApiKey {
  key: string;
}

/** POST /api/api-keys body. */
export interface CreateApiKeyBody {
  label: string;
  notificationContacts: string[];
}

/** PUT /api/api-keys/:keyId/contacts body. */
export interface ApiKeyContactsBody {
  notificationContacts: string[];
}

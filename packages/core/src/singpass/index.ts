// Singpass-verified email (ADR 0006).
export { expireMessages } from './expiry.js';
export { createSingpassKms, macOf, openMessage, sealMessage, type KmsRole, type MessageIds, type SingpassKms } from './crypto.js';

// Singpass-verified email (ADR 0006).
export { expireMessages } from './expiry.js';
export { createSingpassKms, macOf, makeCanary, openMessage, sealMessage, selfTest, type KmsRole, type MessageIds, type SingpassKms } from './crypto.js';
export { messageByLink, opens, opensRows, OPENS_PAGE, recordFirstOpen } from './opens.js';

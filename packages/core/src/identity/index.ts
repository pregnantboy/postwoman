// Public interface of the identity module. Other modules import only this file (lint rule postwoman/module-boundaries).
export { isGovSg, normaliseEmail } from './email.js';
export { OTP_ALPHABET, OTP_LENGTH, requestOtp, verifyOtp, type OtpConfig, type OtpDeps } from './otp.js';
export { ABSOLUTE_MS, createSession, deleteAllSessions, deleteSession, getSession, IDLE_MS, type Session } from './sessions.js';
export { activeUser, apiKeyOwner, loginUser, type User } from './users.js';

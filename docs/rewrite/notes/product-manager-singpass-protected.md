# Singpass-verified protected email: product plan (draft)

Owner: product-manager. Status: draft for the human. Nothing here is decided or built.
Source behaviour: password-protected email today (`legacy/frontend/src/services/crypto.service.ts`,
`legacy/backend/src/core/services/protected.service.ts`) and the v2 spec in
`docs/rewrite/notes/system-architect-wave3-protected.md` (D-023, D-024, D-049).

## 1. Why change it

A password the officer picks is often an NRIC or a date of birth. If the database leaks, those passwords can be
guessed offline, and the 5-tries lockout does nothing against that. The password also has to travel to the citizen
by another channel, which officers skip. Singpass proves who the citizen is, so there is nothing to guess and
nothing to send.

## 2. The idea

1. The officer picks "Singpass-verified email" when creating the campaign. The CSV has `recipient` and `nric` (or FIN)
   columns instead of `password`.
2. The citizen opens the link, taps "Log in with Singpass", and sees the message only if the Singpass identity
   matches the NRIC the officer entered.
3. The email in the inbox carries only a link and the recipient's name, as it does now.

## 3. The trade the human must accept

Today the browser encrypts the message and the server never sees it. With Singpass the server has to decide who may
read the message, so it must be able to decrypt it after the Singpass check. That means the server sees the content
at upload (over TLS) and stores it encrypted under an AWS KMS key. Every normal campaign already works this way,
because the server renders and sends the email. The officer-facing line "Postman never stores it" must change to
"Postman stores it encrypted and shows it only to the person you name". Say yes or no to this before any design starts.

## 4. How matching would work (for the architect to confirm)

- The server turns each NRIC into a keyed hash (HMAC with a secret from Secrets Manager or KMS) and keeps only that.
  The NRIC itself is dropped after upload. A plain hash is not enough: NRICs are a small space and could be guessed.
- After login, the server hashes the verified identity the same way and compares. A mismatch says: "This message
  wasn't sent to this Singpass account."
- Officers get an NRIC checksum check in the browser before upload, so a typo is caught before the citizen is locked out.
- Links keep working forever (D-049), which is safer now because opening one needs the right identity.

## 5. Open questions, in order of how much they could kill the idea

1. **Which identifier does Singpass give us?** If the ID token carries the NRIC, matching works as above. If it
   carries only a pseudonymous per-app identifier, there is nothing to match against without a second service
   (such as Myinfo). Singpass's developer docs name the "Parsing the ID token" page as the place to confirm this.
   I could not read that page, so this is unverified. Architect to confirm first.
2. **Can Postwoman register as a Singpass relying party, and who sponsors it?** The docs describe a client ID,
   a JWKS of public keys and the authorization code flow with OIDC and FAPI 2.0. The approval path for a government
   agency app and how long it takes are unknown. Human to find out; this can block the whole epic.
3. **Who is covered?** Citizens and PRs, and FIN holders if Singpass supports them. Anyone without Singpass cannot
   open the message. Do we keep the password type as a fallback? I would keep it, with the earlier hardening
   (KMS wrap, weak-password warning, optional expiry).
4. **What if Singpass is down?** The message is unreadable until it is back. Show a clear state, no workaround.
5. **Personal data:** NRIC in a CSV is sensitive. Agency policy and PDPA review are the human's to confirm before launch.

## 6. Proposed epic (priority and cut line not set)

| Story | Done when | Owner |
|---|---|---|
| Spike: Singpass identifier and onboarding | Architect writes down the identifier we get, the sandbox steps and the approval path | system-architect, human |
| ADR: Singpass-verified message storage and matching | Covers KMS wrap, keyed NRIC hash, key rotation, failure modes, what happens to the password type | system-architect, reviewed by infra-expert |
| Infra: KMS key, secret, Singpass egress and callback route | Documented in `docs/rewrite/infra.md`; cost and the Singpass-down case stated | infra-expert |
| Officer flow | Type picker, NRIC column, checksum check, new copy for the storage change | ux-designer |
| Citizen flow | Login with Singpass page, match, not-your-message, Singpass-down and expired-session states | ux-designer |
| Build | After the human approves approach and code start | fullstack-engineer |

## 7. Who decides what

- Human: accept section 3, pursue Singpass onboarding, keep or drop the password type, approve before any code.
- PM: log decisions, write the backlog epic once the spike answers section 5.1 and 5.2.
- Architect and infra expert review each other's work; disagreements go to the PM to settle and log.

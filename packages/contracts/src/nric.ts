// NRIC and FIN (S-143, ADR 0006 §4, D-192): one function for the officer's browser, the import and the citizen's login.
// Normalise: Unicode NFKC, remove all white space (leading, trailing and inner), upper-case. Valid iff the result
// matches ^[STFGM][0-9]{7}[A-Z]$ (S/T NRIC, F/G/M FIN).
// Format only, no checksum (D-192): the check-letter algorithm is not published (MHA issues it on application), and
// nothing here comes from memory or unofficial reverse engineering. If the official algorithm arrives, it is added to
// this function and every caller gets it. Until then a rejection here means a bad format, never a bad checksum.

const FORMAT = /^[STFGM][0-9]{7}[A-Z]$/;

/** The normalised NRIC or FIN, or null if it isn't in the NRIC/FIN format. */
export function normaliseNricFin(raw: string): string | null {
  const value = raw.normalize('NFKC').replace(/\s+/gu, '').toUpperCase();
  return FORMAT.test(value) ? value : null;
}

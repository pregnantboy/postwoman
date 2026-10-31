// Remembered test addresses (D-110 (3c)), one localStorage key per officer on this browser. Their own
// module, so sign-in and sign-out can forget them without loading the Preview and test dialog.

export const TEST_ADDRESSES_KEY = 'pw:test-to:';

/** Cleared on sign-out, timeout, a 401, and at every sign-in, so no officer sees another's (D-122 (9), D-125). */
export function forgetTestAddresses() {
  for (const key of Object.keys(localStorage)) if (key.startsWith(TEST_ADDRESSES_KEY)) localStorage.removeItem(key);
}

import { expect, it } from 'vitest';
import { addressErrors } from './TestDialog.js';

it('puts the server refusal under every field holding that address, matched after de-duplication (D-102 (10))', () => {
  const addresses = ['me@moh.gov.sg', ' Other@Example.com', 'other@example.com', 'ok@simulator.amazonses.com'];
  const to = ['me@moh.gov.sg', 'other@example.com', 'ok@simulator.amazonses.com']; // as the dialog sends it
  const message = "This test environment can't send to this address. Use an address on its allowlist.";
  expect(addressErrors(addresses, to, [{ path: 'body.to.1', message }, { path: 'body.rowNo', message: 'x' }])).toEqual({ 1: message, 2: message });
  expect(addressErrors(addresses, to, [])).toEqual({});
});

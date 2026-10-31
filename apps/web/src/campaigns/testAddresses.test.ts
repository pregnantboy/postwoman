// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { forgetTestAddresses, TEST_ADDRESSES_KEY } from './testAddresses.js';

it('forgets every officer’s remembered test addresses and nothing else (D-122 (9))', () => {
  localStorage.setItem(`${TEST_ADDRESSES_KEY}1`, '["a@moh.gov.sg"]');
  localStorage.setItem(`${TEST_ADDRESSES_KEY}2`, '["b@moh.gov.sg"]');
  localStorage.setItem('other', 'kept');
  forgetTestAddresses();
  expect(Object.keys(localStorage)).toEqual(['other']);
  forgetTestAddresses(); // nothing stored: fine
});

import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { STAMPS, stampFor } from './CampaignStamp.js';

it('gives a campaign the same stamp every time, uses all 12, and each has its art', () => {
  expect(stampFor(41)).toBe(stampFor(41));
  expect(stampFor(41)).not.toBe(stampFor(42));
  expect(new Set(Array.from({ length: 12 }, (_, i) => stampFor(1000 + i)))).toEqual(new Set(STAMPS));
  for (const name of STAMPS) expect(existsSync(new URL(`../assets/stamps/${name}.svg`, import.meta.url)), name).toBe(true);
});

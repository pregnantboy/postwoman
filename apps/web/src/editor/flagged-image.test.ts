// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { flaggedImage } from './flagged-image.js';

describe('flaggedImage (S-033, D-134 (4), D-140 (3))', () => {
  it('flags a foreign host, and a src that is not a web address', () => {
    expect(flaggedImage(document, 'https://evil.example/a.png')?.getAttribute('aria-label')).toBe('Image from evil.example, not allowed');
    expect(flaggedImage(document, 'data:image/png;base64,AA')?.textContent).toBe('Image without a web address');
  });
  it('leaves allowed, field-only and empty srcs alone, as the blocker does', () => {
    // A {{photo|x}} src is the fallback_in_attribute blocker's instead (D-160 (2)).
    for (const src of ['https://file.go.gov.sg/a.png', '{{photo}}', '{{photo|x}}', '', '   ']) expect(flaggedImage(document, src)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { imageSrcs } from './images.js';

describe('imageSrcs (S-033, SA-47 I4)', () => {
  it('reads each src as the browser does: entities decoded, trimmed, any case', () => {
    expect(imageSrcs('<p>x</p><img src="https&#58;//evil.example/p.png"><IMG SRC=" https://file.for.sg/a.png "><img alt="none"><img src="https://x.example/s.png" />')).toEqual([
      'https://evil.example/p.png',
      'https://file.for.sg/a.png',
      '',
      'https://x.example/s.png',
    ]);
  });
});

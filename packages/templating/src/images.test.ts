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
  it('reads a repeated src in both orders, since clients differ on which wins (SA-48)', () => {
    expect(imageSrcs('<img src="https://evil.example/p.png" src="https://file.go.gov.sg/a.png">')).toEqual(['https://evil.example/p.png', 'https://file.go.gov.sg/a.png']);
    expect(imageSrcs('<img src="https://file.go.gov.sg/a.png" src="https://evil.example/p.png">')).toEqual(['https://file.go.gov.sg/a.png', 'https://evil.example/p.png']);
  });
});

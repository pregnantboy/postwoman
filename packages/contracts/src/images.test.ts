import { describe, expect, it } from 'vitest';
import { IMAGE_HOSTS, imageSrcProblem, isAllowedImageSrc } from './images.js';

// SA-47 §7 test matrix (D-134 (3), (4)).
const RULE = 'Images can only come from file.go.gov.sg, file.for.sg, file.for.edu.sg, postman.gov.sg or api.postman.gov.sg, at an address starting with https://.';
const NOT_WEB = `Replace an image that isn't a web address. ${RULE}`;

describe('isAllowedImageSrc and imageSrcProblem (S-033)', () => {
  it.each(IMAGE_HOSTS)('allows https://%s', (host) => {
    expect(isAllowedImageSrc(`https://${host}/p.png`)).toBe(true);
    expect(imageSrcProblem(`https://${host}/p.png`)).toBeNull();
  });

  it.each<[string, boolean, string | null]>([
    ['https://file.go.gov.sg:443/p.png', true, null], // URL.host drops the default port, as the CSP does
    ['https://FILE.GO.GOV.SG/p.png', true, null],
    ['cid:logo', true, null],
    ['{{photo}}', true, null],
    ['{{ photo }}', true, null],
    ['https://evil.example/p.png', false, `Replace the image from evil.example. ${RULE}`],
    ['https://x.file.go.gov.sg/p.png', false, `Replace the image from x.file.go.gov.sg. ${RULE}`],
    ['https://file.go.gov.sg:8443/p.png', false, `Replace the image from file.go.gov.sg:8443. ${RULE}`],
    ['https://file.go.gov.sg@evil.example/p.png', false, `Replace the image from evil.example. ${RULE}`],
    ['https://file.go.gov.sg.evil.example/p.png', false, `Replace the image from file.go.gov.sg.evil.example. ${RULE}`],
    ['http://file.go.gov.sg/p.png', false, 'Enter the full image address, starting with https://.'],
    ['http://evil.example/p.png', false, `Replace the image from evil.example. ${RULE}`],
    ['//evil.example/p.png', false, NOT_WEB],
    ['/p.png', false, NOT_WEB],
    ['../p.png', false, NOT_WEB],
    ['data:image/png;base64,iVBO', false, NOT_WEB],
    ['mailto:a@b.sg', false, NOT_WEB],
    ['', false, NOT_WEB],
    ['{{photo}}x', false, NOT_WEB],
    // D-160 (2): a {{field|fallback}} src is the fallback_in_attribute blocker's, not an image problem.
    ['{{photo|https://file.go.gov.sg/p.png}}', true, null],
    ['{{photo|"x}}', false, NOT_WEB],
    ['{{photo|<x}}', false, NOT_WEB],
    ['{{photo|`x}}', false, NOT_WEB],
    ['{{photo|{x}}', false, NOT_WEB],
  ])('%j: allowed %s', (src, allowed, problem) => {
    expect(isAllowedImageSrc(src)).toBe(allowed);
    expect(imageSrcProblem(src)).toBe(problem);
  });

  it('the renderer turns the field exception off: a filled field is judged as a URL', () => {
    expect(isAllowedImageSrc('{{photo}}', { field: false })).toBe(false);
    expect(isAllowedImageSrc('{{photo|https://file.go.gov.sg/p.png}}', { field: false })).toBe(false);
    expect(isAllowedImageSrc('cid:logo', { field: false })).toBe(true);
    expect(isAllowedImageSrc('https://file.for.sg/p.png', { field: false })).toBe(true);
  });
});

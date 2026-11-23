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

  it('S-138: an uploaded image is exactly <filesOrigin>/images/<uuid>.<png|jpg|gif> (SA-67 §6.1, M18)', () => {
    const id = '0b6f2a4e-8c1d-4f3a-9e2b-7d5c6a1b2c3d';
    for (const filesOrigin of ['https://files.postman.gov.sg', 'http://localhost:8333/attachments']) {
      for (const ext of ['png', 'jpg', 'gif']) {
        expect(isAllowedImageSrc(`${filesOrigin}/images/${id}.${ext}`, { filesOrigin }), ext).toBe(true);
        expect(isAllowedImageSrc(`${filesOrigin}/images/${id}.${ext}`, { field: false, filesOrigin })).toBe(true);
      }
      for (const bad of [
        `${filesOrigin}/files/${id}`, // an attachment key is never an image
        `${filesOrigin}/images/${id}.svg`,
        `${filesOrigin}/images/${id}.png?x=1`,
        `${filesOrigin}/images/${id}.png#x`,
        `${filesOrigin}/images/../files/${id}.png`,
        `${filesOrigin}/images/${id.toUpperCase()}.png`,
        `${filesOrigin}/images/x/${id}.png`,
        `${filesOrigin}/other/${id}.png`,
        `${filesOrigin}.evil.example/images/${id}.png`,
        `${filesOrigin}@evil.example/images/${id}.png`,
        // The string judged must be the one fetched (SA-67 §6.1): the URL parser rewrites these.
        `${filesOrigin}/images/${id.slice(0, 4)}\t${id.slice(4)}.png`,
        `${filesOrigin}\\images/${id}.png`,
        `${filesOrigin}/images/%2e%2e/${id}.png`,
      ]) {
        expect(isAllowedImageSrc(bad, { filesOrigin }), bad).toBe(false);
        expect(imageSrcProblem(bad, filesOrigin), bad).not.toBeNull();
      }
    }
    // Without the setting, no upload passes.
    expect(isAllowedImageSrc(`https://files.postman.gov.sg/images/${id}.png`)).toBe(false);
    expect(imageSrcProblem(`https://files.postman.gov.sg/images/${id}.png`, 'https://files.postman.gov.sg')).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { frameCsp, letter, sanitiseUnlocked } from './unlock.js';

// The unlock frame's content (D-165, SA-66 §6.3, M12).
const files = 'https://files.postman.gov.sg';
const uploaded = `${files}/images/3f2504e0-4f89-41d3-9a0c-0305e82c3301.png`;

describe('sanitiseUnlocked', () => {
  it('drops scripts, handlers, forms, javascript: links and every image not on an allowed host or uploaded', () => {
    const out = sanitiseUnlocked(
      `<p>Pay</p><script>x()</script><img src="x" onerror="x()"><form action="/x"><input></form><a href="javascript:x()">j</a>` +
        `<img src="/api/campaigns"><img src="https://evil.example/p.png"><img src="https://file.go.gov.sg/a.png"><img src="${uploaded}">`,
      files,
    );
    expect(out).toBe(
      `<p>Pay</p>x()<a href="" target="_blank" rel="noopener noreferrer">j</a><img src="https://file.go.gov.sg/a.png"><img src="${uploaded}">`,
    );
  });

  it('every link opens a new tab with no opener or referrer, whatever it said', () => {
    expect(sanitiseUnlocked('<a href="https://www.gov.sg" target="_self" title="Go">gov.sg</a>')).toBe(
      '<a href="https://www.gov.sg" title="Go" target="_blank" rel="noopener noreferrer">gov.sg</a>',
    );
  });

  it('an uploaded image needs filesOrigin', () => expect(sanitiseUnlocked(`<img src="${uploaded}">`)).toBe(''));
});

describe('the frame policy and page', () => {
  it("allows images from the hosts, uploads and the crest path only; no 'self'", () => {
    const csp = frameCsp('https://postman.example.gov.sg', files);
    expect(csp).toBe(
      `default-src 'none'; img-src https://file.go.gov.sg https://file.for.sg https://file.for.edu.sg https://postman.gov.sg https://api.postman.gov.sg ${files}/ https://postman.example.gov.sg/email/; style-src 'unsafe-inline'`,
    );
    expect(csp).not.toContain("'self'");
  });
  it('the policy comes first in the head, before any content', () => {
    const page = letter('<p>x</p>', 'https://a.example', "default-src 'none'");
    expect(page.indexOf('Content-Security-Policy')).toBeLessThan(page.indexOf('<style>'));
    expect(page).toContain(`content="default-src 'none'"`);
  });
  it('names no serif font, like the emails (S-172)', () => expect(letter('<h1>x</h1>', 'https://a.example', "default-src 'none'")).not.toMatch(/(?<!sans-)serif/));
});

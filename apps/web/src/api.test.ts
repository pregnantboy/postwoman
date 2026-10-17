import { describe, expect, it } from 'vitest';
import { safeNext } from './api.js';

const ORIGIN = 'https://postwoman.example';

describe('safeNext (401 → login keeps the page, S-011, SA F20)', () => {
  it.each(['/', '/campaigns/1?tab=report', '/a//b', '/x#h'])('keeps %s', (next) => {
    expect(safeNext(next, ORIGIN)).toBe(next);
  });

  it.each([
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example', // URL parsing strips the tab: //evil.example
    '/\n/evil.example',
    '/\r\n/evil.example',
    ' //evil.example',
    'https://evil.example',
    'javascript:alert(1)',
    '',
    null,
    undefined,
  ])('drops %j', (next) => {
    expect(safeNext(next, ORIGIN)).toBe('/');
  });

  it('decoded from the query string too', () => {
    const next = new URLSearchParams('next=/%09/evil.example').get('next');
    expect(safeNext(next, ORIGIN)).toBe('/');
  });
});

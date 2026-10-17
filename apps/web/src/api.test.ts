import { describe, expect, it } from 'vitest';
import { safeNext } from './api.js';

describe('safeNext (401 → login keeps the page, S-011)', () => {
  it.each(['/', '/campaigns/1?tab=report', '/a//b'])('keeps %s', (next) => {
    expect(safeNext(next)).toBe(next);
  });

  it.each(['//evil.example', '/\\evil.example', 'https://evil.example', 'javascript:alert(1)', '', null, undefined])('drops %s', (next) => {
    expect(safeNext(next)).toBe('/');
  });
});

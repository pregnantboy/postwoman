import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// D-165, infra.md §1.5 (7): the unlock frame's sandbox is exactly this, so allow-scripts, allow-forms or top navigation can
// never creep in; allow-same-origin is only for reading its height.
describe('unlock frame sandbox', () => {
  it('is exactly allow-same-origin allow-popups allow-popups-to-escape-sandbox', () => {
    const html = readFileSync(new URL('../../../unlock.html', import.meta.url), 'utf8');
    const frames = [...html.matchAll(/<iframe\b[^>]*>/g)].map((m) => m[0]);
    expect(frames).toHaveLength(1);
    expect(/\ssandbox="([^"]*)"/.exec(frames[0]!)?.[1]).toBe('allow-same-origin allow-popups allow-popups-to-escape-sandbox');
  });
});

import { describe, expect, it } from 'vitest';
import { renderUnlockPage, type Assets, type UnlockState } from './pages.js';

// S-154 (UX-73): the postie's pose per state, decoration only.
const assets: Assets = {
  css: '/p/assets/page.css',
  links: { contact: 'c', terms: 't', privacy: 'p' },
  postie: { wave: '/p/assets/postie-wave.svg', waveStill: '/p/assets/postie-wave-still.svg', puzzled: '/p/assets/postie-puzzled.svg', rest: '/p/assets/postie-rest.svg' },
};
const art = (state: UnlockState) => /<div class="un__art" aria-hidden="true">(.*?)<\/div>/s.exec(renderUnlockPage({ state, id: 'x' }, assets))?.[1] ?? null;

describe('the postie on the citizen pages (S-154)', () => {
  it('waves on login and test, animated only where motion is welcome, the still twin otherwise', () => {
    for (const s of ['login', 'test'] as const) {
      expect(art(s)).toBe(
        '<picture><source srcset="/p/assets/postie-wave.svg" media="(prefers-reduced-motion: no-preference)"><img src="/p/assets/postie-wave-still.svg" alt="" width="160" height="200"></picture>',
      );
    }
  });

  it('is puzzled or resting on the other states, and absent from the message', () => {
    for (const s of ['notsent', 'delegated', 'unfinished', 'cantopen'] as const) expect(art(s)).toContain('postie-puzzled.svg');
    for (const s of ['expired', 'down', 'rate', 'timeout'] as const) expect(art(s)).toContain('postie-rest.svg');
    expect(art('message')).toBeNull();
  });
});

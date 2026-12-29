// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { between, takeApart } from './move.js';

const POSES = ['lean', 'parcel', 'index', 'computer'] as const;
const files = import.meta.glob<string>('../assets/postie/*.svg', { query: '?raw', import: 'default', eager: true });
const parts = (pose: string) => takeApart(files[`../assets/postie/${pose}.svg`]!);
const shapes = (e: Element) => [...e.querySelectorAll('path, circle, rect')].filter((s) => !s.closest('[visibility="hidden"], [opacity="0"]')).map((s) => ['d', 'cx', 'cy'].map((k) => s.getAttribute(k)?.replace(/-?\d*\.?\d+/g, (n) => String(Number(n)))).join('|'));

// A redrawn pose that leaves the shared figure would make the move throw or tear: this is where it shows.
it.each(POSES)('%s comes apart into the same figure', (pose) => {
  const p = parts(pose);
  expect(p.head.children.length).toBe(18);
  expect(p.head.querySelectorAll('[data-mouth]')).toHaveLength(1);
  expect(p.body.length).toBe(parts('lean').body.length);
  expect(p.front.length > 0).toBe(pose !== 'lean');
  expect(!!p.hand).toBe(pose === 'parcel');
});

it.each(POSES.flatMap((a) => POSES.filter((b) => b !== a).map((b) => [a, b] as const)))('%s to %s starts as one and ends as the other', (a, b) => {
  const [from, to] = [parts(a), parts(b)];
  for (const part of ['head', 'left', 'right'] as const) {
    const frames: ((t: number, time: number) => void)[] = [];
    const moving = between(from[part], to[part], frames);
    for (const [t, want] of [[0, from], [1, to]] as const) {
      frames.forEach((f) => f(t, t));
      expect(shapes(moving), `${part} at ${t}`).toEqual(shapes(want[part]));
    }
  }
});

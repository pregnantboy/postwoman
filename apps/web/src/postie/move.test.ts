// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { between, boxOf, scene, takeApart } from './move.js';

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

it('the box and the drawer are drawn alike where one turns into the other', () => {
  const [parcel, index] = [boxOf('parcel', parts('parcel')), boxOf('index', parts('index'))];
  const skeleton = (e: Element) => [...e.querySelectorAll('path'), ...(e.tagName === 'path' ? [e] : [])].map((p) => p.getAttribute('d')!.replace(/-?\d*\.?\d+/g, '#'));
  expect(skeleton(parcel.face)).toEqual(skeleton(index.face));
  expect(skeleton(parcel.shade)).toEqual(skeleton(index.shade));
  expect([parcel.folders.length, parcel.lid.back.length, parcel.lid.front.length]).toEqual([0, 2, 2]);
  expect([index.folders.length, index.lid.back.length]).toEqual([7, 0]);
});

it.each(POSES.flatMap((a) => POSES.map((b) => [a, b] as const)))('%s to %s draws every frame', (a, b) => {
  const { world, frames } = scene(a, b, parts(a), parts(b));
  for (const t of [0, 0.3, 0.5, 0.7, 1]) {
    frames.forEach((f) => f(t, t));
    expect(world.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
  }
});

// The postie changes pose between the bar's tabs (move.ts). This half is in the home JS, so it only notes where he stood
// and hands over: a page says when it goes and when it comes, both in one commit, before anything is painted.

export type Pose = 'lean' | 'parcel' | 'index' | 'computer';
/** Where he stands, in page pixels. `edge`: the line he stands behind, which hides anything lower. */
export interface Spot {
  el: HTMLElement;
  pose: Pose;
  box: { left: number; top: number; width: number; height: number };
  edge: number;
}
/** Starts a move and gives back what ends it early; nothing if a drawing isn't ready. */
type Mover = (from: Spot, to: Spot) => (() => void) | undefined;

let mover: Mover | undefined;
let from: Spot | undefined;
let end: (() => void) | undefined;

export const setMover = (m: Mover) => {
  mover = m;
};

/** Finish a move at once: the page he is on changed its layout. */
export const settle = () => {
  end?.();
  end = undefined;
};

function find(page: HTMLElement): Spot | undefined {
  const el = page.querySelector<HTMLElement>('[data-pose]');
  const r = el?.getBoundingClientRect();
  if (!el || !r?.width) return; // none here, or hidden at this width
  const body = page.querySelector('.stock__body')?.getBoundingClientRect().top ?? Infinity;
  return {
    el,
    pose: el.dataset.pose as Pose,
    box: { left: r.left + scrollX, top: r.top + scrollY, width: r.width, height: r.height },
    edge: Math.min(r.bottom, body) + scrollY,
  };
}

/** A page is about to go. If no other page comes in the same commit, he is forgotten. */
export function leave(page: HTMLElement) {
  if (!mover) return;
  from = find(page);
  queueMicrotask(() => {
    if (!from) return;
    from = undefined;
    settle();
  });
}

/** A page has come. Never waits: with nothing ready he is simply there. */
export function arrive(page: HTMLElement) {
  const was = from;
  from = undefined;
  if (was && page.contains(was.el)) return; // StrictMode runs effects twice on one page
  settle();
  if (!was || !mover || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const to = find(page);
  if (to) end = mover(was, to);
}

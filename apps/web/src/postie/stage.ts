// The postie changes pose between the bar's tabs (move.ts). This half is in the home JS, so it only knows where he stands
// and says when he goes: a page tells it when it leaves, when it comes and when its layout changed, before any paint.
// He is never dropped half way: another place while he moves turns him round, or he goes on to it from where he was going.

export type Pose = 'lean' | 'parcel' | 'index' | 'computer';
/** Where he stands, in page pixels. `edge`: the line he stands behind, which hides anything lower. */
export interface Spot {
  el: HTMLElement;
  pose: Pose;
  box: { left: number; top: number; width: number; height: number };
  edge: number;
}
export interface Move {
  /** Finish now. */
  end(): void;
  /** Go back to where he came from. */
  turn(): void;
  /** Get there sooner: he is wanted elsewhere. */
  hurry(): void;
}
/** Starts a move; nothing if a drawing isn't ready. */
type Mover = (from: Spot, to: Spot, done: () => void) => Move | undefined;

let mover: Mover | undefined;
let here: Spot | undefined;
let left: Spot | undefined;
let move: (Move & { from: Spot; to: Spot }) | undefined;
let next: Spot | undefined;

export function setMover(m: Mover) {
  mover = m;
  // His places are in pixels, so none of them hold in a window of another size.
  addEventListener('resize', () => {
    settle();
    here = undefined;
  });
}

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
const near = (a: number, b: number) => Math.abs(a - b) < 1;
const same = (a: Spot, b: Spot) =>
  a.pose === b.pose && near(a.edge, b.edge) && near(a.box.left, b.box.left) && near(a.box.top, b.box.top) && near(a.box.width, b.box.width);

function start(from: Spot, to: Spot) {
  const m = same(from, to) ? undefined : mover?.(from, to, done);
  move = m && { ...m, from, to };
  to.el.style.visibility = m ? 'hidden' : '';
}
function done() {
  const at = move!.to;
  move = undefined;
  at.el.style.visibility = '';
  const on = next;
  next = undefined;
  if (on) start(at, on);
}
function go(from: Spot, to: Spot) {
  if (!mover || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!move) return start(from, to);
  move.to.el.style.visibility = '';
  to.el.style.visibility = 'hidden';
  if (same(to, move.from)) {
    next = undefined;
    move = { ...move, from: move.to, to };
    move.turn();
  } else if (same(to, move.to)) {
    next = undefined;
    move.to = to;
  } else {
    next = to;
    move.hurry();
  }
}
function settle() {
  if (next) next.el.style.visibility = '';
  next = undefined;
  move?.end();
}
/** A page is about to go. If no other page comes in the same commit, he is forgotten. */
export function leave(page: HTMLElement) {
  left = find(page);
  queueMicrotask(() => {
    if (!left) return;
    left = here = undefined;
    settle();
  });
}

/** A page has come. Never waits: with nothing ready he is simply there. */
export function arrive(page: HTMLElement) {
  const was = left;
  left = undefined;
  if (was && page.contains(was.el)) return; // StrictMode runs effects twice on one page
  here = find(page);
  if (was && here) go(was, here);
  else settle();
}

/** The page was drawn again. `turned`: it went between its full and its usual layout, so he goes to his new place. */
export function follow(page: HTMLElement, turned: boolean) {
  const was = here;
  here = find(page);
  if (!was || !here) return settle();
  if (!same(was, here) && (move || turned)) go(was, here);
}

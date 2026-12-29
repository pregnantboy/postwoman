import { setMover, type Pose, type Spot } from './stage.js';

// The postie going from one tab's drawing to the next. Every pose is drawn on the same figure (same body, head and arm
// joints, in the same units), so a finished drawing comes apart into parts and the numbers between two of them can slide:
// his head turns, his arms swing, and the furniture goes down or comes up behind the field's edge. The drawings stay
// files; this reads the ones warm.ts already got. Its own chunk, never in the home JS.

const MOVE_MS = 500;
const NS = 'http://www.w3.org/2000/svg';

/** How far down its furniture goes to be out of sight, as a part of the drawing's height. */
const SINK: Record<Pose, number> = { lean: 0, parcel: 0.56, index: 0.56, computer: 0.86 };
/** He stands behind these; at the computer he sits in front of the machine and behind the keyboard. */
const inBox = (pose: Pose) => pose === 'parcel' || pose === 'index';

export interface Parts {
  svg: SVGElement;
  viewBox: [number, number, number, number];
  defs: Element[];
  /** The whole figure's lean, in degrees about (80, 140). */
  tilt: number;
  /** How much lower he stands than in the other drawings. */
  drop: number;
  back: Element[];
  body: Element[];
  head: Element;
  left: Element;
  right: Element;
  front: Element[];
  /** A hand laid over the furniture, drawn apart from its arm. */
  hand: Element | undefined;
}

const group = (...kids: Element[]) => {
  const g = document.createElementNS(NS, 'g');
  g.append(...kids);
  return g;
};
const copies = (els: Element[]) => els.map((e) => e.cloneNode(true) as Element);
const isDef = (e: Element) => e.tagName === 'defs' || e.tagName === 'clipPath';
const transform = (e: Element) => e.getAttribute('transform') ?? '';

/** Take a drawing apart. Throws if it isn't drawn on the shared figure (move.test.ts checks every pose). */
export function takeApart(source: string): Parts {
  const svg = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement as unknown as SVGElement;
  const defs = [...svg.querySelectorAll('defs, clipPath')].filter((e) => !e.parentElement?.closest('defs'));
  let kids = [...svg.children].filter((e) => !isDef(e));
  const inside = (e: Element) => [...e.children].filter((c) => !isDef(c));

  // Leaning: body and head share a turned group. In the parcel: all of him is in a lowered one, and his hand comes last.
  let tilt = 0;
  let drop = 0;
  let hand: Element | undefined;
  const lean = /^rotate\((\S+) 80 140\)$/.exec(kids[0] ? transform(kids[0]) : '');
  if (lean) {
    tilt = Number(lean[1]);
    kids = [...inside(kids[0]!), ...kids.slice(1)];
  }
  const own = kids.findIndex((e) => /^translate\(0 \S+\)$/.test(transform(e)));
  if (own >= 0) {
    drop = Number(/^translate\(0 (\S+)\)$/.exec(transform(kids[own]!))![1]);
    hand = kids.pop();
    kids.splice(own, 1, ...inside(kids[own]!));
  }

  const back: Element[] = [];
  const body: Element[] = [];
  const front: Element[] = [];
  let head: Element | undefined;
  let left: Element | undefined;
  let right: Element | undefined;
  for (const e of kids) {
    const arm = /^translate\((\S+) \S+\)$/.exec(transform(e));
    if (arm) {
      if (Number(arm[1]) > 80) right = e;
      else left = e;
    } else if (/rotate\(\S+ 80 92\)$/.test(transform(e))) head = e;
    else if (head) front.push(e);
    else if (body.length || e.querySelector('path')?.getAttribute('d')?.startsWith('M53 114')) body.push(e);
    else back.push(e);
  }
  if (!head || !left || !right || !body.length) throw new Error('Not drawn on the shared figure');

  // What a hand holds is inside its forearm: it fades, it doesn't turn into what the other hand holds.
  for (const arm of [left, right])
    for (const e of arm.querySelectorAll(':scope g[transform^="translate"] g[transform^="translate"]')) e.setAttribute('data-held', '');
  // The mouth is one shape, or two when it's open. As one group, the rest of the head lines up by number.
  const face = [...head.children];
  const shapes = face.length - 17;
  const mouth = face.slice(face.length - 5 - shapes, face.length - 5);
  const g = group();
  g.setAttribute('data-mouth', '');
  mouth[0]!.before(g);
  g.append(...mouth);

  return { svg, viewBox: svg.getAttribute('viewBox')!.split(' ').map(Number) as Parts['viewBox'], defs, tilt, drop, back, body, head, left, right, front, hand };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const NUMBER = /-?\d*\.?\d+/g;

/** Sets one frame: `t` is eased, `time` isn't. */
type Frame = (t: number, time: number) => void;

/** One part on its way from `a` to `b`: numbers slide where the two are drawn alike, and what only one has fades. */
export function between(a: Element, b: Element, frames: Frame[]): Element {
  const out = b.cloneNode(false) as Element;
  for (const name of ['d', 'transform', 'cx', 'cy']) {
    const x = a.getAttribute(name);
    const y = b.getAttribute(name);
    if (x === null || y === null || x === y || x.replace(NUMBER, '#') !== y.replace(NUMBER, '#')) continue;
    const start = x.match(NUMBER)!.map(Number);
    const stop = y.match(NUMBER)!.map(Number);
    const words = y.split(NUMBER);
    frames.push((t) => out.setAttribute(name, words.map((w, i) => (i < stop.length ? w + lerp(start[i]!, stop[i]!, t).toFixed(2) : w)).join('')));
  }
  const add = (e: Element, name: string, value: (t: number) => string) => {
    const g = group(e.cloneNode(true) as Element);
    out.append(g);
    frames.push((t) => g.setAttribute(name, value(t)));
  };
  if (b.hasAttribute('data-mouth')) {
    add(a, 'visibility', (t) => (t < 0.5 ? 'visible' : 'hidden'));
    add(b, 'visibility', (t) => (t < 0.5 ? 'hidden' : 'visible'));
    return out;
  }
  for (let i = 0; i < Math.max(a.children.length, b.children.length); i++) {
    const x = a.children[i];
    const y = b.children[i];
    if (x && y && x.tagName === y.tagName && !y.hasAttribute('data-held')) out.append(between(x, y, frames));
    else {
      if (x) add(x, 'opacity', (t) => String(clamp(1 - t * 2.5)));
      if (y) add(y, 'opacity', (t) => String(clamp(t * 2.5 - 1.5)));
    }
  }
  return out;
}

/** The drawing's own units on the page: `x`, `y` is where its (0, 0) falls. It sits at the middle of its box's foot. */
function place({ box }: Spot, { viewBox: [vx, vy, vw, vh] }: Parts) {
  const scale = Math.min(box.width / vw, box.height / vh);
  const left = box.left + (box.width - vw * scale) / 2;
  const top = box.top + box.height - vh * scale;
  return { scale, left, top, width: vw * scale, height: vh * scale, x: left - vx * scale, y: top - vy * scale };
}
type Place = ReturnType<typeof place>;

/** Decoration laid over the page, under any dialog. */
function overlay<E extends HTMLElement | SVGElement>(el: E, left: number, top: number, width: number, height: number): E {
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('data-postie-move', '');
  Object.assign(el.style, { position: 'absolute', left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, pointerEvents: 'none', zIndex: '5' });
  document.body.append(el);
  return el;
}

function changePose(from: Spot, to: Spot, a: Parts, b: Parts, done: () => void) {
  const A = place(from, a);
  const B = place(to, b);
  const frames: Frame[] = [];
  const world = group();
  const put = (e: Element) => {
    world.append(e);
    return e;
  };

  const furniture = (els: Element[], P: Place, pose: Pose, leaving: boolean) => {
    if (!els.length) return;
    const g = put(group(...copies(els)));
    const sink = SINK[pose] * P.height;
    frames.push((t) => g.setAttribute('transform', `translate(${P.x} ${P.y + (leaving ? t : 1 - t) * sink}) scale(${P.scale})`));
  };
  const fronts = (which: (pose: Pose) => boolean) => {
    if (which(from.pose)) furniture(a.front, A, from.pose, true);
    if (which(to.pose)) furniture(b.front, B, to.pose, false);
  };
  // From box to box he goes down with one and comes up with the other.
  const dip = inBox(from.pose) && inBox(to.pose) ? 0.3 * B.height : 0;
  const ofHim = (e: Element) => {
    const g = put(group(e));
    frames.push((t) => {
      const y = lerp(A.y + a.drop * A.scale, B.y + b.drop * B.scale, t) + Math.sin(t * Math.PI) * dip;
      g.setAttribute('transform', `translate(${lerp(A.x, B.x, t)} ${y}) scale(${lerp(A.scale, B.scale, t)})`);
    });
    return g;
  };

  furniture(a.back, A, from.pose, true);
  furniture(b.back, B, to.pose, false);
  const head = group(between(a.head, b.head, frames));
  const nod = to.pose === 'lean' ? -5 : 5;
  frames.push((_, time) => head.setAttribute('transform', `rotate(${Math.sin(time * Math.PI) * nod} 80 92)`));
  const trunk = group(...copies(b.body), head);
  frames.push((t) => trunk.setAttribute('transform', `rotate(${lerp(a.tilt, b.tilt, t)} 80 140)`));
  const him = ofHim(trunk);
  fronts((pose) => !inBox(pose));
  const left = ofHim(between(a.left, b.left, frames));
  fronts(inBox);
  ofHim(between(a.right, b.right, frames));
  for (const [parts, P, shown] of [[a, A, (t: number) => 1 - t * 6], [b, B, (t: number) => t * 6 - 5]] as const) {
    if (!parts.hand) continue;
    const g = put(group(...copies([parts.hand])));
    g.setAttribute('transform', `translate(${P.x} ${P.y}) scale(${P.scale})`);
    frames.push((t) => g.setAttribute('opacity', String(clamp(shown(t)))));
  }

  // Leaning, his left hand is over his right; in the parcel that arm is behind him. The order swaps half way.
  const usual = [...world.children];
  const rest = usual.filter((e) => e !== left);
  const order = { index: usual, computer: usual, lean: [...rest, left], parcel: rest.flatMap((e) => (e === him ? [left, him] : [e])) };
  let now = usual;
  frames.push((t) => {
    const want = order[t < 0.5 ? from.pose : to.pose];
    if (want !== now) world.append(...want);
    now = want;
  });

  // One canvas over both places, cut along the edge he stands behind. The pad leaves room for the shadows.
  const pad = 40;
  const x = Math.min(A.left, B.left) - pad;
  const y = Math.min(A.top, B.top) - pad;
  // No wider than the window, so a drawing near its side doesn't make the page scroll.
  const width = Math.min(Math.max(A.left + A.width, B.left + B.width) + pad, document.documentElement.clientWidth) - x;
  const height = Math.max(from.edge, to.edge) - y;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `${x} ${y} ${width} ${height}`);
  svg.append(...copies([...a.defs, ...b.defs]), world);
  const draw = (time: number) => {
    const t = ease(time);
    for (const frame of frames) frame(t, time);
  };
  draw(0);
  overlay(svg, x, y, width, height);

  let id = 0;
  let start: number | undefined;
  const end = () => {
    cancelAnimationFrame(id);
    svg.remove();
    done();
  };
  const step = (at: number) => {
    start ??= at;
    const time = (at - start) / MOVE_MS;
    if (time >= 1) return end();
    draw(time);
    id = requestAnimationFrame(step);
  };
  id = requestAnimationFrame(step);
  return end;
}

/** Where the two places share no edge (a full empty page, a phone) he goes down in one and comes up in the other. */
function duck(from: Spot, to: Spot, a: Parts, b: Parts, done: () => void) {
  const make = (spot: Spot, parts: Parts) => {
    const P = place(spot, parts);
    const window_ = overlay(document.createElement('div'), P.left, P.top, P.width, spot.edge - P.top);
    window_.style.overflow = 'hidden';
    const svg = parts.svg.cloneNode(true) as SVGElement;
    Object.assign(svg.style, { display: 'block', width: `${P.width}px`, height: `${P.height}px`, maxWidth: 'none' });
    window_.append(svg);
    return { window_, svg };
  };
  const old = make(from, a);
  const next = make(to, b);
  const up = { transform: 'none' };
  const down = { transform: 'translateY(105%)' };
  old.svg.animate([up, down], { duration: MOVE_MS * 0.4, easing: 'cubic-bezier(0.5, 0, 0.9, 0.4)', fill: 'both' });
  const last = next.svg.animate([down, up], { duration: MOVE_MS * 0.6, delay: MOVE_MS * 0.4, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' });
  const end = () => {
    last.onfinish = null;
    old.window_.remove();
    next.window_.remove();
    done();
  };
  last.onfinish = end;
  return end;
}

const drawings = new Map<Pose, Parts>();

/** Read these drawings, so a move can start from or end at them. */
export async function ready(art: Partial<Record<Pose, string>>) {
  await Promise.all(
    Object.entries(art).map(async ([pose, url]) => {
      if (drawings.has(pose as Pose)) return;
      const res = await fetch(url);
      if (res.ok) drawings.set(pose as Pose, takeApart(await res.text()));
    }),
  );
}

setMover((from, to) => {
  const a = drawings.get(from.pose);
  const b = drawings.get(to.pose);
  if (!a || !b) return;
  const { el } = to;
  el.style.visibility = 'hidden';
  let over = false;
  const done = () => {
    if (over) return;
    over = true;
    removeEventListener('resize', end);
    el.style.visibility = '';
  };
  const end = (Math.abs(from.edge - to.edge) < 2 && from.pose !== to.pose ? changePose : duck)(from, to, a, b, done);
  addEventListener('resize', end);
  return end;
});

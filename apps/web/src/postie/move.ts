import { setMover, type Move, type Pose, type Spot } from './stage.js';

// The postie going from one tab's drawing to the next, in one go. Every pose is drawn on the same figure (same body, head
// and arm joints, in the same units), so a finished drawing comes apart into parts and the numbers between two of them can
// slide: his head turns and his arms swing while he travels and changes size, and the furniture shrinks into his foot or
// grows from it. The box and the drawer are both boxes he stands in, so one turns into the other. The drawings
// stay files; this reads the ones warm.ts already got. Its own chunk, never in the home JS.

const MOVE_MS = 500;
/** How much faster he goes when he is already wanted elsewhere. */
const HURRY = 3;
const NS = 'http://www.w3.org/2000/svg';

/** He stands in these; at the computer he sits in front of the machine and behind the keyboard. */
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

/** A part's flat colour. */
const rgb = (e: Element) => /^#(..)(..)(..)$/.exec(e.getAttribute('fill') ?? '')?.slice(1).map((c) => parseInt(c, 16));

/** Sets one frame: `t` is eased, `time` isn't. */
type Frame = (t: number, time: number) => void;

/** One part on its way from `a` to `b`: numbers slide where the two are drawn alike, and what only one has fades. */
export function between(a: Element, b: Element, frames: Frame[]): Element {
  const out = b.cloneNode(false) as Element;
  const [dye, dyed] = [rgb(a), rgb(b)];
  if (dye && dyed) frames.push((t) => out.setAttribute('fill', `rgb(${dye.map((c, i) => Math.round(lerp(c, dyed[i]!, t))).join(' ')})`));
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

/** The drawing on the page: the scale of its units, where its x = 0 falls, and its foot. It sits at the middle of its box's foot. */
function place({ box, edge }: Spot, { viewBox: [vx, , vw, vh] }: Parts) {
  const scale = Math.min(box.width / vw, box.height / vh);
  return { scale, x: box.left + (box.width - vw * scale) / 2 - vx * scale, foot: box.top + box.height, edge };
}
const footOf = ({ viewBox: [, vy, , vh] }: Parts) => vy + vh;

/** The parts of the box and the drawer, for turning one into the other. */
export function boxOf(pose: Pose, { back, front }: Parts) {
  const at = pose === 'parcel' ? 0 : front.length - 5; // the drawer's folders come before its front
  const [face, shade] = front.slice(at, at + 2) as [Element, Element];
  const rest = front.slice(at + 2);
  return {
    face,
    shade,
    /** Its opening, in the drawing's units. */
    rim: pose === 'parcel' ? 128 : 140,
    /** Half its width, about the figure's middle. */
    half: pose === 'parcel' ? 86 : 102,
    folders: front.slice(0, at),
    /** The parcel's: what folds away at the rim. */
    lid: pose === 'parcel' ? { back, front: rest.slice(0, 2) } : { back: [], front: [] },
    print: pose === 'parcel' ? rest.slice(2) : rest,
  };
}

/** The whole move as one picture and the frames that draw it. Everything is in the figure's units, from his foot up. */
export function scene(from: Pose, to: Pose, a: Parts, b: Parts) {
  const frames: Frame[] = [];
  const world = group();
  const [footA, footB] = [footOf(a), footOf(b)];
  const put = (els: Element[]) => {
    const g = group(...els);
    if (els.length) world.append(g);
    return g;
  };

  // Grows from his foot, or shrinks into it.
  const grow = (els: Element[], foot: number, open: (t: number) => number) => {
    if (!els.length) return;
    const g = put(copies(els));
    frames.push((t) => g.setAttribute('transform', `translate(80 0) scale(${open(t).toFixed(4)}) translate(-80 ${-foot})`));
  };
  const furniture = (which: (pose: Pose) => boolean, layer: 'back' | 'front') => {
    if (which(from)) grow(a[layer], footA, (t) => (from === to ? 1 : 1 - t));
    if (which(to) && from !== to) grow(b[layer], footB, (t) => t);
  };
  const ofHim = (e: Element) => {
    const g = put([e]);
    frames.push((t) => g.setAttribute('transform', `translate(0 ${lerp(a.drop - footA, b.drop - footB, t)})`));
    return g;
  };
  const fade = (g: Element, shown: (t: number) => number) => frames.push((t) => g.setAttribute('opacity', String(clamp(shown(t)))));

  // From box to box the front changes shape and colour, the lid folds in at the rim, and the folders come up from inside.
  const boxes = from !== to && inBox(from) && inBox(to) && { a: boxOf(from, a), b: boxOf(to, b) };
  const lid = (layer: 'back' | 'front') => {
    if (!boxes) return;
    const { a: x, b: y } = boxes;
    const parcel = from === 'parcel' ? x : y;
    const g = put(copies(parcel.lid[layer]));
    frames.push((t) => {
      const rim = lerp(x.rim - footA, y.rim - footB, t);
      const open = clamp((from === 'parcel' ? 1 - t : t) * 1.6 - 0.6);
      g.setAttribute('transform', `translate(0 ${rim}) scale(1 ${open.toFixed(4)}) translate(0 ${-parcel.rim})`);
    });
  };

  if (boxes) lid('back');
  else furniture(() => true, 'back');
  const head = group(between(a.head, b.head, frames));
  const nod = from === to ? 0 : to === 'lean' ? -5 : 5;
  frames.push((_, time) => head.setAttribute('transform', `rotate(${Math.sin(time * Math.PI) * nod} 80 92)`));
  const trunk = group(...copies(b.body), head);
  frames.push((t) => trunk.setAttribute('transform', `rotate(${lerp(a.tilt, b.tilt, t)} 80 140)`));
  const him = ofHim(trunk);
  if (!boxes) furniture((pose) => !inBox(pose), 'front');
  const left = ofHim(between(a.left, b.left, frames));
  if (boxes) {
    const { a: x, b: y } = boxes;
    const drawer = from === 'index' ? x : y;
    const folders = put(copies(drawer.folders));
    frames.push((t) => {
      const out = clamp((from === 'index' ? 1 - t : t) * 1.6 - 0.6);
      folders.setAttribute('transform', `translate(80 ${lerp(x.rim - footA, y.rim - footB, t) - drawer.rim + (1 - out) * 37}) scale(${lerp(x.half, y.half, t) / drawer.half} 1) translate(-80 0)`);
      folders.setAttribute('visibility', out ? 'visible' : 'hidden');
    });
    const face = put([between(x.face, y.face, frames), between(x.shade, y.shade, frames)]);
    frames.push((t) => face.setAttribute('transform', `translate(0 ${-lerp(footA, footB, t)})`));
    for (const [box, foot, shown] of [[x, footA, (t: number) => 1 - t * 2.5], [y, footB, (t: number) => t * 2.5 - 1.5]] as const) {
      const g = put(copies(box.print));
      g.setAttribute('transform', `translate(0 ${-foot})`);
      fade(g, shown);
    }
    lid('front');
  } else furniture(inBox, 'front');
  ofHim(between(a.right, b.right, frames));
  for (const [parts, foot, shown] of [[a, footA, (t: number) => 1 - t * 6], [b, footB, (t: number) => t * 6 - 5]] as const) {
    if (!parts.hand || (from === to && shown(0) < 0)) continue;
    const g = put(copies([parts.hand]));
    g.setAttribute('transform', `translate(0 ${-foot})`);
    if (from !== to) fade(g, shown);
  }

  // Leaning, his left hand is over his right; in the parcel that arm is behind him. The order swaps half way.
  const usual = [...world.children];
  const rest = usual.filter((e) => e !== left);
  const order = { index: usual, computer: usual, lean: [...rest, left], parcel: rest.flatMap((e) => (e === him ? [left, him] : [e])) };
  let now = usual;
  frames.push((t) => {
    const want = order[t < 0.5 ? from : to];
    if (want !== now) world.append(...want);
    now = want;
  });
  return { world, frames };
}

function start(from: Spot, to: Spot, a: Parts, b: Parts, done: () => void): Move {
  const A = place(from, a);
  const B = place(to, b);
  const { world, frames } = scene(from.pose, to.pose, a, b);

  // Laid over the page, under any dialog. No wider than the window, so it doesn't make the page scroll.
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('data-postie-move', '');
  const width = document.documentElement.clientWidth;
  const height = Math.max(A.edge, B.edge);
  Object.assign(svg.style, { position: 'absolute', left: '0', top: '0', width: `${width}px`, height: `${height}px`, overflow: 'hidden', pointerEvents: 'none', zIndex: '5' });
  svg.append(...copies([...a.defs, ...b.defs]), world);

  // What he stands behind hides his foot. On the way from one edge to another there is nothing there, so all of him shows.
  const slack = Math.abs(A.edge - B.edge) < 2 ? 0 : 80;
  const draw = (time: number) => {
    const t = ease(time);
    world.setAttribute('transform', `translate(${lerp(A.x, B.x, t)} ${lerp(A.foot, B.foot, t)}) scale(${lerp(A.scale, B.scale, t)})`);
    svg.style.clipPath = `inset(0 0 ${Math.max(0, height - lerp(A.edge, B.edge, t) - Math.sin(time * Math.PI) * slack)}px 0)`;
    for (const frame of frames) frame(t, time);
  };
  draw(0);
  document.body.append(svg);

  let time = 0;
  let speed = 1 / MOVE_MS;
  let last: number | undefined;
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    cancelAnimationFrame(id);
    svg.remove();
    done();
  };
  const step = (at: number) => {
    time += (at - (last ?? at)) * speed;
    last = at;
    if (speed > 0 ? time >= 1 : time <= 0) return end();
    draw(clamp(time));
    id = requestAnimationFrame(step);
  };
  let id = requestAnimationFrame(step);
  return {
    end,
    turn: () => {
      speed = -Math.sign(speed) / MOVE_MS;
    },
    hurry: () => {
      speed = (Math.sign(speed) * HURRY) / MOVE_MS;
    },
  };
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

setMover((from, to, done) => {
  const a = drawings.get(from.pose);
  const b = drawings.get(to.pose);
  return a && b && start(from, to, a, b, done);
});

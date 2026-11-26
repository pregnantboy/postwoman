import { useEffect, useState, useSyncExternalStore } from 'react';
import loop from '../assets/postie/ride-loop.svg?url';
import still from '../assets/postie/ride-loop-still.svg?url';
import { Button } from '@/components/ui/button';

// The sending animation (S-064, UX-75 status-ride.html; D-198 to D-200): the postie rides in place at the progress bar's
// leading edge while the run is sending and the last refresh worked. An <img> of a looping SVG, decorative. Pause, a
// failed refresh and Sent show the still twin; reduced motion shows it through <picture> before any script decides,
// because Chromium animates an SVG <img> even under reduce (FE-142). The pause is remembered for the tab's session.

const PAUSED_KEY = 'pw-ride-paused';
const reduce = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const subscribe = (fn: () => void) => (reduce?.addEventListener('change', fn), () => reduce?.removeEventListener('change', fn));
const useReducedMotion = () => useSyncExternalStore(subscribe, () => reduce?.matches ?? false);

const W = 290;
const H = 200;

/** `moving`: sending and the last refresh worked. The bar and the rider for `value` of `max`. */
export function Ride({ value, max, moving, label }: { value: number; max: number; moving: boolean; label: string }) {
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(() => sessionStorage.getItem(PAUSED_KEY) === '1');
  useEffect(() => sessionStorage.setItem(PAUSED_KEY, paused ? '1' : '0'), [paused]);
  const animate = moving && !paused;
  const p = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="ride">
      {/* A fixed-height track (no layout shift). The rider stands at the bar's leading edge, held back at the end so the
          part of the drawing ahead of the edge (28% of its width) never widens the page at 320 px. */}
      <div className="rider-art relative h-[5.5rem] max-sm:h-[4.25rem]" aria-hidden="true">
        <div
          className="absolute -bottom-1.5 w-32 -translate-x-[72%] transition-[left] duration-(--dur-short) max-sm:w-25"
          style={{ left: `min(${p}%, 100% - 2.25rem)` }}
        >
          {animate ? (
            <picture>
              <source srcSet={loop} media="(prefers-reduced-motion: no-preference)" />
              <img src={still} alt="" width={W} height={H} className="block h-auto w-full" />
            </picture>
          ) : (
            <img src={still} alt="" width={W} height={H} className="block h-auto w-full" />
          )}
        </div>
      </div>
      {/* DESIGN.md Progress: 8 px, rule track, navy value, rounded. */}
      <progress
        className="h-2 w-full appearance-none overflow-hidden rounded-full bg-border [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary"
        value={value}
        max={Math.max(max, 1)}
        aria-label="Sending progress"
      >
        {label}
      </progress>
      {/* WCAG 2.2.2: one toggle while anything could move; its label and aria-pressed flip, so focus stays on it. */}
      {moving && !reduced && (
        <p className="mt-1 flex justify-end">
          <Button type="button" variant="outline" size="sm" aria-pressed={paused} onClick={() => setPaused((x) => !x)}>
            {paused ? 'Play animation' : 'Pause animation'}
          </Button>
        </p>
      )}
    </div>
  );
}

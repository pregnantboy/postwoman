import { useEffect, useState, useSyncExternalStore, type CSSProperties } from 'react';
import loop from '../assets/postie/ride-loop.svg?url';
import still from '../assets/postie/ride-loop-still.svg?url';
import { Button } from '@/components/ui/button';

// The sending animation (S-064, UX-75 status-ride.html; D-198 to D-200): the postie rides in place at the progress bar's
// leading edge while the run is sending and the last refresh worked. An <img> of a looping SVG, decorative. Pause, a
// failed refresh and every other state show the still twin; reduced motion shows it through <picture> before any script decides,
// because Chromium animates an SVG <img> even under reduce (FE-142). The pause is remembered for the tab's session.

const PAUSED_KEY = 'pw-ride-paused';
const reduce = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const subscribe = (fn: () => void) => (reduce?.addEventListener('change', fn), () => reduce?.removeEventListener('change', fn));
const useReducedMotion = () => useSyncExternalStore(subscribe, () => reduce?.matches ?? false);

const W = 290;
const H = 200;

/** The run's native progress bar, on the field's edge (campaign.css). */
export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  return (
    <progress className="run__bar" value={value} max={Math.max(max, 1)} aria-label="Sending progress">
      {label}
    </progress>
  );
}

/**
 * The postie on the field's edge. With `label` he rides the progress bar for `value` of `max`; without it (Starting)
 * there is no bar yet. `moving`: sending and the last refresh worked.
 */
export function Ride({ value, max, moving = false, label }: { value: number; max: number; moving?: boolean; label?: string }) {
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(() => sessionStorage.getItem(PAUSED_KEY) === '1');
  useEffect(() => sessionStorage.setItem(PAUSED_KEY, paused ? '1' : '0'), [paused]);
  const animate = moving && !paused;
  const p = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="ride">
      {/* WCAG 2.2.2: one toggle while anything could move; its label and aria-pressed flip, so focus stays on it. */}
      {moving && !reduced && (
        <p className="ride__pause">
          <Button type="button" variant="outline" size="sm" aria-pressed={paused} onClick={() => setPaused((x) => !x)}>
            {paused ? 'Play animation' : 'Pause animation'}
          </Button>
        </p>
      )}
      {/* A fixed-height track (no layout shift). The rider stands at the bar's leading edge, held in at both ends so the
          drawing never leaves the column (campaign.css). */}
      <div className="rider-art" aria-hidden="true">
        <div className="rider" style={{ '--at': `${p}%` } as CSSProperties}>
          {animate ? (
            <picture>
              <source srcSet={loop} media="(prefers-reduced-motion: no-preference)" />
              <img src={still} alt="" width={W} height={H} />
            </picture>
          ) : (
            <img src={still} alt="" width={W} height={H} />
          )}
        </div>
      </div>
      {label && <Progress value={value} max={max} label={label} />}
    </div>
  );
}

/** The still postie waiting at the field's right end, for a run that isn't moving: Scheduled, Stopping, Stopped, Halted. */
export const Parked = () => <img src={still} alt="" width={W} height={H} className="run__parked" />;

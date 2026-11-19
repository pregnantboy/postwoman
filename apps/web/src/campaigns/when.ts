// Schedule times (S-054; SA-60 §5, D-155 (2)): typed and shown in Singapore time whatever the browser's zone,
// sent with +08:00 (Singapore has no daylight saving). The server decides "in the future" on its own clock;
// these checks only save a round trip.

const SGT_MS = 8 * 60 * 60_000;

/** The SGT date and time inputs' values for an instant: "2026-11-20", "09:00". */
export function sgtInputs(ms: number): { date: string; time: string } {
  const iso = new Date(ms + SGT_MS).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/** What the API takes: the inputs read as SGT. */
export const scheduleIso = (date: string, time: string) => `${date}T${time}:00+08:00`;

/** The latest time the server takes: a year ahead (D-155 (2) Q-S3). */
export function latestMs(now: number): number {
  const d = new Date(now);
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.getTime();
}

/** The date input's bounds: today to a year ahead, in SGT. */
export const dateBounds = (now: number) => ({ min: sgtInputs(now).date, max: sgtInputs(latestMs(now)).date });

/** The next whole minute: the default and the earliest the page offers. */
export const nextMinute = (now: number) => Math.ceil((now + 1) / 60_000) * 60_000;

/** "Fri 20 Nov 2026, 9:00 am" in SGT (status.html, confirm.html). */
export const sgtDateTime = (ms: number) =>
  new Intl.DateTimeFormat('en-SG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Singapore' })
    .format(ms)
    .replace(/^(\w+),/, '$1');

/** "9:00 am" in SGT. */
export const sgtClock = (ms: number) => new Intl.DateTimeFormat('en-SG', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Singapore' }).format(ms);

/** "20 Nov 2026" in SGT (the postmark). */
export const sgtDay = (ms: number) => new Intl.DateTimeFormat('en-SG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Singapore' }).format(ms);

/** The stamp's two lines: "20 Nov", "9:00 am". */
export const stampDay = (ms: number) => new Intl.DateTimeFormat('en-SG', { day: 'numeric', month: 'short', timeZone: 'Asia/Singapore' }).format(ms);

/** "in 22 hours", "in 3 minutes", "in 1 day": the largest whole unit, rounded down. */
export function inWords(ms: number, now: number): string {
  const mins = Math.max(1, Math.floor((ms - now) / 60_000));
  const [n, unit] = mins >= 24 * 60 ? [Math.floor(mins / (24 * 60)), 'day'] : mins >= 60 ? [Math.floor(mins / 60), 'hour'] : [mins, 'minute'];
  return `in ${n} ${unit}${n === 1 ? '' : 's'}`;
}

export type TimeProblem = 'empty' | 'past' | 'far';

/** What's wrong with the typed time, if anything, by the browser's clock (the server checks again). */
export function timeProblem(date: string, time: string, now: number): TimeProblem | null {
  if (!date || !time) return 'empty';
  const at = Date.parse(scheduleIso(date, time));
  if (Number.isNaN(at)) return 'empty';
  if (at <= now) return 'past';
  if (at > latestMs(now)) return 'far';
  return null;
}

/** The error under the inputs (confirm.html when-past, when-empty; D-155 (2) Q-S3). */
export function timeError(problem: TimeProblem, now: number, latest?: string): string {
  if (problem === 'empty') return 'Enter a date and a time.';
  if (problem === 'past') return `Choose a time after ${sgtClock(now)} SGT today.`;
  const before = latest ? Date.parse(latest) : latestMs(now);
  return `Choose a date before ${new Intl.DateTimeFormat('en-SG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Singapore' }).format(before)}.`;
}

// Browsers run a timer at once past 2^31 - 1 ms (about 24.8 days); a schedule can be a year ahead.
const MAX_TIMER_MS = 2 ** 31 - 1;

/** Runs `fn` at `ms` (epoch ms), re-arming past the timer limit. Returns the cancel. */
export function runAt(ms: number, fn: () => void, now: () => number = Date.now): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const arm = () => {
    const wait = ms - now();
    if (wait <= 0) return fn();
    timer = setTimeout(arm, Math.min(wait, MAX_TIMER_MS));
  };
  arm();
  return () => clearTimeout(timer);
}

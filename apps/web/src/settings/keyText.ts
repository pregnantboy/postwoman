import { API_KEY_CONTACTS_MAX, normaliseEmail } from '@postwoman/contracts';

// Words for the API keys page (api-keys.html, UX-64 as trimmed in UX-68), kept apart so they can be unit tested.
// Times are Singapore time and minute-grained, never seconds (UX-64 review round).

const DAY = 86_400_000;
/** A key expiring within this many days is named in the warning note and gets the amber badge (S-081's first reminder). */
export const SOON_DAYS = 30;

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-SG', { timeZone: 'Asia/Singapore', ...opts });
const dateFmt = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
const timeFmt = fmt({ hour: 'numeric', minute: '2-digit', hour12: true });
// en-CA writes 2026-11-19, which Date.parse reads as that day at UTC midnight: whole days apart.
const sgDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore', year: 'numeric', month: '2-digit', day: '2-digit' });
/** "19 May 2027". */
export const day = (ms: number) => dateFmt.format(ms);
const time = (ms: number) => timeFmt.format(ms).replace(/\s+/g, ' ').toLowerCase(); // "4:12 pm"

/** Whole days left, counted up: 11.2 days left is "12 days". */
const daysLeft = (validUntil: number, now: number) => Math.ceil((validUntil - now) / DAY);

export type Expiry = { tone: 'bad' | 'warn' | 'plain'; text: string };
/** The Expiry badge: "Expired 3 Oct 2026", "Expires in 12 days", "Expires 14 Apr 2027". */
export function expiry(validUntil: string, now = Date.now()): Expiry {
  const at = Date.parse(validUntil);
  if (at <= now) return { tone: 'bad', text: `Expired ${day(at)}` };
  const left = daysLeft(at, now);
  if (left <= SOON_DAYS) return { tone: 'warn', text: left === 1 ? 'Expires in 1 day' : `Expires in ${left} days` };
  return { tone: 'plain', text: `Expires ${day(at)}` };
}

/** Keys not yet expired that expire within SOON_DAYS, soonest first. */
export function expiringSoon<K extends { validUntil: string }>(keys: K[], now = Date.now()): K[] {
  return keys
    .filter((k) => expiry(k.validUntil, now).tone === 'warn')
    .sort((a, b) => Date.parse(a.validUntil) - Date.parse(b.validUntil));
}

/** Last used: "Never", "2 minutes ago", "Today, 9:05 am SGT", "Yesterday, 4:12 pm SGT", "Fri 2 Oct 2026, 11:58 pm SGT". */
export function lastUsed(at: string | null, now = Date.now()): string {
  if (!at) return 'Never';
  const ms = Date.parse(at);
  const minutes = Math.floor((now - ms) / 60_000);
  if (minutes < 60) return minutes <= 1 ? '1 minute ago' : `${minutes} minutes ago`;
  const days = Math.round((Date.parse(sgDay.format(now)) - Date.parse(sgDay.format(ms))) / DAY);
  if (days === 0) return `Today, ${time(ms)} SGT`;
  if (days === 1) return `Yesterday, ${time(ms)} SGT`;
  return `${fmt({ weekday: 'short' }).format(ms)} ${day(ms)}, ${time(ms)} SGT`;
}

/** The delete confirm's first sentence: "It was last used 2 minutes ago." */
export function lastUsedSentence(at: string | null, now = Date.now()): string {
  if (!at) return 'It has never been used.';
  const text = lastUsed(at, now);
  if (/^(Today|Yesterday)/.test(text)) return `It was last used ${text[0]!.toLowerCase()}${text.slice(1)}.`;
  return /ago$/.test(text) ? `It was last used ${text}.` : `It was last used on ${text}.`;
}

/**
 * The Contacts box: one address per line (commas too), normalised and de-duplicated, as the api does. Returns the
 * list, or the one-sentence error that says what to fix (D-156 (6)).
 */
export function parseContacts(raw: string): { contacts: string[] } | { error: string } {
  const entries = raw
    .split(/[\n,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!entries.length) return { error: 'Enter at least one email address.' };
  const bad = entries.find((e) => !normaliseEmail(e));
  if (bad) return { error: `Fix “${bad}”: use the format name@example.com.` };
  const contacts = [...new Set(entries.map((e) => normaliseEmail(e)!))];
  if (contacts.length > API_KEY_CONTACTS_MAX) return { error: `Enter up to ${API_KEY_CONTACTS_MAX} email addresses.` };
  return { contacts };
}

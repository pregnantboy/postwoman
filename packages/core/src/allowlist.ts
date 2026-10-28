// Recipient allowlist (arch §8.2, D-101, SA-30 P-12). RECIPIENT_ALLOWLIST is comma-separated exact
// addresses and `*@domain` entries (that domain exactly, no subdomains), case-insensitive, or `*` for
// everyone. Unset locally means everyone; production requires it, and sets `*` only after S-070.

export interface Allowlist {
  exact: string[];
  domains: string[];
}

const ADDRESS = /^[^\s@*,]+@[^\s@*,]+$/;
const DOMAIN = /^\*@[^\s@*,]+$/;

/** True if every entry is an address or `*@domain`, or the whole value is `*`. */
export const validAllowlist = (value: string): boolean =>
  value.trim() === '*' || value.split(',').every((e) => ADDRESS.test(e.trim()) || DOMAIN.test(e.trim()));

/** Null means everyone (unset or `*`). Call after validAllowlist. */
export function parseAllowlist(value: string | undefined): Allowlist | null {
  const v = value?.trim();
  if (!v || v === '*') return null;
  const entries = v.split(',').map((e) => e.trim().toLowerCase());
  return { exact: entries.filter((e) => !e.startsWith('*@')), domains: entries.filter((e) => e.startsWith('*@')).map((e) => e.slice(2)) };
}

/** Whether `email` (normalised) may be sent to. */
export function allows(list: Allowlist | null, email: string): boolean {
  if (!list) return true;
  const e = email.toLowerCase();
  return list.exact.includes(e) || list.domains.includes(e.slice(e.lastIndexOf('@') + 1));
}

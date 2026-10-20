// One normal form for login emails: the key for otp:, every rate limit and users.email (D-052).
const DOMAIN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
// Dot-atom local part (RFC 5322 3.2.3): no leading, trailing or doubled dot, which legacy's
// validator.isEmail also refused and SES won't send to (SA-25 R11).
const ATOM = "[!#$%&'*+/=?^_`{|}~a-z0-9-]+";
const LOCAL = new RegExp(`^(?=.{1,64}$)${ATOM}(?:\\.${ATOM})*$`);

/**
 * The one email check (login, CSV import, test send): trimmed, lower-cased, exactly one `@`,
 * ASCII-only dot-atom; null if it isn't an address.
 */
export function normaliseEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  const parts = email.split('@');
  if (parts.length !== 2 || email.length > 254) return null;
  const [local, domain] = parts as [string, string];
  return LOCAL.test(local) && DOMAIN.test(domain) ? email : null;
}

/** Domain exactly `gov.sg` or ending in `.gov.sg`, so `evilgov.sg` fails (D-052, arch §5.1). */
export function isGovSg(email: string): boolean {
  const domain = email.slice(email.indexOf('@') + 1);
  return domain === 'gov.sg' || domain.endsWith('.gov.sg');
}

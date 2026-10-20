// One normal form for emails: the key for otp:, every rate limit and users.email (D-052), and the
// CSV import's address check. The check itself lives in contracts, shared with the web app.
export { normaliseEmail } from '@postwoman/contracts';

/** Domain exactly `gov.sg` or ending in `.gov.sg`, so `evilgov.sg` fails (D-052, arch §5.1). */
export function isGovSg(email: string): boolean {
  const domain = email.slice(email.indexOf('@') + 1);
  return domain === 'gov.sg' || domain.endsWith('.gov.sg');
}

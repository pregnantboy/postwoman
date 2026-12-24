import { useSiteLinks } from './contact.js';
import { OgpLogo } from './OgpLogo.js';
import { COLUMN, GuideLink } from './shell.js';

// The landing page's footer, and no other page's (owner, 2026-12-24), so it loads in the landing chunk; keep it out of
// shell.tsx. one.gov.sg's footer in Envelope (D-077, DESIGN.md Shell): on the paper below a 1 px rule, muted 0.875rem;
// product name, Contact us and the legal links, then "Built by" the OGP logo at the right. Links are
// underlined in muted and turn navy on hover. They open in the same tab; Guide opens a new one (D-207).
const REPORT_VULNERABILITY_URL = 'https://www.tech.gov.sg/report-vulnerability/';
const link = 'inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-[0.16em] transition-colors duration-(--dur-micro) hover:text-primary';

/** Each link waits for its URL. */
export function Footer() {
  const { contactUrl, termsUrl, privacyUrl, guideUrl } = useSiteLinks();
  const links = [
    ['Contact us', contactUrl],
    ['Terms of Use', termsUrl],
    ['Privacy Policy', privacyUrl],
    ['Report Vulnerability', REPORT_VULNERABILITY_URL],
  ].filter(([, href]) => href);
  return (
    <footer className="border-t border-border">
      <div className={`${COLUMN} flex flex-wrap items-center justify-center gap-x-6 py-6 text-sm sm:justify-start`}>
        <p className="font-semibold text-foreground">Postman</p>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap justify-center gap-x-6">
            {guideUrl && (
              <li>
                <GuideLink className={link} />
              </li>
            )}
            {links.map(([label, href]) => (
              <li key={label}>
                <a href={href} className={link}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <a href="https://open.gov.sg" className={`${link} gap-2 no-underline sm:ml-auto`}>
          Built by
          <OgpLogo className="h-6 w-auto" />
        </a>
      </div>
    </footer>
  );
}

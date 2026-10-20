import { useSiteLinks } from './contact.js';
import { OgpLogo } from './OgpLogo.js';

// one.gov.sg's footer in the Postmark palette (D-077): one row of product name, Contact us and the
// legal links, then "Built by" the OGP logo, in the link's colour. Links open in the same tab:
// officers may be mid-draft.
const REPORT_VULNERABILITY_URL = 'https://www.tech.gov.sg/report-vulnerability/';
const link = 'inline-flex min-h-11 items-center text-muted-foreground no-underline hover:text-foreground hover:underline';

/** Same place on every page, error screens included (WCAG 3.2.6, D-058; visual-design §6). Each link waits for its URL.
 *  `compact`: less padding on signed-out pages, so sign-in fits a laptop screen (D-080). */
export function Footer({ compact = false }: { compact?: boolean }) {
  const { contactUrl, termsUrl, privacyUrl } = useSiteLinks();
  const links = [
    ['Contact us', contactUrl],
    ['Terms of Use', termsUrl],
    ['Privacy Policy', privacyUrl],
    ['Report Vulnerability', REPORT_VULNERABILITY_URL],
  ].filter(([, href]) => href);
  return (
    <footer className="border-t border-border">
      <div className={`mx-auto flex max-w-[72rem] flex-wrap items-center justify-center gap-x-6 px-6 text-sm sm:justify-start ${compact ? 'py-4' : 'py-6'}`}>
        <p className="font-semibold text-foreground">Postwoman</p>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap justify-center gap-x-6">
            {links.map(([label, href]) => (
              <li key={label}>
                <a href={href} className={`${link} font-medium`}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <a href="https://open.gov.sg" className={`${link} gap-2`}>
          Built by
          <OgpLogo className="h-6 w-auto" />
        </a>
      </div>
    </footer>
  );
}

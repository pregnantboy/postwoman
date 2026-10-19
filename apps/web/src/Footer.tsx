import { useSiteLinks } from './contact.js';
import ogpLogo from './assets/ogp-logo.svg';

// one.gov.sg's footer in the Postmark palette (D-077): product name, Contact us and the legal
// links, "Built by" the OGP logo. The logo is legacy/frontend/src/assets/img/brand/company-logo-dark.svg.
// Links open in the same tab: drafts auto-save.
const REPORT_VULNERABILITY_URL = 'https://www.tech.gov.sg/report-vulnerability/';
const link = 'inline-flex min-h-11 items-center text-muted-foreground no-underline hover:text-foreground hover:underline sm:min-h-0';

/** Same place on every page, error screens included (WCAG 3.2.6, D-058; visual-design §6). Each link waits for its URL. */
export function Footer() {
  const { contactUrl, termsUrl, privacyUrl } = useSiteLinks();
  const links = [
    ['Contact us', contactUrl],
    ['Terms of Use', termsUrl],
    ['Privacy Policy', privacyUrl],
    ['Report Vulnerability', REPORT_VULNERABILITY_URL],
  ].filter(([, href]) => href);
  return (
    <footer className="border-t border-border">
      <div className="mx-auto max-w-[72rem] space-y-6 px-6 pt-10 pb-8 text-sm">
        <p className="font-display text-xl font-semibold text-foreground">Postwoman</p>
        <div className="flex flex-col gap-6 border-t border-border pt-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <nav aria-label="Footer">
            <ul className="flex flex-col sm:flex-row sm:flex-wrap sm:gap-x-6 sm:gap-y-2">
              {links.map(([label, href]) => (
                <li key={label}>
                  <a href={href} className={`${link} font-medium`}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <a href="https://open.gov.sg" className={`${link} gap-2 self-start sm:self-auto`}>
            Built by
            <img src={ogpLogo} alt="Open Government Products" className="h-7 w-auto" />
          </a>
        </div>
      </div>
    </footer>
  );
}

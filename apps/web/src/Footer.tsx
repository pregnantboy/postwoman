import { SquareArrowOutUpRightIcon } from 'lucide-react';
import { useSiteLinks } from './contact.js';
import { OgpLogo } from './OgpLogo.js';
import { COLUMN } from './shell.js';

// one.gov.sg's footer in Envelope (D-077, DESIGN.md Shell): on the paper below a 1 px rule, muted 0.875rem;
// product name, Contact us and the legal links, then "Built by" the OGP logo at the right. Links are
// underlined in muted and turn navy on hover. They open in the same tab: officers may be mid-draft. Guide is the one
// exception (D-207): it is another site, opened mid-task, so a new tab keeps the screen the officer is on.
const REPORT_VULNERABILITY_URL = 'https://www.tech.gov.sg/report-vulnerability/';
const link = 'inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-[0.16em] transition-colors duration-(--dur-micro) hover:text-primary';

/** The officer guide (S-101, UX-73 nav.html): a new tab, with the icon and the words saying so. Waits for its URL. */
export function GuideLink({ className }: { className: string }) {
  const { guideUrl } = useSiteLinks();
  if (!guideUrl) return null;
  return (
    <a href={guideUrl} target="_blank" rel="noopener noreferrer" className={`${className} gap-1`}>
      Guide
      <SquareArrowOutUpRightIcon aria-hidden="true" className="size-3.5" />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** Same place on every page, error screens included (WCAG 3.2.6, D-058; visual-design §6). Each link waits for its URL.
 *  `compact`: less padding on signed-out pages, so sign-in fits a laptop screen (D-080). */
export function Footer({ compact = false }: { compact?: boolean }) {
  const { contactUrl, termsUrl, privacyUrl, guideUrl } = useSiteLinks();
  const links = [
    ['Contact us', contactUrl],
    ['Terms of Use', termsUrl],
    ['Privacy Policy', privacyUrl],
    ['Report Vulnerability', REPORT_VULNERABILITY_URL],
  ].filter(([, href]) => href);
  return (
    <footer className="border-t border-border">
      <div className={`${COLUMN} flex flex-wrap items-center justify-center gap-x-6 text-sm sm:justify-start ${compact ? 'py-4' : 'py-6'}`}>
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

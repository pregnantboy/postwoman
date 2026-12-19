import { OgpLogo } from '@/components/ogp-logo';

// The guide's chrome in Envelope (UX-73 docs/README.md): a copy of the app's mark, masthead and footer, because the docs
// build imports nothing from apps/web (infra.md §1.2). Keep in step with apps/web/src/shell.tsx and Footer.tsx.

export const CONTACT_URL = 'https://go.gov.sg/postman-contact-us';

/** The stamp mark (DESIGN.md §1 Logo), decorative beside the name. */
export function Mark({ height = 24 }: { height?: number }) {
  return (
    <svg width={(height * 56) / 40} height={height} viewBox="0 0 56 40" aria-hidden="true" focusable="false">
      <rect x="3" y="6" width="26" height="30" rx="1" fill="#c8402a" />
      <rect x="3" y="6" width="26" height="30" rx="1" fill="none" stroke="#f6f1e7" strokeWidth="3" strokeDasharray="0 4.35" strokeLinecap="round" />
      <path d="M9 15h14v11H9z" fill="none" stroke="#fffcf6" strokeWidth="2" strokeLinejoin="round" />
      <path d="m9 15 7 6 7-6" fill="none" stroke="#fffcf6" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="31" cy="15" r="10" fill="none" stroke="#1f2f5c" strokeWidth="2.5" />
      <path d="M43 10c2-1.6 4 1.6 6 0s4 1.6 6 0M43 15c2-1.6 4 1.6 6 0s4 1.6 6 0M43 20c2-1.6 4 1.6 6 0s4 1.6 6 0" fill="none" stroke="#1f2f5c" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** The gov.sg masthead, not sticky. A <details> rather than the app's button: the guide needs no client script for it. */
export function Masthead() {
  return (
    <details className="pw-masthead">
      <summary>
        <img src="/sg-crest.png" width={16} height={16} alt="" />
        A Singapore Government Agency Website <span className="pw-masthead__how">How to identify</span>
      </summary>
      <div className="pw-masthead__panel">
        <div>
          <p className="font-semibold">Official website links end with .gov.sg</p>
          <p>
            Government agencies communicate via <strong>.gov.sg</strong> websites (e.g. go.gov.sg/open).
          </p>
        </div>
        <div>
          <p className="font-semibold">Secure websites use HTTPS</p>
          <p>
            Look for a lock or <strong>https://</strong> as an added precaution. Share sensitive information only on official, secure websites.
          </p>
        </div>
      </div>
    </details>
  );
}

/** The app's footer without Guide (you're in it). Same tab, as the app's other footer links. */
export function SiteFooter() {
  const links = [
    ['Contact us', CONTACT_URL],
    ['Terms of Use', 'https://go.gov.sg/postman-legal-tnc'],
    ['Privacy Policy', 'https://go.gov.sg/postman-privacy'],
    ['Report Vulnerability', 'https://www.tech.gov.sg/report-vulnerability/'],
  ];
  return (
    <footer className="pw-footer">
      <p className="pw-footer__name">Postman</p>
      <nav aria-label="Footer">
        <ul>
          {links.map(([label, href]) => (
            <li key={label}>
              <a href={href}>{label}</a>
            </li>
          ))}
        </ul>
      </nav>
      <a href="https://open.gov.sg" className="pw-footer__ogp">
        Built by
        <OgpLogo className="h-6 w-auto" />
      </a>
    </footer>
  );
}

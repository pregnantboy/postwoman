import { OgpLogo } from '@/components/ogp-logo';

// The guide's chrome in Envelope (UX-73 docs/README.md): a copy of the app's logo, masthead and footer, because the docs
// build imports nothing from apps/web (infra.md §1.2). Keep in step with apps/web/src/shell.tsx and Footer.tsx.

export const CONTACT_URL = 'https://go.gov.sg/postman-contact-us';

/** The logo (apps/web/src/shell.tsx Wordmark, without its link); the white file on a dark forced-colours page. */
export function Logo() {
  return (
    <picture>
      <source srcSet="/logo-white.svg" media="(forced-colors: active) and (prefers-color-scheme: dark)" />
      <img src="/logo.svg" alt="Postman" width={156} height={28} className="pw-title__logo" />
    </picture>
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

import { useEffect, useState } from 'react';
import { api } from './api.js';

// The site's links from the api's config, fetched once: the one "Contact us" target (D-058) and
// the footer's legal pages (D-077). Empty until loaded; each link is left out until then.
export interface SiteLinks {
  contactUrl: string;
  termsUrl: string;
  privacyUrl: string;
  /** "Tell us how this went" (F-93): append the officer's address, URL-encoded. */
  feedbackUrl: string;
  /** The guide, for the landing page's Guide link (S-100). */
  guideUrl: string;
  /** Sends are limited to an allowlist here (not production): the send dialog says so (D-102 (4)). */
  recipientAllowlist: boolean;
  /** Officers can choose Singpass-verified email (S-158); off, nothing about it shows. */
  singpassVerifiedEmail: boolean;
  /** The Vercel demo for testers (S-160): the banner, the demo inbox and the sign-in code on the login page (S-163). */
  demo: boolean;
}
const NONE: SiteLinks = { contactUrl: '', termsUrl: '', privacyUrl: '', feedbackUrl: '', guideUrl: '', recipientAllowlist: false, singpassVerifiedEmail: false, demo: false };
let links: Promise<SiteLinks> | undefined;

export function useSiteLinks(): SiteLinks {
  const [value, setValue] = useState(NONE);
  useEffect(() => {
    links ??= api<SiteLinks>('GET', '/api/auth/config', undefined, { on401: 'throw' });
    links.then(setValue, () => (links = undefined));
  }, []);
  return value;
}

export const useContactUrl = (): string => useSiteLinks().contactUrl;

/** The same links, or null until they have loaded: for a page that must know, not guess (the demo's pages, S-163). */
export function useLoadedSiteLinks(): SiteLinks | null {
  const [value, setValue] = useState<SiteLinks | null>(null);
  useEffect(() => {
    links ??= api<SiteLinks>('GET', '/api/auth/config', undefined, { on401: 'throw' });
    links.then(setValue, () => ((links = undefined), setValue(NONE)));
  }, []);
  return value;
}

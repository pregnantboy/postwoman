import { useEffect, useState } from 'react';
import { api } from './api.js';

// The site's links from the api's config, fetched once: the one "Contact us" target (D-058) and
// the footer's legal pages (D-077). Empty until loaded; each link is left out until then.
export interface SiteLinks {
  contactUrl: string;
  termsUrl: string;
  privacyUrl: string;
}
const NONE: SiteLinks = { contactUrl: '', termsUrl: '', privacyUrl: '' };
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

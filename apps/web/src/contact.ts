import { useEffect, useState } from 'react';
import { api } from './api.js';

// The one "Contact us" target (D-058): CONTACT_URL from the api's config, fetched once.
let contact: Promise<string> | undefined;

export function useContactUrl(): string {
  const [url, setUrl] = useState('');
  useEffect(() => {
    contact ??= api<{ contactUrl: string }>('GET', '/api/auth/config', undefined, { on401: 'throw' }).then((c) => c.contactUrl);
    contact.then(setUrl, () => (contact = undefined));
  }, []);
  return url;
}

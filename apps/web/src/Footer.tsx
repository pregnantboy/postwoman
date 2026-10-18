import { useContactUrl } from './contact.js';

/** Same place on every page, error screens included (WCAG 3.2.6, D-058); left out until the address is known. */
export function Footer() {
  const contactUrl = useContactUrl();
  return <footer>{contactUrl && <a href={contactUrl}>Contact us</a>}</footer>;
}

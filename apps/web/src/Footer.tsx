import { useContactUrl } from './contact.js';

/** Same place on every page, error screens included (WCAG 3.2.6, D-058; visual-design §6); left out until the address is known. */
export function Footer() {
  const contactUrl = useContactUrl();
  return <footer className="flex gap-6 border-t border-border px-6 py-6 text-sm text-muted-foreground">{contactUrl && <a href={contactUrl}>Contact us</a>}</footer>;
}

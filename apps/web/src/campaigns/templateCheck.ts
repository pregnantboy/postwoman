import { useEffect, useState } from 'react';
import type { CampaignMessage } from '@postwoman/contracts';

// Whether the message's {{fields}} parse, with the same parser and inputs as the server's
// template_invalid check (core campaigns/test-send.ts parses(): subject, preview text and body), so
// the page can't call a message ready that the server refuses (SA-29 parity). The parser loads
// lazily, so the home page bundle doesn't carry it (D-075). Undefined until it has loaded.
export function useTemplateValid(message: Pick<CampaignMessage, 'subject' | 'previewText' | 'bodyHtml'>): boolean | undefined {
  const text = `${message.subject ?? ''} ${message.previewText ?? ''} ${message.bodyHtml ?? ''}`;
  const [valid, setValid] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    let current = true;
    void import('@postwoman/templating').then(({ emailTemplateClient }) => {
      if (!current) return;
      try {
        emailTemplateClient.parseTemplate(text);
        setValid(true);
      } catch {
        setValid(false);
      }
    });
    return () => {
      current = false;
    };
  }, [text]);
  return valid;
}

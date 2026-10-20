import { useEffect, useState } from 'react';
import type { CampaignMessage } from '@postwoman/contracts';

// Whether the message's {{fields}} parse, with the same parser and input as the server's
// template_invalid check (core campaigns/test-send.ts parses(): subject, preview text and body), so
// the page can't call a message ready that the server refuses (SA-29 parity). The parser loads
// lazily, so the home page bundle doesn't carry it (D-075).

export type TemplateField = 'subject' | 'previewText' | 'bodyHtml';
/** undefined: the parser is loading; null: it parses; otherwise where (or 'unknown' when no single part fails alone). */
export type TemplateProblem = TemplateField | 'unknown' | null | undefined;

export function useTemplateProblem(message: Pick<CampaignMessage, TemplateField>): TemplateProblem {
  const parts: [TemplateField, string][] = [
    ['subject', message.subject ?? ''],
    ['previewText', message.previewText ?? ''],
    ['bodyHtml', message.bodyHtml ?? ''],
  ];
  const key = JSON.stringify(parts);
  const [problem, setProblem] = useState<TemplateProblem>(undefined);
  useEffect(() => {
    let current = true;
    void import('@postwoman/templating').then(({ emailTemplateClient }) => {
      if (!current) return;
      const parses = (text: string) => {
        try {
          emailTemplateClient.parseTemplate(text);
          return true;
        } catch {
          return false;
        }
      };
      // The verdict is the server's: all three joined. The part that fails on its own says where.
      if (parses(parts.map(([, text]) => text).join(' '))) return setProblem(null);
      setProblem(parts.find(([, text]) => !parses(text))?.[0] ?? 'unknown');
    });
    return () => {
      current = false;
    };
  }, [key]);
  return problem;
}

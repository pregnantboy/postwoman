import { useEffect, useState } from 'react';
import type { CampaignMessage } from '@postwoman/contracts';

// Whether the message's {{fields}} parse, with the same parser and input as the server's
// template_invalid check (core campaigns/test-send.ts parses(): subject, preview text and body), so
// the page can't call a message ready that the server refuses (SA-29 parity). The parser loads
// lazily, so the home page bundle doesn't carry it (D-075).

export type TemplateField = 'subject' | 'previewText' | 'bodyHtml';
/** undefined: the parser is loading; null: it parses; otherwise where (or 'unknown' when no single part fails alone). */
export type TemplateProblem = TemplateField | 'unknown' | null | undefined;

export interface TemplateCheck {
  problem: TemplateProblem;
  /** The message's fields as the server derives them (lower-cased, without `recipient`); undefined while loading or if it doesn't parse. */
  fields: string[] | undefined;
  /** The body's first {{field|x}} in a link or image source (D-160 (2)); null if none, undefined while loading. */
  attributeFallback: { fallback: string; place: 'link' | 'image'; label: string } | null | undefined;
  /** A Singpass-verified campaign's Message A rules, the server's check (SA-66 §3.2, ADR 0006 §1); null if the fields don't parse, undefined while loading. */
  protectedProblems: { linkMissing: boolean; notAllowed: string[] } | null | undefined;
}

/**
 * Parses the message as it is now, so the field check and the missing-field blocker follow edits at
 * once, with no review refetch (the review's counts are seconds on a 1M-row file).
 */
export function useTemplateCheck(message: Pick<CampaignMessage, TemplateField>): TemplateCheck {
  const parts: [TemplateField, string][] = [
    ['subject', message.subject ?? ''],
    ['previewText', message.previewText ?? ''],
    ['bodyHtml', message.bodyHtml ?? ''],
  ];
  const key = JSON.stringify(parts);
  const [check, setCheck] = useState<TemplateCheck>({ problem: undefined, fields: undefined, attributeFallback: undefined, protectedProblems: undefined });
  useEffect(() => {
    let current = true;
    void import('@postwoman/templating').then(({ attributeFallback, emailTemplateClient, protectedFieldProblems }) => {
      if (!current) return;
      const variables = (text: string) => {
        try {
          return emailTemplateClient.parseTemplate(text).variables;
        } catch {
          return null;
        }
      };
      // The verdict is the server's: all three joined. The part that fails on its own says where.
      const all = variables(parts.map(([, text]) => text).join(' '));
      const fallback = attributeFallback(message.bodyHtml ?? '');
      const protectedProblems = protectedFieldProblems(message);
      if (all) return setCheck({ problem: null, fields: all.filter((f) => f !== 'recipient'), attributeFallback: fallback, protectedProblems });
      setCheck({ problem: parts.find(([, text]) => !variables(text))?.[0] ?? 'unknown', fields: undefined, attributeFallback: fallback, protectedProblems });
    });
    return () => {
      current = false;
    };
  }, [key]);
  return check;
}


import { useEffect, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import type { EmailPreview, RecipientRowsPage } from '@postwoman/contracts';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '../api.js';
import { textOf } from './blockers.js';
import { useDraft } from './CampaignLayout.js';

// The live preview (P-17, SA-29 S4; mockups/campaign-page.html "Preview"): the email as one recipient
// gets it, rendered by the server with the real theme. The email is its own document (preview.html,
// with its own CSP) in an iframe with an empty sandbox: no scripts, no same-origin, because the body
// is officer HTML and the row is citizen data. It reloads when a save lands (revision) or the file changes; never polls.

const n = (x: number) => x.toLocaleString('en');

export function Preview() {
  const { draft, message, revision, recipients } = useDraft();
  const ready = recipients.state?.ready ?? null;
  const total = recipients.review?.counts.willReceive ?? 0;
  const [row, setRow] = useState<{ rowNo: number; position: number } | null>(null);
  const [preview, setPreview] = useState<EmailPreview | null>(null);
  const [problem, setProblem] = useState<'template' | 'error' | null>(null);
  const [atEnd, setAtEnd] = useState(false);
  const empty = !message.subject?.trim() && !textOf(message.bodyHtml ?? '');

  // A new file starts again from its first recipient.
  useEffect(() => {
    setRow(null);
    setAtEnd(false);
  }, [ready?.id]);

  useEffect(() => {
    if (empty) return;
    let live = true;
    api<EmailPreview>('GET', `/api/campaigns/${draft.id}/preview${row ? `?rowNo=${row.rowNo}` : ''}`).then(
      (p) => {
        if (!live) return;
        setPreview(p);
        setProblem(null);
        if (!row && p.row) setRow({ rowNo: p.row.rowNo, position: 1 });
      },
      (err: unknown) => live && setProblem(err instanceof ApiError && err.body.code === 'template_invalid' ? 'template' : 'error'),
    );
    return () => {
      live = false;
    };
  }, [draft.id, revision, row?.rowNo, ready?.id, empty]);

  const step = async (dir: 'before' | 'after') => {
    if (!row) return;
    const page = await api<RecipientRowsPage>('GET', `/api/campaigns/${draft.id}/recipients/rows?${dir}=${row.rowNo}&limit=1`).catch(() => null);
    const next = page?.rows[0];
    if (!next) return dir === 'after' && setAtEnd(true);
    setAtEnd(false);
    setRow({ rowNo: next.rowNo, position: row.position + (dir === 'after' ? 1 : -1) });
  };

  if (empty) {
    return (
      <div className="grid min-h-[22rem] place-items-center rounded-[calc(var(--radius)*1.4)] border border-border bg-background p-4 text-center">
        <p className="text-muted-foreground">
          Your email will appear here as citizens will see it,
          <br />
          once you write a subject and message.
        </p>
      </div>
    );
  }
  if (problem) {
    return (
      <p className="rounded-[calc(var(--radius)*1.4)] border border-border bg-background p-4 text-muted-foreground">
        {problem === 'template'
          ? 'Fix a field in your message: write each field with two curly brackets on both sides, like {{name}}. The preview shows once it can be read.'
          : "We couldn't load the preview. It will try again when your next change is saved."}
      </p>
    );
  }
  if (!preview) return <div className="h-[24rem] rounded-[calc(var(--radius)*1.4)] border border-border bg-background" />;

  const first = row?.position === 1;
  const last = atEnd || (row !== null && total > 0 && row.position >= total);
  const usesFields = /\{\{/.test(`${message.subject ?? ''} ${message.previewText ?? ''} ${message.bodyHtml ?? ''}`);
  const src = `/api/campaigns/${draft.id}/preview.html?${row ? `rowNo=${row.rowNo}&` : ''}v=${revision}`;
  const nav = row && (
    <div className="flex items-center gap-2 text-sm">
      <Button type="button" variant="outline" size="sm" unavailable={first} aria-disabled={first || undefined} aria-describedby={first ? 'pv-first' : undefined} onClick={() => !first && void step('before')}>
        <ChevronLeftIcon aria-hidden="true" />
        Previous
      </Button>
      <span className="tabular-nums">
        Row {n(row.rowNo)}
        {total > 0 && ` · ${n(row.position)} of ${n(total)}`}
      </span>
      <Button type="button" variant="outline" size="sm" unavailable={last} aria-disabled={last || undefined} aria-describedby={last ? 'pv-last' : undefined} onClick={() => !last && void step('after')}>
        Next
        <ChevronRightIcon aria-hidden="true" />
      </Button>
      <span id="pv-first" className="sr-only">
        This is the first recipient.
      </span>
      <span id="pv-last" className="sr-only">
        This is the last recipient.
      </span>
    </div>
  );
  return (
    <div className="space-y-3">
      {/* Which recipient, above the email (UX-31 M1). */}
      {nav}
      {!row && usesFields && <p className="text-sm text-muted-foreground">Fields show as {'{{name}}'} until you add recipients. Then you can preview each recipient's email.</p>}
      <Letter fromName={message.fromName?.trim() ? `${message.fromName.trim()} ${draft.sender.via}` : null} preview={preview} src={src} />
    </div>
  );
}

/**
 * The email as one row gets it, as a sheet: the sender, the subject and preheader, then the email in a
 * sandboxed frame. The page's preview and the Preview and test dialog (D-119) both draw it.
 */
export function Letter({ fromName, preview, src, className }: { fromName: string | null; preview: EmailPreview; src: string; className?: string }) {
  return (
    <div className={`rounded-[calc(var(--radius)*1.4)] border border-border bg-background p-4 ${className ?? ''}`}>
      {/* Sender, then subject, then preheader, each on its own line (status.html mail__from; no middots). */}
      <p className="mb-2 grid text-sm">
        <strong>{fromName ?? 'Your sender name'}</strong>
        <span>{preview.subject || 'No subject'}</span>
        {preview.preheader && <span className="text-xs text-muted-foreground">{preview.preheader}</span>}
      </p>
      {/* A sandboxed frame without scripts can't be measured, so it can't size to the email: it has a
          max height and scrolls inside (UX-31 M1). */}
      <iframe key={src} src={src} sandbox="" title="Email preview" className="h-[24rem] w-full rounded-[11px] border border-border bg-[#f6f1e7]" />
    </div>
  );
}

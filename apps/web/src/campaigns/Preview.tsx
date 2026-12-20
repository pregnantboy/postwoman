import type { EmailPreview } from '@postwoman/contracts';
import { FieldText } from './Envelope.js';

// The email preview (P-17, SA-29 S4): the email as one recipient gets it, rendered by the server with the
// real theme. The email is its own document (preview.html, with its own CSP) in an iframe with an empty
// sandbox: no scripts, no same-origin, because the body is officer HTML and the row is citizen data.

/**
 * The email as one row gets it, as a sheet: the sender, the subject and preheader, then the email in a
 * sandboxed frame. The page's preview and the Preview and test dialog (D-119) both draw it.
 */
export function Letter({ fromName, preview, src, className }: { fromName: string | null; preview: EmailPreview; src: string; className?: string }) {
  return (
    <div className={`rounded-lg border border-border bg-background p-4 ${className ?? ''}`}>
      {/* Sender, then subject, then preheader, each on its own line (status.html mail__from; no middots). */}
      <p className="mb-2 grid text-sm">
        <strong>{fromName ?? 'Your sender name'}</strong>
        <span>{preview.subject ? <FieldText text={preview.subject} /> : 'No subject'}</span>
        {preview.preheader && (
          <span className="text-xs text-muted-foreground">
            <FieldText text={preview.preheader} />
          </span>
        )}
      </p>
      <EmailFrame src={src} title="Email preview" />
    </div>
  );
}

/** The email as its own document in a frame with an empty sandbox: no scripts, no same-origin (SA-29 S4). The demo
 *  inbox draws its messages in the same frame (S-163). A sandboxed frame without scripts can't be measured, so it can't
 *  size to the email: it has a max height and scrolls inside (UX-31 M1). */
export function EmailFrame({ src, title }: { src: string; title: string }) {
  return <iframe key={src} src={src} sandbox="" title={title} className="h-[24rem] w-full rounded-lg border border-border bg-background" />;
}

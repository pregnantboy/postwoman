import { useRef, useState } from 'react';
import { UploadIcon } from 'lucide-react';
import { IMPORT_MAX_ROWS } from '@postwoman/contracts';
import { Button } from '@/components/ui/button';

// The CSV drop zone of the recipients dialog and the lists' Add, Replace and Remove dialog (recipients.html,
// lists.html .zone). Its own file, so the lists chunk doesn't pull in the campaign page.

/** Drop zone with one tab stop, Choose file (2.5.7: dragging is optional); the file input is hidden. */
export function UploadZone({ onFile, button }: { onFile: (file: File) => void; button: React.Ref<HTMLButtonElement> }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      className={`rounded-lg border-2 border-dashed px-6 py-8 text-center ${over ? 'border-primary bg-accent' : 'border-input bg-background'}`}
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const file = e.dataTransfer.files[0];
        if (file) onFile(file);
      }}
    >
      <UploadIcon className="mx-auto mb-2 size-8 text-muted-foreground" aria-hidden="true" />
      <p className="mb-3">Drag a CSV file here, or</p>
      <Button ref={button} type="button" variant="outline" onClick={() => input.current?.click()}>
        Choose file
      </Button>
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // picking the same file again still fires change
          if (file) onFile(file);
        }}
      />
      <p className="mt-3 mb-0 text-sm text-muted-foreground">CSV, up to {IMPORT_MAX_ROWS.toLocaleString('en')} rows and 200 MB</p>
    </div>
  );
}


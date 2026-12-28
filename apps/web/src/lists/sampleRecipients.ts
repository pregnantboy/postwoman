// Made-up recipients for the demo's Add recipients dialog. They go through the normal upload as a CSV file, so the
// api knows nothing about them. Only addresses the demo's RECIPIENT_ALLOWLIST lets through (docs/vercel-demo.md).

export const SAMPLE_SIZES = [10, 100, 1000] as const;
export type SampleSize = (typeof SAMPLE_SIZES)[number];

/**
 * How many bounce and how many report spam. At most 10 bounces: a send halts itself at more than 10 hard bounces that
 * are also more than 5% of what was sent (packages/core/src/delivery/control.ts).
 */
export const SAMPLE_PROBLEMS: Record<SampleSize, { bounces: number; complaints: number }> = {
  10: { bounces: 1, complaints: 1 },
  100: { bounces: 2, complaints: 1 },
  1000: { bounces: 10, complaints: 2 },
};

const NAMES = ['Tan Mei', 'Lim Wei', 'Siti Nur', 'Raj Kumar', 'Ong Hui', 'Priya Nair', 'Farid Hassan', 'Chua Li', 'Daniel Lee', 'Aisha Rahman'];

/** Part of every address in one sample. A bounced address is blocked for the whole demo, so no two samples share one. */
export const sampleTag = () => crypto.randomUUID().slice(0, 6);

export interface SampleRecipient {
  recipient: string;
  name: string;
}

export function sampleRecipients(size: SampleSize, problems: boolean, tag: string): SampleRecipient[] {
  const { bounces, complaints } = problems ? SAMPLE_PROBLEMS[size] : { bounces: 0, complaints: 0 };
  // Spread through the list, starting at row 3 so the preview shows a bounce.
  const at = (count: number, first: number) => new Set(Array.from({ length: count }, (_, i) => first + (i * size) / count));
  const bounceRows = at(bounces, 2);
  const complaintRows = at(complaints, 4);
  return Array.from({ length: size }, (_, i) => {
    const name = NAMES[i % NAMES.length]!;
    const label = `${tag}-${i + 1}`;
    const recipient = bounceRows.has(i)
      ? `bounce+${label}@simulator.amazonses.com`
      : complaintRows.has(i)
        ? `complaint+${label}@simulator.amazonses.com`
        : `${name.toLowerCase().replace(' ', '.')}+${label}@example.gov.sg`;
    return { recipient, name };
  });
}

export function sampleFile(rows: SampleRecipient[]): File {
  const csv = ['recipient,name', ...rows.map((r) => `${r.recipient},${r.name}`)].join('\r\n') + '\r\n';
  return new File([csv], 'sample-recipients.csv', { type: 'text/csv' });
}

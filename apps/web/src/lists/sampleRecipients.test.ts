import { describe, expect, it } from 'vitest';
import { SAMPLE_PROBLEMS, SAMPLE_SIZES, sampleFile, sampleRecipients, sampleTag } from './sampleRecipients.js';

const starting = (rows: { recipient: string }[], prefix: string) => rows.filter((r) => r.recipient.startsWith(prefix)).length;

describe('sample recipients (demo)', () => {
  it.each(SAMPLE_SIZES)('%i: all different, only addresses the demo may send to, and the stated problems', (size) => {
    const rows = sampleRecipients(size, true, 'k4f2ab');
    expect(new Set(rows.map((r) => r.recipient)).size).toBe(size);
    expect(rows.every((r) => /@(example\.gov\.sg|simulator\.amazonses\.com)$/.test(r.recipient) && r.name)).toBe(true);
    expect(starting(rows, 'bounce+')).toBe(SAMPLE_PROBLEMS[size].bounces);
    expect(starting(rows, 'complaint+')).toBe(SAMPLE_PROBLEMS[size].complaints);
    expect(SAMPLE_PROBLEMS[size].bounces).toBeLessThanOrEqual(10); // more could halt the send
    expect(rows[2]!.recipient).toBe('bounce+k4f2ab-3@simulator.amazonses.com'); // in the preview
  });

  it('without problems, everyone is at example.gov.sg', () => {
    expect(sampleRecipients(100, false, 'k4f2ab').every((r) => r.recipient.endsWith('@example.gov.sg'))).toBe(true);
  });

  it('two samples share no address, so one tester’s bounce never blocks another’s', () => {
    const first = new Set(sampleRecipients(10, true, sampleTag()).map((r) => r.recipient));
    expect(sampleRecipients(10, true, sampleTag()).some((r) => first.has(r.recipient))).toBe(false);
  });

  it('is a CSV with recipient and name', async () => {
    const file = sampleFile(sampleRecipients(10, true, 'k4f2ab'));
    const lines = (await file.text()).trimEnd().split('\r\n');
    expect(file.name).toBe('sample-recipients.csv');
    expect(lines.slice(0, 2)).toEqual(['recipient,name', 'tan.mei+k4f2ab-1@example.gov.sg,Tan Mei']);
    expect(lines).toHaveLength(11);
  });
});

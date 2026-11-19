import { describe, expect, it } from 'vitest';
import { usedByText } from './common.js';
import { pastedLines, pasteFile } from './listUpload.js';

describe('a paste becomes a one-column CSV (SA-59 §6)', () => {
  it('one address per line, trimmed, blanks dropped; each quoted under the header recipient', async () => {
    const lines = pastedLines(' a@example.com \r\n\n"odd,one"@example.com\n   \n');
    expect(lines).toEqual(['a@example.com', '"odd,one"@example.com']);
    const file = pasteFile(lines);
    expect(file.name).toBe('pasted-addresses.csv');
    expect(await file.text()).toBe('recipient\r\n"a@example.com"\r\n"""odd,one""@example.com"\r\n');
  });
});

describe('Used by on the lists index (lists.html)', () => {
  const use = (status: 'draft' | 'scheduled' | 'sending', name: string = status) => ({ id: 1, name, status, scheduledAt: null });
  it('what blocks delete first, then drafts, else Not in use', () => {
    expect(usedByText([use('draft'), use('scheduled', 'Nov')])).toBe('Scheduled: Nov');
    expect(usedByText([use('sending', 'Now')])).toBe('Sending: Now');
    expect(usedByText([use('draft'), use('draft')])).toBe('2 drafts');
    expect(usedByText([use('draft')])).toBe('1 draft');
    expect(usedByText([])).toBe('Not in use');
  });
});

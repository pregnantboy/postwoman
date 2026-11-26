import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from './StatusBadge.js';

const html = (status: Parameters<typeof StatusBadge>[0]['status'], problems: boolean | null) => renderToStaticMarkup(<StatusBadge status={status} problems={problems} />);
const word = (s: string) => s.replace(/<[^>]+>/g, '');

describe('StatusBadge (D-110 (3a), D-117 (1))', () => {
  it('Sent with problems only when sent and the server says so', () => {
    expect(word(html('sent', true))).toBe('Sent with problems');
    expect(html('sent', true)).toMatch(/text-warning/);
    expect(word(html('sent', false))).toBe('Sent');
    expect(word(html('sent', null))).toBe('Sent');
    expect(html('sent', false)).toMatch(/text-success/);
  });

  it('the other statuses ignore problems', () => {
    expect(word(html('sending', true))).toBe('Sending');
    expect(word(html('draft', true))).toBe('Draft');
    expect(html('halted', null)).toMatch(/text-danger/);
    // FE-94: the words Stop and Halt will show in the list (S-055, S-057).
    expect(word(html('halted', true))).toBe('Halted');
    expect(word(html('stopped', true))).toBe('Stopped');
  });

  it('a stopped or halted campaign whose stop job is still finishing reads Stopping, live (S-022, D-167)', () => {
    for (const status of ['stopped', 'halted'] as const) expect(word(renderToStaticMarkup(<StatusBadge status={status} problems={null} stopping />))).toBe('Stopping');
  });

  it('every icon is hidden from screen readers; the word carries the status', () => {
    for (const p of [true, false]) expect(html('sent', p)).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(html('sending', null)).not.toMatch(/<svg/); // list.html: no icon on Sending
    // Scheduled is the live tone too, with no icon (list.html, FE-109: 0 kB from lucide on /).
    expect(word(html('scheduled', null))).toBe('Scheduled');
    expect(html('scheduled', null)).toBe(html('sending', null).replace('Sending', 'Scheduled'));
  });
});

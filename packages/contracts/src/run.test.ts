import { expect, it } from 'vitest';
import { reportFilename } from './run.js';

it('reportFilename: the campaign name as a slug and the time taken in SGT (UX-58)', () => {
  expect(reportFilename('Flu jab reminder, Oct 2026', new Date('2026-10-30T03:20:00Z'))).toBe('flu-jab-reminder-oct-2026-report-30-oct-2026-1120.csv');
  expect(reportFilename('疫苗 / 💉', new Date('2026-12-31T16:05:00Z'))).toBe('campaign-report-1-jan-2027-0005.csv');
});

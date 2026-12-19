import { execSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { readyCampaign } from './campaign.js';
import { signIn } from './signin.js';
import { ports } from '../ports.js';

// FE-110 (S-054; SA-60 L11): a campaign scheduled in the send sheet is started by the real worker's 15 s poll
// within 15 s of its time, then sends to everyone once, with no tab action after scheduling.
const SINK = process.env.MAIL_SINK_URL ?? `http://127.0.0.1:${ports.ses}`;
const sgt = (ms: number) => new Date(ms + 8 * 3_600_000).toISOString();
const sql = (text: string) => execSync('docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -qtA -U postgres -d postwoman', { cwd: '../..', input: text }).toString().trim();

test('schedule for the next minute: Scheduled, then Starting within 15 s of the time, then Sent (L11)', async ({ page }) => {
  test.setTimeout(240_000);
  await signIn(page);
  const name = `Schedule ${Date.now()}`;
  const tag = Date.now().toString(36);
  const rows = [`a+${tag}@example.com`, `b+${tag}@example.com`];
  await readyCampaign(page, name, rows);

  // At least 30 s ahead, on a whole minute, so the time is still in the future when the request lands.
  const at = Math.ceil((Date.now() + 30_000) / 60_000) * 60_000;
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const sheet = page.getByRole('alertdialog', { name: 'Send this campaign?' });
  await sheet.getByRole('radio', { name: 'At a time I choose' }).check();
  await sheet.getByLabel('Date').fill(sgt(at).slice(0, 10));
  await sheet.getByLabel('Time (SGT)').fill(sgt(at).slice(11, 16));
  await sheet.getByRole('button', { name: 'Schedule for 2 recipients' }).click();
  const heading = page.locator('#run-h');
  await expect(heading).toHaveText(/^Scheduled for /);
  await expect(heading).toBeFocused();
  // Nothing goes out before the time.
  expect(((await (await fetch(`${SINK}/messages`)).json()) as { to: string[] }[]).filter((m) => m.to.some((t) => t.includes(tag)))).toEqual([]);

  // The page says Starting by itself at the time, then the run takes over once the poll has started it.
  await expect(heading).toHaveText('Starting…', { timeout: at - Date.now() + 5_000 });
  await expect(page.getByText('Status: Starting').or(page.getByText('Status: Sending')).or(page.getByText('Status: Sent'))).toBeAttached({ timeout: 15_000 + 15_000 });
  // The run was made by the poll within 15 s of the time (plus a second for the job to be picked up).
  const lag = Number(sql(`SELECT extract(epoch FROM r.created_at - c.scheduled_at) FROM campaign_runs r JOIN campaigns c ON c.id = r.campaign_id WHERE c.name = '${name}'`));
  expect(lag).toBeGreaterThanOrEqual(0);
  expect(lag).toBeLessThan(16);
  await expect(heading).toHaveText('Sent to 2 of 2', { timeout: 90_000 });
  await expect
    .poll(async () => {
      const messages = (await (await fetch(`${SINK}/messages`)).json()) as { to: string[] }[];
      return rows.map((r) => messages.filter((m) => m.to.includes(r)).length);
    }, { timeout: 30_000 })
    .toEqual([1, 1]);
});

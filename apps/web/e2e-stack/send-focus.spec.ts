import { execSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { signIn } from './signin.js';

// A1 with D-123 (3): when only the message blocks sending, pressing the unavailable Send focuses what
// to fix: a field that doesn't parse lands on its error note, an empty body on the body.
const sql = (text: string) =>
  execSync('docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -qtA -U postgres -d postwoman', { cwd: '../..', input: text }).toString().trim();

test('an unavailable Send focuses the message field to fix (A1, D-123 (3))', async ({ page }) => {
  await signIn(page);
  const call = (method: 'POST' | 'PUT', path: string, data: unknown) => page.request.fetch(path, { method, data, headers: { 'x-postwoman-csrf': '1' } });
  const { id } = (await (await call('POST', '/api/campaigns', { name: 'Focus the fix', kind: 'standard' })).json()) as { id: number };
  await call('PUT', `/api/campaigns/${id}/message`, { version: 1, fromName: 'Ministry of Health', subject: 'Hello {{name}', bodyHtml: '<p>Dear {{name}}</p>' });
  // A checked file, so To and From are done and only the message is left.
  sql(`WITH i AS (INSERT INTO imports (campaign_id, s3_key, filename, status, columns, row_count)
                  VALUES (${id}, 'campaigns/${id}/${crypto.randomUUID()}.csv', 'flu.csv', 'ready', '{recipient,name}', 1) RETURNING id)
       INSERT INTO import_rows (import_id, row_no, recipient_normalised, params) SELECT i.id, 2, 'a@example.com', '{"name":"Ann"}' FROM i;`);
  await page.goto(`/campaigns/${id}`);
  const send = page.getByRole('button', { name: 'Send', exact: true });
  await expect(page.locator('#send-why')).toHaveText('Fix the flagged section first: Message.');
  await send.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#msg-flag-subject')).toBeFocused();
  await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveAttribute('aria-invalid', 'true');

  // The subject fixed and the body emptied: Send's reason is the message, and the body takes focus.
  const draft = (await (await page.request.get(`/api/campaigns/${id}`)).json()) as { version: number };
  await call('PUT', `/api/campaigns/${id}/message`, { version: draft.version, subject: 'Hello {{name}}', bodyHtml: '' });
  await page.reload();
  await expect(page.locator('#send-why')).toHaveText('To send: add a message.');
  await send.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Message' })).toBeFocused();
});

import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';

// S-038, D-160 (2): fallbacks work in text only. A {{field|x}} in a link address survives the save, flags
// Message on the campaign page (useTemplateCheck's lazy templating) and holds Send, as the server's
// fallback_in_attribute does.

async function draft(page: Page, bodyHtml: string) {
  const call = (method: 'POST' | 'PUT', path: string, data: unknown) => page.request.fetch(path, { method, data, headers: { 'x-postwoman-csrf': '1' } });
  const { id } = (await (await call('POST', '/api/campaigns', { name: `Fallback ${Date.now()}`, kind: 'standard' })).json()) as { id: number };
  await call('PUT', `/api/campaigns/${id}/message`, { version: 1, subject: 'Hello', bodyHtml });
  return id;
}

test('a fallback in a link flags Message and holds Send; one in text does not (S-038, D-160 (2))', async ({ page }) => {
  await signIn(page);
  await page.goto(`/campaigns/${await draft(page, '<p>Hi {{name|there}}, <a href="{{form_url|https://go.gov.sg/x}}">fill in the form</a></p>')}`);
  await expect(page.locator('#msg-flag-message')).toHaveText('Fallbacks work in text only. Remove “|https://go.gov.sg/x” from the link “fill in the form”.');
  await expect(page.getByText('Fix the flagged section first: Message.')).toBeVisible();
});

import { defineConfig, devices } from '@playwright/test';
import { ports } from './ports.js';

// Login and session flows against the full local stack (S-010/S-011): `docker compose up -d`
// first. The web dev server proxies /api to the api; the mail sink is the fake SES.
export default defineConfig({
  testDir: 'e2e-stack',
  outputDir: 'test-results-stack', // not the editor suite's test-results, so parallel runs don't clash
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  // localhost, not 127.0.0.1: the session cookie is Secure, which browsers allow on http://localhost.
  // Reduced motion: no colour transitions for axe to catch mid-fade (a button changing variant).
  use: { baseURL: process.env.WEB_URL ?? `http://localhost:${ports.web}`, trace: 'retain-on-failure', contextOptions: { reducedMotion: 'reduce' } },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});

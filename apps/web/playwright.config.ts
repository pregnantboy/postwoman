import { defineConfig, devices } from '@playwright/test';
import { ports } from './ports.js';

// Runs against the built app (vite preview), so bundle sizes are the real ones. E2E_PORT lets two
// runs share a machine without one reusing (and then losing) the other's server.
const port = ports.e2e;

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `vite build && vite build -c vite.unlock.config.ts --logLevel warn && vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI,
    // Compiles in the /editor test harness (routes.tsx); the default build has none.
    env: { VITE_EDITOR_HARNESS: '1' },
  },
});

import type { StorybookConfig } from '@storybook/react-vite';

// The review surface for Envelope components (D-116). Dev-only: nothing here is imported by the app,
// so the app's bundle and its D-075 budgets don't change. Vite's own config (Tailwind, aliases) applies.
const config: StorybookConfig = {
  stories: ['../src/**/*.stories.tsx'],
  addons: ['@storybook/addon-a11y'],
  framework: '@storybook/react-vite',
  core: { disableTelemetry: true },
};
export default config;

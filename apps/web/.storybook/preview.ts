import type { Preview } from '@storybook/react-vite';
import '../src/styles/globals.css';

// Every story at the two widths the reviews use (1280 and 320), with axe failing the story (D-116).
const preview: Preview = {
  parameters: {
    layout: 'padded',
    a11y: { test: 'error', options: { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } },
    viewport: {
      options: {
        desktop: { name: '1280', styles: { width: '1280px', height: '720px' } },
        narrow: { name: '320', styles: { width: '320px', height: '900px' } },
      },
    },
  },
  initialGlobals: { viewport: { value: 'desktop' } },
};
export default preview;

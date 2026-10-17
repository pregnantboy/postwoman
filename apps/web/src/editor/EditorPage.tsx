import { useState } from 'react';
import { RichTextEditor } from './RichTextEditor.js';

// Lazy route for the editor until the campaign Message step exists (S-031a). Hosts are legacy's
// allowedImageSources (legacy/frontend/src/locales/en/messages.po:90); S-033 moves them to config.
const IMAGE_HOSTS = ['file.go.gov.sg', 'file.for.sg', 'file.for.edu.sg', 'postman.gov.sg', 'api.postman.gov.sg', 'api-staging.postman.gov.sg', 'localhost:4000'];
const SAMPLE = '<p>Dear {{name}},</p><p>Your flu vaccination is at {{clinic}} on {{date}}.</p><p>Ministry of Health</p>';

export function Component() {
  const [html, setHtml] = useState(SAMPLE);
  return (
    <>
      <title>Editor · Postwoman</title>
      <main id="main" tabIndex={-1}>
        <h1>Editor</h1>
        <p id="message-label">Message</p>
        <RichTextEditor value={SAMPLE} onChange={setHtml} labelledBy="message-label" fields={['name', 'clinic', 'date', 'recipient']} imageHosts={IMAGE_HOSTS} />
        <h2>Saved HTML</h2>
        <pre data-testid="saved-html">{html}</pre>
      </main>
    </>
  );
}

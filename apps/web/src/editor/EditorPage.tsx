import { useRef, useState } from 'react';
import { Page } from '../routes.js';
import { RichTextEditor, type EditorHandle } from './RichTextEditor.js';

// Test harness for the editor's Playwright specs (apps/web/e2e). Not linked from the app.
// ?readonly=1 and ?error=1 exercise those props. Hosts are legacy's allowedImageSources
// (legacy/frontend/src/locales/en/messages.po:90).
const IMAGE_HOSTS = ['file.go.gov.sg', 'file.for.sg', 'file.for.edu.sg', 'postman.gov.sg', 'api.postman.gov.sg', 'api-staging.postman.gov.sg', 'localhost:4000'];
const FIELDS = ['name', 'date', 'recipient'];
const SAMPLE = '<p>Dear {{name}},</p><p>Your flu vaccination is at {{clinic}} on {{date}}.</p><p>Ministry of Health</p>';

export function Component() {
  const query = new URLSearchParams(location.search);
  const [html, setHtml] = useState(SAMPLE);
  const [blurs, setBlurs] = useState(0);
  const editor = useRef<EditorHandle>(null);
  return (
    <Page title="Editor">
      <p id="message-label">Message</p>
      <RichTextEditor
        ref={editor}
        value={SAMPLE}
        onChange={setHtml}
        onBlur={() => setBlurs((n) => n + 1)}
        labelledBy="message-label"
        describedBy={query.has('error') ? 'message-error' : undefined}
        readOnly={query.has('readonly')}
        fields={FIELDS}
        imageHosts={IMAGE_HOSTS}
      />
      {query.has('error') && <p id="message-error">Your message has no text we can send. Add some text.</p>}
      <p>
        <button type="button">Next: Recipients</button> <button type="button" onClick={() => editor.current?.focus()}>Write your message</button>
      </p>
      <h2>Saved HTML</h2>
      <pre data-testid="saved-html">{html}</pre>
      <p data-testid="blurs">{blurs}</p>
    </Page>
  );
}

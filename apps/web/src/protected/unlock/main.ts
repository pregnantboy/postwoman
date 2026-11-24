import './unlock.css';

// The citizen message page's only script (ADR 0006 §6, D-165; reshaped from the password page in S-149). `unlock`
// renders the page with the message already sanitised into the frame's srcdoc, so this only sizes the frame: as tall as
// its content, with no scrollbar of its own. allow-same-origin lets this page read the frame's height, never run
// anything in it. Measured on load, on each image load and on any resize after.

const frame = document.getElementById('frame') as HTMLIFrameElement | null;

function fit() {
  const doc = frame?.contentDocument;
  if (frame && doc) frame.style.height = `${doc.documentElement.scrollHeight}px`;
}

function watch() {
  const doc = frame?.contentDocument;
  if (!doc) return;
  fit();
  for (const img of doc.images) img.addEventListener('load', fit);
  new ResizeObserver(fit).observe(doc.documentElement);
}

// The frame may finish loading before this module runs.
if (frame?.contentDocument?.readyState === 'complete') watch();
else frame?.addEventListener('load', watch, { once: true });

// Public interface of the demo module (S-161): the Vercel demo's email transport, and the fake SES it shares code with.
export { createDemoSes, DEMO_MAIL_KEY, DEMO_SES_EVENTS_KEY, demoOtpKey, type DemoMail, type SesSender } from './transport.js';
export { createFakeSes, sesEvents, storedMessage, type FakeSesStats, type StoredMessage } from './fake-ses.js';
export { demoMailSources } from './sources.js';
export { resetDemo } from './reset.js';

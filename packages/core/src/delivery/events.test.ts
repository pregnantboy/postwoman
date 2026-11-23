import { sesEvents, type StoredMessage } from '@postwoman/testkit';
import { describe, expect, it } from 'vitest';
import { nextStatus, parseSesEvent } from './events.js';


const message = (to: string, tags: Record<string, string> = { delivery_id: '42', run_id: '7' }): StoredMessage => ({
  messageId: 'msg-1',
  receivedAt: '2026-11-02T03:00:00.000Z',
  from: '"MOH via Postman" <info@mail.postman.gov.sg>',
  to: [to],
  cc: [],
  bcc: [],
  replyTo: [],
  subject: 'Hello',
  headers: [],
  tags: Object.entries(tags).map(([Name, Value]) => ({ Name, Value })),
  configurationSet: 'pw-local-tracking',
});
const events = (to: string, tags?: Record<string, string>) => sesEvents(message(to, tags)).map((e) => parseSesEvent(JSON.stringify(e)));

describe('parseSesEvent (P-13 identity, infra.md §6.1)', () => {
  it('a Delivery: ids from the tags, identity from its own timestamp, no subject or headers kept in raw', () => {
    const [e] = events('Citizen@Example.com');
    expect(e).toMatchObject({ type: 'Delivery', kind: 'campaign', deliveryId: 42, runId: 7, messageId: 'msg-1', blacklist: [], errorCode: null });
    expect(e!.providerEventId).toBe(`Delivery:msg-1:${e!.occurredAt.toISOString()}`);
    expect(JSON.stringify(e!.raw)).not.toContain('Hello');
    expect(e!.raw.mail).not.toHaveProperty('destination');
  });

  it('a hard bounce blacklists the bounced address, keyed on its feedbackId', () => {
    const [e] = events('bounce+1@simulator.amazonses.com');
    expect(e).toMatchObject({ type: 'Bounce', errorCode: 'hard_bounce', errorDetail: 'Permanent/General', blacklist: [{ address: 'bounce+1@simulator.amazonses.com', reason: 'hard_bounce' }] });
    expect(e!.providerEventId).toMatch(/^Bounce:msg-1:[0-9a-f-]+-000000$/);
  });

  it.each(['bcc_copy', 'completion', 'api_key_expiry'])('a %s bounce (system mail, no delivery id) blacklists the address and names no delivery (S-058, S-081, IE-59)', (kind) => {
    const [e] = events('bounce@simulator.amazonses.com', { kind, campaign: '9' });
    expect(e).toMatchObject({ type: 'Bounce', kind, deliveryId: null, blacklist: [{ address: 'bounce@simulator.amazonses.com', reason: 'hard_bounce' }] });
  });

  it('a soft bounce blacklists nothing', () => {
    const [e] = events('transientbounce@simulator.amazonses.com');
    expect(e).toMatchObject({ errorCode: 'soft_bounce', blacklist: [] });
  });

  it('complaints blacklist from complainedRecipients, with or without a feedback type; not-spam is exempt', () => {
    expect(events('complaint@simulator.amazonses.com')[1]).toMatchObject({ type: 'Complaint', errorDetail: 'abuse', blacklist: [{ reason: 'complaint' }] });
    expect(events('complaintnotype@simulator.amazonses.com')[1]).toMatchObject({ errorDetail: null, blacklist: [{ reason: 'complaint' }] });
    const raw = sesEvents(message('complaint@simulator.amazonses.com'))[1]!;
    (raw.complaint as { complaintFeedbackType: string }).complaintFeedbackType = 'not-spam';
    expect(parseSesEvent(JSON.stringify(raw)).blacklist).toEqual([]);
  });

  it('a Reject takes mail.timestamp (it has no block timestamp)', () => {
    const [e] = events('reject@simulator.amazonses.com');
    expect(e).toMatchObject({ type: 'Reject', occurredAt: new Date('2026-11-02T03:00:00.000Z'), errorDetail: 'Bad content' });
  });

  it('OTP and test mail: no delivery, the kind tag', () => {
    expect(events('bounce@simulator.amazonses.com', { kind: 'otp' })[0]).toMatchObject({ kind: 'otp', deliveryId: null, blacklist: [{ reason: 'hard_bounce' }] });
  });

  it('an unknown eventType parses as other; a body without the basics throws', () => {
    expect(parseSesEvent(JSON.stringify({ eventType: 'Rendering Failure', mail: { messageId: 'm', timestamp: '2026-11-02T03:00:00Z' } })).type).toBe('other');
    for (const body of ['{not json', '{}', '{"eventType":"Delivery","mail":{"messageId":"m"}}', '{"eventType":"Delivery","mail":{"messageId":"m","timestamp":"2026-11-02T03:00:00Z"}}']) {
      expect(() => parseSesEvent(body)).toThrow();
    }
  });
});

describe('parseSesEvent: transactional fields (S-082, SA-61 §4.9)', () => {
  const mail = { messageId: 'm', timestamp: '2026-11-02T03:00:00Z', tags: { kind: ['transactional'], transactional_id: ['42'] } };
  it('Send (Q-A2): mail.timestamp, the transactional id', () => {
    expect(parseSesEvent(JSON.stringify({ eventType: 'Send', mail, send: {} }))).toMatchObject({
      type: 'Send', kind: 'transactional', transactionalId: 42, deliveryId: null, occurredAt: new Date('2026-11-02T03:00:00Z'), recipients: [],
    });
  });
  it('the addresses each event is about, and bounce/complaint types for error_code', () => {
    const at = '2026-11-02T03:00:01Z';
    expect(parseSesEvent(JSON.stringify({ eventType: 'Delivery', mail, delivery: { timestamp: at, recipients: ['R@Agency.gov.sg'] } })).recipients).toStrictEqual(['r@agency.gov.sg']);
    expect(
      parseSesEvent(JSON.stringify({ eventType: 'Bounce', mail, bounce: { timestamp: at, feedbackId: 'f', bounceType: 'Transient', bounceSubType: 'MailboxFull', bouncedRecipients: [{ emailAddress: 'r@agency.gov.sg' }] } })),
    ).toMatchObject({ recipients: ['r@agency.gov.sg'], bounceType: 'Transient', subType: 'MailboxFull', blacklist: [] });
    expect(
      parseSesEvent(JSON.stringify({ eventType: 'Complaint', mail, complaint: { timestamp: at, feedbackId: 'g', complaintFeedbackType: 'abuse', complaintSubType: null, complainedRecipients: [{ emailAddress: 'r@agency.gov.sg' }] } })),
    ).toMatchObject({ recipients: ['r@agency.gov.sg'], feedbackType: 'abuse', subType: null });
  });
});

describe('nextStatus: every cell of the SA-30 P-13 table (E7)', () => {
  const EVENTS = ['Delivery', 'Open', 'Bounce', 'Complaint', 'Reject', 'DeliveryDelay', 'other'] as const;
  const TABLE: Record<string, string[]> = {
    //            Delivery     Open       Bounce     Complaint     Reject      DeliveryDelay other
    sending: ['delivered', 'opened', 'bounced', 'complained', 'rejected', 'same', 'same'],
    unconfirmed: ['delivered', 'opened', 'bounced', 'complained', 'rejected', 'same', 'same'],
    accepted: ['delivered', 'opened', 'bounced', 'complained', 'rejected', 'same', 'same'],
    delivered: ['same', 'opened', 'bounced', 'complained', 'same', 'same', 'same'],
    opened: ['same', 'same', 'bounced', 'complained', 'same', 'same', 'same'],
    bounced: ['same', 'same', 'same', 'complained', 'same', 'same', 'same'],
    rejected: ['same', 'same', 'same', 'complained', 'same', 'same', 'same'],
    complained: ['same', 'same', 'same', 'same', 'same', 'same', 'same'],
    queued: Array(7).fill('unexpected'),
    failed: Array(7).fill('unexpected'),
    unsent: Array(7).fill('unexpected'),
  };
  for (const [from, row] of Object.entries(TABLE)) {
    it.each(EVENTS.map((e, i) => [e, row[i]]))(`${from} + %s → %s`, (event, to) => expect(nextStatus(from, event)).toBe(to));
  }
});

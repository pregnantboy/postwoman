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
    expect(parseSesEvent(JSON.stringify({ eventType: 'Send', mail: { messageId: 'm', timestamp: '2026-11-02T03:00:00Z' } })).type).toBe('other');
    for (const body of ['{not json', '{}', '{"eventType":"Delivery","mail":{"messageId":"m"}}', '{"eventType":"Delivery","mail":{"messageId":"m","timestamp":"2026-11-02T03:00:00Z"}}']) {
      expect(() => parseSesEvent(body)).toThrow();
    }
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

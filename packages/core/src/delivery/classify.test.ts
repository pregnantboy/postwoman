import { describe, expect, it } from 'vitest';
import { classifySendError, type SendClass } from './classify.js';

// Every row of SA-30 P-11 (R19).
const sdk = (name: string, message = '', httpStatusCode = 400) => Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
const net = (code: string) => Object.assign(new Error(code), { code });

describe('classifySendError (P-11)', () => {
  it.each<[string, unknown, SendClass]>([
    ['MessageRejected', sdk('MessageRejected', 'Email address is not verified'), 'rejected_permanent'],
    ['BadRequestException', sdk('BadRequestException', 'Invalid address'), 'rejected_permanent'],
    ['TooManyRequestsException (rate)', sdk('TooManyRequestsException', 'Maximum sending rate exceeded.', 429), 'throttled'],
    ['LimitExceededException (rate)', sdk('LimitExceededException', 'Rate exceeded'), 'throttled'],
    ['TooManyRequestsException (daily quota)', sdk('TooManyRequestsException', 'Daily message quota exceeded.', 429), 'account_blocked'],
    ['LimitExceededException (daily quota)', sdk('LimitExceededException', 'daily sending quota exceeded'), 'account_blocked'],
    ['AccountSuspendedException', sdk('AccountSuspendedException'), 'account_blocked'],
    ['SendingPausedException', sdk('SendingPausedException'), 'account_blocked'],
    ['MailFromDomainNotVerifiedException', sdk('MailFromDomainNotVerifiedException'), 'account_blocked'],
    ['NotFoundException (configuration set missing)', sdk('NotFoundException', 'Configuration set does not exist', 404), 'account_blocked'],
    ['5xx from SES', sdk('InternalFailure', 'We encountered an internal error', 500), 'not_sent_transient'],
    ['503 from SES', sdk('ServiceUnavailable', '', 503), 'not_sent_transient'],
    ['ECONNREFUSED', net('ECONNREFUSED'), 'not_sent_transient'],
    ['ENOTFOUND', net('ENOTFOUND'), 'not_sent_transient'],
    ['EAI_AGAIN in cause', Object.assign(new Error('fetch failed'), { cause: net('EAI_AGAIN') }), 'not_sent_transient'],
    ['ECONNRESET', net('ECONNRESET'), 'ambiguous'],
    ['EPIPE', net('EPIPE'), 'ambiguous'],
    ['connect timeout (@smithy setConnectionTimeout)', Object.assign(new Error('@smithy/node-http-handler - the request socket did not establish a connection with the server within the configured timeout of 3000 ms.'), { name: 'TimeoutError' }), 'not_sent_transient'],
    ['request timeout (throwOnRequestTimeout)', Object.assign(new Error('@smithy/node-http-handler - [ERROR] a request has exceeded the configured 15000 ms requestTimeout.'), { name: 'TimeoutError', code: 'ETIMEDOUT' }), 'ambiguous'],
    ['socket timeout', Object.assign(new Error('@smithy/node-http-handler - the request socket timed out after 15000 ms of inactivity (configured by client requestHandler).'), { name: 'TimeoutError' }), 'ambiguous'],
    ['AccessDeniedException (IAM)', sdk('AccessDeniedException', 'not authorized to perform ses:SendEmail', 403), 'account_blocked'],
    ['CredentialsProviderError (no credentials, nothing sent)', Object.assign(new Error('Could not load credentials from any providers'), { name: 'CredentialsProviderError' }), 'account_blocked'],
    ['AbortError', Object.assign(new Error('aborted'), { name: 'AbortError' }), 'ambiguous'],
    ['an unknown 4xx exception', sdk('SomethingNewException'), 'account_blocked'],
    ['an unknown error with no response', Object.assign(new Error('weird'), { name: 'SomethingNewException' }), 'ambiguous'],
    ['not an Error', 'boom', 'ambiguous'],
    ['undefined', undefined, 'ambiguous'],
  ])('%s → %s', (_label, err, expected) => {
    expect(classifySendError(err)).toBe(expected);
  });
});

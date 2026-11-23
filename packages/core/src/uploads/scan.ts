import { z } from 'zod';
import type { FileStatus } from '@postwoman/contracts';

// GuardDuty Malware Protection for S3 (D-163; infra.md §1.5 item 4): EventBridge puts each "GuardDuty Malware
// Protection Object Scan Result" on SQS scan-results, and the same result is the object tag
// GuardDutyMalwareScanStatus. The fake scanner (SCANNER=fake) writes both in the same shape.

export const SCAN_RESULTS = ['NO_THREATS_FOUND', 'THREATS_FOUND', 'UNSUPPORTED', 'ACCESS_DENIED', 'FAILED'] as const;
export type ScanResult = (typeof SCAN_RESULTS)[number];

const object = z.object({ bucketName: z.string().min(1), objectKey: z.string().min(1) });
const scanResult = z.object({
  source: z.literal('aws.guardduty'),
  'detail-type': z.literal('GuardDuty Malware Protection Object Scan Result'),
  detail: z.object({ s3ObjectDetails: object, scanResultDetails: z.object({ scanResultStatus: z.enum(SCAN_RESULTS) }) }),
});
// Scanned, but the tag couldn't be written (ACCESS_DENIED, MAX_TAG_LIMIT_EXCEEDED): the S3 gate would refuse the object
// for ever, so it is scan_failed (infra.md §1.5 item 4).
const postScanFailed = z.object({
  source: z.literal('aws.guardduty'),
  'detail-type': z.literal('GuardDuty Malware Protection Post Scan Action Failed'),
  detail: z.object({ s3ObjectDetails: object }),
});

/**
 * One scan-result message body. Null for another GuardDuty detail-type (the caller logs and deletes it); throws on
 * anything else, which is left on the queue for the DLQ.
 */
export function parseScanEvent(body: string): { bucket: string; key: string; result: ScanResult } | null {
  const raw = JSON.parse(body) as unknown;
  const failed = postScanFailed.safeParse(raw);
  if (failed.success) return { bucket: failed.data.detail.s3ObjectDetails.bucketName, key: failed.data.detail.s3ObjectDetails.objectKey, result: 'FAILED' };
  const other = z.object({ source: z.literal('aws.guardduty'), 'detail-type': z.string() }).safeParse(raw);
  if (other.success && other.data['detail-type'] !== 'GuardDuty Malware Protection Object Scan Result') return null;
  const e = scanResult.parse(raw);
  return { bucket: e.detail.s3ObjectDetails.bucketName, key: e.detail.s3ObjectDetails.objectKey, result: e.detail.scanResultDetails.scanResultStatus };
}

/** The status a scan result leads to, before the signature check; null: clean, so check the signature next (SA-67 §5). */
export function statusForScan(result: ScanResult): Exclude<FileStatus, 'pending' | 'ready' | 'wrong_type' | 'abandoned' | 'removed'> | null {
  switch (result) {
    case 'NO_THREATS_FOUND':
      return null;
    case 'THREATS_FOUND':
      return 'infected';
    case 'UNSUPPORTED':
      return 'unsupported'; // a file it can't open, say a password-protected PDF, is refused (D-164 Q-U4)
    case 'ACCESS_DENIED':
    case 'FAILED':
      return 'scan_failed';
  }
}

/** A scan-result event as GuardDuty sends it; the fake scanner sends this, and tests use it as the fixture. */
export const scanEvent = (bucket: string, key: string, result: ScanResult) => ({
  version: '0',
  id: '72c7d362-737a-6dce-fc78-9e27a0171419',
  'detail-type': 'GuardDuty Malware Protection Object Scan Result',
  source: 'aws.guardduty',
  account: '111122223333',
  time: new Date().toISOString(),
  region: 'ap-southeast-1',
  resources: ['arn:aws:guardduty:ap-southeast-1:111122223333:malware-protection-plan/b4c7f464ab3a4EXAMPLE'],
  detail: {
    schemaVersion: '1.0',
    scanStatus: result === 'FAILED' ? 'FAILED' : result === 'UNSUPPORTED' || result === 'ACCESS_DENIED' ? 'SKIPPED' : 'COMPLETED',
    resourceType: 'S3_OBJECT',
    s3ObjectDetails: { bucketName: bucket, objectKey: key, eTag: 'ASIAI44QH8DHBEXAMPLE', versionId: 'd41d8cd98f00b204e9800998EXAMPLE', s3Throttled: false },
    scanResultDetails: {
      scanResultStatus: result,
      threats: result === 'THREATS_FOUND' ? [{ name: 'EICAR-Test-File (not a virus)' }] : null,
      ...(result === 'UNSUPPORTED' && { statusReasons: ['PASSWORD_PROTECTED'] }),
      ...(result === 'ACCESS_DENIED' && { statusReasons: ['SSE_C_ENCRYPTED_OBJECT'] }),
    },
  },
});

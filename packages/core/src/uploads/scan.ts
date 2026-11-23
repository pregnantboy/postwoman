import { z } from 'zod';
import type { FileStatus } from '@postwoman/contracts';

// GuardDuty Malware Protection for S3 (D-163; infra.md §1.5 item 4): EventBridge puts each "GuardDuty Malware
// Protection Object Scan Result" on SQS scan-results, and the same result is the object tag
// GuardDutyMalwareScanStatus. The fake scanner (SCANNER=fake) writes both in the same shape.

export const SCAN_TAG = 'GuardDutyMalwareScanStatus';
export const SCAN_RESULTS = ['NO_THREATS_FOUND', 'THREATS_FOUND', 'UNSUPPORTED', 'ACCESS_DENIED', 'FAILED'] as const;
export type ScanResult = (typeof SCAN_RESULTS)[number];

const event = z.object({
  source: z.literal('aws.guardduty'),
  'detail-type': z.literal('GuardDuty Malware Protection Object Scan Result'),
  detail: z.object({
    s3ObjectDetails: z.object({ bucketName: z.string().min(1), objectKey: z.string().min(1) }),
    scanResultDetails: z.object({ scanResultStatus: z.enum(SCAN_RESULTS) }),
  }),
});

/** One scan-result message body; throws on anything else (it is left on the queue for the DLQ). */
export function parseScanEvent(body: string): { bucket: string; key: string; result: ScanResult } {
  const e = event.parse(JSON.parse(body));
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
    scanStatus: result === 'FAILED' || result === 'ACCESS_DENIED' ? 'FAILED' : 'COMPLETED',
    resourceType: 'S3_OBJECT',
    s3ObjectDetails: { bucketName: bucket, objectKey: key, eTag: 'ASIAI44QH8DHBEXAMPLE', versionId: 'd41d8cd98f00b204e9800998EXAMPLE', s3Throttled: false },
    scanResultDetails: { scanResultStatus: result, threats: result === 'THREATS_FOUND' ? [{ name: 'EICAR-Test-File (not a virus)' }] : null },
  },
});

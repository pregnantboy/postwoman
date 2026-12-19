import { Readable } from 'node:stream';

// The attachments bucket under its AWS policy (infra.md §1.5, `DenyUnscannedReads`), as an S3 client `requestHandler`:
// GetObject and HeadObject (both s3:GetObject) on an object with no scan tag are AccessDenied, as for every principal
// but GuardDuty; GetObjectTagging, ListObjectVersions and DeleteObject are allowed. Virtual-hosted requests (no
// S3_ENDPOINT), so the path is the key. SA-73 P1-6: the backstop must work under this policy.

export interface PolicyBucket {
  /** key → scan tag value, or null for an unscanned object. */
  objects: Map<string, string | null>;
  /** Keys whose GetObjectTagging is refused too: an error that isn't "no such key". */
  denyTagging: Set<string>;
  /** Every request as `<METHOD> <key>[?<subresource>]`. */
  requests: string[];
  requestHandler: { handle(request: { method: string; path: string; query?: Record<string, unknown> }): Promise<{ response: unknown }> };
}

const xml = (body: string) => `<?xml version="1.0" encoding="UTF-8"?>${body}`;
const error = (code: string) => xml(`<Error><Code>${code}</Code><Message>${code}</Message></Error>`);

export function policyBucket(): PolicyBucket {
  const objects = new Map<string, string | null>();
  const denyTagging = new Set<string>();
  const requests: string[] = [];
  const reply = (statusCode: number, body = '') => ({
    response: { statusCode, headers: body ? { 'content-type': 'application/xml' } : {}, body: Readable.from(body ? [Buffer.from(body)] : []) },
  });
  return {
    objects,
    denyTagging,
    requests,
    requestHandler: {
      async handle({ method, path, query = {} }) {
        const key = decodeURIComponent(path.replace(/^\//, ''));
        const sub = ['tagging', 'versions'].find((s) => s in query);
        requests.push(`${method} ${key}${sub ? `?${sub}` : ''}`);
        if (method === 'GET' && sub === 'versions') return reply(200, xml('<ListVersionsResult></ListVersionsResult>'));
        if (method === 'DELETE') return (objects.delete(key), reply(204));
        if (!objects.has(key)) return reply(404, method === 'HEAD' ? '' : error('NoSuchKey'));
        const tag = objects.get(key);
        if (sub === 'tagging') {
          if (denyTagging.has(key)) return reply(403, error('AccessDenied'));
          const set = tag ? `<Tag><Key>GuardDutyMalwareScanStatus</Key><Value>${tag}</Value></Tag>` : '';
          return reply(200, xml(`<Tagging><TagSet>${set}</TagSet></Tagging>`));
        }
        if (!tag) return reply(403, method === 'HEAD' ? '' : error('AccessDenied')); // DenyUnscannedReads
        return reply(200, 'x');
      },
    },
  };
}

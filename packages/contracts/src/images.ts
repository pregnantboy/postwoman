// S-033 (SA-47 §3, D-134 (3), (4)): the one image-source rule, shared by the server's blocker, the
// renderer, the campaign page's blocker and the editor, so they can't disagree (I3). Legacy only
// checked in the browser (legacy/frontend/src/components/common/rich-text-editor/utils/image.ts:26-30).

/**
 * Hosts a message may load images from (legacy allowedImageSources, legacy/frontend/src/locales/en/messages.po:90).
 * A code constant (D-132 (2)): the server enforces them (S-033), and the app CSP's img-src allows them (D-127).
 */
export const IMAGE_HOSTS = ['file.go.gov.sg', 'file.for.sg', 'file.for.edu.sg', 'postman.gov.sg', 'api.postman.gov.sg'] as const;

// As KEYWORD_REGEX in packages/templating/src/xss-options.ts: {{field|fallback}} too, which isn't an
// image problem but its own blocker, fallback_in_attribute (D-160 (2)). The editor's link dialog keeps one as typed.
export const FIELD_ONLY = /^{{\s*?\w+\s*?(\|[^{}"'<>`]*)?}}$/;

const urlOf = (src: string) => {
  try {
    return new URL(src);
  } catch {
    return null;
  }
};

const UPLOADED = /^\/images\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|gif)$/;

/**
 * An image uploaded in the editor (S-138, SA-67 §6.1): exactly `<filesOrigin>/images/<uuid>.<png|jpg|gif>`, nothing
 * else under it. `filesOrigin` is FILES_PUBLIC_ORIGIN: an origin in AWS (CloudFront), and origin plus the bucket path
 * locally, where path-style SeaweedFS puts the bucket in the path. Unset: no uploads are allowed.
 */
export const isUploadedImageSrc = (src: string, filesOrigin: string | undefined): boolean =>
  // href === src: judge exactly the string the browser fetches (the parser drops tabs, turns \ into /, SA-67 §6.1).
  !!filesOrigin && src.startsWith(`${filesOrigin}/`) && UPLOADED.test(src.slice(filesOrigin.length)) && urlOf(src)?.href === src;

/**
 * Whether a message may load an image from `src` (entities decoded, as the browser reads it): https on
 * exactly one of IMAGE_HOSTS (URL.host, so no subdomain or other port; :443 is dropped), an uploaded
 * image (isUploadedImageSrc), or `cid:`. A src that is only a `{{field}}` is allowed in a stored body;
 * the renderer passes `field: false`, since by then the field is filled (row R).
 */
export function isAllowedImageSrc(src: string, { field = true, filesOrigin }: { field?: boolean; filesOrigin?: string } = {}): boolean {
  if (src.startsWith('cid:') || (field && FIELD_ONLY.test(src)) || isUploadedImageSrc(src, filesOrigin)) return true;
  const url = urlOf(src);
  return url?.protocol === 'https:' && (IMAGE_HOSTS as readonly string[]).includes(url.host);
}

const or = (items: readonly string[]) => `${items.slice(0, -1).join(', ')} or ${items.at(-1)}`;
/** The list sentence, for the message flag and the editor's image dialog (D-134 (4)). */
export const IMAGE_HOSTS_RULE = `Images can only come from ${or(IMAGE_HOSTS)}, at an address starting with https://.`;

/** The host an image `src` would load from (URL.host), or undefined if it isn't a web address. */
export const imageHost = (src: string): string | undefined => urlOf(src)?.host || undefined;

/** The fix for a foreign image by its host (undefined: not a web address), as the server's blocker reports it. */
export const imageHostFix = (host?: string) => `Replace ${host ? `the image from ${host}` : "an image that isn't a web address"}. ${IMAGE_HOSTS_RULE}`;

/** The fix for an image `src`, worded for the officer (D-134 (4)); null if it's allowed. */
export function imageSrcProblem(src: string, filesOrigin?: string): string | null {
  if (isAllowedImageSrc(src, { filesOrigin })) return null;
  const url = urlOf(src);
  if (url?.protocol === 'http:' && (IMAGE_HOSTS as readonly string[]).includes(url.host)) return 'Enter the full image address, starting with https://.';
  return imageHostFix(url?.host || undefined);
}

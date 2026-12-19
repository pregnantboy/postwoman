import { createMDX } from 'fumadocs-mdx/next';

// A static export for S3 + CloudFront on guide.<app hostname> (infra.md §1.5 item 11, D-164). trailingSlash: each page is
// <path>/index.html, which the distribution's viewer-request function serves for /path and /path/.
/** @type {import('next').NextConfig} */
const config = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default createMDX()(config);

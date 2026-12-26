/** Static security headers for every response. The CSP is per-request (nonce) and lives in proxy.ts. */
const securityHeaders = [
  // Browsers only honor HSTS over HTTPS, so this is inert on http://localhost.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
  // Legacy equivalent of the CSP's frame-ancestors 'none', for older browsers.
  { key: "X-Frame-Options", value: "DENY" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The Dockerfile's runner stage copies .next/standalone.
  output: "standalone",
  // Keep titles and descriptions in <head> for every client: with loading boundaries, metadata
  // would otherwise stream into <body>, which some crawlers and audits don't read.
  htmlLimitedBots: /.*/,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The Studio asks for its audio worklet by a hash of the contents (lib/studio/rig.ts), so a copy never goes stale.
      { source: "/audio/:file*", has: [{ type: "query", key: "v" }], headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // The equipment pictures are on almost every page and change only when the rig is redrawn.
      { source: "/:dir(rig|landing)/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ];
  },
};
module.exports = nextConfig;

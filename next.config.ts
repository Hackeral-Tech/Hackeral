import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Let a local verification build use its own directory while `next dev` owns `.next`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  trailingSlash: true,
  outputFileTracingRoot: process.cwd(),
  // Keep the Admin SDK on Node's resolver; bundling it pulls jwks-rsa/jose into
  // a CJS graph that cannot require the ESM jose build on newer Node runtimes.
  serverExternalPackages: ["firebase-admin"],
  /* zeneva.hackeral.tech is a signpost, not a site: send every path to zeneva.space.
   * Temporary on purpose — if the subdomain is ever reused, browsers have not cached it. */
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "zeneva.hackeral.tech" }],
        destination: "https://zeneva.space/:path*",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Let a local verification build use its own directory while `next dev` owns `.next`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  trailingSlash: true,
  outputFileTracingRoot: process.cwd(),
  // Keep the Admin SDK on Node's resolver; bundling it pulls jwks-rsa/jose into
  // a CJS graph that cannot require the ESM jose build on newer Node runtimes.
  serverExternalPackages: ["firebase-admin"],
};

export default nextConfig;

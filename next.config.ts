import type { NextConfig } from "next";
import { getSecurityHeaderRules } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  ...(process.env.CRANKDOC_STANDALONE === "true" ? { output: "standalone" as const } : {}),
  rewrites: async () => [{ source: "/__/auth/:parts*", destination: "/api/gcp/auth-helper/:parts*" }],
  headers: async () => [
    ...getSecurityHeaderRules(),
    {
      source: '/sw.js',
      headers: [
        { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        { key: 'Service-Worker-Allowed', value: '/' },
      ],
    },
  ],
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // One folder with everything the server needs, for a small container.
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  // The database inside the process is only for developers; it would double the size of the container.
  outputFileTracingExcludes: {
    "*": ["node_modules/@electric-sql/**", "node_modules/sharp/**", "node_modules/@img/**", "node_modules/typescript/**"],
  },
  images: { unoptimized: true },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
  ],
};

export default nextConfig;

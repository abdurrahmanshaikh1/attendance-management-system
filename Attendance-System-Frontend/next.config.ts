import type { NextConfig } from "next";

const backend = (process.env.API_BASE_URL || "http://localhost:5000").replace(/\/$/, "");
const nextConfig: NextConfig = {
  outputFileTracingRoot: process.cwd(),
  turbopack: { root: process.cwd() },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
      { source: "/auth/google/:path*", destination: `${backend}/auth/google/:path*` },
    ];
  },
};

export default nextConfig;

import type { NextConfig } from "next";

const backend = (process.env.API_BASE_URL || "http://localhost:5000").replace(/\/$/, "");
if (process.env.VERCEL_ENV === "production" && new URL(backend).protocol !== "https:") {
  throw new Error("Set API_BASE_URL to the production HTTPS backend origin.");
}
const nextConfig: NextConfig = {
  distDir: process.env.ATTENDANCE_QA === "1" ? ".next-qa" : ".next",
  outputFileTracingRoot: process.cwd(),
  turbopack: { root: process.cwd() },
  async headers() {
    return ["/user-verification/:token", "/reset-password/:token"].map((source) => ({
      source,
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Cache-Control", value: "no-store" },
      ],
    }));
  },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
      { source: "/auth/google/:path*", destination: `${backend}/auth/google/:path*` },
    ];
  },
};

export default nextConfig;

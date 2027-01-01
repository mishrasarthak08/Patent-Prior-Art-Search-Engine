import type { NextConfig } from "next";

// The browser only ever talks to this origin. /api/v1/* is proxied to the FastAPI backend, so
// session cookies are first-party and no backend URL or credential is bundled into client code.
const rawBackend = (process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
// Hosting platforms often hand over a bare "host:port" for private services.
const backend = /^https?:\/\//.test(rawBackend) ? rawBackend : `http://${rawBackend}`;

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return [
      { source: "/api/v1/:path*", destination: `${backend}/api/v1/:path*` },
      { source: "/health", destination: `${backend}/health` },
      { source: "/ready", destination: `${backend}/ready` },
    ];
  },
};

export default nextConfig;

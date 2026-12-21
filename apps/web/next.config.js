const os = require("os");

const onVercel = !!process.env.VERCEL;
if (onVercel && !/^https:\/\//.test(process.env.API_ORIGIN || "")) {
  throw new Error(
    "Set API_ORIGIN in the Vercel project's environment variables to the game server's https address, " +
      "for example https://raja-rani-server.onrender.com (see docs/deployment.md)."
  );
}
const API_ORIGIN = (process.env.API_ORIGIN || "http://localhost:4000").replace(/\/$/, "");
// Live play connects straight to the game server: Vercel's proxy does not carry WebSockets for us.
const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || (onVercel ? API_ORIGIN : undefined);

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

// `next dev` only answers localhost unless told otherwise. This lets a phone on the same
// Wi-Fi open the game at this computer's own address. Production ignores it.
const ownAddresses = Object.values(os.networkInterfaces())
  .flat()
  .filter((i) => i && i.family === "IPv4" && !i.internal)
  .map((i) => i.address);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  poweredByHeader: false,
  compress: true,
  transpilePackages: ["@raja-rani/shared"],
  // The artwork is already sized and compressed; this also switches the image optimizer off.
  images: { unoptimized: true },
  allowedDevOrigins: ownAddresses,
  // Both keep `next dev` from writing an AGENTS.md into the project.
  agentRules: false,
  experimental: { agentUpgrade: false },
  env: SOCKET_URL ? { NEXT_PUBLIC_SOCKET_URL: SOCKET_URL } : {},
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/images/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/how-to-play", destination: "/rules", permanent: false },
      { source: "/signup", destination: "/register", permanent: false },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${API_ORIGIN}/api/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    const backend = process.env.ADMIN_API_ORIGIN;
    return backend ? [{ source: "/admin/:path*", destination: `${backend}/admin/:path*` }] : [];
  }
};

export default nextConfig;

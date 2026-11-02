import type { NextConfig } from "next";
import { privateRoutePatterns } from "./lib/seo";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    return [{
      source: "/:path*",
      has: [{ type: "host", value: "www.ghestiroo.ir" }],
      destination: "https://ghestiroo.ir/:path*",
      permanent: true,
    }];
  },
  async headers() {
    return privateRoutePatterns.map(source => ({
      source,
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    }));
  },
  allowedDevOrigins: ["127.0.0.1"],
  images: {
    qualities: [75, 95]
  },
  async rewrites() {
    const backend = process.env.ADMIN_API_ORIGIN;
    return backend ? [{ source: "/admin/:path*", destination: `${backend}/admin/:path*` }] : [];
  }
};

export default nextConfig;

import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/", "/api/catalog/media/"], disallow: ["/api/", "/admin/"] },
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}

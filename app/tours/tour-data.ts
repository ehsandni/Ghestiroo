import "server-only";
import { readPublicCatalog } from "@/lib/public-catalog";
import { normalizeContent, normalizeTours, todayInTehran } from "./tour-model";
import { toursPreview, toursContentPreview } from "@/lib/tours-preview";

export async function loadTours({ includeContent = true }: { includeContent?: boolean } = {}) {
  if (!process.env.ADMIN_API_ORIGIN) return { items: toursPreview, content: toursContentPreview, preview: true, unavailable: false, contentUnavailable: false };
  const [catalog, content, ...related] = await Promise.allSettled([
    readPublicCatalog("tours", "", "", "listing"), includeContent ? readPublicCatalog("tour-content") : Promise.resolve({ items: [], fields: [] }), readPublicCatalog("destinations"),
    readPublicCatalog("countries"), readPublicCatalog("airlines"), readPublicCatalog("hotels", "", "", "listing"),
  ]);
  return {
    items: catalog.status === "fulfilled" ? normalizeTours(catalog.value, related.flatMap((result) => result.status === "fulfilled" ? result.value.items : []), todayInTehran()) : [],
    content: content.status === "fulfilled" ? normalizeContent(content.value.items) : [],
    preview: false, unavailable: catalog.status === "rejected", contentUnavailable: content.status === "rejected",
  };
}

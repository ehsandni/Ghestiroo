import "server-only";
import { readPublicCatalog } from "@/lib/public-catalog";
import { normalizeContent, normalizeTours, todayInTehran } from "./tour-model";
import { toursPreview, toursContentPreview } from "@/lib/tours-preview";

export async function loadTours({ includeContent = true, recordId = "" }: { includeContent?: boolean; recordId?: string } = {}) {
  if (!process.env.ADMIN_API_ORIGIN) return { items: toursPreview, content: toursContentPreview, preview: true, unavailable: false, contentUnavailable: false };
  const [catalog, content, ...related] = await Promise.allSettled([
    readPublicCatalog("tours", "", "", "listing", recordId), includeContent ? readPublicCatalog("tour-content") : Promise.resolve({ items: [], fields: [] }), readPublicCatalog("destinations"),
    readPublicCatalog("countries"), readPublicCatalog("airlines"), readPublicCatalog("hotels", "", "", "listing", "", recordId),
  ]);
  return {
    items: catalog.status === "fulfilled" ? normalizeTours(catalog.value, related.flatMap((result) => result.status === "fulfilled" ? result.value.items : []), todayInTehran()) : [],
    content: content.status === "fulfilled" ? normalizeContent(content.value.items) : [],
    preview: false, unavailable: catalog.status === "rejected", contentUnavailable: content.status === "rejected",
  };
}

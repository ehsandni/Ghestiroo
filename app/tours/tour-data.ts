import "server-only";
import { readPublicCatalog } from "@/lib/public-catalog";
import { normalizeContent, normalizeTours, todayInTehran } from "./tour-model";
import { toursPreview, toursContentPreview } from "@/lib/tours-preview";
import { readAvinaTours } from "./avina-tour-data";
import { groupAvinaTours } from "./avina-tour-model";

export async function loadTours({ includeContent = true, recordId = "" }: { includeContent?: boolean; recordId?: string } = {}) {
  if (!process.env.ADMIN_API_ORIGIN) return { items: toursPreview, avinaGroups: [], content: toursContentPreview, preview: true, unavailable: false, contentUnavailable: false };
  const [catalog, content, avina, ...related] = await Promise.allSettled([
    readPublicCatalog("tours", "", "", "listing", recordId), includeContent ? readPublicCatalog("tour-content") : Promise.resolve({ items: [], fields: [] }), readAvinaTours(recordId), readPublicCatalog("destinations"),
    readPublicCatalog("countries"), readPublicCatalog("airlines"), readPublicCatalog("hotels", "", "", "listing", "", recordId),
  ]);
  const records = related.flatMap((result) => result.status === "fulfilled" ? result.value.items : []);
  const avinaGroups = avina.status === "fulfilled" ? groupAvinaTours(avina.value, records.map(row => row.title)) : [];
  const native = catalog.status === "fulfilled" ? normalizeTours(catalog.value, records, todayInTehran()) : [];
  return {
    items: [...native, ...avinaGroups.map(group => group.item)],
    avinaGroups,
    content: content.status === "fulfilled" ? normalizeContent(content.value.items) : [],
    preview: false, unavailable: recordId.startsWith("avina-") ? avina.status === "rejected" : catalog.status === "rejected",
    contentUnavailable: content.status === "rejected",
  };
}

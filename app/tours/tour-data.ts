import "server-only";
import { readPublicCatalog } from "@/lib/public-catalog";
import type { TravelDirectory } from "@/lib/travel-discovery";
import { normalizeContent, normalizeTours, todayInTehran } from "./tour-model";
import { toursPreview, toursContentPreview } from "@/lib/tours-preview";
import { readAvinaTours } from "./avina-tour-data";
import { groupAvinaTours } from "./avina-tour-model";

type TourRequest = { includeContent?: boolean; recordId?: string; discoveryDirectory?: Promise<TravelDirectory> };

export async function loadTours({ includeContent = true, recordId = "", discoveryDirectory }: TourRequest = {}) {
  if (!process.env.ADMIN_API_ORIGIN) return { items: toursPreview, avinaGroups: [], content: toursContentPreview, preview: true, unavailable: false, contentUnavailable: false };
  const [catalog, content, avina, directory, ...related] = await Promise.allSettled([
    readPublicCatalog("tours", "", "", "listing", recordId),
    includeContent ? readPublicCatalog("tour-content") : Promise.resolve({ items: [], fields: [] }),
    readAvinaTours(recordId), discoveryDirectory, readPublicCatalog("airlines"),
    // Home already requested the directory and never renders individual hotel names.
    ...(discoveryDirectory ? [] : [
      readPublicCatalog("destinations"), readPublicCatalog("countries"),
      readPublicCatalog("hotels", "", "", "listing", "", recordId),
    ]),
  ] as const);
  const places = directory.status === "fulfilled" && directory.value
    ? [...directory.value.cities, ...directory.value.countries].map(place => ({ id: place.id, title: place.name, details: {} })) : [];
  const records = [...places, ...related.flatMap(result => result.status === "fulfilled" ? result.value.items : [])];
  const avinaGroups = avina.status === "fulfilled" ? groupAvinaTours(avina.value, records.map(row => row.title)) : [];
  const native = catalog.status === "fulfilled" ? normalizeTours(catalog.value, records, todayInTehran()) : [];
  return {
    items: [...native, ...avinaGroups.map(group => group.item)],
    avinaGroups,
    content: content.status === "fulfilled" ? normalizeContent(content.value.items) : [],
    preview: false, unavailable: recordId
      ? (recordId.startsWith("avina-") ? avina.status === "rejected" : catalog.status === "rejected")
      : catalog.status === "rejected" && !avinaGroups.length,
    incomplete: !recordId && (catalog.status === "rejected" || avina.status === "rejected"),
    contentUnavailable: content.status === "rejected",
  };
}

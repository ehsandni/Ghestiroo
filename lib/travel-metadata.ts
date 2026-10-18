import "server-only";
import type { Metadata } from "next";
import { loadTravelDirectory } from "./travel-directory";
import { regionDisplayName, serviceNames, type TravelService } from "./travel-discovery";

/** Index the destination landing; keep transient dates, passengers and filters out of the index. */
export async function travelMetadata(service: TravelService, query: Record<string, string | string[] | undefined>): Promise<Metadata> {
  const name = serviceNames[service];
  const requestedScope = query[service === "tours" ? "type" : "scope"] || query.scope;
  const scope = service === "trains" ? "domestic" : requestedScope === "international" ? "international" : requestedScope === "domestic" || service !== "tours" ? "domestic" : "all";
  const regionId = typeof query.region === "string" ? query.region : "";
  const directory = regionId ? await loadTravelDirectory() : undefined;
  const region = directory ? regionDisplayName(regionId, directory) : "";
  const title = region ? `${name} ${region} | مقایسه و انتخاب با پرداخت اقساطی` : `${name} ${scope === "all" ? "داخلی و خارجی" : scope === "domestic" ? "داخلی" : "خارجی"}؛ کشف مقصد و خرید اقساطی`;
  const canonical = new URLSearchParams();
  if (scope !== "all") canonical.set(service === "tours" ? "type" : "scope", scope);
  if (region) canonical.set("region", regionId);
  const transient = ["origin", "destination", "destinationText", "date", "departure", "until", "return_date", "query", "stars", "carrier", "currency", "budget", "sort", "page"].some(key => Boolean(query[key])) || (!regionId && query.results === "1");
  return { title, description: region ? `گزینه‌های ${name} در ${region} را ببینید؛ جزئیات خدمات، شرایط سفر، پیش‌پرداخت و اقساط را پیش از انتخاب مقایسه کنید.` : `از میان استان‌ها و کشورهای دارای ${name} مقصد خود را پیدا کنید؛ پیشنهادهای سفر و راهنمای انتخاب را در قسطی‌رو ببینید.`, alternates: { canonical: `/${service}${canonical.size ? `?${canonical}` : ""}` }, robots: { index: !transient && (!regionId || Boolean(region)), follow: true } };
}

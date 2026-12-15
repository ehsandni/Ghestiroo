import "server-only";
import { readAvinaFlights } from "./avina-flights";
import { flightToday, mapFlightOffers, parseFlightMonths } from "./flights";
import { readPublicCatalog } from "./public-catalog";
import { buildTravelRegions, discoveryImage, type TravelDirectory } from "./travel-discovery";

/** Search, discovery, featured routes and results must see the same published flights. */
export async function loadFlightCatalog({ includeCarriers = true } = {}) {
  const [tickets, airlines, snapshot] = await Promise.all([
    readPublicCatalog("tickets", "", "flight").catch(() => null),
    includeCarriers ? readPublicCatalog("airlines").catch(() => null) : null,
    readAvinaFlights().catch(() => null),
  ]);
  const today = flightToday();
  const native = tickets ? mapFlightOffers(tickets, airlines?.items ?? [], today) : [];
  const erp = snapshot ?? [];
  const offers = [...native, ...erp];
  const incomplete = tickets === null || snapshot === null;
  return {
    today, native, erp, offers, incomplete, unavailable: incomplete && !offers.length,
    defaultMonths: parseFlightMonths(tickets?.flight_default_months),
    records: tickets?.items ?? [],
  };
}

export function flightGeography(catalog: Awaited<ReturnType<typeof loadFlightCatalog>>, directory: TravelDirectory) {
  const countries = new Map(directory.countries.map(country => [country.id, country.name]));
  const details = new Map(catalog.records.map(record => [record.id, record.details]));
  return catalog.offers.map(offer => {
    const data = details.get(offer.id);
    return {
      id: offer.id, cardImage: discoveryImage(data?.discovery_image), featured: data?.featured === true,
      province: typeof data?.destination_province === "string" ? data.destination_province : "",
      country: countries.get(String(data?.destination_country)) || "",
    };
  });
}

export function flightCountries(catalog: Awaited<ReturnType<typeof loadFlightCatalog>>, directory: TravelDirectory) {
  const geography = flightGeography(catalog, directory);
  return buildTravelRegions(catalog.offers.map((offer, index) => ({
    ...geography[index], title: offer.title, city: offer.destination, scope: offer.scope, href: "",
  })), directory).filter(region => region.kind === "country").map(({ id, name, image, scope }) => ({ id, name, image, scope }));
}

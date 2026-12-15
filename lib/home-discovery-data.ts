import "server-only";
import { loadTours } from "@/app/tours/tour-data";
import { filtersFrom as tourFilters, selectTours, todayInTehran } from "@/app/tours/tour-model";
import { homeHotelSearchData, homeTourSearchData } from "./home-stay-search";
import { loadHotels } from "@/app/hotels/hotel-data";
import { filterHotels, initialHotelFilters, roomPlan, startingRoom } from "@/app/hotels/hotel-model";
import { readTrains } from "@/app/trains/train-data";
import { filtersFrom as trainFilters, filterOffers as trainOffers, searchError as trainError } from "@/app/trains/train-model";
import { readBuses } from "@/app/buses/data";
import { filterOffers as busOffers, restoreFilters, quoteForMonths, searchError as busError } from "@/app/buses/model";
import { defaultFlightFilters, filterFlights, flightToday, parseFlightMonths } from "./flights";
import { flightGeography, loadFlightCatalog } from "./flight-catalog";
import { visaCatalog } from "./visa-catalog";
import { matchVisa } from "./visa-search";
import { defaultPassengers, parsePassengers } from "./flight-passengers";
import { readPublicCatalog } from "./public-catalog";
import { recordPath } from "./readable-record-path";
import { loadTravelDirectory } from "./travel-directory";
import { buildTravelRegions, discoveryImage, normalizePlace, type TravelScope } from "./travel-discovery";
import { homeDestinations, homeMoney, type HomeDiscovery, type HomeOffer, type HomeService } from "./home-discovery";

const amount = (value: number | undefined, currency: string) => Number.isFinite(value) && value! > 0 ? [{ amount: value!, currency }] : [];
const media = (value: unknown) => discoveryImage(value);
const text = (value: unknown) => typeof value === "string" ? value : "";

export async function loadHomeDiscovery(service: HomeService, scope: TravelScope, query: Record<string, string>, searched: boolean): Promise<HomeDiscovery> {
  if (service === "visa" && scope === "domestic") {
    return { destinations: [], cards: [], total: 0, inventory: 0, page: 1, pages: 1 };
  }
  let all: HomeOffer[] = [], matches: string[] = [], error = "";
  const q: Record<string, string> = { ...query, scope, type: scope };
  // Start the directory and selected inventory together. No inactive service
  // makes an upstream request, and Promise.all owns all rejection paths.
  const discoveryDirectory = loadTravelDirectory();
  const [directory, tours, hotels, flights, trains, buses, visas] = await Promise.all([
    discoveryDirectory,
    service === "tour" ? loadTours({ includeContent: false, discoveryDirectory }) : null,
    service === "hotel" ? loadHotels(q) : null,
    service === "flight" ? loadFlightCatalog() : null,
    service === "train" ? readTrains() : null,
    service === "bus" ? readBuses() : null,
    service === "visa" ? readPublicCatalog("visas") : null,
  ]);
  const money = (value: number, currency: string) => homeMoney({ amount: value, currency });
  if (service === "tour") {
    const data = tours!;
    if (data.unavailable || (data.incomplete && !data.items.length)) throw new Error("CATALOG_UNAVAILABLE");
    // Preview fixtures are never counted as live inventory on the home page.
    const items = data.preview ? [] : data.items.filter(item => item.scope === scope);
    const selected = selectTours(items, tourFilters(q), Number.MAX_SAFE_INTEGER);
    error = selected.issues.join(" "); matches = selected.items.map(item => item.id);
    all = items.map(item => ({ id: item.id, title: item.title, city: item.destination, country: item.country, province: item.province,
      scope: item.scope, image: item.image, cardImage: item.discoveryImage, href: `${recordPath("tours", item.id, item.title, item.englishName)}?${new URLSearchParams({ travelers: String(tourFilters(q).travelers), ...(query.date ? { date: query.date } : {}) })}`,
      description: [item.origin && `از ${item.origin}`, item.nights && `${item.nights.toLocaleString("fa-IR")} شب`, item.summary].filter(Boolean).join(" · "),
      amounts: item.nativePrice?.length ? item.nativePrice.map(p => ({ amount: Number(p.amount), currency: p.currency })) : amount(item.payment?.total, item.payment?.currency || "IRT"),
      ...(item.payment && !item.nativePrice?.length ? { down: money(item.payment.down, item.payment.currency), monthly: money(item.payment.monthly, item.payment.currency), months: 12 } : {}) }));
  } else if (service === "hotel") {
    const data = hotels!;
    if (data.unavailable) throw new Error("CATALOG_UNAVAILABLE");
    error = data.error || "";
    const filters = initialHotelFilters(q);
    matches = filterHotels(data.items, filters).map(item => item.id);
    all = data.items.filter(item => item.scope === scope).map(item => {
      const room = startingRoom(item, filters), plan = room && roomPlan(room, filters.months);
      const params = new URLSearchParams(q); params.delete("region");
      return { id: item.id, title: item.title, city: item.city, country: item.country, province: item.province, scope: item.scope,
        image: media(item.image), cardImage: media(item.discovery_image), href: `${recordPath("hotels", item.id, item.title, item.latin_title)}?${params}`, description: [item.stars && `${item.stars.toLocaleString("fa-IR")} ستاره`, item.summary].filter(Boolean).join(" · "),
        amounts: amount(plan?.total, room?.currency || "IRT"), ...(plan ? { down: money(plan.down_payment, room!.currency), monthly: money(plan.monthly_installment, room!.currency), months: plan.months } : {}) };
    });
  } else if (service === "flight") {
    const catalog = flights!;
    if (catalog.unavailable) throw new Error("CATALOG_UNAVAILABLE");
    const geography = new Map(flightGeography(catalog, directory).map(item => [item.id, item]));
    const items = catalog.offers.filter(item => item.scope === scope);
    const filters = { ...defaultFlightFilters(scope), origin: q.origin || "", destination: q.destination || "", departure: q.departure || q.date || "", returnDate: q.return_date || "",
      months: parseFlightMonths(q.months, catalog.defaultMonths), passengers: parsePassengers(q) || defaultPassengers() };
    const types = q.trip_type ? [q.trip_type === "round-trip" ? "round-trip" as const : "one-way" as const] : ["one-way", "round-trip"] as const;
    const found = types.flatMap(tripType => filterFlights(items, { ...filters, tripType }));
    matches = found.map(item => item.id);
    const priced = new Map(found.map(item => [item.id, item]));
    all = items.map(original => {
      const item = priced.get(original.id) || original;
      const params = new URLSearchParams({ ...q, origin: item.origin, destination: item.destination, departure: item.outbound.date,
        trip_type: item.tripType, results: "1", home_offer: item.id });
      if (item.inbound) params.set("return_date", item.inbound.date);
      else params.delete("return_date");
      const details = geography.get(item.id);
      return { id: item.id, title: item.title || `${item.origin} به ${item.destination}`, city: item.destination, scope: item.scope,
        country: details?.country, province: details?.province, image: item.image, cardImage: details?.cardImage,
        description: `${item.origin} ← ${item.destination} · ${item.outbound.airline} · ${item.outbound.date}`,
        href: `/flights?${params}#flight-offer-${encodeURIComponent(item.id)}`,
        ...("plans" in item
          ? { amounts: amount(item.price, item.currency), down: money(item.downPayment, item.currency), monthly: money(item.monthly, item.currency), months: item.months }
          : { amounts: amount(Number(item.amount), item.currency) }) };
    });
  } else if (service === "train") {
    const data = trains!;
    const items = data.offers.filter(item => (item.scope ?? "domestic") === scope && !["closed", "sold_out"].includes(item.availability));
    const filters = trainFilters(q, data.default_months);
    error = searched ? trainError(filters, data.today) : "";
    const found = trainOffers(items, filters); matches = found.map(item => item.id);
    const priced = new Map(found.map(item => [item.id, item]));
    all = items.map(original => {
      const item = priced.get(original.id) || original, plan = item.adult_quote;
      return { id: item.id, title: item.title || `${item.origin.city} به ${item.destination.city}`, city: item.destination.city, province: item.destination.province,
        scope, country: item.country, image: media(item.image), cardImage: media(item.discovery_image), description: `${item.origin.city} ← ${item.destination.city} · ${item.carrier.title} · ${item.departure}`,
        href: `/trains?${new URLSearchParams({ ...q, origin: item.origin.id, destination: item.destination.id, date: item.departure, results: "1" })}#train-results`,
        amounts: amount(plan?.total ?? item.inquiry?.amount, plan?.currency || item.inquiry?.currency || "IRT"), ...(plan ? { down: money(plan.down_payment, plan.currency), monthly: money(plan.monthly_installment, plan.currency), months: plan.months } : {}) };
    });
  } else if (service === "bus") {
    const data = buses!;
    const items = data.offers.filter(item => item.scope === scope && !["closed", "sold_out"].includes(item.availability));
    const filters = restoreFilters(q, items);
    // Browsing a destination does not require the complete route needed by a submitted bus search.
    error = searched && (!query.region || q.origin || q.destination || q.date) ? busError(filters, flightToday()) : "";
    matches = busOffers(items, filters).map(item => item.id);
    all = items.map(item => {
      const plan = quoteForMonths(item, Number(filters.months));
      return { id: item.id, title: item.title || `${item.origin.city} به ${item.destination.city}`, city: item.destination.city, cityId: item.destination.city_id, country: item.destination.country, province: item.destination.province,
        scope: item.scope, image: "", cardImage: media(item.discovery_image), description: `${item.origin.city} ← ${item.destination.city} · ${item.company.title} · ${item.departure_date}`,
        href: `/buses?${new URLSearchParams({ ...q, origin: `city:${item.origin.city_id}`, destination: `city:${item.destination.city_id}`, date: item.departure_date, results: "1" })}#bus-results`,
        amounts: amount(plan?.total ?? item.inquiry?.amount, item.currency), ...(plan ? { down: money(plan.down_payment, item.currency), monthly: money(plan.monthly_installment, item.currency), months: plan.months } : {}) };
    });
  } else {
    const catalog = visaCatalog(visas!, directory.countries, directory.authoritative === true);
    const selected = catalog.lookup(q.country || q.destination || "");
    all = catalog.items.map(item => {
      const place = item.countryName;
      const visaType = item.details.visa_type;
      if (matchVisa(item, { country: selected?.id || q.country, visa_type: q.visa_type, query: q.query })
        && (selected || !q.destination || normalizePlace(`${item.title} ${place}`).includes(normalizePlace(q.destination)))) matches.push(item.id);
      return { id: item.id, title: item.title, city: place || "سایر مقصدها", country: place, scope: "international" as const, image: media(item.details.image),
        visaType, href: recordPath("visas", item.id, item.title, item.details.english_name), description: text(item.details.processing), amounts: amount(item.price, item.currency) };
    });
  }
  const regions = buildTravelRegions(all, directory);
  const region = query.region ? regions.find(item => item.id === query.region && item.scope === scope) : undefined;
  const regionIds = new Set(region?.offerIds || []);
  const byId = new Map(all.map(item => [item.id, item]));
  const ordered = searched ? [...new Set(matches)].flatMap(id => byId.has(id) ? [byId.get(id)!] : []) : all;
  const found = error ? [] : ordered.filter(item => !query.region || regionIds.has(item.id));
  const pages = Math.max(1, Math.ceil(found.length / 9)), page = Math.max(1, Math.min(pages, Math.floor(Number(query.page)) || 1));
  const cards = searched ? found.slice((page - 1) * 9, page * 9)
    : service === "visa" && query.view === "visas" ? found : [];
  // Refresh the fast initial suggestions from the exact published inventory used for the cards.
  // Hydrate the existing controls with the same published destinations as the cards.
  // Never send room quotes, period tables or passenger data as search suggestions.
  const searchOptions = !searched && tours && !tours.preview ? { tour: homeTourSearchData(tours.items, todayInTehran()) }
    : !searched && hotels && !hotels.error ? { hotel: homeHotelSearchData(hotels) } : undefined;
  return { destinations: homeDestinations(all, directory, scope, regions), cards, total: found.length, inventory: all.length, page, pages, searchOptions, ...(error ? { error } : {}) };
}

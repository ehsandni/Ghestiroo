/** Shared, serializable discovery model. Counts always come from published inventory. */
export type TravelScope = "domestic" | "international";
export type TravelService = "flights" | "tours" | "hotels" | "trains" | "buses";
export type DestinationEntry = { id: string; name: string; province: string; country: string; image: string };
export type RegionDefinition = { id: string; name: string; scope: TravelScope; cities: string[]; image: string; summary: string; body: string };
export type TravelDirectory = { cities: DestinationEntry[]; countries: { id: string; name: string; code: string; image: string }[]; regions: RegionDefinition[] };
export const emptyTravelDirectory: TravelDirectory = { cities: [], countries: [], regions: [] };
export type DiscoveryOffer = { id: string; title: string; city: string; cityId?: string; scope: TravelScope; province?: string; country?: string; image?: string; cardImage?: string; featured?: boolean; href: string; description?: string };
export type TravelRegion = RegionDefinition & { kind: "province" | "country" | "city"; offerIds: string[]; cities: string[] };
export const serviceNames: Record<TravelService, string> = { flights: "پرواز", tours: "تور", hotels: "هتل", trains: "قطار", buses: "اتوبوس" };
/** Resolve only managed artwork IDs; raw URLs are not introduced by card settings. */
export const discoveryImage = (value: unknown) => typeof value === "string" && /^[a-f0-9]{32}$/.test(value) ? `/api/catalog/media/${value}` : "";
export const normalizePlace = (value: string) => value.normalize("NFKC").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s\u200c\u200d]+/g, "").toLocaleLowerCase("fa");

// Conservative defaults for established city/province pairs. CMS definitions override these.
const provinces: Record<string, string> = {
  تهران: "تهران", کرج: "البرز", مشهد: "خراسان رضوی", نیشابور: "خراسان رضوی", سبزوار: "خراسان رضوی",
  شیراز: "فارس", مرودشت: "فارس", اصفهان: "اصفهان", کاشان: "اصفهان", تبریز: "آذربایجان شرقی",
  ارومیه: "آذربایجان غربی", اردبیل: "اردبیل", رشت: "گیلان", انزلی: "گیلان", لاهیجان: "گیلان",
  ساری: "مازندران", رامسر: "مازندران", چالوس: "مازندران", نوشهر: "مازندران", آمل: "مازندران",
  گرگان: "گلستان", کیش: "هرمزگان", قشم: "هرمزگان", بندرعباس: "هرمزگان", بندرلنگه: "هرمزگان",
  اهواز: "خوزستان", آبادان: "خوزستان", دزفول: "خوزستان", خرمشهر: "خوزستان", اندیمشک: "خوزستان",
  کرمان: "کرمان", بم: "کرمان", یزد: "یزد", بوشهر: "بوشهر", کرمانشاه: "کرمانشاه", سنندج: "کردستان",
  همدان: "همدان", زنجان: "زنجان", قزوین: "قزوین", قم: "قم", اراک: "مرکزی", خرمآباد: "لرستان",
  ایلام: "ایلام", شهرکرد: "چهارمحال و بختیاری", یاسوج: "کهگیلویه و بویراحمد", سمنان: "سمنان",
  شاهرود: "سمنان", بجنورد: "خراسان شمالی", بیرجند: "خراسان جنوبی", زاهدان: "سیستان و بلوچستان", چابهار: "سیستان و بلوچستان",
};
const knownProvince = new Map(Object.entries(provinces).map(([city, province]) => [normalizePlace(city), province]));
const countryNames: Record<string, string> = { TR: "ترکیه", AE: "امارات متحده عربی", IQ: "عراق", AM: "ارمنستان", AZ: "جمهوری آذربایجان", GE: "گرجستان", OM: "عمان", QA: "قطر", TH: "تایلند", MY: "مالزی" };

export function buildTravelRegions(offers: DiscoveryOffer[], directory: TravelDirectory): TravelRegion[] {
  const groups = new Map<string, TravelRegion>();
  for (const offer of offers) {
    const city = directory.cities.find(entry => offer.cityId && entry.id === offer.cityId || normalizePlace(entry.name) === normalizePlace(offer.city));
    const configured = directory.regions.find(region => region.scope === offer.scope && region.cities.some(name => normalizePlace(name) === normalizePlace(offer.city) || name === offer.cityId));
    const countryValue = offer.country || city?.country || "";
    const country = directory.countries.find(entry => [entry.id, entry.name, entry.code].some(value => value && normalizePlace(value) === normalizePlace(countryValue)));
    const province = offer.province || city?.province || knownProvince.get(normalizePlace(offer.city)) || "";
    const regionName = configured?.name || (offer.scope === "domestic" ? province : country?.name || countryNames[countryValue.toUpperCase()] || (/^[A-Za-z]{2}$/.test(countryValue) ? "" : countryValue));
    const kind = regionName ? offer.scope === "domestic" ? "province" : "country" : "city";
    const name = regionName || offer.city;
    if (!name) continue;
    const id = configured?.id || `${kind}:${normalizePlace(name)}`;
    const key = `${offer.scope}:${id}`;
    const group = groups.get(key) || { id, name, scope: offer.scope, kind, image: configured?.image || country?.image || city?.image || offer.image || "", summary: configured?.summary || "", body: configured?.body || "", cities: [], offerIds: [] };
    if (!group.offerIds.includes(offer.id)) group.offerIds.push(offer.id);
    if (offer.city && !group.cities.includes(offer.city)) group.cities.push(offer.city);
    if (!group.image) group.image = city?.image || offer.image || "";
    groups.set(key, group);
  }
  const rank = (id: string) => { const index = directory.regions.findIndex(region => region.id === id); return index < 0 ? Number.MAX_SAFE_INTEGER : index; };
  return [...groups.values()].sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name, "fa"));
}

export function regionDisplayName(id: string, directory: TravelDirectory) {
  const configured = directory.regions.find(region => region.id === id);
  if (configured) return configured.name;
  const [kind, ...parts] = id.split(":");
  const key = parts.join(":");
  const names = kind === "province" ? [...Object.values(provinces), ...directory.cities.map(city => city.province)] : kind === "country" ? [...directory.countries.map(country => country.name), ...Object.values(countryNames)] : directory.cities.map(city => city.name);
  return names.find(name => name && normalizePlace(name) === key) || "";
}

export function discoveryHref(service: TravelService, scope: TravelScope, region?: string) {
  const query = new URLSearchParams({ [service === "tours" ? "type" : "scope"]: scope });
  if (region) query.set("region", region);
  else query.set("results", "1");
  return `/${service}?${query}#${service === "tours" ? "tour-results" : service === "hotels" ? "hotel-results" : service === "flights" ? "flight-results-title" : service === "trains" ? "train-results" : "bus-results"}`;
}

export function hasTravelSearch(query: Record<string, string | undefined>) {
  return query.results === "1" || query.trip_type === "round-trip" || Boolean(query.sort && !["recommended", "departure"].includes(query.sort)) || ["region", "origin", "destination", "destinationText", "date", "departure", "outbound", "service", "query", "featured", "stars", "carrier", "transport", "until", "currency", "budget", "downBudget", "board", "duration", "available", "priced", "direct"].some(key => Boolean(query[key]));
}

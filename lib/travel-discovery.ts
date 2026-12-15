import { isAvinaTourImage } from "./catalog-image";
/** Shared, serializable discovery model. Counts always come from published inventory. */
export type TravelScope = "domestic" | "international";
export type TravelService = "flights" | "tours" | "hotels" | "trains" | "buses";
type DestinationPhotos = { image: string; imageAlt?: string; gallery?: string[] };
export type DestinationEntry = DestinationPhotos & { id: string; name: string; englishName?: string; province: string; country: string; summary?: string; body?: string; featured?: boolean };
export type RegionDefinition = { id: string; name: string; scope: TravelScope; cities: string[]; image: string; summary: string; body: string; imageAlt?: string; flagImage?: string };
export type TravelDirectory = { cities: DestinationEntry[]; countries: (DestinationPhotos & { id: string; name: string; englishName?: string; code: string; flagImage?: string; summary?: string; body?: string })[]; regions: RegionDefinition[]; authoritative?: boolean };
export const emptyTravelDirectory: TravelDirectory = { cities: [], countries: [], regions: [] };
export type DiscoveryOffer = { id: string; title: string; city: string; cityId?: string; scope: TravelScope; province?: string; country?: string; image?: string; cardImage?: string; featured?: boolean; href: string; description?: string };
export type TravelRegion = RegionDefinition & { kind: "province" | "country" | "city"; offerIds: string[]; cities: string[] };
export const serviceNames: Record<TravelService, string> = { flights: "پرواز", tours: "تور", hotels: "هتل", trains: "قطار", buses: "اتوبوس" };
/** Resolve only managed artwork IDs; raw URLs are not introduced by card settings. */
export function discoveryImage(value: unknown) {
  if (typeof value !== "string") return "";
  if (isAvinaTourImage(value)) return value;
  return /^[a-f0-9]{32}$/.test(value) ? `/api/catalog/media/${value}` : "";
}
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
  const cityIds = new Map<string, number>(), cityNames = new Map<string, number>();
  const configuredNames = new Map<string, number>(), configuredIds = new Map<string, number>();
  const countryKeys = new Map<string, number>();
  const regionRanks = new Map<string, number>(), countryRanks = new Map<string, number>(), cityRanks = new Map<string, number>();
  const first = (map: Map<string, number>, key: string, index: number) => { if (!map.has(key)) map.set(key, index); };
  directory.cities.forEach((city, index) => {
    first(cityIds, city.id, index); first(cityNames, normalizePlace(city.name), index); first(cityRanks, city.name, index);
  });
  directory.regions.forEach((region, index) => {
    first(regionRanks, region.id, index);
    for (const city of region.cities) {
      first(configuredNames, `${region.scope}:${normalizePlace(city)}`, index);
      first(configuredIds, `${region.scope}:${city}`, index);
    }
  });
  directory.countries.forEach((country, index) => {
    first(countryRanks, country.name, index);
    for (const key of [country.id, country.name, country.code]) if (key) first(countryKeys, normalizePlace(key), index);
  });
  // Imported labels can be in English. A published primary name or ID always wins.
  directory.cities.forEach((city, index) => {
    if (city.englishName) first(cityNames, normalizePlace(city.englishName), index);
  });
  directory.countries.forEach((country, index) => {
    if (country.englishName) first(countryKeys, normalizePlace(country.englishName), index);
  });
  const seenOffers = new Map<string, Set<string>>(), seenCities = new Map<string, Set<string>>();
  for (const offer of offers) {
    const normalizedCity = normalizePlace(offer.city);
    // Preserve the directory's first-match priority when a name and ID both
    // match different entries, without scanning the directory for every offer.
    const cityIndex = Math.min(cityNames.get(normalizedCity) ?? Infinity, offer.cityId ? cityIds.get(offer.cityId) ?? Infinity : Infinity);
    const city = directory.cities[cityIndex];
    const configuredIndex = Math.min(configuredNames.get(`${offer.scope}:${normalizedCity}`) ?? Infinity,
      offer.cityId === undefined ? Infinity : configuredIds.get(`${offer.scope}:${offer.cityId}`) ?? Infinity);
    const configured = directory.regions[configuredIndex];
    const countryValue = offer.country || city?.country || "";
    const country = directory.countries[countryKeys.get(normalizePlace(countryValue)) ?? Infinity];
    // A draft/archived country must not reappear as an inferred country card
    // merely because an older, separately published service still names it.
    if (directory.authoritative && offer.scope === "international" && countryValue && !country) continue;
    const province = offer.province || city?.province || knownProvince.get(normalizePlace(offer.city)) || "";
    const regionName = configured?.name || (offer.scope === "domestic" ? province : country?.name || countryNames[countryValue.toUpperCase()] || (/^[A-Za-z]{2}$/.test(countryValue) ? "" : countryValue));
    const kind = regionName ? offer.scope === "domestic" ? "province" : "country" : "city";
    const name = regionName || offer.city;
    if (!name) continue;
    const id = configured?.id || `${kind}:${normalizePlace(name)}`;
    const key = `${offer.scope}:${id}`;
    const group = groups.get(key) || { id, name, scope: offer.scope, kind, image: configured?.image || country?.image || city?.image || "", imageAlt: configured?.imageAlt || country?.imageAlt || city?.imageAlt || name, flagImage: country?.flagImage, summary: configured?.summary || country?.summary || city?.summary || "", body: configured?.body || country?.body || city?.body || "", cities: [], offerIds: [] };
    const offerIds = seenOffers.get(key) || new Set<string>(), cityValues = seenCities.get(key) || new Set<string>();
    if (!offerIds.has(offer.id)) { offerIds.add(offer.id); group.offerIds.push(offer.id); }
    if (offer.city && !cityValues.has(offer.city)) { cityValues.add(offer.city); group.cities.push(offer.city); }
    seenOffers.set(key, offerIds); seenCities.set(key, cityValues);
    if (!group.image && !country && !city && !configured) group.image = offer.image || "";
    groups.set(key, group);
  }
  const rank = (region: TravelRegion) => {
    const configured = regionRanks.get(region.id);
    if (configured !== undefined) return configured;
    const country = countryRanks.get(region.name);
    if (country !== undefined) return directory.regions.length + country;
    const city = cityRanks.get(region.name);
    return city === undefined ? Number.MAX_SAFE_INTEGER : directory.regions.length + directory.countries.length + city;
  };
  const compareNames = new Intl.Collator("fa").compare;
  return [...groups.values()].sort((a, b) => rank(a) - rank(b) || compareNames(a.name, b.name));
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

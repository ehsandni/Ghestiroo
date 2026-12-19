import { buildTravelRegions, type DiscoveryOffer, type TravelDirectory, type TravelRegion, type TravelScope } from "./travel-discovery";

export const homeServices = ["tour", "hotel", "flight", "train", "bus", "visa"] as const;
export type HomeService = typeof homeServices[number];
export const homeServiceNames: Record<HomeService, string> = { tour: "تور", hotel: "هتل", flight: "پرواز", train: "قطار", bus: "اتوبوس", visa: "ویزا" };
export const homeServicePaths: Record<HomeService, string> = { tour: "/tours", hotel: "/hotels", flight: "/flights", train: "/trains", bus: "/buses", visa: "/visas" };
export type HomeAmount = { amount: number; currency: string };
export type HomeOffer = DiscoveryOffer & { amounts: HomeAmount[]; down?: string; monthly?: string; months?: number; visaType?: string };
export type HomeDestination = { id: string; name: string; image: string; imageAlt?: string; flagImage?: string; cities: string[]; count: number; starting: HomeAmount[] };
export type HomeDiscovery = { destinations: HomeDestination[]; cards: HomeOffer[]; total: number; inventory: number; page: number; pages: number; error?: string; searchOptions?: Partial<Pick<import("./home-service-search").HomeServiceSearchData, "tour" | "hotel">> };
export const homeMoney = ({ amount, currency }: HomeAmount) => `${amount.toLocaleString("fa-IR", { maximumFractionDigits: 7 })} ${{ IRT: "تومان", IRR: "ریال", USD: "دلار", EUR: "یورو", TRY: "لیر" }[currency] || currency}`;

export function homeDestinations(offers: HomeOffer[], directory: TravelDirectory, scope: TravelScope, prebuilt?: TravelRegion[]): HomeDestination[] {
  const scoped = offers.filter(item => item.scope === scope);
  const regions = (prebuilt || buildTravelRegions(scoped, directory)).filter(region => region.scope === scope);
  const memberships = new Map<string, Map<string, number>[]>();
  const minimaByRegion = regions.map(region => {
    const minima = new Map<string, number>();
    for (const id of region.offerIds) {
      const groups = memberships.get(id) || [];
      groups.push(minima); memberships.set(id, groups);
    }
    return minima;
  });
  // One pass through prices, without rescanning all offers for every region.
  // Mixed-currency packages remain incomparable to single-currency prices.
  for (const item of scoped) if (item.amounts.length === 1) {
    const price = item.amounts[0];
    for (const minima of memberships.get(item.id) || []) {
      minima.set(price.currency, Math.min(minima.get(price.currency) ?? Infinity, price.amount));
    }
  }
  return regions.map((region, index) => {
    const minima = minimaByRegion[index];
    return { id: region.id, name: region.name, image: region.image, imageAlt: region.imageAlt, flagImage: region.flagImage, cities: region.cities, count: region.offerIds.length,
      starting: [...minima].map(([currency, amount]) => ({ currency, amount })) };
  });
}

import { buildTravelRegions, type DiscoveryOffer, type TravelDirectory, type TravelScope } from "./travel-discovery";

export const homeServices = ["tour", "hotel", "flight", "train", "bus", "visa"] as const;
export type HomeService = typeof homeServices[number];
export const homeServiceNames: Record<HomeService, string> = { tour: "تور", hotel: "هتل", flight: "پرواز", train: "قطار", bus: "اتوبوس", visa: "ویزا" };
export const homeServicePaths: Record<HomeService, string> = { tour: "/tours", hotel: "/hotels", flight: "/flights", train: "/trains", bus: "/buses", visa: "/visas" };
export type HomeAmount = { amount: number; currency: string };
export type HomeOffer = DiscoveryOffer & { amounts: HomeAmount[]; down?: string; monthly?: string; months?: number };
export type HomeDestination = { id: string; name: string; image: string; imageAlt?: string; flagImage?: string; cities: string[]; count: number; starting: HomeAmount[] };
export type HomeDiscovery = { destinations: HomeDestination[]; cards: HomeOffer[]; total: number; inventory: number; page: number; pages: number; error?: string };
export const homeMoney = ({ amount, currency }: HomeAmount) => `${amount.toLocaleString("fa-IR")} ${{ IRT: "تومان", USD: "دلار", EUR: "یورو", TRY: "لیر" }[currency] || currency}`;

export function homeDestinations(offers: HomeOffer[], directory: TravelDirectory, scope: TravelScope): HomeDestination[] {
  return buildTravelRegions(offers.filter(item => item.scope === scope), directory).map(region => {
    const items = offers.filter(item => region.offerIds.includes(item.id));
    // A mixed-currency package cannot be compared with a single-currency price.
    const minima = new Map<string, number>();
    for (const item of items) if (item.amounts.length === 1) {
      const price = item.amounts[0];
      minima.set(price.currency, Math.min(minima.get(price.currency) ?? Infinity, price.amount));
    }
    return { id: region.id, name: region.name, image: region.image, imageAlt: region.imageAlt, flagImage: region.flagImage, cities: region.cities, count: region.offerIds.length,
      starting: [...minima].map(([currency, amount]) => ({ currency, amount })) };
  });
}

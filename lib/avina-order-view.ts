import type { AvinaFlightLeg } from "./flights";

type Airport = { name?: string; code?: string };
export type CatalogLeg = {
  productId: string; offerId: string; origin: string; destination: string; originAirport: Airport;
  destinationAirport: Airport; carrier: string; logoHash: string | null; departure: string;
  arrival: string; number: string; cabin: string; baggage: string | null;
};
const tehranClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const tehranDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
});
const cabinLabels: Record<string, string> = { ECONOMY: "اکونومی", BUSINESS: "بیزینس", FIRST: "فرست کلاس" };

export function mapLeg(leg: CatalogLeg): AvinaFlightLeg {
  const departure = new Date(leg.departure);
  const arrival = new Date(leg.arrival);
  return {
    productId: leg.productId, offerId: leg.offerId, origin: leg.origin, destination: leg.destination,
    originCode: leg.originAirport.code || "", destinationCode: leg.destinationAirport.code || "",
    originAirport: leg.originAirport.name || "", destinationAirport: leg.destinationAirport.name || "",
    date: tehranDay.format(departure), arrivalDate: tehranDay.format(arrival),
    time: tehranClock.format(departure), arrival: tehranClock.format(arrival),
    number: leg.number, airline: leg.carrier, cabin: cabinLabels[leg.cabin] || "",
    logo: leg.logoHash ? `/api/v1/erp/airline-logos/${leg.logoHash}` : "",
    duration: Math.floor((arrival.getTime() - departure.getTime()) / 60_000),
    luggage: leg.baggage === null ? null : Number(leg.baggage),
  };
}

export type AvinaOrder = { id: string; route: string; legs?: CatalogLeg[]; status: string; contractNumber?: string; paymentStatus: "paid" | "unpaid" };

export function avinaOrderStatus(status: string) {
  return ({
    pending: "در انتظار تأیید ثبت",
    rejected: "انتخاب یا نرخ تغییر کرده است",
    DRAFT: "پیش‌نویس",
    CANCELLED: "لغو شده",
    PENDING_CONFIRMATION: "در انتظار تأیید قرارداد",
    CONFIRMED: "قرارداد تأیید شده",
    SENT_TO_RESERVATIONS: "ارسال شده به رزرواسیون",
    IN_PROGRESS: "در حال پیگیری",
    COMPLETED: "قرارداد تکمیل شده",
  } as Record<string, string>)[status] || "وضعیت در آوینا در حال بررسی است";
}

export function avinaMoney(amount: string, currency: string) {
  const [whole, fraction] = amount.split(".");
  const digits = new Intl.NumberFormat("fa-IR", { useGrouping: false });
  const decimals = fraction ? "٫" + Array.from(fraction, digit => digits.format(Number(digit))).join("") : "";
  const labels: Record<string, string> = { IRT: "تومان", IRR: "ریال", USD: "دلار", EUR: "یورو" };
  return `${BigInt(whole).toLocaleString("fa-IR")}${decimals} ${labels[currency] || currency}`;
}

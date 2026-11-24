import { avinaMoney } from "./avina-order-view";

export const tourPublicationPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const tourApplicationPattern = /^[a-f0-9]{32}$/;
export const maxTourTravelers = 30;
export const maxTourRooms = 20;

export type TourAmount = { currency: string; amount: string };
export type TourRoom = {
  id: string; hotel: string; room: string; adults: number; childAges: [number, number][]; board: string; prices: TourAmount[];
};
export type TourOffer = {
  publicationId: string; title: string; origin: string; destination: string; startsOn: string; endsOn: string;
  departureAt: string; returnAt: string | null; international: boolean; capacity: number; rooms: TourRoom[];
};
export type TourQuote = Omit<TourOffer, "capacity"> & { roomCount: number; passengerCount: number; totals: TourAmount[] };
export type TourApplication = { id: string; status: "awaiting_avina" | "expired"; paymentAvailable: false; createdAt: string; quote: TourQuote };

export function tourAmount({ amount, currency }: TourAmount) {
  return avinaMoney(amount, currency);
}

export function tourApplicationStatus(status: TourApplication["status"]) {
  return status === "expired" ? "زمان حرکت نوبت گذشته است" : "در انتظار فعال‌سازی ثبت تور در آوینا";
}
export const tourApplicationPayment = "پرداخت آنلاین پس از فعال‌شدن ثبت تور آوینا و اتصال درگاه در همین صفحه در دسترس خواهد بود.";

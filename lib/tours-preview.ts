import { tours } from "./tour-catalog";
import type { ContentSection, TourItem } from "@/app/tours/tour-model";

/** Local design preview only, never merged with a configured live catalog. */
export const toursPreview: TourItem[] = tours.map((tour, index) => {
  const offers = [
    { currency: "EUR" as const, down: 400, monthly: 80 },
    { currency: "USD" as const, down: 300, monthly: 50 },
    { currency: "IRT" as const, down: 12_000_000, monthly: 1_500_000 },
  ];
  const offer = offers[index];
  return { id: tour.slug, title: tour.name, scope: tour.scope, destination: tour.destination, country: index < 2 ? "ترکیه" : "ایران", origin: "تهران",
    summary: tour.overview, body: tour.overview, image: `/home-tours/hotel-${["antalya", "istanbul", "kish"][index]}.webp`, alt: "تصویر نمونهٔ هتل", gallery: [],
    days: [8, 6, 5][index], nights: [7, 5, 4][index], stars: index === 0 ? "5" : "4", board: index === 0 ? "UALL" : "BB", carrier: "", transport: "flight", direct: false,
    featured: tour.featured, payment: { ...offer, total: offer.down + 12 * offer.monthly, basis: "هر نفر در اتاق دوتخته · مبلغ نمونه", validUntil: "" },
    sample: true, departures: [], itinerary: [], hotels: [], services: tour.included, documents: "", terms: "", refund: "", custom: [] };
});

const sectionBase = { scope: "all", summary: "", body: "", image: "", alt: "", eyebrow: "", entries: [], link: "", linkLabel: "", searchTitle: "", resultsTitle: "", emptyTitle: "", emptyBody: "" };
export const toursContentPreview: ContentSection[] = [
  { ...sectionBase, id: "preview-steps", section: "benefits", title: "از انتخاب تا شروع سفر", eyebrow: "برای سفری که در فکرش هستی", entries: [
    { title: "مقصدت را انتخاب کن", body: "زمان، مدت اقامت و خدمات تورها را کنار هم ببین و سفر مناسب خودت را پیدا کن." },
    { title: "برنامه پرداخت را ببین", body: "قیمت کل، پیش‌پرداخت و مبلغ ۱۲ قسط را بررسی کن تا انتخابت با برنامه مالی‌ات هماهنگ باشد." },
    { title: "با کارشناس هماهنگ کن", body: "جزئیات سفر و شرایط پیشنهادی را بررسی کن و برای ادامه مسیر راهنمایی بگیر." },
  ] },
  { ...sectionBase, id: "preview-faq", section: "faq", title: "پیش از انتخاب تور", eyebrow: "پاسخ چند پرسش", entries: [
    { title: "هزینه سفر چطور نمایش داده می‌شود؟", body: "در هر پیشنهاد، قیمت کل و سپس یک پیش‌پرداخت و مبلغ هر یک از ۱۲ قسط ماهانه نمایش داده می‌شود." },
    { title: "چطور تور مناسب بودجه‌ام را پیدا کنم؟", body: "واحد پول و سقف قسط ماهانه را در جست‌وجو انتخاب کن؛ سپس مقصد، زمان و خدمات تورهای نتیجه را مقایسه کن." },
    { title: "اگر تور دلخواهم در فهرست نبود چه کنم؟", body: "با کارشناس سفر در ارتباط باش و مقصد و زمان موردنظرت را بگو تا امکان ارائه پیشنهاد بررسی شود." },
  ] },
  { ...sectionBase, id: "preview-contact", section: "cta", title: "هنوز مقصدت را انتخاب نکرده‌ای؟", summary: "از زمان سفر و بودجه‌ات بگو؛ برای پیدا کردن یک انتخاب مناسب همراهت هستیم.", eyebrow: "با هم برای سفرت برنامه می‌ریزیم", link: "/contact", linkLabel: "مشاوره سفر" },
];

import { installmentDurationLabel } from "./installment-options";

export type Tour = {
  slug: string;
  name: string;
  destination: string;
  scope: "international" | "domestic";
  duration: string;
  payment: string;
  total: string;
  featured: boolean;
  visual: "sea" | "city" | "island";
  overview: string;
  included: string[];
};

/**
 * Front-end catalogue fixture. It is intentionally isolated so the existing
 * dashboard/API can replace it with its own source without changing the UI.
 */
export const tours: Tour[] = [
  {
    slug: "antalya-beach-stay",
    name: "آنتالیا؛ ساحل و اقامت",
    destination: "آنتالیا",
    scope: "international",
    duration: "۷ شب · دو بزرگسال · هتل ۵ ستاره",
    payment: `یک پیش‌پرداخت + اقساط ${installmentDurationLabel} ماهه`,
    total: "مبلغ‌ها پس از انتخاب مدت و اعمال فرمول نهایی محاسبه می‌شوند.",
    featured: true,
    visual: "sea",
    overview: "یک برنامه آرام در امتداد ساحل مدیترانه، با زمان کافی برای استراحت و گشت‌وگذار آزاد.",
    included: ["پرواز رفت و برگشت", "۷ شب اقامت", "ترانسفر فرودگاهی", "بیمه مسافرتی"]
  },
  {
    slug: "istanbul-city-shopping",
    name: "استانبول؛ شهر و خرید",
    destination: "استانبول",
    scope: "international",
    duration: "۵ شب · دو بزرگسال · پرواز و هتل",
    payment: `یک پیش‌پرداخت + اقساط ${installmentDurationLabel} ماهه`,
    total: "مبلغ‌ها پس از انتخاب مدت و اعمال فرمول نهایی محاسبه می‌شوند.",
    featured: true,
    visual: "city",
    overview: "ترکیبی از خیابان‌گردی، تجربه خوراک محلی و زمان آزاد برای خرید در یکی از زنده‌ترین شهرهای منطقه.",
    included: ["پرواز رفت و برگشت", "۵ شب اقامت", "صبحانه هتل", "ترانسفر فرودگاهی"]
  },
  {
    slug: "kish-seaside-rest",
    name: "کیش؛ آرامش کنار دریا",
    destination: "کیش",
    scope: "domestic",
    duration: "۴ شب · دو بزرگسال · ترانسفر",
    payment: `یک پیش‌پرداخت + اقساط ${installmentDurationLabel} ماهه`,
    total: "مبلغ‌ها پس از انتخاب مدت و اعمال فرمول نهایی محاسبه می‌شوند.",
    featured: false,
    visual: "island",
    overview: "یک انتخاب کوتاه و سبک برای فاصله گرفتن از روزمرگی، با اقامت راحت و رفت‌وآمد هماهنگ.",
    included: ["پرواز رفت و برگشت", "۴ شب اقامت", "ترانسفر فرودگاهی", "پشتیبانی سفر"]
  }
];

export function getTour(slug: string) {
  return tours.find((tour) => tour.slug === slug);
}

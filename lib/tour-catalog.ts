export type Tour = {
  slug: string;
  name: string;
  destination: string;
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
    duration: "۷ شب · دو بزرگسال · هتل ۵ ستاره",
    payment: "۶ قسط ۱۴٫۵ میلیون تومان",
    total: "کل تعهد نمونه: ۸۷ میلیون تومان",
    featured: true,
    visual: "sea",
    overview: "یک برنامه آرام در امتداد ساحل مدیترانه، با زمان کافی برای استراحت و گشت‌وگذار آزاد.",
    included: ["پرواز رفت و برگشت", "۷ شب اقامت", "ترانسفر فرودگاهی", "بیمه مسافرتی"]
  },
  {
    slug: "istanbul-city-shopping",
    name: "استانبول؛ شهر و خرید",
    destination: "استانبول",
    duration: "۵ شب · دو بزرگسال · پرواز و هتل",
    payment: "۶ قسط ۹٫۸ میلیون تومان",
    total: "کل تعهد نمونه: ۵۸٫۸ میلیون تومان",
    featured: true,
    visual: "city",
    overview: "ترکیبی از خیابان‌گردی، تجربه خوراک محلی و زمان آزاد برای خرید در یکی از زنده‌ترین شهرهای منطقه.",
    included: ["پرواز رفت و برگشت", "۵ شب اقامت", "صبحانه هتل", "ترانسفر فرودگاهی"]
  },
  {
    slug: "kish-seaside-rest",
    name: "کیش؛ آرامش کنار دریا",
    destination: "کیش",
    duration: "۴ شب · دو بزرگسال · ترانسفر",
    payment: "۴ قسط ۷٫۲ میلیون تومان",
    total: "کل تعهد نمونه: ۲۸٫۸ میلیون تومان",
    featured: false,
    visual: "island",
    overview: "یک انتخاب کوتاه و سبک برای فاصله گرفتن از روزمرگی، با اقامت راحت و رفت‌وآمد هماهنگ.",
    included: ["پرواز رفت و برگشت", "۴ شب اقامت", "ترانسفر فرودگاهی", "پشتیبانی سفر"]
  }
];

export function getTour(slug: string) {
  return tours.find((tour) => tour.slug === slug);
}

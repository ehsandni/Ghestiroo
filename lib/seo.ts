import type { Metadata } from "next";

/** A stable public origin, independent of request Host headers. */
export function siteOrigin(value = process.env.NEXT_PUBLIC_APP_URL): string {
  const url = new URL(value || "https://ghestiroo.ir");
  if (url.hostname === "www.ghestiroo.ir" || url.hostname === "ghestiroo.ir") return "https://ghestiroo.ir";
  return url.origin;
}

export const publicPages = {
  home: ["سفر اقساطی؛ تور، پرواز و هتل", "تور، بلیط و هتل را در قسطی روو بررسی کنید؛ شرایط سفر، مبلغ کل، پیش‌پرداخت و دوره‌های پرداخت اقساطی را پیش از انتخاب ببینید."],
  about: ["درباره ما", "معرفی قسطی روو و خدمات سفر؛ با شیوه انتخاب تور، پرواز و هتل و بررسی شرایط پرداخت اقساطی آشنا شوید."],
  contact: ["تماس با ما", "راه‌های ارتباط با دفتر قسطی روو؛ تلفن، ایمیل، ساعات کاری و نشانی دفتر برای مشاوره و پیگیری خدمات سفر."],
  services: ["خدمات سفر", "خدمات تور، پرواز، قطار، اتوبوس، هتل و ویزا را در قسطی روو ببینید و مسیر انتخاب و بررسی شرایط سفر را شروع کنید."],
  articles: ["مجله و راهنمای سفر", "راهنماهای کاربردی انتخاب سفر، مدارک موردنیاز و مدیریت هزینه را بخوانید و برای سفر داخلی یا خارجی آماده شوید."],
  guide: ["راهنمای انتخاب و آمادگی سفر", "راهنمای انتخاب سفر، مقایسه پکیج‌ها، بررسی هزینه و پرداخت اقساطی؛ همراه با نکات مدارک و آمادگی پیش از سفر."],
  faq: ["سؤالات متداول", "پاسخ پرسش‌های متداول درباره انتخاب سفر، ثبت درخواست، مدارک و شرایط خرید اقساطی در قسطی روو."],
  terms: ["قوانین و شرایط", "قوانین استفاده از قسطی روو و شرایط بررسی درخواست، پرداخت، تأیید خدمات سفر و لغو و استرداد را بخوانید."],
  installments: ["شرایط خرید سفر اقساطی", "با پیش‌پرداخت، دوره‌های اقساط، چک تضمین و مراحل بررسی درخواست خرید سفر اقساطی در قسطی روو آشنا شوید."],
  destinations: ["مقصدهای سفر", "شهرها و کشورها، جاذبه‌ها و نکات سفر را بشناسید و پیشنهادهای مرتبط با مقصد دلخواهتان را در قسطی روو ببینید."],
} as const;

export function publicPageMetadata(page: keyof typeof publicPages): Metadata {
  const [title, description] = publicPages[page];
  return {
    title, description,
    alternates: { canonical: `/${page}` },
    openGraph: { type: "website", locale: "fa_IR", siteName: "قسطی روو", title, description, url: `/${page}` },
  };
}

export const privateRoutePatterns = [
  "/admin/:path*", "/account/:path*", "/dashboard/:path*",
  "/checkout/:path*", "/login", "/register", "/forgot-password", "/reset-password",
  "/concept/:path*", "/search-box-preview/:path*", "/privacy",
  "/flights/:id/passengers/:path*", "/trains/passengers/:path*",
  "/tours/application/:path*",
];

const transientKeys = new Set([
  "origin", "destination", "destinationText", "date", "departure", "until", "return_date",
  "checkin", "checkout", "query", "stars", "carrier", "currency", "budget", "sort", "page",
  "months", "rooms", "travelers", "adults", "children", "infants", "passengers", "room",
  "max_monthly", "min_price", "max_price", "transport", "hotel", "departure_id", "partial_dates",
]);
export function hasTransientQuery(query: Record<string, string | string[] | undefined>): boolean {
  return Object.entries(query).some(([key, value]) => transientKeys.has(key) && Boolean(value?.length));
}

export function detailMetadata(path: string, title: string, description: string, index = true): Metadata {
  return {
    title, description, alternates: { canonical: path }, robots: { index, follow: true },
    openGraph: { type: "website", locale: "fa_IR", siteName: "قسطی روو", title, description, url: path },
  };
}

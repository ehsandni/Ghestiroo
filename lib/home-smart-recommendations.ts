import { tourPaymentSamples } from "./home-payment-samples";
import { tours, type Tour } from "./tour-catalog";

type Scope = Tour["scope"];
type Interest = "beach" | "rest" | "city" | "shopping";
type Amount = { value: number; kind: "monthly" | "total" };

export type TourRecommendation = {
  matches: Array<{ tour: Tour; reasons: string[]; caveats: string[] }>;
  summary: string;
  preferences: string[];
};

const numberWords: Record<string, string> = {
  یک: "1", دو: "2", سه: "3", چهار: "4", پنج: "5", شش: "6", هفت: "7",
  هشت: "8", نه: "9", ده: "10", یازده: "11", دوازده: "12", پانزده: "15", بیست: "20"
};

function normalize(value: string) {
  return value.toLowerCase()
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/آ/g, "ا")
    .replace(/[\u064b-\u065f\u0670]/g, "")
    .replace(/[\u200c\u200d]/g, " ")
    .replace(/(?<=\d)[,٬](?=\d{3}(?:\D|$))/g, "")
    .replace(/٫/g, ".").replace(/\s+/g, " ").trim();
}

function normalizeNumbers(value: string) {
  return value.replace(/(^|\s)(یک|دو|سه|چهار|پنج|شش|هفت|هشت|نه|ده|یازده|دوازده|پانزده|بیست)(?=\s+(?:شب|میلیون|هزار))/g,
    (_, prefix: string, word: string) => `${prefix}${numberWords[word]}`);
}

// Deliberately limited to the catalogue's destinations and straightforward travel
// preferences. This runs locally; it neither calls a model nor creates new offers.
const destinations = [
  { label: "آنتالیا", aliases: ["انتالیا", "antalya"], scope: "international", country: "ترکیه" },
  { label: "استانبول", aliases: ["استانبول", "استامبول", "istanbul"], scope: "international", country: "ترکیه" },
  { label: "کیش", aliases: ["کیش", "kish"], scope: "domestic", country: "ایران" }
] as const;
const countries = [
  { label: "ترکیه", aliases: ["ترکیه", "turkey"], scope: "international" },
  { label: "ایران", aliases: ["ایران", "iran"], scope: "domestic" }
] as const;
const interestWords: Record<Interest, string[]> = {
  beach: ["ساحل", "ساحلی", "دریا", "جزیره"],
  rest: ["ارامش", "ارام", "استراحت"],
  city: ["شهری", "شهرگردی", "خیابان گردی", "تاریخی", "خوراک"],
  shopping: ["خرید", "پاساژ"]
};
const interestLabels: Record<Interest, string> = {
  beach: "ساحل و دریا", rest: "آرامش و استراحت", city: "گشت شهری", shopping: "خرید"
};

function occurrences(text: string, word: string) {
  return [...text.matchAll(new RegExp(`(^|[\\s،,؛;.!؟?])(${word})(?=$|[\\s،,؛;.!؟?])`, "g"))]
    .map((match) => ({ index: match.index + match[1].length, end: match.index + match[0].length }));
}

function isNegated(text: string, start: number, end: number) {
  const before = text.slice(Math.max(0, start - 40), start);
  const after = text.slice(end, end + 32);
  return /(?:بدون|نه|نمی\s*(?:خواهم|خوام))\s+(?:(?:هیچ|سفر|تور)\s+){0,2}$/.test(before)
    || /^\s*(?:(?:را|رو|هم)\s+)?(?:نمی\s*(?:خواهم|خوام|پسندم)|دوست\s+ندارم)/.test(after);
}

function mention(text: string, aliases: readonly string[]) {
  return aliases.some((word) => occurrences(text, word).some(({ index, end }) => !isNegated(text, index, end)));
}

function readAmounts(text: string): Amount[] {
  const amounts: Amount[] = [];
  for (const match of text.matchAll(/(\d+(?:\.\d+)?)\s*(میلیون(?:ی)?|هزار|تومان|تومن|ریال)(?:\s*(تومان|تومن|ریال))?/g)) {
    let value = Number(match[1]);
    if (match[2].startsWith("میلیون")) value *= 1_000_000;
    else if (match[2] === "هزار") value *= 1_000;
    if (match[2] === "ریال" || match[3] === "ریال") value /= 10;
    if (!Number.isFinite(value) || value <= 0) continue;

    const before = text.slice(0, match.index);
    const after = text.slice(match.index + match[0].length);
    const cues = [...before.matchAll(/(^|[\s،,؛;.!؟?])(ماهی|ماهانه|اقساط|قسط|بودجه(?:\s+کل)?|هزینه(?:\s+کل)?|قیمت\s+کل|جمع\s+پرداخت|مجموع|پیش\s*پرداخت)(?=$|[\s،,؛;.!؟?])/g)];
    const cue = cues.at(-1);
    const closeCue = cue && before.length - (cue.index + cue[0].length) < 35 ? cue[2] : "";
    if (/^\s*(?:تومان|تومن)?\s*(?:در\s+ماه|ماهی|ماهانه)(?=$|[\s،,؛;.!؟?])/.test(after) || /^(?:ماهی|ماهانه|اقساط|قسط)$/.test(closeCue)) {
      amounts.push({ value, kind: "monthly" });
    } else if (/^(?:بودجه(?:\s+کل)?|هزینه(?:\s+کل)?|قیمت\s+کل|جمع\s+پرداخت|مجموع)$/.test(closeCue) || /^\s*(?:تومان|تومن)?\s*(?:بودجه|برای\s+کل\s+سفر)(?=$|[\s،,؛;.!؟?])/.test(after)) {
      amounts.push({ value, kind: "total" });
    }
  }
  return amounts;
}

function unsupportedDestinations(text: string) {
  const common = ["دبی", "پوکت", "پاتایا", "تایلند", "گرجستان", "ارمنستان", "مالزی", "بالی", "بدروم", "ازمیر", "پاریس", "لندن", "لیسبون", "تهران", "مشهد", "شیراز", "اصفهان", "قشم", "تبریز", "رامسر"];
  const found = common.filter((name) => mention(text, [name]));
  const excluded = new Set([
    ...destinations.flatMap((destination) => [...destination.aliases]), ...countries.flatMap((country) => [...country.aliases]),
    "داخلی", "خارجی", "ارزان", "ساحلی", "شهری", "خوب", "مناسب", "من", "ما", "دلخواه", "جدید", "هر", "یک", "یه", "چند", "نامشخص"
  ]);
  for (const match of text.matchAll(/(?:مقصد|سفر\s+به)\s+([^\s،,؛;.!؟?]+)/g)) {
    if (!excluded.has(match[1]) && !/\d/.test(match[1]) && !isNegated(text, match.index, match.index + match[0].length)) found.push(match[1]);
  }
  return [...new Set(found)];
}

function formatAmount(value: number) {
  return `${new Intl.NumberFormat("fa-IR").format(value)} تومان`;
}

export function recommendTours(request: string, scope: Scope): TourRecommendation {
  const text = normalizeNumbers(normalize(request));
  const requestedDestinations = destinations.filter((destination) => mention(text, destination.aliases));
  const excludedDestinations = destinations.filter((destination) => destination.aliases.some((alias) => occurrences(text, alias).some(({ index, end }) => isNegated(text, index, end))));
  const requestedCountries = countries.filter((country) => mention(text, country.aliases));
  const unknownDestinations = unsupportedDestinations(text);
  const wanted: Interest[] = [];
  const avoided: Interest[] = [];
  for (const interest of Object.keys(interestWords) as Interest[]) {
    for (const word of interestWords[interest]) {
      for (const { index, end } of occurrences(text, word)) {
        const target = isNegated(text, index, end) ? avoided : wanted;
        if (!target.includes(interest)) target.push(interest);
      }
    }
  }
  const nightsMatch = text.match(/(\d+)\s*شب/);
  const nights = nightsMatch && Number.isFinite(Number(nightsMatch[1])) && Number(nightsMatch[1]) > 0 ? Number(nightsMatch[1]) : null;
  const nightsPrefix = nightsMatch ? text.slice(0, nightsMatch.index) : "";
  // A qualifier must be a complete phrase directly before the number. In
  // particular, the letters «تا» inside «استانبول» are not an upper limit.
  const nightsQualifier = nightsPrefix.match(/(?:^|[\s،,؛;.!؟?])(کمتر\s+از|بیشتر\s+از|حداکثر|تا|حداقل|دست\s+کم)\s*$/)?.[1];
  const nightsMode = nightsQualifier === "کمتر از" ? "less" : nightsQualifier === "بیشتر از" ? "more" : nightsQualifier === "حداکثر" || nightsQualifier === "تا" ? "max" : nightsQualifier === "حداقل" || nightsQualifier === "دست کم" ? "min" : "exact";
  const nightsLabels = { less: "کمتر از ", more: "بیشتر از ", max: "حداکثر ", min: "حداقل ", exact: "" };
  const amounts = readAmounts(text);
  const monthly = amounts.find((amount) => amount.kind === "monthly")?.value;
  const total = amounts.find((amount) => amount.kind === "total")?.value;
  const scopeName = scope === "domestic" ? "داخلی" : "خارجی";
  const preferences = [
    ...requestedDestinations.map((destination) => destination.label), ...requestedCountries.map((country) => country.label),
    ...excludedDestinations.map((destination) => `به‌جز ${destination.label}`),
    ...unknownDestinations.map((destination) => `مقصد درخواستی: ${destination}`),
    ...wanted.map((interest) => interestLabels[interest]), ...avoided.map((interest) => `بدون ${interestLabels[interest]}`),
    ...(nights ? [`${nightsLabels[nightsMode]}${new Intl.NumberFormat("fa-IR").format(nights)} شب`] : []),
    ...(monthly ? [`بودجهٔ ماهانه: ${formatAmount(monthly)}`] : []), ...(total ? [`بودجهٔ کل: ${formatAmount(total)}`] : [])
  ];
  const scopeConflict = [...requestedDestinations, ...requestedCountries].some((place) => place.scope !== scope)
    || mention(text, [scope === "domestic" ? "خارجی" : "داخلی"]);

  const ranked = tours.filter((tour) => tour.scope === scope).map((tour, index) => {
    let score = 0;
    const reasons: string[] = [];
    const caveats: string[] = [];
    const facets: Interest[] = tour.visual === "city" ? ["city", "shopping"] : ["beach", "rest"];
    if (requestedDestinations.length) {
      if (requestedDestinations.some((destination) => destination.label === tour.destination)) {
        score += 100;
        reasons.push(`مقصد این تور با درخواست ${tour.destination} هماهنگ است.`);
      } else {
        score -= 45;
        caveats.push(`این تور برای ${tour.destination} است؛ مقصد درخواستی ${requestedDestinations.map((destination) => destination.label).join(" یا ")} را پوشش نمی‌دهد.`);
      }
    }
    if (excludedDestinations.some((destination) => destination.label === tour.destination)) {
      score -= 100;
      caveats.push(`این تور به مقصد ${tour.destination} است که در درخواست خود کنار گذاشته‌اید.`);
    }
    const matchingCountry = requestedCountries.find((country) => country.label === destinations.find((destination) => destination.label === tour.destination)?.country);
    if (matchingCountry) {
      score += 25;
      reasons.push(`در محدودهٔ ${matchingCountry.label} قرار دارد.`);
    }
    for (const interest of wanted) {
      if (facets.includes(interest)) {
        score += 15;
        reasons.push(`حال‌وهوای تور با ${interestLabels[interest]} هماهنگ است.`);
      } else {
        score -= 5;
        caveats.push(`${interestLabels[interest]} محور اصلی این تور نیست.`);
      }
    }
    for (const interest of avoided) {
      if (facets.includes(interest)) {
        score -= 30;
        caveats.push(`این تور بر ${interestLabels[interest]} تمرکز دارد؛ با ترجیح شما برای حذف آن هماهنگ نیست.`);
      } else {
        score += 5;
        reasons.push(`${interestLabels[interest]} محور اصلی این تور نیست.`);
      }
    }
    if (nights) {
      const tourNights = Number(normalize(tour.duration).match(/(\d+)\s*شب/)?.[1]);
      const fits = nightsMode === "less" ? tourNights < nights : nightsMode === "more" ? tourNights > nights : nightsMode === "max" ? tourNights <= nights : nightsMode === "min" ? tourNights >= nights : tourNights === nights;
      if (fits) {
        score += 20;
        reasons.push(`اقامت ${new Intl.NumberFormat("fa-IR").format(tourNights)} شبه با مدت درخواستی هماهنگ است.`);
      } else {
        score -= Math.min(30, Math.abs(tourNights - nights) * 5);
        caveats.push(`مدت این تور ${new Intl.NumberFormat("fa-IR").format(tourNights)} شب است و با مدت درخواستی شما فرق دارد.`);
      }
    }
    const sample = tourPaymentSamples[tour.slug];
    if (monthly || total) {
      if (!sample) caveats.push("برای مقایسهٔ بودجه، مبلغ نمونه‌ای برای این تور موجود نیست.");
      else {
        for (const constraint of [{ limit: monthly, value: sample.monthly, label: "قسط ماهانهٔ نمونه" }, { limit: total, value: sample.downPayment + sample.monthly * sample.months, label: "جمع پرداخت نمونه (پیش‌پرداخت و ۱۲ قسط)" }]) {
          if (!constraint.limit) continue;
          if (constraint.value <= constraint.limit) {
            score += 15;
            reasons.push(`${constraint.label} ${formatAmount(constraint.value)} در محدودهٔ بودجهٔ شماست.`);
          } else {
            score -= 25;
            caveats.push(`${constraint.label} ${formatAmount(constraint.value)} از بودجهٔ شما بیشتر است.`);
          }
        }
        caveats.push("مبلغ‌ها صرفاً نمونهٔ نمایشی‌اند؛ قیمت و شرایط نهایی نیاز به استعلام دارند.");
      }
    }
    if (unknownDestinations.length) caveats.push(`برای ${unknownDestinations.join("، ")} توری در کاتالوگ فعلی نداریم؛ این نتیجه فقط یک جایگزین است.`);
    if (scopeConflict) caveats.push(`بخشی از درخواست با حالت «${scopeName}» سازگار نیست؛ فقط تورهای همین حالت نمایش داده شده‌اند.`);
    if (!preferences.length) caveats.push("اطلاعات کافی برای تطبیق دقیق پیدا نشد؛ مقصد، تعداد شب یا بودجهٔ ماهانه را هم بنویسید.");
    if (!reasons.length) reasons.push(`یکی از تورهای ${scopeName} موجود در کاتالوگ است.`);
    return { tour, reasons, caveats, score, index };
  }).sort((first, second) => second.score - first.score || first.index - second.index);

  return {
    matches: ranked.slice(0, 3).map(({ tour, reasons, caveats }) => ({ tour, reasons, caveats })),
    summary: !preferences.length
      ? `برای شروع، تورهای ${scopeName} موجود را ببینید؛ با جزئیات بیشتر پیشنهاد دقیق‌تری می‌گیرید.`
      : `نزدیک‌ترین گزینه‌ها از کاتالوگ تورهای ${scopeName}، بر اساس بخش‌های قابل تشخیص درخواست شما.`,
    preferences
  };
}

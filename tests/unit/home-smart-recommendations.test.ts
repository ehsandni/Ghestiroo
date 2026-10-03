import { describe, expect, it } from "vitest";
import { recommendTours } from "../../lib/home-smart-recommendations";
import { tours } from "../../lib/tour-catalog";

describe("home smart tour recommendations", () => {
  it("ranks the explicit destination first and preserves real catalogue objects", () => {
    const result = recommendTours("تور استانبول برای خرید می‌خواهم", "international");
    expect(result.matches[0].tour.slug).toBe("istanbul-city-shopping");
    expect(result.matches.every((match) => tours.includes(match.tour))).toBe(true);
    expect(result.matches[0].reasons.join(" ")).toContain("مقصد این تور");
  });

  it("uses beach and rest preferences without inventing availability", () => {
    const result = recommendTours("ساحل و آرامش برای استراحت", "international");
    expect(result.matches[0].tour.slug).toBe("antalya-beach-stay");
    expect(result.preferences).toContain("ساحل و دریا");
    expect(result.matches[1].caveats.join(" ")).toContain("محور اصلی این تور نیست");
  });

  it("keeps the scope authoritative and explains conflicting destinations", () => {
    const result = recommendTours("استانبول ترکیه برای خرید", "domestic");
    expect(result.matches.map((match) => match.tour.slug)).toEqual(["kish-seaside-rest"]);
    expect(result.matches[0].caveats.join(" ")).toContain("با حالت «داخلی» سازگار نیست");
    expect(result.matches[0].caveats.join(" ")).toContain("مقصد درخواستی استانبول را پوشش نمی‌دهد");
  });

  it.each(["۵ شب", "٥ شب", "5 شب", "پنج شب"])("understands nights in %s", (duration) => {
    const result = recommendTours(duration, "international");
    expect(result.matches[0].tour.slug).toBe("istanbul-city-shopping");
    expect(result.matches[0].reasons.join(" ")).toContain("۵ شبه");
    expect(result.matches[1].caveats.join(" ")).toContain("مدت این تور ۷ شب");
  });

  it("supports maximum and minimum stays", () => {
    expect(recommendTours("حداکثر ۵ شب", "international").matches[0].tour.slug).toBe("istanbul-city-shopping");
    expect(recommendTours("حداقل ۷ شب", "international").matches[0].tour.slug).toBe("antalya-beach-stay");
  });

  it("does not read the letters inside Istanbul as a duration qualifier", () => {
    const result = recommendTours("برای خرید و شهرگردی در استانبول، ۵ شب و ماهی تا ۴ میلیون تومان بودجه دارم.", "international");
    expect(result.preferences).toContain("۵ شب");
    expect(result.preferences).not.toContain("حداکثر ۵ شب");
    expect(result.preferences).toContain("بودجهٔ ماهانه: ۴٬۰۰۰٬۰۰۰ تومان");
  });

  it.each(["آنتالیا ۵ شب", "تا استانبول ۵ شب", "حداکثر ماهی ۴ میلیون و ۵ شب"])("only applies a duration qualifier directly before the number: %s", (request) => {
    expect(recommendTours(request, "international").preferences).toContain("۵ شب");
    expect(recommendTours(request, "international").preferences).not.toContain("حداکثر ۵ شب");
  });

  it.each(["تا ۵ شب", "حداکثر ۵ شب"])("still recognizes a complete maximum duration qualifier: %s", (request) => {
    expect(recommendTours(request, "international").preferences).toContain("حداکثر ۵ شب");
  });

  it("does not treat strict duration limits as inclusive", () => {
    const result = recommendTours("کمتر از ۷ شب", "international");
    expect(result.matches[0].tour.slug).toBe("istanbul-city-shopping");
    expect(result.matches[1].caveats.join(" ")).toContain("مدت این تور ۷ شب");
    expect(recommendTours("بیشتر از ۵ شب", "international").matches[0].tour.slug).toBe("antalya-beach-stay");
  });

  it.each(["ماهی ۴ میلیون", "قسط ٤ میلیون", "ماهانه 4,000,000 تومان", "۴ میلیون در ماه"])("recognizes a monthly budget in %s", (request) => {
    const result = recommendTours(request, "international");
    expect(result.matches[0].tour.slug).toBe("istanbul-city-shopping");
    expect(result.preferences.join(" ")).toContain("بودجهٔ ماهانه");
    expect(result.matches[0].reasons.join(" ")).toContain("قسط ماهانهٔ نمونه");
    expect(result.matches[1].caveats.join(" ")).toContain("از بودجهٔ شما بیشتر است");
    expect(result.matches[0].caveats.join(" ")).toContain("صرفاً نمونهٔ نمایشی");
  });

  it("does not misread a total budget as an installment limit", () => {
    const result = recommendTours("بودجه ۶۰ میلیون تومان", "international");
    expect(result.preferences.join(" ")).toContain("بودجهٔ کل");
    expect(result.preferences.join(" ")).not.toContain("بودجهٔ ماهانه");
    expect(result.matches[0].tour.slug).toBe("istanbul-city-shopping");
    expect(result.matches[0].reasons.join(" ")).toContain("۵۸٬۸۰۰٬۰۰۰ تومان");
    expect(result.matches[0].reasons.join(" ")).toContain("پیش‌پرداخت و ۱۲ قسط");
  });

  it("converts explicitly requested rial budgets to toman", () => {
    const result = recommendTours("ماهی ۴۰ میلیون ریال", "international");
    expect(result.preferences).toContain("بودجهٔ ماهانه: ۴٬۰۰۰٬۰۰۰ تومان");
    expect(result.matches[0].tour.slug).toBe("istanbul-city-shopping");
  });

  it("handles a separate total budget, down payment and monthly limit", () => {
    const result = recommendTours("بودجه کل ۸۰ میلیون، پیش پرداخت ۲۰ میلیون و ماهی ۴ میلیون", "international");
    expect(result.preferences.filter((item) => item.startsWith("بودجه"))).toEqual([
      "بودجهٔ ماهانه: ۴٬۰۰۰٬۰۰۰ تومان", "بودجهٔ کل: ۸۰٬۰۰۰٬۰۰۰ تومان"
    ]);
  });

  it("does not infer a budget type from an unqualified amount", () => {
    const result = recommendTours("۵ میلیون", "international");
    expect(result.preferences).toEqual([]);
    expect(result.matches[0].caveats.join(" ")).toContain("اطلاعات کافی");
  });

  it.each(["ماهیت سفر و ۵ میلیون", "جمعیت شهر و ۵ میلیون", "۵ میلیون در ماهشهر"])("does not classify budget cues embedded inside other words: %s", (request) => {
    expect(recommendTours(request, "international").preferences.filter((preference) => preference.startsWith("بودجه"))).toEqual([]);
  });

  it("preserves total budget detection when Persian ezafe marks are present", () => {
    expect(recommendTours("با بودجهٔ کل تا ۳۰ میلیون تومان", "domestic").preferences).toContain("بودجهٔ کل: ۳۰٬۰۰۰٬۰۰۰ تومان");
  });

  it.each(["بدون خرید", "خرید نمی‌خوام", "خرید دوست ندارم"])("respects a negated shopping preference: %s", (request) => {
    const result = recommendTours(request, "international");
    expect(result.matches[0].tour.slug).toBe("antalya-beach-stay");
    expect(result.preferences).toContain("بدون خرید");
    expect(result.matches[1].caveats.join(" ")).toContain("برای حذف آن هماهنگ نیست");
  });

  it("respects a negated beach preference alongside a positive interest", () => {
    const result = recommendTours("ساحل نمیخوام، خرید و گشت شهری میخوام", "international");
    expect(result.matches[0].tour.slug).toBe("istanbul-city-shopping");
    expect(result.preferences).toContain("بدون ساحل و دریا");
    expect(result.preferences).not.toContain("ساحل و دریا");
  });

  it("explains when an alternative includes an excluded destination", () => {
    const result = recommendTours("آنتالیا نمیخوام", "international");
    expect(result.matches[0].tour.slug).toBe("istanbul-city-shopping");
    expect(result.matches[1].caveats.join(" ")).toContain("کنار گذاشته‌اید");
  });

  it("recognizes countries without claiming an exact destination match", () => {
    const result = recommendTours("ترکیه برای خرید", "international");
    expect(result.matches[0].tour.slug).toBe("istanbul-city-shopping");
    expect(result.matches[0].reasons.join(" ")).toContain("در محدودهٔ ترکیه");
    expect(result.matches[0].reasons.join(" ")).not.toContain("مقصد این تور با درخواست");
  });

  it.each(["تور دبی", "سفر به لیسبون", "مقصد مادرید"])("clearly identifies unsupported destinations: %s", (request) => {
    const result = recommendTours(request, "international");
    expect(result.matches).toHaveLength(2);
    expect(result.matches.every((match) => match.caveats.some((caveat) => caveat.includes("فقط یک جایگزین")))).toBe(true);
    expect(result.matches.every((match) => !match.reasons.some((reason) => reason.includes("مقصد این تور با درخواست")))).toBe(true);
  });

  it.each(["", "یه سفر خوب می‌خوام", "برام بهترین گزینه رو پیدا کن"])("gives honest fallback suggestions for vague input: %s", (request) => {
    const result = recommendTours(request, "domestic");
    expect(result.matches).toHaveLength(1);
    expect(result.preferences).toEqual([]);
    expect(result.summary).toContain("جزئیات بیشتر");
    expect(result.matches[0].caveats.join(" ")).toContain("اطلاعات کافی");
  });

  it("normalizes Arabic spelling and does not mutate catalogue data", () => {
    const before = JSON.stringify(tours);
    const result = recommendTours("كيش برای استراحت ۴ شب با ماهی ۱٫۵ میلیون", "domestic");
    expect(result.matches[0].reasons.join(" ")).toContain("۱٬۵۰۰٬۰۰۰ تومان");
    expect(result.preferences).toContain("کیش");
    expect(JSON.stringify(tours)).toBe(before);
  });
});

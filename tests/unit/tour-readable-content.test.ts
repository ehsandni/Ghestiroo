import { describe, expect, it } from "vitest";
import { readableTourContent, readableTourServices } from "../../lib/tour-readable-content";

describe("readable imported tour content", () => {
  it("structures explicit headings and bullets without losing prices, dates or notices", () => {
    expect(readableTourContent("درباره سفر\n\nمسئولیت کنترل پاسپورت با مسافر است.\nخدمات خارج از برنامه:\n— ناهار و شام\n— عوارض خروج\nتاریخ 1405/07/01\nشروع از € 190")).toEqual([
      { paragraphs: ["درباره سفر", "مسئولیت کنترل پاسپورت با مسافر است."], items: [] },
      { title: "خدمات خارج از برنامه", paragraphs: [], items: ["ناهار و شام", "عوارض خروج"] },
      { paragraphs: ["تاریخ 1405/07/01", "شروع از € 190"], items: [] },
    ]);
  });
  it("keeps unmarked text and literal markup as text, including standalone separators", () => {
    expect(readableTourContent("<script>alert(1)</script>\n—\nهتل ۴-ستاره")).toEqual([
      { paragraphs: ["<script>alert(1)</script>", "—", "هتل ۴-ستاره"], items: [] },
    ]);
  });
  it("splits legacy inline services without splitting hyphenated words or removing duplicates", () => {
    expect(readableTourServices(["- پرواز رفت و برگشت - ۶ شب اقامت - بیمه", "Wi-Fi\nبیمه"]))
      .toEqual(["پرواز رفت و برگشت", "۶ شب اقامت", "بیمه", "Wi-Fi", "بیمه"]);
    expect(readableTourContent("")).toEqual([]);
  });
});

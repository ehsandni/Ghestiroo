import { expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TourCard } from "@/app/tours/tour-sections";
import { normalizeTours } from "@/app/tours/tour-model";

vi.mock("@/app/tours/tour-interactions", () => ({ TourPhoto: () => null, TourPreview: () => null }));
vi.mock("@/components/toman-equivalent", () => ({ TomanEquivalent: () => null }));
vi.mock("@/app/account/purchase-button", () => ({ PurchaseButton: () => null }));

function item(details: Record<string, unknown> = {}) {
  return normalizeTours({ items: [{ id: "tour-card", title: "تور آنتالیا", currency: "EUR", price: 0,
    details: { scope: "international", origin: "تهران", duration: 8, nights: 7, summary: "توضیح قابل کنترل مدیر", body: "متن کامل تور",
      dated_starting_price: [{ currency: "EUR", amount: "400" }, { currency: "IRT", amount: "42000000" }], ...details } }], fields: [] }, [], "2030-01-01")[0];
}

it("labels the tour action by published options instead of promising an unavailable plan", () => {
  const action = (details: Record<string, unknown> = {}) =>
    renderToStaticMarkup(createElement(TourCard, { item: item(details) }));
  expect(action()).toContain("مشاهده تاریخ و هتل‌ها");
  const inquiry = action({ dated_starting_price: [], price_mode: "inquiry" });
  expect(inquiry).toContain("مشاهده جزئیات تور");
  expect(inquiry).not.toContain("انتخاب تاریخ، هتل و اقساط");
  const plans = action({ dated_starting_price: [], price_mode: "configurable", price_basis: "هر نفر",
    price_valid_until: "2030-12-01", starting_plan: { down_payment: 120, monthly_installment: 10, price: 240 } });
  expect(plans).toContain("انتخاب تاریخ، هتل و اقساط");
});

it("hides the results summary by default without deleting it from tour data", () => {
  const tour = item();
  expect(tour.summary).toBe("توضیح قابل کنترل مدیر");
  expect(tour.showCardSummary).toBe(false);
  expect(renderToStaticMarkup(createElement(TourCard, { item: tour }))).not.toContain(tour.summary);
});

it("shows the saved summary only when its explicit admin setting is enabled", () => {
  expect(renderToStaticMarkup(createElement(TourCard, { item: item({ show_card_summary: true }) }))).toContain("توضیح قابل کنترل مدیر");
  expect(item({ show_card_summary: "false" }).showCardSummary).toBe(false);
});

it("labels the native starting tariff clearly and limits service chips", () => {
  const markup = renderToStaticMarkup(createElement(TourCard, { item: item({ services: "خدمت اول\nخدمت دوم\nخدمت سوم" }) }));
  expect(markup).toContain("شروع نرخ از");
  expect(markup).toContain("۴۰۰");
  expect(markup).toContain("۴۲٬۰۰۰٬۰۰۰");
  expect(markup).not.toContain("نمونه نرخ");
  expect(markup).toContain("خدمت اول");
  expect(markup).not.toContain("خدمت سوم");
});

it("uses the complete package cash price as the configurable tour's starting rate", () => {
  const markup = renderToStaticMarkup(createElement(TourCard, { item: item({ dated_starting_price: [], price_mode: "configurable",
    price_valid_until: "2030-12-31", price_basis: "هر نفر در اتاق دوتخته",
    starting_plan: { cash_price: 1000, down_payment: 400, monthly_installment: 80, price: 1360 } }) }));
  expect(markup).toContain("شروع نرخ از");
  expect(markup).toContain("۱٬۰۰۰");
  expect(markup).not.toContain("۱٬۳۶۰");
});

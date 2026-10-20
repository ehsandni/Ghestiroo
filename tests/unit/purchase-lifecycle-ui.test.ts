import { describe, expect, it } from "vitest";
import { activeInstallments, caseInstallmentPlan, matchesFinanceView, type FinanceCase } from "@/app/dashboard/requests/finance-model";
import { remainingInstallments, selectInstallments } from "@/app/dashboard/installment-progress";
import { purchaseDetails } from "@/lib/purchase-details";

const base: FinanceCase = {
  id: "a".repeat(32), code: "QR-TEST", title: "سفر آزمون", state: "awaiting_deposit", state_label: "منتظر پرداخت",
  total: 10000, down_payment: 3000, fee: 0, months: 3, guarantee_amount: 7000, original_required: false,
  terms: "شرایط", received: 0, first_due: "2030-01-01", contract_accepted: false, booking_state: "pending", guarantee_note: "",
  workflow: "checkout_v1", is_unpaid: true, stage: "deposit", payments: [], installments: [], files: [],
};

describe("purchase dashboard state separation", () => {
  it("keeps cash purchases out of installments even after payment and issuance", () => {
    const paid: FinanceCase = { ...base, payment_mode: "cash", state: "settled", stage: "paid", activated_at: "2030-01-01T12:00:00Z", contract_accepted: true, is_unpaid: false, booking_state: "issued", months: 0, first_due: null };
    expect(activeInstallments(paid)).toBe(false);
    expect(matchesFinanceView(paid, "installments")).toBe(false);
    expect(matchesFinanceView(paid, "orders")).toBe(true);
    expect(matchesFinanceView(paid, "unpaid")).toBe(false);
    expect(matchesFinanceView({ ...paid, state: "cash_review", stage: "review", is_unpaid: true }, "unpaid")).toBe(true);
  });
  it.each(["confirmation", "deposit", "guarantee", "review"] as const)("keeps %s in unpaid even after the full deposit is received", stage => {
    const item = { ...base, stage, received: base.down_payment };
    expect(matchesFinanceView(item, "unpaid")).toBe(true);
    expect(matchesFinanceView(item, "installments")).toBe(false);
  });
  it.each(["contracted", "active", "settled"])("keeps %s purchases in installments after activation", state => {
    const item: FinanceCase = { ...base, state, stage: "installments", activated_at: "2029-12-01T10:00:00Z", is_unpaid: false, contract_accepted: true };
    expect(activeInstallments(item)).toBe(true);
    expect(matchesFinanceView(item, "unpaid")).toBe(false);
  });
  it("does not activate from a state label, consent, or unverified payment alone", () => {
    expect(activeInstallments({ ...base, state: "contracted", contract_accepted: true })).toBe(false);
    expect(activeInstallments({ ...base, state: "contracted", activated_at: "2030-01-01", stage: "review" })).toBe(false);
    expect(activeInstallments({ ...base, state: "cancelled", activated_at: "2030-01-01", stage: "installments" })).toBe(false);
  });
  it("preserves legacy accepted contracts without moving issued bookings to unpaid", () => {
    const item: FinanceCase = { ...base, workflow: "legacy", state: "active", contract_accepted: true, booking_state: "issued" };
    expect(matchesFinanceView(item, "installments")).toBe(true);
    expect(matchesFinanceView(item, "unpaid")).toBe(false);
    expect(matchesFinanceView(item, "orders")).toBe(true);
  });
  it("uses exact remaining balances and does not invent paid timestamps", () => {
    const plan = caseInstallmentPlan({ ...base, activated_at: "2029-12-01T10:00:00Z", installments: [
      { id: "paid", number: 1, due: "2030-01-01", amount: 2000, paid: 2000, paid_at: null },
      { id: "partial", number: 2, due: "2030-02-01", amount: 2000, paid: 500, paid_at: "2030-01-20T00:00:00Z" },
      { number: 3, due: "2030-03-01", amount: 3000, paid: 0 },
    ] });
    expect(plan.installments[0]).toMatchObject({ settled: true, paidAt: null });
    expect(plan.installments[1]).toMatchObject({ settled: false, paidAt: null, amountToman: 1500 });
    expect(remainingInstallments(plan)).toHaveLength(2);
    expect(selectInstallments(plan, 2).total).toBe(4500);
    expect(plan.installments[2].id).toBe(`${base.id}-3`);
    expect(plan.installments[2].dueAt).toBe("2030-03-01T23:59:59+03:30");
  });
});

describe("human-readable purchase snapshot", () => {
  it("includes owned selection details without raw document data", () => {
    const result = purchaseDetails({ scope: "domestic", flight: { origin: "تهران", destination_text: "شیراز", departure: "2030-01-01", time: "12:30", flight_number: "ABC123" }, flight_intake: { passengers: [{ first_name: "مسافر", last_name: "آزمون", document_number: "SECRET_DOCUMENT" }] } }, { travelers: 2 });
    expect(result).toContainEqual({ label: "مسیر پرواز", value: "تهران ← شیراز" });
    expect(result).toContainEqual({ label: "مسافران", value: "مسافر آزمون" });
    expect(result).toContainEqual({ label: "تعداد مسافران", value: "۲" });
    expect(JSON.stringify(result)).not.toContain("SECRET_DOCUMENT");
  });
  it("retains round-trip bus selected seats and company", () => {
    const leg = { offer: { origin: { city: "تهران", title: "غرب" }, destination: { city: "رشت" }, company: { title: "شرکت سفر" } }, passengers: [{ seat: "7" }] };
    const result = purchaseDetails({ bus: { ...leg, return_leg: { ...leg, passengers: [{ seat: "8" }] } } });
    expect(result).toContainEqual({ label: "صندلی‌های انتخابی رفت", value: "7" });
    expect(result).toContainEqual({ label: "صندلی‌های انتخابی برگشت", value: "8" });
    expect(result).toContainEqual({ label: "شرکت و اتوبوس رفت", value: "شرکت سفر" });
  });
  it("shows hotel stay and handles unknown legacy snapshot fields safely", () => {
    const result = purchaseDetails({ hotel: { title: "هتل آزمون", room: { room: "دو تخته", board: "صبحانه" }, stay: { nights: 3, rooms: 2, guests: 4 } } });
    expect(result).toContainEqual({ label: "تعداد اتاق", value: "۲" });
    expect(result).toContainEqual({ label: "خدمات پذیرایی", value: "صبحانه" });
    expect(purchaseDetails({ arbitrary: { secret: "value" } })).toEqual([]);
    expect(purchaseDetails(null)).toEqual([]);
  });
  it("includes the agreed visa service fields but no arbitrary catalog metadata", () => {
    const result = purchaseDetails({ product: { title: "ویزای آزمون", details: { visa_type: "گردشگری", processing: "۱۰ روز کاری", documents: "گذرنامه", internal_note: "PRIVATE" } } });
    expect(result).toContainEqual({ label: "نوع ویزا", value: "گردشگری" });
    expect(result).toContainEqual({ label: "مدارک لازم", value: "گذرنامه" });
    expect(JSON.stringify(result)).not.toContain("PRIVATE");
  });
});

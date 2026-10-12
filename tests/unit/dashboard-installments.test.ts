import { describe, expect, it } from "vitest";
import { installmentProgress, installmentTotal, remainingInstallments, selectInstallments, type InstallmentPlan } from "../../app/dashboard/installment-progress";

const at = (day: number) => `2026-10-${String(day).padStart(2, "0")}T00:00:00Z`;

describe("dashboard installment countdown and selection", () => {
  it("decreases remaining time and clamps upcoming/overdue periods", () => {
    expect(installmentProgress(at(1), at(21), Date.parse(at(11)))?.percent).toBe(50);
    expect(installmentProgress(at(5), at(21), Date.parse(at(1)))).toMatchObject({ percent: 100, state: "upcoming" });
    expect(installmentProgress(at(1), at(21), Date.parse(at(22)))).toMatchObject({ percent: 0, state: "overdue" });
    expect(installmentProgress(at(1), at(21), Date.parse(at(20)))?.state).toBe("due");
    expect(installmentProgress(at(1), at(21), Date.parse(at(21)))?.percent).toBe(0);
  });

  it("rejects invalid intervals and respects timezone offsets", () => {
    expect(installmentProgress("invalid", at(21), 0)).toBeNull();
    expect(installmentProgress(at(1), "invalid", 0)).toBeNull();
    expect(installmentProgress(at(1), at(1), 0)).toBeNull();
    expect(installmentProgress(at(21), at(1), 0)).toBeNull();
    expect(installmentProgress(at(1), at(21), NaN)).toBeNull();
    expect(installmentProgress("2026-10-01T03:30:00+03:30", at(21), Date.parse(at(11)))?.percent).toBe(50);
  });

  it.each([3, 6, 9, 12])("shows only unpaid installments in a %i-month plan", (months) => {
    const installments = Array.from({ length: months }, (_, index) => ({ id: String(index), sequence: index + 1, dueAt: at(index + 3), amountToman: 2500000, paidAt: index < 2 ? at(index + 2) : null }));
    const plan: InstallmentPlan = { title: "Test", startedAt: at(1), installments: [...installments].reverse() };
    const result = remainingInstallments(plan);
    expect(result).toHaveLength(months - 2);
    expect(result[0].periodStartsAt).toBe(installments[1].paidAt);
    if (months > 3) expect(result[1].periodStartsAt).toBe(installments[2].dueAt);
    expect(plan.installments[0].sequence).toBe(months);
    expect(remainingInstallments({ ...plan, installments: installments.map(item => ({ ...item, paidAt: item.dueAt })) })).toHaveLength(0);
  });

  it("selects an earliest-due prefix with exact totals", () => {
    const plan: InstallmentPlan = { title: "Test", startedAt: at(1), installments: [
      { id: "a", sequence: 1, dueAt: at(20), amountToman: 3000000, paidAt: null },
      { id: "b", sequence: 2, dueAt: at(10), amountToman: 2000000, paidAt: null },
      { id: "paid", sequence: 3, dueAt: at(5), amountToman: 1000000, paidAt: at(4) },
      { id: "c", sequence: 4, dueAt: at(25), amountToman: 4000000, paidAt: null }
    ] };
    expect(selectInstallments(plan, 1).selected[0].id).toBe("b");
    expect(selectInstallments(plan, 2).selected.map(item => item.id)).toEqual(["b", "a"]);
    expect(selectInstallments(plan, 2).total).toBe(5000000);
    expect(selectInstallments(plan, 999).total).toBe(9000000);
    for (const count of [0, -1, NaN, Infinity, 1.5]) expect(selectInstallments(plan, count).selected).toHaveLength(0);
  });

  it.each([at(20), at(25), "invalid"])("does not let a late or invalid prior payment hide an overdue installment (%s)", paidAt => {
    const plan: InstallmentPlan = { title: "Late payment", startedAt: at(1), installments: [
      { id: "prior", sequence: 1, dueAt: at(10), amountToman: 1000, paidAt, settled: true },
      { id: "overdue", sequence: 2, dueAt: at(20), amountToman: 1000, paidAt: null },
    ] };
    const current = remainingInstallments(plan)[0];
    expect(current.periodStartsAt).toBe(at(10));
    expect(installmentProgress(current.periodStartsAt, current.dueAt, Date.parse(at(26)))).toMatchObject({ state: "overdue", percent: 0, days: 6 });
  });

  it("rejects unknown, negative, fractional and unsafe amounts", () => {
    const item = { id: "a", sequence: 1, dueAt: at(20), paidAt: null };
    for (const amountToman of [null, -1, 0, NaN, Infinity, 2.5, Number.MAX_SAFE_INTEGER + 1]) expect(installmentTotal([{ ...item, amountToman }])).toBeNull();
    expect(installmentTotal([{ ...item, amountToman: Number.MAX_SAFE_INTEGER }, { ...item, amountToman: 1 }])).toBeNull();
    expect(installmentTotal([])).toBe(0);
  });
});

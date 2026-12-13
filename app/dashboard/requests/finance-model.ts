import type { InstallmentPlan } from "../installment-progress";
import type { PassengerSubmission } from "./passenger-details";

export type FinanceView = "all" | "unpaid" | "installments" | "orders";
export type FinanceCase = {
  payment_mode?: "cash" | "installments";
  booking_flow?: boolean;
  id: string; code: string; title: string; state: string; state_label: string;
  buyer?: { name: string; phone: string };
  total: number; down_payment: number; fee: number; months: number; guarantee_amount: number;
  original_required: boolean; terms: string; received: number; first_due: string | null;
  contract_accepted: boolean; booking_state: string; guarantee_note: string;
  workflow?: "checkout_v1" | "legacy"; is_unpaid?: boolean; activated_at?: string | null; demo?: boolean;
  stage?: "confirmation" | "deposit" | "guarantee" | "review" | "installments" | "paid" | "cancelled" | "legacy";
  requires_confirmation?: boolean; request_id?: string | null;
  checkout_snapshot?: { service?: unknown; request?: { service?: string; travelers?: number; destination?: string; travel_date?: string }; quote?: { cash?: number | null } } | null;
  gateway?: { available: boolean; reason: string; demo_available?: boolean; status?: string | null }; can_pay_deposit?: boolean; can_upload_guarantee?: boolean;
  travel_date?: string; travel_snapshot?: { scope?: "domestic" | "international"; room?: string; board?: string; hotel?: { title: string }; departure?: { departure: string; return_date: string; external_id: string }; tour?: object };
  passenger_submission?: PassengerSubmission;
  payments: { id: string; kind: string; amount: number; status: string; note: string }[];
  installments: { id?: string; number: number; due: string; amount: number; paid: number; paid_at?: string | null }[];
  files: { id: string; name: string }[];
};

export function activeInstallments(item: FinanceCase) {
  if (item.payment_mode === "cash") return false;
  if (!["contracted", "active", "settled"].includes(item.state)) return false;
  return item.workflow === "checkout_v1" ? Boolean(item.activated_at) && item.stage === "installments" : item.contract_accepted;
}

export function matchesFinanceView(item: FinanceCase, view: FinanceView) {
  if (view === "all" || view === "orders") return true;
  if (view === "installments") return activeInstallments(item);
  if (view === "unpaid") return item.workflow === "checkout_v1" ? item.is_unpaid === true : !["cancelled", "settled", "contracted", "active"].includes(item.state);
  return item.state === "cancelled" || item.state === "settled" || item.booking_state === "issued";
}

/** Only server-confirmed balances determine paid status. Never invent payment timestamps. */
export function caseInstallmentPlan(item: FinanceCase): InstallmentPlan {
  return {
    title: `${item.title} · برنامهٔ ${item.months.toLocaleString("fa-IR")} ماهه`,
    startedAt: item.activated_at || "",
    installments: item.installments.map(row => ({
      id: row.id || `${item.id}-${row.number}`, sequence: row.number,
      dueAt: `${row.due}T23:59:59+03:30`,
      amountToman: Math.max(0, row.amount - row.paid),
      paidAt: row.paid >= row.amount ? row.paid_at ?? null : null,
      settled: row.paid >= row.amount,
    })),
  };
}

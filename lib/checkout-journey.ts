import type { FinanceCase } from "@/app/dashboard/requests/finance-model";

export type JourneyStep = "travelers" | "payment" | "guarantee" | "review" | "documents" | "confirmation" | "cancelled";
/** The server read model determines progression; query parameters cannot unlock a stage. */
export function checkoutJourneyStep(item: FinanceCase): JourneyStep {
  if (item.state === "cancelled") return "cancelled";
  if (item.requires_confirmation) return "confirmation";
  if (item.booking_state !== "issued" && item.passenger_submission && ["missing", "correction"].includes(item.passenger_submission.status)) return "travelers";
  if (item.stage === "deposit") return "payment";
  if (item.payment_mode !== "cash" && item.stage === "guarantee") return "guarantee";
  if (item.payment_mode !== "cash" && item.stage === "review") return "review";
  return "documents";
}
export function checkoutJourneyPath(requestId: string, step: JourneyStep) {
  return step === "confirmation" ? `/checkout/${requestId}` : `/checkout/${requestId}/${step === "review" ? "guarantee" : step === "cancelled" ? "documents" : step}`;
}
export function checkoutStepLabels(cash: boolean) {
  return cash ? ["مشخصات مسافران", "پرداخت کامل", "بلیط و واچر"] : ["اقساط و پیش‌پرداخت", "مشخصات مسافران", "پرداخت پیش‌پرداخت", "ارسال چک ضمانت", "تأیید چک", "بلیط و واچر"];
}

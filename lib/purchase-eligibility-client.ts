import type { PurchaseEligibilityResult } from "@/app/account/profile-model";

export async function readPurchaseEligibility(sessionOnly = false): Promise<PurchaseEligibilityResult> {
  const url = "/api/account/purchase-eligibility" + (sessionOnly ? "?scope=session" : "");
  const response = await fetch(url, { cache: "no-store", credentials: "same-origin" });
  if (!response.ok) throw new Error("Purchase eligibility unavailable");
  return response.json();
}

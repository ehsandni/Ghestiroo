import { describe, expect, it } from "vitest";
import { checkoutJourneyPath, checkoutJourneyStep, checkoutStepLabels } from "@/lib/checkout-journey";
import type { FinanceCase } from "@/app/dashboard/requests/finance-model";
const item=(values:Partial<FinanceCase>={})=>({state:"awaiting_deposit",stage:"deposit",payment_mode:"installments",booking_state:"pending",passenger_submission:{status:"missing"},...values} as FinanceCase);
describe("owned checkout progression",()=>{
  it("never skips travelers or confirmation based on a requested URL",()=>{
    expect(checkoutJourneyStep(item())).toBe("travelers");
    expect(checkoutJourneyStep(item({requires_confirmation:true}))).toBe("confirmation");
    expect(checkoutJourneyStep(item({state:"cancelled"}))).toBe("cancelled");
  });
  it("separates verified payment, upload, review and issuance",()=>{
    const ready={passenger_submission:{status:"pending"}} as Partial<FinanceCase>;
    expect(checkoutJourneyStep(item(ready))).toBe("payment");
    expect(checkoutJourneyStep(item({...ready,state:"awaiting_guarantee",stage:"guarantee"}))).toBe("guarantee");
    expect(checkoutJourneyStep(item({...ready,state:"guarantee_review",stage:"review"}))).toBe("review");
    expect(checkoutJourneyStep(item({...ready,state:"contracted",stage:"installments"}))).toBe("documents");
  });
  it("cash never enters cheque steps and issued purchases do not return to editable travelers",()=>{
    const ready={passenger_submission:{status:"approved"}} as Partial<FinanceCase>;
    expect(checkoutJourneyStep(item({...ready,payment_mode:"cash",state:"cash_review",stage:"review"}))).toBe("documents");
    expect(checkoutJourneyStep(item({booking_state:"issued",stage:"paid"}))).toBe("documents");
    expect(checkoutStepLabels(true)).toEqual(["مشخصات مسافران","پرداخت کامل","بلیط و واچر"]);
    expect(checkoutStepLabels(false)).toHaveLength(6);
    expect(checkoutJourneyPath("abc","review")).toBe("/checkout/abc/guarantee");
  });
});

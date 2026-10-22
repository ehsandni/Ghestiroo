import {expect,test} from "@playwright/test";
import {purchaseAccount} from "../purchase-guard/account";

// UI state/consent test only. Authoritative pricing and persisted cases are
// separately covered with the real API in tests/checkout/test_checkout.py.
test("checkout rejects out-of-range input and submits the exact amount with fresh consent",async({page},info)=>{
  const id="e".repeat(32);
  await purchaseAccount(page,"complete","http://127.0.0.1:3167","payment-preview-session-only-secret-123456789");
  await page.route(`**/api/finance/requests/${id}/checkout?*`,route=>{
    const amount=Number(new URL(route.request().url()).searchParams.get("deposit_amount")||3_000_000);
    const monthly=Math.round((10_000_000-amount)*1.36/6);
    return route.fulfill({json:{request:{id,title:"پرواز آزمایشی",service:"flight",travelers:1},status:"ready",currency:"IRT",payment_choice_enabled:true,deposit_adjustable:true,deposit_min:3_000_000,deposit_max:9_000_000,deposit_amount:amount,default_months:6,fingerprint:`quote-${amount}`,plans:[{months:6,cash:10_000_000,down_payment:amount,monthly_installment:monthly,last_installment:monthly,total:amount+6*monthly,fee:0,guarantee_amount:6*monthly,original_required:true,first_due:null,terms:"شرایط آزمون"}]}});
  });
  await page.route(`**/api/finance/requests/${id}/confirm`,route=>route.fulfill({status:409,json:{detail:"شرایط تغییر کرده است؛ دوباره بررسی کنید."}}));
  await page.goto(`/checkout/${id}`);
  const input=page.getByRole("textbox",{name:"مبلغ پیش‌پرداخت",exact:true});
  const submit=page.getByRole("button",{name:"تأیید خرید و ادامهٔ پیش‌پرداخت"});
  await expect(input).toBeVisible();
  await page.getByRole("checkbox").check();
  await expect(submit).toBeEnabled();
  for(const invalid of ["۲۹۹۹۹۹۹","۹۰۰۰۰۰۱"]){await input.fill(invalid);await expect(input).toHaveAttribute("aria-invalid","true");await expect(submit).toBeDisabled();}
  await input.fill("۶٬۱۲۳٬۴۵۷");
  await expect(page.getByRole("complementary",{name:"خلاصهٔ مبلغ خرید"})).toContainText("۶٬۱۲۳٬۴۵۷ تومان");
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await page.getByRole("checkbox").check();await expect(submit).toBeEnabled();
  await page.screenshot({path:info.outputPath("checkout-money.png"),fullPage:true});
  const posted=page.waitForRequest(r=>r.method()==="POST"&&r.url().endsWith(`/requests/${id}/confirm`));
  await submit.click();
  const body=(await posted).postData()||"";
  expect(body).toContain('name="deposit_amount"\r\n\r\n6123457');
  expect(body).toContain("quote-6123457");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("شرایط تغییر کرده است");
});

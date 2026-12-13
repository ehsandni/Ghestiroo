import {expect,test} from "@playwright/test";
import {purchaseAccount} from "../purchase-guard/account";

for(const cash of [false,true]){
  test(`owned ${cash?"cash":"installment"} checkout resumes at the server stage and shows issued documents`,async({page},info)=>{
    test.setTimeout(100_000);
    const id="a".repeat(32),caseId="b".repeat(32);
    await purchaseAccount(page,"complete","http://127.0.0.1:3167","payment-preview-session-only-secret-123456789");
    const tour={scope:"international",transport:"flight",tour:{departure:{date:"2030-01-10",return_date:"2030-01-16"},transport:{transport:"flight",title:"رفت‌وبرگشت",carrier:"شرکت آزمون"},hotel:{title:"هتل انتخاب‌شده",room:"Deluxe",board:"BB",nights:6}}};
    let row:any={id:caseId,request_id:id,code:"QR-TEST",title:"تور خرید آزمون",booking_flow:true,state:"awaiting_deposit",stage:"deposit",payment_mode:cash?"cash":"installments",booking_state:"pending",total:10_000_000,fee:0,months:cash?0:6,down_payment:cash?10_000_000:3_000_000,received:0,guarantee_amount:7_000_000,original_required:false,checkout_snapshot:{service:tour,request:{travelers:1}},passenger_submission:{count:1,passport_required:true,status:"missing",revision:0,passengers:[],can_edit_before_payment:true},gateway:{available:false,reason:"درگاه پرداخت هنوز متصل نشده است."},can_pay_deposit:false,can_upload_guarantee:false};
    await page.route("**/api/finance/cases",route=>route.fulfill({json:{cases:[row]}}));
    let failedUpload = false;
    await page.route(`**/api/finance/cases/${caseId}/passengers`,async route=>{
      expect(route.request().postData()).toContain("Guest");
      expect(route.request().postData()).toContain("1990-01-01");
      expect(route.request().postData()).toContain("2031-01-01");
      if (!failedUpload) { failedUpload=true; await route.fulfill({status:cash ? 408 : 413,contentType:"text/html",body:"<html>Upload failed</html>"}); return; }
      if(cash) await new Promise(resolve => setTimeout(resolve, 32_000));
      row={...row,can_pay_deposit:true,passenger_submission:{...row.passenger_submission,status:"saved",revision:1}};
      await route.fulfill({json:{ok:true}});
    });
    await page.route(`**/api/finance/cases/${caseId}/guarantee`,async route=>{
      expect(route.request().postData()).toContain('name="sayad"');
      row={...row,state:"guarantee_review",stage:"review",can_upload_guarantee:false};
      await route.fulfill({json:{ok:true}});
    });
    // A direct jump to payment must return to the incomplete travelers stage.
    await page.goto(`/checkout/${id}/payment`);
    await expect(page).toHaveURL(new RegExp(`/checkout/${id}/travelers$`));
    await expect(page.getByRole("main")).toContainText("هتل انتخاب‌شده");
    await expect(page.getByRole("main")).toContainText("Deluxe");
    await expect(page.getByRole("list",{name:cash?"مراحل خرید نقدی":"مراحل خرید اقساطی"}).getByRole("listitem")).toHaveCount(cash?3:6);
    const form=page.locator("form").filter({has:page.locator('input[name="passengers"]')});
    await form.locator('[name="first_name_0"]').fill("مسافر");await form.locator('[name="last_name_0"]').fill("آزمون");
    await form.locator('[name="gender_0"]').selectOption("female");
    await page.locator(`#${caseId}-birth_date_0`).click();
    let calendar=page.getByRole("dialog");
    await calendar.getByRole("button",{name:"انتخاب سال",exact:true}).click();
    while(!await calendar.getByRole("button",{name:"۱۳۶۸",exact:true}).isVisible())await calendar.getByRole("button",{name:"سال‌های قبل",exact:true}).click();
    await calendar.getByRole("button",{name:"۱۳۶۸",exact:true}).click();
    await calendar.getByRole("button",{name:"دی",exact:true}).click();
    await page.screenshot({path:info.outputPath("birth-calendar.png")});
    await calendar.getByRole("button",{name:"۱۱ دی ۱۳۶۸",exact:true}).click();
    await expect(form.locator('[name="birth_date_0"]')).toHaveValue("1990-01-01");
    await form.locator('[name="document_number_0"]').fill("X1234567");
    await form.locator('[name="latin_first_name_0"]').fill("Guest");
    await form.locator('[name="latin_last_name_0"]').fill("Test");
    await page.locator(`#${caseId}-expiry_0`).click();
    calendar=page.getByRole("dialog");
    await calendar.getByRole("button",{name:"انتخاب سال",exact:true}).click();
    while(!await calendar.getByRole("button",{name:"۲۰۳۱",exact:true}).isVisible())await calendar.getByRole("button",{name:"سال‌های بعد",exact:true}).click();
    await calendar.getByRole("button",{name:"۲۰۳۱",exact:true}).click();
    await calendar.getByRole("button",{name:"ژانویه",exact:true}).click();
    await page.screenshot({path:info.outputPath("expiry-calendar.png")});
    await calendar.getByRole("button",{name:"۱ ژانویه ۲۰۳۱",exact:true}).click();
    await expect(form.locator('[name="expiry_0"]')).toHaveValue("2031-01-01");
    await form.locator('[name="document_0"]').setInputFiles({name:"identity.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4 synthetic")});
    await form.getByRole("button",{name:"ثبت مسافران و ادامه به پرداخت",exact:true}).click();
    await expect(form.getByRole("alert")).toContainText(cash ? "بارگذاری مدرک کامل نشد" : "۱۰ مگابایت");
    await expect(form.locator('[name="latin_first_name_0"]')).toHaveValue("Guest");
    await expect(form.locator('[name="birth_date_0"]')).toHaveValue("1990-01-01");
    await expect(form.locator('[name="document_0"]')).toHaveValue(/identity\.pdf$/);
    await form.getByRole("button",{name:"تلاش دوباره برای ثبت مسافران",exact:true}).click();
    await expect(page).toHaveURL(new RegExp(`/checkout/${id}/payment$`), { timeout: 45_000 });
    await expect(page.getByRole("button",{name:"ورود به درگاه پرداخت"})).toBeDisabled();
    // Only a changed authoritative read model (verified by backend tests) advances.
    row={...row,received:row.down_payment,state:cash?"cash_review":"awaiting_guarantee",stage:cash?"review":"guarantee",can_upload_guarantee:!cash};
    await page.reload();
    await expect(page).toHaveURL(new RegExp(`/checkout/${id}/${cash?"documents":"guarantee"}$`));
    if(!cash){
      const cheque=page.locator("form").filter({has:page.locator('[name="sayad"]')});
      for(const [name,value] of Object.entries({holder:"صاحب چک",national_id:"0012345679",bank:"بانک آزمون",sayad:"1234567890123456",due:"2030-02-01",beneficiary:"مجموعه"}))await cheque.locator(`[name="${name}"]`).fill(value);
      await cheque.locator('[name="file"]').setInputFiles({name:"cheque.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4 synthetic")});
      await cheque.getByRole("button",{name:"ارسال چک برای تأیید"}).click();
      await expect(page.getByRole("heading",{name:"در انتظار تأیید چک",exact:true})).toBeVisible();
      await expect(page.locator('[name="sayad"]')).toHaveCount(0);
      row={...row,state:"contracted",stage:"installments"};
      await page.reload();await expect(page).toHaveURL(new RegExp(`/checkout/${id}/documents$`));
    }
    await expect(page.getByText("اسناد آمادهٔ دانلود")).toHaveCount(0);
    row={...row,booking_state:"issued",passenger_submission:{...row.passenger_submission,issuance:{issued:true,reference:"TEST-PNR",documents:[{passenger_index:0,passenger:{first_name:"مسافر",last_name:"آزمون"},reference:"TICKET-1",file_id:"ticket-file",shared:true}],supplementary:[{kind:"hotel_voucher",reference:"HOTEL-1",file_id:"voucher-file"}]}}};
    await page.reload();
    await expect(page.getByRole("link",{name:"دانلود واچر هتل"})).toHaveAttribute("href","/api/finance/files/voucher-file");
    await expect(page.getByRole("link",{name:"دانلود بلیط / سند سفر"})).toBeVisible();
    for(const width of [1366,390]){
      await page.setViewportSize({width,height:1000});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
      await page.screenshot({path:info.outputPath(`journey-${width}.png`),fullPage:true});
    }
    // Expired sessions clear the previous customer's private snapshot.
    await page.route("**/api/finance/cases",route=>route.fulfill({status:401,json:{detail:"نشست پایان یافت"}}));
    await page.reload();
    await expect(page.getByRole("link",{name:"ورود دوباره",exact:true})).toBeVisible();
    await expect(page.getByText("هتل انتخاب‌شده",{exact:true})).toHaveCount(0);
  });
}

import { test } from "@playwright/test";
import { PaymentPage } from "./payment.page";
for (const service of ["hotels", "flights", "trains", "buses"]) {
  test(`${service}: payment choices survive a page reload`, async ({ page }, info) => {
    const purchase = new PaymentPage(page);
    await purchase.open(service);
    await purchase.chooseInstallments();
    await purchase.setDeposit();
    await purchase.chooseCash();
    await purchase.expectPreserved();
    await purchase.box.screenshot({ path: info.outputPath(`${service}-payment-box.png`) });
    await purchase.depositCard.screenshot({ path: info.outputPath(`${service}-deposit.png`) });
    await purchase.expectMobileFit();
    await purchase.box.screenshot({ path: info.outputPath(`${service}-payment-box-mobile.png`) });
    await purchase.depositCard.screenshot({ path: info.outputPath(`${service}-deposit-mobile.png`) });
  });
}

import { expect, test } from "@playwright/test";

for (const path of ["/buses", "/home"]) {
  test(`${path}: bus dates have one label and controls align for either trip type`, async ({ page }) => {
    await page.goto(path);
    if (path === "/home") await page.getByRole("tab", { name: "اتوبوس", exact: true }).click();
    const form = page.getByRole("form", { name: /^جست‌وجوی اتوبوس / });
    await expect(form.getByRole("button",{name:"یک‌طرفه",exact:true})).toHaveAttribute("aria-pressed","true");
    const departure = form.getByRole("button", { name: /^تاریخ رفت(?::|$)/ });
    const initialUrl = page.url();
    await form.evaluate(element => element.addEventListener("submit", () => element.setAttribute("data-observed-submit", "true"), { once: true }));
    await form.getByRole("button", { name: /^مبدأ(?::|$)/ }).click();
    const placeDialog = page.getByRole("dialog", { name: "انتخاب مبدأ", exact: true });
    await placeDialog.getByRole("textbox", { name: "جست‌وجوی شهر یا پایانه" }).fill("تهران");
    await placeDialog.getByRole("textbox", { name: "جست‌وجوی شهر یا پایانه" }).press("Enter");
    await expect(placeDialog).toBeVisible();
    await expect(form).not.toHaveAttribute("data-observed-submit", "true");
    await page.keyboard.press("Escape");
    await expect(form.getByRole("button", { name: /^مبدأ(?::|$)/ })).toBeFocused();
    await departure.click();
    const dateDialog = page.getByRole("dialog", { name: "تاریخ رفت", exact: true });
    await dateDialog.getByRole("button", { name:"ماه بعد",exact:true }).press("Enter");
    await expect(dateDialog).toBeVisible();
    await expect(form).not.toHaveAttribute("data-observed-submit", "true");
    await page.keyboard.press("Escape");
    await expect(departure).toBeFocused();
    await expect(page).toHaveURL(initialUrl);
    for (const roundTrip of [false, true]) {
      if (roundTrip) await form.getByRole("button", { name: "رفت‌وبرگشت", exact: true }).click();
      await expect(departure).toHaveCount(1);
      await expect(form.getByRole("button", { name: /^تاریخ برگشت:/ })).toHaveCount(1);
      const controls = [
        form.getByRole("button", { name: /^مبدأ(?::|$)/ }),
        form.getByRole("button", { name: /^مقصد(?::|$)/ }),
        departure,
        form.getByRole("button", { name: /^تاریخ برگشت(?::|$)/ }),
        form.getByRole("button", { name: /^تعداد مسافران(?::|$)/ }),
        form.getByRole("button", { name: "جست‌وجوی اتوبوس", exact: true }),
      ];
      const bounds = await Promise.all(controls.map(control => control.boundingBox()));
      expect(bounds.every(Boolean)).toBeTruthy();
      const top = bounds[0]!.y;
      for (const box of bounds) {
        expect(Math.abs(box!.y - top)).toBeLessThanOrEqual(1);
        expect(box!.height).toBe(48);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    for (const roundTrip of [true, false]) {
      if (!roundTrip) await form.getByRole("button", { name: "یک‌طرفه", exact: true }).click();
      const range=form.getByRole("button",{name:roundTrip?"تاریخ رفت و برگشت":"تاریخ رفت",exact:true});
      await expect(range).toBeVisible();
      await expect(form.getByRole("button",{name:/^تاریخ برگشت:/})).toHaveCount(0);
      for(const control of [form.getByRole("button",{name:/^مبدأ(?::|$)/}),form.getByRole("button",{name:/^مقصد(?::|$)/}),range]){
        const bounds=(await control.boundingBox())!;
        expect(bounds.width).toBeGreaterThan(0); expect(bounds.height).toBeGreaterThanOrEqual(44);
        expect(bounds.x).toBeGreaterThanOrEqual(0);expect(bounds.x+bounds.width).toBeLessThanOrEqual(390);
      }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
  });
}

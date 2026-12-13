import { expect, test } from "@playwright/test";

for (const path of ["/buses", "/home"]) {
  test(`${path}: bus dates have one label and controls align for either trip type`, async ({ page }) => {
    await page.goto(path);
    if (path === "/home") await page.getByRole("tab", { name: "اتوبوس", exact: true }).click();
    const form = page.getByRole("form", { name: /^جست‌وجوی اتوبوس / });
    const tripRing = await form.getByRole("button", { name: "یک‌طرفه", exact: true }).evaluate(element => {
      const style = getComputedStyle(element, "::before");
      return { sizing: style.boxSizing, width: style.width, border: style.borderWidth };
    });
    expect(tripRing).toEqual({ sizing: "content-box", width: "15px", border: "4px" });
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
      await expect(form.getByText("تاریخ رفت", { exact: true })).toHaveCount(1);
      await expect(form.getByText("تاریخ برگشت", { exact: true })).toHaveCount(roundTrip ? 1 : 0);
      const controls = [
        form.getByRole("button", { name: /^مبدأ(?::|$)/ }),
        form.getByRole("button", { name: /^مقصد(?::|$)/ }),
        departure,
        ...(roundTrip ? [form.getByRole("button", { name: /^تاریخ برگشت(?::|$)/ })] : []),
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
      await expect(form.getByText("تاریخ رفت", { exact: true })).toHaveCount(1);
      // Measure in one frame: the page may still be scrolling to the clicked trip switch.
      const [origin, destination, date] = await form.getByRole("button").evaluateAll(buttons =>
        ["مبدأ", "مقصد", "تاریخ رفت"].map(label => {
          const button = buttons.find(element => element.getAttribute("aria-label")?.startsWith(label))!;
          const box = button.getBoundingClientRect();
          return { y: box.y, height: box.height, width: box.width };
        })
      );
      expect(destination.y).toBeGreaterThan(origin.y + origin.height);
      expect(date.y).toBeGreaterThan(destination.y + destination.height);
      expect(date.width).toBeCloseTo(origin.width, 0);
    }
  });
}

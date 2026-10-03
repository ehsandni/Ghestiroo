import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const footerName = "اطلاعات و پیوندهای قسطی روو";

test("shared footer has working service, support and legal destinations", async ({ page }) => {
  await page.goto("/home");
  const footer = page.getByRole("contentinfo", { name: footerName });
  await expect(footer).toHaveCount(1);
  await expect(footer.getByRole("navigation")).toHaveCount(4);
  await expect(footer.getByRole("link", { name: "تورهای خارجی", exact: true })).toHaveAttribute("href", "/tours?type=international");
  await expect(footer.getByRole("link", { name: "تورهای داخلی", exact: true })).toHaveAttribute("href", "/tours?type=domestic");
  await expect(footer.getByRole("link", { name: "داشبورد من", exact: true })).toHaveAttribute("href", "/dashboard");
  const hrefs = await footer.getByRole("link").evaluateAll((links) => [...new Set(links.map((link) => link.getAttribute("href")!))]);
  for (const href of hrefs) {
    if (href.startsWith("#")) continue;
    const response = await page.request.get(href);
    expect(response.status(), href).toBe(200);
    if (href.includes("#")) expect(await response.text()).toContain(`id="${href.split("#")[1]}"`);
  }
});

test("footer remains unique, accessible and usable on desktop and narrow screens", async ({ page }) => {
  for (const path of ["/home", "/guide", "/concept/luxury-minimal"]) {
    await page.goto(path);
    const footer = page.locator(`footer[aria-label="${footerName}"]`);
    await expect(footer).toHaveCount(1);
    for (const width of [1440, 768, 390, 360]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      for (const link of await footer.getByRole("link").all()) {
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
    }
    const audit = await new AxeBuilder({ page }).include(`footer[aria-label="${footerName}"]`).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(audit.violations).toEqual([]);
  }
});

test("footer contact link copies the number and still navigates when copying fails", async ({ page }) => {
  for (const denied of [false, true]) {
    await page.goto("/home");
    await expect(page.getByRole("banner").getByRole("link", { name: "ورود / ثبت‌نام", exact: true })).toBeVisible();
    await page.evaluate((shouldReject) => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: async (value: string) => {
          sessionStorage.setItem("footer-copy-attempt", value);
          if (shouldReject) throw new Error("Clipboard denied");
        } }
      });
    }, denied);
    const contact = page.getByRole("contentinfo", { name: footerName }).getByRole("link", { name: /کپی شماره/ });
    await contact.focus();
    await contact.press("Enter");
    await expect(page).toHaveURL(/\/contact$/);
    expect(await page.evaluate(() => sessionStorage.getItem("footer-copy-attempt"))).toBe("+982191000000");
  }
});

// Route-scoped browser checks. Start a production server, then:
// node app/faq/verify.mjs (default: http://localhost:3104)
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const baseURL = process.env.FAQ_BASE_URL || "http://localhost:3104";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const output = "test-results/faq";
await mkdir(output, { recursive: true });
const errors = [];

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto(`${baseURL}/faq`);
  assert.equal(response.status(), 200);
  await expect(page).toHaveTitle("پرسش‌های متداول | قسطی روو");
  const search = page.getByRole("searchbox", { name: "جست‌وجو در پرسش‌ها و پاسخ‌ها" });
  await expect(search).toBeEnabled();
  await page.evaluate(() => document.fonts.ready);
  const details = page.locator("#faq-results details");
  const topics = page.getByRole("group", { name: "فیلتر موضوع پرسش‌ها" });
  await expect(details).toHaveCount(24);
  await expect(page.locator("#faq-where-to-start")).toHaveAttribute("open", "");

  const reservation = page.locator("#faq-online-booking");
  await reservation.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(reservation).toHaveAttribute("open", "");
  await page.keyboard.press("Space");
  await expect(reservation).not.toHaveAttribute("open", "");
  await page.locator("#faq-group-changes").scrollIntoViewIfNeeded();
  await topics.getByRole("button", { name: /^هزینه و اقساط/ }).click();
  await expect(details).toHaveCount(6);
  await expect(topics.getByRole("button", { name: /^هزینه و اقساط/ })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await page.locator("#faq-results-title").boundingBox())?.y).toBeGreaterThanOrEqual(90);
  await expect.poll(async () => (await page.locator("#faq-results-title").boundingBox())?.y).toBeLessThan(250);

  // A new search leaves the previous category and searches the complete FAQ.
  await search.fill("چمدان");
  await expect(page.locator("#faq-baggage-and-room")).toBeVisible();
  await search.press("Enter");
  await expect(page.locator("#faq-results-title")).toBeFocused();
  await expect(topics.getByRole("button", { name: /^همهٔ پرسش‌ها/ })).toHaveAttribute("aria-pressed", "true");
  await topics.getByRole("button", { name: /^هزینه و اقساط/ }).click();
  await expect(details).toHaveCount(0);
  await page.getByRole("button", { name: "دیدن همهٔ پرسش‌ها", exact: true }).click();
  await expect(details).toHaveCount(24);
  await expect(search).toBeFocused();

  for (const query of ["چک", "چك", "چَـك", "پیش پرداخت", "پیش‌پرداخت", "پیشپرداخت"]) {
    await search.fill(query);
    await expect(page.locator(query.includes("پیش") ? "#faq-deposit-amount" : "#faq-guarantee-cheque")).toBeVisible();
  }
  let digitResults;
  for (const query of ["۱۲", "١٢", "12"]) {
    await search.fill(query);
    await expect(page.locator("#faq-installment-duration")).toBeVisible();
    await expect(page.locator("#faq-installment-duration")).toContainText("۳، ۴، ۶، ۹ یا ۱۲");
    const current = await details.locator("summary").allTextContents();
    if (digitResults) assert.deepEqual(current, digitResults);
    digitResults = current;
  }

  await search.fill("zz-no-matching-answer");
  await expect(details).toHaveCount(0);
  await expect(page.getByText("هنوز پاسخی با این عبارت پیدا نکردیم.")).toBeVisible();
  const emptyAudit = await new AxeBuilder({ page }).include("#main-content").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  assert.deepEqual(emptyAudit.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) })), []);
  await page.screenshot({ path: `${output}/empty-desktop.png`, fullPage: true });
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(details).toHaveCount(24);
  await page.getByRole("button", { name: "مدارک سفر", exact: true }).click();
  await expect(search).toHaveValue("مدارک سفر");
  await expect(page.locator("#faq-travel-documents")).toBeVisible();
  await page.getByRole("button", { name: "پاک کردن جست‌وجو", exact: true }).click();
  await expect(details).toHaveCount(24);
  await search.fill("   ");
  await expect(details).toHaveCount(24);
  await search.press("Escape");

  for (const width of [1440, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.locator("h1").click();
    await page.evaluate(() => window.scrollTo(0, 0));
    const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
    assert.ok(dimensions.scroll <= dimensions.client, `Horizontal overflow at ${width}: ${JSON.stringify(dimensions)}`);
    const audit = await new AxeBuilder({ page }).include("#main-content").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    assert.deepEqual(audit.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) })), [], `Accessibility at ${width}`);
    if (width === 1440 || width === 390 || width === 360) {
      await page.screenshot({ path: `${output}/faq-${width}.png`, fullPage: true });
      await page.screenshot({ path: `${output}/faq-${width}-viewport.png` });
    }
    console.log(`PASS ${width}px: no overflow; no automated WCAG A/AA violations in FAQ content`);
  }

  // Check all answers expanded, as well as the default disclosure state.
  await page.locator("#faq-results details").evaluateAll((items) => items.forEach((item) => { item.open = true; }));
  const expandedAudit = await new AxeBuilder({ page }).include("#main-content").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  assert.deepEqual(expandedAudit.violations.map(({ id }) => id), []);
  for (const summary of await page.locator("#faq-results summary").all()) {
    const box = await summary.boundingBox();
    assert.ok(box && box.height >= 44, "Disclosure touch target should be at least 44px");
  }
  await page.getByRole("link", { name: "ارتباط با ما", exact: true }).click();
  await expect(page).toHaveURL(`${baseURL}/contact`);
  await expect(page.getByRole("heading", { name: "با ما تماس بگیرید" })).toBeVisible();

  const noJS = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const fallback = await noJS.newPage();
  await fallback.goto(`${baseURL}/faq`);
  await expect(fallback.locator("#faq-results details")).toHaveCount(24);
  await expect(fallback.getByRole("searchbox")).toBeDisabled();
  await fallback.locator("#faq-guarantee-cheque summary").click();
  await expect(fallback.locator("#faq-guarantee-cheque")).toHaveAttribute("open", "");
  await noJS.close();
  assert.deepEqual(errors, [], "No browser runtime errors");
  console.log("PASS: category/search interactions, Persian normalization, keyboard, empty/reset states, all 24 answers without JS, contact link, no runtime errors.");
} finally {
  await browser.close();
}

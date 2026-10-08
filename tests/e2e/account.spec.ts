import { randomInt, randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { AuthPage } from "./pages/auth.page";
import { smsCode } from "./helpers/sms";

const password = "ProfilePassword123";
const fa = (value: number) => value.toLocaleString("fa-IR", { useGrouping: false });

async function createUser(request: APIRequestContext, email = `profile-${randomUUID()}@example.test`) {
  const phone = `09${randomInt(100_000_000, 1_000_000_000)}`;
  const response = await request.post("/api/auth/register", { data: { firstName: "Profile", lastName: "User", phone, email, password, confirmPassword: password, terms: "yes" } });
  expect(response.status()).toBe(202);
  const { challengeId } = await response.json();
  const verified = await request.post("/api/auth/otp/verify", { data: { challengeId, purpose: "register", code: await smsCode("register", phone) } });
  expect(verified.status()).toBe(200);
  return email;
}
async function openAccount(page: Page) {
  const email = await createUser(page.request);
  await page.goto("/account");
  await expect(page.getByRole("form", { name: "تغییر ایمیل حساب" })).toBeVisible();
  return email;
}
async function chooseBirthday(page: Page, year = 1375, month = "شهریور", day = 15) {
  await page.locator("#profile-birthDate").click();
  const dialog = page.getByRole("dialog", { name: "انتخاب تاریخ تولد", exact: true });
  await dialog.getByRole("button", { name: "انتخاب سال", exact: true }).click();
  for (let i = 0; i < 20 && !(await dialog.getByRole("button", { name: fa(year), exact: true }).count()); i++) {
    await dialog.getByRole("button", { name: "سال‌های قبل", exact: true }).click();
  }
  await dialog.getByRole("button", { name: fa(year), exact: true }).click();
  await dialog.getByRole("group", { name: "ماه تولد", exact: true }).getByRole("button", { name: month, exact: true }).click();
  await dialog.getByRole("button", { name: `${fa(day)} ${month} ${fa(year)}`, exact: true }).click();
  await expect(dialog).not.toBeVisible();
}

test("guest profile has only male/female, disabled inputs and no obsolete help text", async ({ page }) => {
  await page.goto("/account");
  await expect(page.getByRole("radio")).toHaveCount(2);
  await expect(page.getByRole("radio", { name: "مرد", exact: true })).toBeDisabled();
  await expect(page.getByRole("radio", { name: "زن", exact: true })).toBeDisabled();
  await expect(page.locator("#profile-birthDate")).toBeDisabled();
  await expect(page.getByText("برای تکمیل اطلاعات کمک می‌خواهید؟", { exact: true })).toHaveCount(0);
});

test("national code shows immediate checksum errors, blocks saving and clears after correction", async ({ page }) => {
  await openAccount(page);
  const code = page.locator("#profile-nationalId");
  const error = page.locator("#nationalId-error");
  await code.fill("7731689951");
  await expect(code).toBeFocused();
  await expect(error).toContainText("کد ملی واردشده معتبر نیست");
  await expect(code).toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "ذخیرهٔ اطلاعات", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "چند مورد نیاز به اصلاح دارد" })).toBeVisible();
  await expect(code).toBeFocused();
  await code.fill("۰۰۱۲۳۴۵۶۷۹");
  await expect(error).toBeEmpty();
  await expect(code).toHaveAttribute("aria-invalid", "false");
  await page.getByRole("button", { name: "ذخیرهٔ اطلاعات", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "اطلاعات ذخیره شد" })).toBeVisible();
  await page.reload();
  await expect(code).toHaveValue("0012345679");
});

test("calendar day/month/year views, calendar conversion, keyboard focus and profile persistence", async ({ page }) => {
  await openAccount(page);
  await chooseBirthday(page);
  const trigger = page.locator("#profile-birthDate");
  await expect(trigger).toBeFocused();
  await expect(page.locator('input[name="birthDate"]')).toHaveValue("1375/06/15");
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "انتخاب تاریخ تولد", exact: true });
  await expect(dialog.locator("[data-day]")).toHaveCount(42);
  await dialog.getByRole("button", { name: "میلادی", exact: true }).click();
  const selected = dialog.getByRole("button", { name: "۵ سپتامبر ۱۹۹۶", exact: true });
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('input[name="birthDate"]')).toHaveValue("1375/06/15");
  await selected.focus();
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("button", { name: "۶ سپتامبر ۱۹۹۶", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(trigger).toBeFocused();
  await expect(page.locator('input[name="birthDate"]')).toHaveValue("1375/06/16");
  await trigger.click();
  await dialog.getByRole("button", { name: "ماه قبل", exact: true }).click();
  await expect(dialog.locator('[data-day][tabindex="0"]:enabled')).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();

  await page.locator("#profile-nationalId").fill("۰۰۱۲۳۴۵۶۷۹");
  await page.getByRole("radio", { name: "زن", exact: true }).check();
  await page.locator("#profile-address").fill("تهران، خیابان نمونه، کوچه نمونه، پلاک ۱۲، واحد ۳");
  await page.locator("#profile-postalCode").fill("۰۱۲۳۴۵۶۷۸۹");
  await page.getByRole("button", { name: "ذخیرهٔ اطلاعات", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "پروفایل شما تکمیل و ذخیره شد" })).toBeVisible();
  await page.reload();
  await expect(page.locator('input[name="birthDate"]')).toHaveValue("1375/06/16");
  await expect(page.locator("#profile-postalCode")).toHaveValue("0123456789");
  await expect(page.getByRole("radio", { name: "زن", exact: true })).toBeChecked();
  await page.goto("/hotels");
  await page.getByRole("button", { name: "درخواست رزرو", exact: true }).first().click();
  await expect(page.getByRole("dialog")).toContainText("آمادهٔ قدم بعدی");
});

test("calendar disallows future birthdays and keyboard navigation is bounded by today", async ({ page }) => {
  await openAccount(page);
  await page.locator("#profile-birthDate").click();
  const dialog = page.getByRole("dialog", { name: "انتخاب تاریخ تولد", exact: true });
  const today = dialog.getByRole("button", { name: /، امروز$/ });
  await expect(today).toBeFocused();
  await expect(dialog.getByRole("button", { name: "ماه بعد", exact: true })).toBeDisabled();
  await page.keyboard.press("PageDown");
  await expect(today).toBeFocused();
  const currentTime = Number(await today.getAttribute("data-day"));
  const futureDays = await dialog.locator("[data-day]").evaluateAll((buttons, time) => buttons.filter((button) => Number(button.getAttribute("data-day")) > time).map((button) => (button as HTMLButtonElement).disabled), currentTime);
  expect(futureDays.every(Boolean)).toBe(true);
  await dialog.getByRole("button", { name: "انتخاب ماه", exact: true }).click();
  await expect(dialog.getByRole("group", { name: "ماه تولد", exact: true }).getByRole("button")).toHaveCount(12);
  await dialog.getByRole("button", { name: "انتخاب سال", exact: true }).click();
  await expect(dialog.getByRole("group", { name: "سال تولد", exact: true }).getByRole("button")).toHaveCount(12);
  await page.keyboard.press("Escape");
});

test("email change rejects wrong passwords and duplicates, logs out, and invalidates old email and session", async ({ page, request }) => {
  const duplicate = await createUser(request);
  const originalEmail = await openAccount(page);
  const form = page.getByRole("form", { name: "تغییر ایمیل حساب", exact: true });
  const email = form.getByLabel("آدرس ایمیل", { exact: true });
  const currentPassword = form.getByLabel("رمز عبور فعلی", { exact: true });
  const save = form.getByRole("button", { name: "ذخیرهٔ ایمیل و ورود دوباره", exact: true });
  const originalSession = (await page.context().cookies()).find((cookie) => cookie.name === "ghestiroo_session")!;
  await email.fill(duplicate);
  await currentPassword.fill("IncorrectPassword123");
  await save.click();
  await expect(form.locator("#account-email-password-error")).toContainText("درست نیست");
  await expect(page).toHaveURL(/\/account$/);
  await currentPassword.fill(password);
  await save.click();
  await expect(form.locator("#account-email-error")).toContainText("قبلاً");
  expect(await (await page.request.get("/api/auth/me")).json()).toEqual({ user: { name: "Profile User" } });

  const newEmail = `changed-${randomUUID()}@example.test`;
  await email.fill(newEmail);
  await currentPassword.fill(password);
  await save.click();
  await expect(page).toHaveURL(/\/login\?next=%2Faccount$/);
  expect((await page.context().cookies()).filter((cookie) => ["ghestiroo_session", "ghestiroo_reset"].includes(cookie.name))).toEqual([]);
  expect(await (await page.request.get("/api/auth/me")).json()).toEqual({ user: null });
  expect(await (await request.get("/api/auth/me", { headers: { Cookie: `${originalSession.name}=${originalSession.value}` } })).json()).toEqual({ user: null });
  const auth = new AuthPage(page);
  await auth.login(originalEmail, password);
  await expect(page.getByRole("alert").filter({ hasText: "درست نیست" })).toBeVisible();
  await auth.login(newEmail, password);
  await expect(page).toHaveURL(/\/account$/);
  await expect(email).toHaveValue(newEmail);
});

test("email change protects unsaved profile edits and recovers after a network failure", async ({ page }) => {
  const originalEmail = await openAccount(page);
  const form = page.getByRole("form", { name: "تغییر ایمیل حساب", exact: true });
  await page.locator("#profile-nationalId").fill("0012345679");
  const newEmail = `retry-${randomUUID()}@example.test`;
  await form.getByLabel("آدرس ایمیل", { exact: true }).fill(newEmail);
  const save = form.getByRole("button", { name: "ذخیرهٔ ایمیل و ورود دوباره", exact: true });
  await expect(save).toBeDisabled();
  await expect(form).toContainText("ابتدا تغییرات پروفایل");
  await page.getByRole("button", { name: "ذخیرهٔ اطلاعات", exact: true }).click();
  await expect(save).toBeEnabled();
  await form.getByLabel("رمز عبور فعلی", { exact: true }).fill(password);
  await page.route("**/account", (route) => route.request().method() === "POST" && route.request().headers()["next-action"] ? route.abort("failed") : route.continue());
  await save.click();
  await expect(form.getByRole("alert")).toContainText("ارتباط برقرار نشد");
  await expect(save).toBeEnabled();
  await expect(form.getByLabel("رمز عبور فعلی", { exact: true })).toHaveValue("");
  await expect(page.locator("#profile-nationalId")).toBeEnabled();
  await expect(page).toHaveURL(/\/account$/);
  await form.getByRole("button", { name: "انصراف", exact: true }).click();
  await expect(form.getByLabel("آدرس ایمیل", { exact: true })).toHaveValue(originalEmail);
  await page.unroute("**/account");
});

test("profile and calendar fit standard desktop/mobile widths with accessible controls", async ({ page }, testInfo) => {
  await openAccount(page);
  for (const width of [1440, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `overflow at ${width}px`).toBe(true);
    if (width === 1440 || width === 390) await page.screenshot({ path: testInfo.outputPath(`account-${width}.png`), fullPage: true });
    await page.locator("#profile-birthDate").click();
    const dialog = page.getByRole("dialog", { name: "انتخاب تاریخ تولد", exact: true });
    const bounds = (await dialog.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(844);
    if (width === 390) await page.screenshot({ path: testInfo.outputPath("calendar-mobile.png") });
    await page.keyboard.press("Escape");
  }
  const violations = async () => (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join("; ")}`);
  expect(await violations()).toEqual([]);
  await page.locator("#profile-birthDate").click();
  expect(await violations()).toEqual([]);
  await page.keyboard.press("Escape");
});

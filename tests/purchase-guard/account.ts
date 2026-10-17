import { createHmac } from "node:crypto";
import type { Page } from "@playwright/test";

/** Only for disposable users seeded by server.mjs, never a production login bypass. */
export async function purchaseAccount(page: Page, state: "complete" | "incomplete" | "broken", origin = process.env.PURCHASE_TEST_ORIGIN || "http://127.0.0.1:3167", secret = "purchase-test-only-secret-with-32-characters") {
  const payload = Buffer.from(JSON.stringify({ userId: `purchase-${state}`, version: 0, expiresAt: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  await page.context().addCookies([{ name: "ghestiroo_session", value: `${payload}.${signature}`, url: origin, httpOnly: true, sameSite: "Lax" }]);
}

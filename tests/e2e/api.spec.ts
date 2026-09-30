import { execFileSync } from "node:child_process";
import { randomInt, randomUUID } from "node:crypto";
import * as OTPAuth from "otpauth";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { smsCode } from "./helpers/sms";

const password = "StrongPassword123";

function pythonFixture(source: string): Buffer {
  return execFileSync(process.env.PYTHON_BIN || (process.platform === "win32" ? "python" : "python3"), ["-c", source]);
}

async function register(request: APIRequestContext) {
  const email = `api-${randomUUID()}@example.test`;
  const phone = `09${randomInt(100_000_000, 1_000_000_000)}`;
  const registration = { firstName: "API", lastName: "User", phone, email, password, confirmPassword: password, terms: "yes" };
  const response = await request.post("/api/auth/register", { data: registration });
  expect(response.status()).toBe(202);
  const body = await response.json();
  expect(body).toMatchObject({ challengeId: expect.any(String), expiresIn: 120 });
  expect(response.headers()["cache-control"]).toContain("no-store");
  const code = await smsCode("register", phone);
  const verified = await request.post("/api/auth/otp/verify", { data: { challengeId: body.challengeId, purpose: "register", code } });
  expect(verified.status()).toBe(200);
  expect(await verified.json()).toEqual({ ok: true, next: "/dashboard" });
  expect(verified.headers()["set-cookie"]).toMatch(/HttpOnly/i);
  expect(verified.headers()["set-cookie"]).toMatch(/SameSite=Lax/i);
  expect(verified.headers()["set-cookie"]).toMatch(/Secure/i);
  return { email, phone, registration, cookie: verified.headers()["set-cookie"].split(";")[0] };
}

test("health endpoint returns a non-cached service contract", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = await response.json();
  expect(body).toMatchObject({ status: "ok", service: "ghestiroo", timestamp: expect.any(String) });
  expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
});

test("protected endpoints reject unauthenticated requests", async ({ request }) => {
  const responses = await Promise.all([
    request.get("/api/integrations/supplier"),
    request.post("/api/auth/mfa/enroll"),
    request.post("/api/auth/mfa/confirm", { data: { secret: "not-a-real-secret", code: "123456" } }),
    request.post("/api/process/pdf", { data: { title: "Report", lines: ["line"] } }),
    request.post("/api/process/image", { multipart: { file: { name: "a.png", mimeType: "image/png", buffer: Buffer.from("x") } } }),
    request.post("/api/process/excel", { multipart: { file: { name: "a.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("x") } } })
  ]);

  for (const response of responses) {
    expect(response.status(), response.url()).toBe(401);
    expect((await response.json()).error).toBeTruthy();
  }
});

test("registration and login reject invalid input and duplicate email", async ({ request }) => {
  const invalid = await request.post("/api/auth/register", { data: { name: "A", email: "bad", password: "short" } });
  expect(invalid.status()).toBe(400);
  expect((await invalid.json()).error).toBeTruthy();

  const { email, registration, cookie } = await register(request);
  const duplicate = await request.post("/api/auth/register", { data: registration });
  expect(duplicate.status()).toBe(409);

  const logout = await request.post("/api/auth/logout", { headers: { Cookie: cookie } });
  expect(logout.status()).toBe(200);
  expect(await logout.json()).toEqual({ ok: true });
  expect(logout.headers()["set-cookie"]).toMatch(/Max-Age=0|Expires=/i);
  const badLogin = await request.post("/api/auth/login", { data: { identifier: email, password: "incorrect" } });
  expect(badLogin.status()).toBe(401);
  const malformedLogin = await request.post("/api/auth/login", { data: { identifier: "invalid", password } });
  expect(malformedLogin.status()).toBe(400);
  const goodLogin = await request.post("/api/auth/login", { data: { identifier: email, password } });
  expect(goodLogin.status()).toBe(200);
  expect((await goodLogin.json()).user).toMatchObject({ email });
});

test("a tampered session cookie cannot access protected APIs", async ({ request }) => {
  const { cookie } = await register(request);
  const tampered = `${cookie.slice(0, -1)}${cookie.endsWith("A") ? "B" : "A"}`;
  const response = await request.get("/api/integrations/supplier", { headers: { Cookie: tampered } });
  expect(response.status()).toBe(401);
});

test("authentication rejects requests from a foreign origin", async ({ request }) => {
  const response = await request.post("/api/auth/login", {
    headers: { Origin: "https://untrusted.example" },
    data: { identifier: "nobody@example.test", password }
  });
  expect(response.status()).toBe(403);
});

test("unknown phone numbers get a non-enumerating OTP response", async ({ request }) => {
  const phone = `09${randomInt(100_000_000, 1_000_000_000)}`;
  const response = await request.post("/api/auth/otp/request", { data: { phone, purpose: "reset" } });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = await response.json();
  expect(body).toMatchObject({ challengeId: expect.any(String), expiresIn: 120 });

  const verification = await request.post("/api/auth/otp/verify", {
    data: { challengeId: body.challengeId, purpose: "reset", code: "000000" }
  });
  expect(verification.status()).toBe(410);
});

test("SMS login and password reset enforce one-time codes and invalidate old sessions", async ({ request }) => {
  const { email, phone, cookie } = await register(request);
  const resetWithoutGrant = await request.post("/api/auth/reset/complete", {
    data: { password: "AnotherStrong123", confirmPassword: "AnotherStrong123" }
  });
  expect(resetWithoutGrant.status()).toBe(401);

  const loginChallenge = await request.post("/api/auth/otp/request", { data: { phone, purpose: "login" } });
  expect(loginChallenge.status()).toBe(200);
  const { challengeId } = await loginChallenge.json();
  const code = await smsCode("login", phone);
  const wrongCode = code === "000000" ? "111111" : "000000";
  const invalid = await request.post("/api/auth/otp/verify", { data: { challengeId, purpose: "login", code: wrongCode } });
  expect(invalid.status()).toBe(400);
  const verified = await request.post("/api/auth/otp/verify", { data: { challengeId, purpose: "login", code } });
  expect(verified.status()).toBe(200);
  expect(verified.headers()["set-cookie"]).toMatch(/HttpOnly/i);
  const replay = await request.post("/api/auth/otp/verify", { data: { challengeId, purpose: "login", code } });
  expect(replay.status()).toBe(410);

  const resetChallenge = await request.post("/api/auth/otp/request", { data: { phone, purpose: "reset" } });
  expect(resetChallenge.status()).toBe(200);
  const resetId = (await resetChallenge.json()).challengeId;
  const resetCode = await smsCode("reset", phone);
  const resetGrant = await request.post("/api/auth/otp/verify", { data: { challengeId: resetId, purpose: "reset", code: resetCode } });
  expect(resetGrant.status()).toBe(200);
  const resetCookie = resetGrant.headers()["set-cookie"].split(";")[0];
  const changed = await request.post("/api/auth/reset/complete", {
    headers: { Cookie: resetCookie },
    data: { password: "AnotherStrong123", confirmPassword: "AnotherStrong123" }
  });
  expect(changed.status()).toBe(200);
  expect(await changed.json()).toEqual({ ok: true });
  const staleSession = await request.get("/api/integrations/supplier", { headers: { Cookie: cookie } });
  expect(staleSession.status()).toBe(401);
  const oldPassword = await request.post("/api/auth/login", { data: { identifier: email, password } });
  expect(oldPassword.status()).toBe(401);
  const newPassword = await request.post("/api/auth/login", { data: { identifier: email, password: "AnotherStrong123" } });
  expect(newPassword.status()).toBe(200);
});

test("MFA enrollment, confirmation, and login require a valid code", async ({ request }) => {
  const { email, cookie } = await register(request);
  const enrollment = await request.post("/api/auth/mfa/enroll", { headers: { Cookie: cookie } });
  expect(enrollment.status()).toBe(200);
  expect(enrollment.headers()["cache-control"]).toContain("no-store");
  const { secret, otpauthUrl } = await enrollment.json();
  expect(secret).toEqual(expect.any(String));
  expect(otpauthUrl).toContain("otpauth://totp/");

  const invalid = await request.post("/api/auth/mfa/confirm", { headers: { Cookie: cookie }, data: { secret, code: "12345" } });
  expect(invalid.status()).toBe(400);
  const code = new OTPAuth.TOTP({ issuer: "Ghestiroo", label: email, secret }).generate();
  const confirmed = await request.post("/api/auth/mfa/confirm", { headers: { Cookie: cookie }, data: { secret, code } });
  expect(confirmed.status()).toBe(200);
  expect(await confirmed.json()).toEqual({ ok: true });

  await request.post("/api/auth/logout", { headers: { Cookie: cookie } });
  const withoutCode = await request.post("/api/auth/login", { data: { identifier: email, password } });
  expect(withoutCode.status()).toBe(401);
  expect((await withoutCode.json()).mfaRequired).toBe(true);
  const withCode = await request.post("/api/auth/login", { data: { identifier: email, password, code } });
  expect(withCode.status()).toBe(200);
});

test("file routes validate boundaries and process supported files", async ({ request }) => {
  const { cookie } = await register(request);

  const invalidPdf = await request.post("/api/process/pdf", { headers: { Cookie: cookie }, data: { title: "", lines: [] } });
  expect(invalidPdf.status()).toBe(400);
  const pdf = await request.post("/api/process/pdf", { headers: { Cookie: cookie }, data: { title: "گزارش سفر", lines: ["پرداخت اقساطی"] } });
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

  const tooLarge = await request.post("/api/process/excel", {
    headers: { Cookie: cookie },
    multipart: { file: { name: "large.xlsx", mimeType: "application/octet-stream", buffer: Buffer.alloc(5 * 1024 * 1024 + 1) } }
  });
  expect(tooLarge.status()).toBe(400);
  const invalidExcel = await request.post("/api/process/excel", {
    headers: { Cookie: cookie },
    multipart: { file: { name: "bad.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("not a workbook") } }
  });
  expect(invalidExcel.status()).toBe(422);
  const workbook = pythonFixture("from io import BytesIO; from openpyxl import Workbook; import sys; book=Workbook(); book.active.append(['destination','price']); book.active.append(['Tehran',100]); out=BytesIO(); book.save(out); sys.stdout.buffer.write(out.getvalue())");
  const excel = await request.post("/api/process/excel", {
    headers: { Cookie: cookie },
    multipart: { file: { name: "trips.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: workbook } }
  });
  expect(excel.status()).toBe(200);
  expect((await excel.json()).sheets[0]).toMatchObject({ title: "Sheet", maxRows: 2, maxColumns: 2 });

  const invalidImage = await request.post("/api/process/image", {
    headers: { Cookie: cookie },
    multipart: { file: { name: "text.txt", mimeType: "text/plain", buffer: Buffer.from("not an image") } }
  });
  expect(invalidImage.status()).toBe(400);
  const imageBytes = pythonFixture("from io import BytesIO; from PIL import Image; import sys; out=BytesIO(); Image.new('RGB',(8,8),'navy').save(out,'PNG'); sys.stdout.buffer.write(out.getvalue())");
  const image = await request.post("/api/process/image", {
    headers: { Cookie: cookie },
    multipart: { file: { name: "photo.png", mimeType: "image/png", buffer: imageBytes } }
  });
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toContain("image/webp");
  expect((await image.body()).subarray(0, 4).toString()).toBe("RIFF");
});

test("supplier integration reports missing configuration without making a network call", async ({ request }) => {
  const { cookie } = await register(request);
  const response = await request.get("/api/integrations/supplier", { headers: { Cookie: cookie } });
  expect(response.status()).toBe(503);
  expect((await response.json()).error).toContain("TRAVEL_SUPPLIER_URL");
});

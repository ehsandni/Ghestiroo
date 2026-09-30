import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

function testPhone() {
  return `09${Math.floor(100_000_000 + Math.random() * 900_000_000)}`;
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

test("registration requires valid details and starts phone verification", async ({ request }) => {
  const invalid = await request.post("/api/auth/register", { data: { firstName: "A", lastName: "B", email: "bad", phone: "bad", password: "short", confirmPassword: "short", terms: "yes" } });
  expect(invalid.status()).toBe(400);
  expect((await invalid.json()).error).toBeTruthy();

  const email = `api-${randomUUID()}@example.test`;
  const registration = await request.post("/api/auth/register", {
    data: { firstName: "API", lastName: "User", phone: testPhone(), email, password: "StrongPassword123", confirmPassword: "StrongPassword123", terms: "yes" }
  });
  expect(registration.status()).toBe(202);
  expect(registration.headers()["cache-control"]).toContain("no-store");
  const challenge = await registration.json();
  expect(challenge).toMatchObject({ challengeId: expect.stringMatching(/^[\da-f-]{36}$/i), expiresIn: expect.any(Number) });
  expect(challenge).not.toHaveProperty("user");

  const rejected = await request.post("/api/auth/otp/verify", { data: { challengeId: challenge.challengeId, purpose: "register", code: "000000" } });
  expect(rejected.status()).toBe(400);
  const login = await request.post("/api/auth/login", { data: { identifier: email, password: "StrongPassword123" } });
  expect(login.status()).toBe(401);
});

test("login validates email or phone and returns a generic credential error", async ({ request }) => {
  const malformed = await request.post("/api/auth/login", { data: { identifier: "invalid", password: "StrongPassword123" } });
  expect(malformed.status()).toBe(400);

  const invalid = await request.post("/api/auth/login", { data: { identifier: `absent-${randomUUID()}@example.test`, password: "StrongPassword123" } });
  expect(invalid.status()).toBe(401);
  expect((await invalid.json()).error).toBeTruthy();
});

test("SMS login challenge has the same response for unknown phone numbers", async ({ request }) => {
  const response = await request.post("/api/auth/otp/request", { data: { phone: testPhone(), purpose: "login" } });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(await response.json()).toMatchObject({ challengeId: expect.stringMatching(/^[\da-f-]{36}$/i), expiresIn: 120 });
});

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sendVerificationSms } from "@/lib/sms";

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  vi.stubEnv("SMS_DRIVER", "smsir");
  vi.stubEnv("SMSIR_API_KEY", "test-api-key");
  vi.stubEnv("SMSIR_REGISTER_TEMPLATE_ID", "123");
  vi.stubEnv("SMSIR_LOGIN_TEMPLATE_ID", "124");
  vi.stubEnv("SMSIR_PASSWORD_RESET_TEMPLATE_ID", "125");
  vi.stubEnv("SMSIR_OTP_PARAMETER", "Code");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it.each([["register", 123], ["login", 124], ["reset", 125]] as const)("uses the configured SMS.ir template for %s", async (purpose, templateId) => {
  fetchMock.mockResolvedValue(Response.json({ status: 1 }));
  await sendVerificationSms("09000000000", "123456", purpose);
  expect(fetchMock).toHaveBeenCalledWith("https://api.sms.ir/v1/send/verify", expect.objectContaining({
    method: "POST",
    headers: expect.objectContaining({ "x-api-key": "test-api-key" }),
    body: JSON.stringify({ mobile: "09000000000", templateId, parameters: [{ name: "Code", value: "123456" }] })
  }));
});

it("does not send when credentials are missing", async () => {
  vi.stubEnv("SMSIR_API_KEY", "");
  await expect(sendVerificationSms("09000000000", "123456", "register")).rejects.toThrow("SMS_NOT_CONFIGURED");
  expect(fetchMock).not.toHaveBeenCalled();
});

it("reports provider rejection without exposing the provider payload", async () => {
  fetchMock.mockResolvedValue(Response.json({ status: 0, message: "private diagnostic" }));
  await expect(sendVerificationSms("09000000000", "123456", "register")).rejects.toThrow("SMS_PROVIDER_REJECTED");
});

it("reports a network failure", async () => {
  fetchMock.mockRejectedValue(new Error("network unavailable"));
  await expect(sendVerificationSms("09000000000", "123456", "register")).rejects.toThrow("SMS_PROVIDER_UNAVAILABLE");
});

it("requires explicit test mode for console delivery in production", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("SMS_DRIVER", "console");
  vi.stubEnv("SMS_TEST_MODE", "false");
  await expect(sendVerificationSms("09000000000", "123456", "register")).rejects.toThrow("SMS_NOT_CONFIGURED");
  vi.stubEnv("SMS_TEST_MODE", "true");
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  await expect(sendVerificationSms("09000000000", "123456", "register")).resolves.toBeUndefined();
  expect(log).toHaveBeenCalledOnce();
  expect(fetchMock).not.toHaveBeenCalled();
});

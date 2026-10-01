import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendVerificationSms } from "@/lib/sms";

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
const smsFetch = vi.fn<Fetch>();

describe("SMS verification delivery", () => {
  beforeEach(() => {
    vi.stubEnv("SMS_DRIVER", "smsir");
    vi.stubEnv("SMSIR_API_KEY", "unit-test-api-key");
    vi.stubEnv("SMSIR_TEMPLATE_ID", "123456");
    vi.stubEnv("SMSIR_LOGIN_TEMPLATE_ID", "");
    vi.stubEnv("SMSIR_PASSWORD_RESET_TEMPLATE_ID", "");
    vi.stubEnv("SMSIR_REGISTER_TEMPLATE_ID", "");
    vi.stubEnv("SMSIR_OTP_PARAMETER", "VerificationCode");
    vi.stubGlobal("fetch", smsFetch);
    smsFetch.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sends OTP through SMS.ir's verification template API", async () => {
    smsFetch.mockResolvedValue(new Response(JSON.stringify({ status: 1, data: { messageId: 123 } }), { status: 200 }));

    await sendVerificationSms("09123456789", "042781", "register");

    const [endpoint, init] = smsFetch.mock.calls[0]!;
    expect(endpoint).toBe("https://api.sms.ir/v1/send/verify");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("x-api-key")).toBe("unit-test-api-key");
    expect(JSON.parse(String(init?.body))).toEqual({
      mobile: "09123456789",
      templateId: 123456,
      parameters: [{ name: "VerificationCode", value: "042781" }]
    });
    expect(init?.cache).toBe("no-store");
  });

  it("uses Code when the template parameter name is omitted", async () => {
    vi.stubEnv("SMSIR_OTP_PARAMETER", "");
    smsFetch.mockResolvedValue(new Response(JSON.stringify({ status: 1 }), { status: 200 }));

    await sendVerificationSms("09123456789", "042781", "login");

    const [, init] = smsFetch.mock.calls[0]!;
    expect(JSON.parse(String(init?.body)).parameters).toEqual([{ name: "Code", value: "042781" }]);
  });

  it.each([['login', 'SMSIR_LOGIN_TEMPLATE_ID'], ['reset', 'SMSIR_PASSWORD_RESET_TEMPLATE_ID'], ['register', 'SMSIR_REGISTER_TEMPLATE_ID']] as const)("uses the %s template", async (purpose, variable) => {
    vi.stubEnv(variable, "654321");
    smsFetch.mockResolvedValue(new Response(JSON.stringify({ status: 1 }), { status: 200 }));
    await sendVerificationSms("09123456789", "042781", purpose);
    expect(JSON.parse(String(smsFetch.mock.calls[0]![1]?.body)).templateId).toBe(654321);
  });

  it("requires the SMS.ir credentials and a numeric template ID", async () => {
    vi.stubEnv("SMSIR_API_KEY", "");
    await expect(sendVerificationSms("09123456789", "042781", "reset")).rejects.toThrow("SMS_NOT_CONFIGURED");
    expect(smsFetch).not.toHaveBeenCalled();

    vi.stubEnv("SMSIR_API_KEY", "unit-test-api-key");
    vi.stubEnv("SMSIR_TEMPLATE_ID", "not-a-number");
    await expect(sendVerificationSms("09123456789", "042781", "reset")).rejects.toThrow("SMS_NOT_CONFIGURED");
    expect(smsFetch).not.toHaveBeenCalled();
  });

  it("keeps SMS disabled unless a driver is explicitly selected", async () => {
    vi.stubEnv("SMS_DRIVER", "disabled");

    await expect(sendVerificationSms("09123456789", "042781", "register")).rejects.toThrow("SMS_NOT_CONFIGURED");
    expect(smsFetch).not.toHaveBeenCalled();
  });

  it("does not treat provider-level rejection as a sent message", async () => {
    smsFetch.mockResolvedValue(new Response(JSON.stringify({ status: 10, message: "private provider detail" }), { status: 401 }));

    await expect(sendVerificationSms("09123456789", "042781", "reset")).rejects.toThrow("SMS_PROVIDER_REJECTED");
    expect(smsFetch).toHaveBeenCalledOnce();
  });

  it("does not expose network errors from the SMS provider", async () => {
    smsFetch.mockRejectedValue(new Error("private network detail"));

    await expect(sendVerificationSms("09123456789", "042781", "login")).rejects.toThrow("SMS_PROVIDER_UNAVAILABLE");
  });

  it("prevents console OTP logging in production unless test mode is explicit", async () => {
    vi.stubEnv("SMS_DRIVER", "console");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SMS_TEST_MODE", "false");

    await expect(sendVerificationSms("09123456789", "042781", "register")).rejects.toThrow("SMS_NOT_CONFIGURED");
    expect(smsFetch).not.toHaveBeenCalled();
  });
});

import "server-only";

export type SmsPurpose = "register" | "login" | "reset" | "passenger";

const smsIrVerifyEndpoint = "https://api.sms.ir/v1/send/verify";
const smsIrTimeoutMs = 10_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function sendVerificationSms(phone: string, code: string, purpose: SmsPurpose): Promise<void> {
  const driver = process.env.SMS_DRIVER || "disabled";

  if (driver === "console") {
    if (process.env.NODE_ENV === "production" && process.env.SMS_TEST_MODE !== "true") {
      throw new Error("SMS_NOT_CONFIGURED");
    }
    console.info(`[SMS_TEST] purpose=${purpose} phone=${phone} code=${code}`);
    return;
  }

  if (driver !== "smsir") throw new Error("SMS_NOT_CONFIGURED");

  const apiKey = process.env.SMSIR_API_KEY?.trim();
  const purposeTemplate = purpose === "login" || purpose === "passenger"
    ? process.env.SMSIR_LOGIN_TEMPLATE_ID
    : purpose === "reset"
      ? process.env.SMSIR_PASSWORD_RESET_TEMPLATE_ID
      : process.env.SMSIR_REGISTER_TEMPLATE_ID;
  const templateIdValue = (purposeTemplate || process.env.SMSIR_TEMPLATE_ID)?.trim();
  const templateId = Number(templateIdValue);
  const parameterName = process.env.SMSIR_OTP_PARAMETER?.trim() || "Code";
  if (!apiKey || !templateIdValue || !/^\d+$/.test(templateIdValue) || !Number.isSafeInteger(templateId) || templateId <= 0 || !parameterName) {
    throw new Error("SMS_NOT_CONFIGURED");
  }

  let response: Response;
  try {
    response = await fetch(smsIrVerifyEndpoint, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "x-api-key": apiKey
      },
      body: JSON.stringify({
        mobile: phone,
        templateId,
        parameters: [{ name: parameterName, value: code }]
      }),
      signal: AbortSignal.timeout(smsIrTimeoutMs),
      cache: "no-store"
    });
  } catch {
    throw new Error("SMS_PROVIDER_UNAVAILABLE");
  }

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new Error("SMS_PROVIDER_REJECTED");
  }

  if (!response.ok || !isRecord(result) || Number(result.status) !== 1) {
    throw new Error("SMS_PROVIDER_REJECTED");
  }
}

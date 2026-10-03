import "server-only";

export type SmsPurpose = "register" | "login" | "reset";

export async function sendVerificationSms(phone: string, code: string, purpose: SmsPurpose): Promise<void> {
  if (process.env.SMS_DRIVER === "console") {
    console.info(`[SMS_TEST] purpose=${purpose} phone=${phone} code=${code}`);
    return;
  }
  throw new Error("SMS_NOT_CONFIGURED");
}

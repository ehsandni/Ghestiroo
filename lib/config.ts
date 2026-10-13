const isProduction = process.env.NODE_ENV === "production";

export const appConfig = {
  name: "قسطی روو",
  supportPhoneDisplay: "021-7207-5000",
  supportPhoneFooterDisplay: "۰۲۱-۷۲۰۷-۵۰۰۰",
  supportPhoneE164: "+982172075000",
  sessionCookieName: "ghestiroo_session",
  mfaEnabled: process.env.MFA_ENABLED === "true",
  secureCookies: process.env.AUTH_SECURE_COOKIES === undefined ? isProduction : process.env.AUTH_SECURE_COOKIES !== "false",
  isProduction
} as const;

export function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (!isProduction) return "development-only-session-secret-change-before-production";
  throw new Error("SESSION_SECRET must be set to at least 32 characters in production.");
}

export function pythonBinary(): string {
  return process.env.PYTHON_BIN || "python";
}

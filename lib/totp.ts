import * as OTPAuth from "otpauth";

const issuer = "Ghestiroo";

function totp(secret: string, email: string): OTPAuth.TOTP {
  return new OTPAuth.TOTP({
    issuer,
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret
  });
}

export function createTotpEnrollment(email: string): { secret: string; otpauthUrl: string } {
  const secret = new OTPAuth.Secret({ size: 20 }).base32;
  return { secret, otpauthUrl: totp(secret, email).toString() };
}

export function verifyTotp(secret: string, email: string, token: string): boolean {
  return totp(secret, email).validate({ token, window: 1 }) !== null;
}

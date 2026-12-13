import { AuthShell } from "@/components/auth-shell";

export const metadata = { title: "تغییر رمز عبور" };

export default function ResetPasswordPage() {
  return <AuthShell mode="reset" />;
}

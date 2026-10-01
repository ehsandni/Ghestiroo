import { AuthShell } from "@/components/auth-shell";

export const metadata = { title: "فراموشی رمز عبور" };

export default function ForgotPasswordPage() {
  return <AuthShell mode="forgot" />;
}

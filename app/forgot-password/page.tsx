import { AuthShell } from "@/components/auth-shell";

export const metadata = { title: "فراموشی رمز عبور" };

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return <AuthShell mode="forgot" next={(await searchParams).next} />;
}

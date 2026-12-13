import { AuthShell } from "@/components/auth-shell";

export const metadata = { title: "تغییر رمز عبور" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return <AuthShell mode="reset" next={(await searchParams).next} />;
}

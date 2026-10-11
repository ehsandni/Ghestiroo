import { AuthShell } from "@/components/auth-shell";

export const metadata = { title: "ثبت‌نام" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return <AuthShell mode="register" next={(await searchParams).next} />;
}

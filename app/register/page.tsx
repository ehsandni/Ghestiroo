import { AuthShell } from "@/components/auth-shell";
import { redirect } from "next/navigation";
import { safeAuthReturn } from "@/lib/purchase-return";

export const metadata = { title: "ثبت‌نام" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safeAuthReturn((await searchParams).next);
  if (next === "/agency-registration") return <AuthShell mode="register" next={next} />;
  redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
}

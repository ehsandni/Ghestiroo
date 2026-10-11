import { AuthShell } from "@/components/auth-shell";

export const metadata = { title: "ورود" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return <AuthShell mode="login" next={(await searchParams).next} />;
}

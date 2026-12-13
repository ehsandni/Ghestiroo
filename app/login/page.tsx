import { AuthShell } from "@/components/auth-shell";

export const metadata = { title: "ورود" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[]; secure?: string }> }) {
  const { next, secure } = await searchParams;
  return <AuthShell mode="login" next={next} passenger={next !== "/agency-registration" && secure !== "1"} />;
}

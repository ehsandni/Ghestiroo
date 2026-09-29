import { AuthShell } from "@/components/auth-shell";

export const metadata = { title: "ورود" };

export default function LoginPage() {
  return <AuthShell mode="login" />;
}

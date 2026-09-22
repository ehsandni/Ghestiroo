import { redirect } from "next/navigation";
import { MfaSetup } from "@/components/mfa-setup";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SecurityPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <section className="page-section"><div className="container narrow"><div className="page-heading"><span className="eyebrow">امنیت حساب</span><h1>احراز هویت چندمرحله‌ای</h1><p>در صورت فعال‌بودن MFA در تنظیمات محیط، می‌توانی یک برنامهٔ TOTP مانند Google Authenticator را به حسابت وصل کنی.</p></div><MfaSetup isEnabled={user.mfaEnabled} /></div></section>;
}

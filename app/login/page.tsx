import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "ورود" };

export default function LoginPage() {
  return <section className="auth-page"><div className="auth-panel"><span className="eyebrow">حساب کاربری</span><h1>ورود به قسطی روو</h1><p>برای پیگیری درخواست‌ها و ادامه خرید وارد حسابت شو.</p><AuthForm mode="login" /></div></section>;
}

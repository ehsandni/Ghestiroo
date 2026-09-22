import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "ثبت‌نام" };

export default function RegisterPage() {
  return <section className="auth-page"><div className="auth-panel"><span className="eyebrow">شروع امن</span><h1>حساب قسطی روو را بساز</h1><p>رمز عبور شما با Argon2id هش می‌شود و نشست حساب با کوکی HttpOnly محافظت می‌شود.</p><AuthForm mode="register" /></div></section>;
}

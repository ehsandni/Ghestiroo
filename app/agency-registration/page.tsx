import { AgencySubmit } from "./agency-submit";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import styles from "@/app/flights/[id]/passengers/passengers.module.css";

export const metadata = { title: "ثبت حساب آژانس" };

const destination = "/agency-registration";

type Terms = {
  agreements: { code: string; title: string; startsAt: string; endsAt: string | null }[];
  rates: { code: string; title: string; kind: string; value: string; currencyCode: string | null }[];
};

async function cooperation(userId: string): Promise<Terms | null> {
  const origin = process.env.ADMIN_API_ORIGIN;
  const secret = process.env.ADMIN_BRIDGE_SECRET;
  if (!origin || !secret) return null;
  try {
    const response = await fetch(new URL("/internal/avina/website-agencies/terms", origin), {
      headers: { Authorization: `Bearer ${secret}`, "X-Customer-Id": userId },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5_000),
    });
    return response.ok ? await response.json() as Terms | null : null;
  } catch {
    return null;
  }
}

async function apply(input: FormData) {
  "use server";
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(destination)}`);
  const origin = process.env.ADMIN_API_ORIGIN;
  const secret = process.env.ADMIN_BRIDGE_SECRET;
  if (!origin || !secret) redirect(`${destination}?state=unavailable`);
  const keys = ["legalName", "nationalId", "economicCode", "registrationNumber", "licenseNumber", "city", "address", "postalCode"];
  const payload = Object.fromEntries(keys.map((key) => [key, String(input.get(key) ?? "").trim()]));
  if (!payload.nationalId && !payload.economicCode) redirect(`${destination}?state=identity`);
  let state = "unavailable";
  try {
    const response = await fetch(new URL("/internal/avina/website-agencies", origin), {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "X-Customer-Id": user.id, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(35_000),
    });
    if (response.ok) {
      const result = await response.json() as { status?: string };
      state = result.status === "LINKED" ? "linked" : "review";
    } else if (response.status === 409 || response.status === 422) {
      state = "identity";
    }
  } catch {
    state = "unavailable";
  }
  redirect(`${destination}?state=${state}`);
}

export default async function AgencyRegistration({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const user = await getCurrentUser();
  const { state } = await searchParams;
  const terms = user ? await cooperation(user.id) : null;
  return <main className={styles.page} dir="rtl">
    <header className={styles.heading}><h1>ثبت حساب آژانس</h1></header>
    {!user ? <section className={styles.success}>
      <p>برای ثبت اطلاعات شرکت، ابتدا حساب کاربری و شماره موبایل را تأیید کنید.</p>
      <Link className={styles.primary} href={`/register?next=${encodeURIComponent(destination)}`}>ساخت حساب کاربری</Link>
      <Link className={styles.back} href={`/login?next=${encodeURIComponent(destination)}`}>ورود به حساب موجود</Link>
    </section> : terms ? <div className={styles.success}><section className="rounded-2xl border border-border bg-white p-5">
      <h2 className="font-bold">شرایط همکاری آژانس</h2>
      <ul className="mt-2 space-y-2">
        {terms.agreements.map(item => <li key={item.code}>{item.title} · <bdi>{item.code}</bdi></li>)}
        {terms.rates.map(item => <li key={item.code}>{item.title} · <bdi>{item.value} {item.currencyCode ?? (item.kind.endsWith("_PERCENT") ? "%" : "")}</bdi></li>)}
      </ul>
    </section></div> : state === "linked" || state === "review" ? <section className={styles.success}>
      <p role="status">{state === "linked" ? "حساب سایت به پروندهٔ آژانس متصل است." : "درخواست برای بررسی در آوینا ثبت شد."}</p>
      <Link className={styles.back} href="/dashboard">بازگشت به حساب کاربری</Link>
    </section> : <section className={styles.success}>
      <p>ایمیل ورود <bdi>{user.email}</bdi></p>
      {state === "identity" && <p role="alert">شناسهٔ شرکت و اطلاعات ثبت را بررسی کنید.</p>}
      {state === "unavailable" && <p role="alert">ثبت درخواست کامل نشد. دوباره تلاش کنید.</p>}
      <form action={apply}>
        {([
          ["legalName", "نام حقوقی آژانس", 160], ["nationalId", "شناسهٔ ملی شرکت", 24],
          ["economicCode", "کد اقتصادی", 80], ["registrationNumber", "شماره ثبت", 80],
          ["licenseNumber", "شماره مجوز گردشگری", 80], ["city", "شهر", 100],
          ["address", "نشانی", 1000], ["postalCode", "کد پستی", 20],
        ] as const).map(([key, label, maxLength]) => <p key={key}>
          <label>{label} <input name={key} maxLength={maxLength} minLength={key === "legalName" ? 2 : undefined} required={key === "legalName"} /></label>
        </p>)}
        <AgencySubmit className={styles.primary} />
      </form>
    </section>}
  </main>;
}

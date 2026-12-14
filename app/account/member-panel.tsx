"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { DashboardIcon } from "../dashboard/dashboard-icon";
import { LogoutButton } from "../dashboard/logout-button";
import s from "./member-panel.module.css";

const loading = () => <p className="load-label" role="status">در حال بارگذاری…</p>;
const Finance = dynamic(() => import("../dashboard/requests/requests").then(m => m.FinanceRequests), { loading });
const Requests = dynamic(() => import("../dashboard/requests/journey-requests").then(m => m.JourneyRequests), { loading });
const Support = dynamic(() => import("../dashboard/support/support-conversation").then(m => m.SupportConversation), { loading });
const Password = dynamic(() => import("../dashboard/security/password-change-form").then(m => m.PasswordChangeForm), { loading });

const tabs = [
  ["profile", "حساب", "user", "اطلاعات حساب"],
  ["orders", "خریدها", "ticket", "خریدها و فاکتورها"],
  ["requests", "سفرها", "luggage", "درخواست‌های سفر و مسافران"],
  ["installments", "اقساط", "wallet", "اقساط و سررسیدها"],
  ["support", "پشتیبانی", "headphones", "پشتیبانی"],
  ["security", "امنیت", "lock", "امنیت حساب"],
] as const;
export type MemberServices = { connected: boolean; flights: boolean; tours: boolean; support: boolean };
const fa = (n: number) => n.toLocaleString("fa-IR");

const unavailable = {
  orders: ["ticket", "سوابق خرید در دسترس نیست", "برای پیگیری سفارش، شمارهٔ رزرو را به پشتیبانی اعلام کنید."],
  requests: ["luggage", "پرونده‌های سفر در دسترس نیست", "برای ثبت درخواست یا پیگیری مدارک مسافران با پشتیبانی تماس بگیرید."],
  installments: ["wallet", "برنامهٔ اقساط در دسترس نیست", "برای بررسی مانده و تاریخ سررسید اقساط با پشتیبانی تماس بگیرید."],
  support: ["headphones", "گفت‌وگوی آنلاین در دسترس نیست", "از طریق صفحهٔ تماس با ما می‌توانید درخواستتان را پیگیری کنید."],
} as const;

function Unavailable({ section }: { section: keyof typeof unavailable }) {
  const [icon, heading, hint] = unavailable[section];
  return <div className={s.unavailable}>
    <span><DashboardIcon name={icon} /></span>
    <h3>{heading}</h3>
    <p>{hint}</p>
    <Link href="/contact">تماس با پشتیبانی <DashboardIcon name="arrow" /></Link>
  </div>;
}

export function MemberPanel({ user, services, children, completed, total, loadError, externalDashboard }: {
  user: { id: string; name: string; phone?: string; email: string };
  services?: MemberServices;
  children: ReactNode;
  completed: number;
  total: number;
  loadError: boolean;
  externalDashboard: string | null;
}) {
  const params = useSearchParams();
  const panel = params.get("panel");
  const [active,,,title] = tabs.find(([key]) => key === panel) ?? tabs[0];
  const unpaid = params.get("filter") === "unpaid";
  const contact = user.phone || (user.email.endsWith("@passenger.invalid") ? "" : user.email);

  function navigate(key: string, pending = false) {
    const url = new URL(window.location.href);
    url.hash = "";
    url.searchParams.delete("filter");
    if (pending) url.searchParams.set("filter", "unpaid");
    if (key === "profile") url.searchParams.delete("panel");
    else url.searchParams.set("panel", key);
    window.history.pushState(null, "", url);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  return <div className={s.panel} id="profile">
    <header className={s.identity}>
      <div className={s.person}>
        <span className={s.avatar}><DashboardIcon name="user" /></span>
        <div><h1>{user.name || "حساب مسافر"}</h1>{contact && <bdi dir="ltr">{contact}</bdi>}</div>
        <div className={s.exit}><LogoutButton /></div>
      </div>
      {!loadError && <div className={s.progress}>
        <div><span>اطلاعات لازم برای رزرو</span><strong>{completed === total ? "تکمیل شده" : fa(completed) + " از " + fa(total) + " مورد"}</strong></div>
        <div className={s.track} aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} data-filled={i < completed} />)}</div>
        <details className={s.completionHelp}>
          <summary><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-1 .4-1 1.2-1 2.2M12 17h.01"/></svg>راهنمای تکمیل اطلاعات</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></summary>
          <div className={s.helpContent}>
            <p>این پنج مورد را در بخش «حساب» مطابق مدارک خود تکمیل کنید تا بتوانید برای رزرو اقدام کنید.</p>
            <ol>
              <li><strong>کد ملی</strong><p>۱۰ رقم کد ملی را بدون خط تیره وارد کنید. صفر ابتدای آن را هم بنویسید.</p></li>
              <li><strong>تاریخ تولد</strong><p>در تقویم شمسی یا میلادی، ابتدا سال و ماه تولد و سپس روز را انتخاب کنید.</p></li>
              <li><strong>جنسیت</strong><p>گزینهٔ مطابق با مشخصات شناسنامهٔ خود را انتخاب کنید.</p></li>
              <li><strong>نشانی کامل</strong><p>نشانی محل سکونت را با نام استان، شهر، خیابان، کوچه، پلاک و واحد بنویسید.</p></li>
              <li><strong>کد پستی</strong><p>کد پستی ۱۰ رقمی همان نشانی را بدون فاصله وارد کنید.</p></li>
            </ol>
            <p className={s.helpNote}>در پایان روی «ذخیرهٔ اطلاعات» بزنید. تعداد موارد تکمیل‌شده پس از ذخیرهٔ موفق به‌روز می‌شود.</p>
          </div>
        </details>
      </div>}
    </header>
    <nav className={s.tabs} aria-label="بخش‌های حساب مسافر">
      {tabs.map(([key,label,icon]) => <button key={key} type="button" aria-current={active === key ? "page" : undefined} onClick={() => navigate(key)}>
        {icon === "lock" ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2 4 5v6q0 7 8 11 8-4 8-11V5Z M9 12l2 2 4-5"/></svg> : <DashboardIcon name={icon} />}
        {label}
      </button>)}
    </nav>
    <section className={s.body} aria-labelledby="member-heading" data-section={active} data-member-panel="">
      <h2 id="member-heading" aria-live="polite">{title}</h2>
      <div hidden={active !== "profile"} className={s.profile}>
        {children}
        {externalDashboard && <Link className={s.row} href={externalDashboard} target="_blank" rel="noreferrer">ورود به پنل متصل <DashboardIcon name="arrow" /></Link>}
      </div>
      {active === "orders" && services?.connected && <>
        <div className={s.filters}>
          <button type="button" aria-pressed={!unpaid} onClick={() => navigate("orders")}>سوابق خرید</button>
          <button type="button" aria-pressed={unpaid} onClick={() => navigate("orders", true)}>در انتظار پرداخت</button>
        </div>
        <Finance memberPanel key={String(unpaid)} view={unpaid ? "unpaid" : "orders"} flights={services?.flights} />
      </>}
      {active === "requests" && services?.connected && <>
        {services?.tours && <Link className={s.row} href="/dashboard/avina-tours">پیگیری درخواست‌های تور <DashboardIcon name="arrow" /></Link>}
        <Requests />
        <Link className={s.row} href="/dashboard/requests">همهٔ پرونده‌ها و مدارک مسافران <DashboardIcon name="arrow" /></Link>
      </>}
      {active === "installments" && services?.connected && <Finance memberPanel view="installments" />}
      {active !== "profile" && active !== "security" && !services?.connected && <Unavailable section={active} />}
      {active === "installments" && <Link className={s.row} href="/installments">راهنمای خرید اقساطی <DashboardIcon name="arrow" /></Link>}
      {active === "requests" && <Link className={s.row} href="/guide#checklist">چک‌لیست آمادگی سفر <DashboardIcon name="arrow" /></Link>}
      {active === "support" && <Link className={s.row} href="/faq">پرسش‌های متداول <DashboardIcon name="arrow" /></Link>}
      {active === "support" && services?.connected && <>
        {services?.support && <div className={s.chat}><Support /></div>}
        <Link className={s.row} href="/contact">راه‌های تماس با پشتیبانی <DashboardIcon name="arrow" /></Link>
      </>}
      {active === "security" && <>
        <Link className={s.row} href="/forgot-password?next=%2Faccount">بازیابی رمز با کد پیامکی <DashboardIcon name="arrow" /></Link>
        <Password userId={user.id} />
      </>}
    </section>
  </div>;
}

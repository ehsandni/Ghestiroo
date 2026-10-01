import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { DashboardIcon, type DashboardIconName } from "./dashboard-icon";
import { LogoutButton } from "./logout-button";
import styles from "./dashboard.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "داشبورد | سفرهای من",
  robots: { index: false, follow: false }
};

const sections = [
  { id: "overview", label: "نمای کلی", icon: "overview" },
  { id: "cart", label: "سبد خرید", icon: "bag" },
  { id: "unpaid", label: "پرداخت‌نشده‌ها", icon: "wallet" },
  { id: "orders", label: "خریدهای قبلی", icon: "ticket" }
] as const satisfies ReadonlyArray<{ id: string; label: string; icon: DashboardIconName }>;

type Section = (typeof sections)[number]["id"];

const emptyStates: Record<Section, { icon: DashboardIconName; title: string; description: string; action: string; href: string }> = {
  overview: {
    icon: "luggage",
    title: "جای اولین سفر شما اینجاست",
    description: "از انتخاب یک مقصد تا مرور خاطرهٔ سفرهای قبلی؛ اینجا همهٔ مسیر را کنار هم می‌بینید.",
    action: "کشف تورها و شروع سفر",
    href: "/tours"
  },
  cart: {
    icon: "bag",
    title: "انتخاب‌های سفر شما، در یک سبد",
    description: "این بخش برای مرور سفرهای اضافه‌شده به سبد، پیش از نهایی‌کردن خرید است. فعلاً موردی برای نمایش در دسترس نیست.",
    action: "پیدا کردن سفر بعدی",
    href: "/tours"
  },
  unpaid: {
    icon: "wallet",
    title: "پیگیری پرداخت‌ها، با خیال آسوده",
    description: "سفارش‌های نهایی‌نشده و در انتظار پرداخت در این بخش قرار می‌گیرند. فعلاً اطلاعات پرداختی برای نمایش در دسترس نیست.",
    action: "راهنمای خرید و پرداخت",
    href: "/guide"
  },
  orders: {
    icon: "ticket",
    title: "دفتر سفرهای شما، آمادهٔ خاطره‌هاست",
    description: "این بخش جای مرور خریدهای انجام‌شده و جزئیات سفرهای شماست. فعلاً سابقهٔ خریدی برای نمایش در دسترس نیست.",
    action: "دیدن تورها",
    href: "/tours"
  }
};

function sectionHref(section: Section) {
  return section === "overview" ? "/dashboard" : `/dashboard?section=${section}#purchases-heading`;
}

export default async function DashboardPage({ searchParams }: {
  searchParams: Promise<{ section?: string | string[] }>
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const query = await searchParams;
  const activeSection = sections.find((section) => section.id === query.section)?.id ?? "overview";
  const emptyState = emptyStates[activeSection];
  const initials = user.name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => Array.from(part)[0]).join(" ") || "م";

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <nav className={styles.breadcrumb} aria-label="مسیر صفحه">
          <Link href="/">خانه</Link><DashboardIcon name="chevron" /><span aria-current="page">داشبورد من</span>
        </nav>
        <div className={styles.layout}>
          <aside className={styles.sidebar} aria-label="حساب شخصی">
            <div className={styles.accountCard}>
              <div className={styles.identity}>
                <span className={styles.avatar} aria-hidden="true">{initials}</span>
                <div className={styles.identityText}>
                  <span className={styles.smallLabel}>همراه قسطی روو</span>
                  <h2><bdi>{user.name}</bdi></h2>
                  <span className={styles.email} dir="ltr">{user.email}</span>
                </div>
              </div>
              <nav className={styles.accountNav} aria-label="بخش‌های داشبورد">
                {sections.map((section) => (
                  <Link key={section.id} href={sectionHref(section.id)} className={styles.navItem} aria-current={activeSection === section.id ? "page" : undefined}>
                    <DashboardIcon name={section.icon} /><span>{section.label}</span><span className={styles.navIndicator} aria-hidden="true" />
                  </Link>
                ))}
                <Link className={styles.navItem} href="/account"><DashboardIcon name="user" /><span>پروفایل کاربر</span><DashboardIcon name="chevron" className={styles.navArrow} /></Link>
                <Link className={styles.navItem} href="/dashboard/security"><DashboardIcon name="shield" /><span>امنیت حساب</span><DashboardIcon name="chevron" className={styles.navArrow} /></Link>
              </nav>
              <div className={styles.logoutArea}><LogoutButton /></div>
            </div>
            <div className={styles.concierge}>
              <span className={styles.conciergeIcon}><DashboardIcon name="headphones" /></span>
              <h2>در هر قدم، کنار شما</h2>
              <p>برای انتخاب سفر یا پیگیری خرید، روی همراهی ما حساب کنید.</p>
              <Link href="/contact">گفت‌وگو با پشتیبانی <DashboardIcon name="arrow" /></Link>
            </div>
          </aside>
          <div className={styles.content}>
            <header className={styles.heading}>
              <div><span className={styles.eyebrow}>فضای شخصی سفر شما</span><h1>سفرهای من</h1><p>انتخاب‌ها، خریدها و مسیر سفر؛ همه در یک نگاه.</p></div>
              <Link className={styles.outlineButton} href="/tours"><DashboardIcon name="plus" />یک سفر تازه</Link>
            </header>
            <section className={styles.hero} aria-labelledby="journey-heading">
              <div className={styles.heroImage}>
                <Image src="/concepts/destination-phuket.png" alt="" fill sizes="(max-width: 600px) 100vw, (max-width: 900px) 60vw, 480px" preload />
                <span className={styles.destination}><DashboardIcon name="pin" />پوکت، تایلند</span>
              </div>
              <div className={styles.heroCopy}>
                <span className={styles.heroEyebrow}><span />به سفر بعدی سلام کنید</span>
                <h2 id="journey-heading">دنیا پر از جاهایی‌ست<br />که منتظر شماست.</h2>
                <p>قصهٔ بعدی شما می‌تواند از همین‌جا شروع شود.</p>
                <Link href="/destinations">الهام برای سفر بعدی <DashboardIcon name="arrow" /></Link>
              </div>
            </section>
            <nav className={styles.quickLinks} aria-label="دسترسی سریع به خریدها">
              {sections.filter((section) => section.id !== "overview").map((section) => (
                <Link href={sectionHref(section.id)} className={styles.quickLink} key={section.id} data-active={activeSection === section.id || undefined}>
                  <span className={styles.quickIcon} data-tone={section.id}><DashboardIcon name={section.icon} /></span>
                  <span className={styles.quickCopy}><strong>{section.label}</strong><small>{section.id === "cart" ? "انتخاب‌های پیش از خرید" : section.id === "unpaid" ? "سفارش‌های در انتظار پرداخت" : "تاریخچهٔ سفرهای خریداری‌شده"}</small></span>
                  <DashboardIcon name="chevron" className={styles.quickArrow} />
                </Link>
              ))}
            </nav>
            <section className={styles.purchases} aria-labelledby="purchases-heading">
              <div className={styles.sectionHeading}>
                <div><span className={styles.smallLabel}>از انتخاب تا خاطره</span><h2 id="purchases-heading" tabIndex={-1}>خریدها و انتخاب‌های شما</h2></div>
                <span className={styles.sectionStamp}><DashboardIcon name="compass" /><span>مسیر سفر شما</span></span>
              </div>
              <nav className={styles.filters} aria-label="فیلتر خریدها">
                {sections.map((section) => (
                  <Link href={sectionHref(section.id)} scroll={false} key={section.id} aria-current={activeSection === section.id ? "page" : undefined}>{section.id === "overview" ? "همه" : section.label}</Link>
                ))}
              </nav>
              <div className={styles.emptyState} key={activeSection}>
                <div className={styles.emptyIllustration} aria-hidden="true">
                  <span className={styles.orbit} />
                  <span className={styles.ticketIllustration}><DashboardIcon name={emptyState.icon} /><span /><span /></span>
                  <span className={styles.planeBadge}><DashboardIcon name="plane" /></span>
                  <span className={styles.sparkle}>+</span>
                </div>
                <h3>{emptyState.title}</h3><p>{emptyState.description}</p>
                <Link className={styles.primaryButton} href={emptyState.href}>{emptyState.action}<DashboardIcon name="arrow" /></Link>
              </div>
              <p className={styles.availabilityNote}><DashboardIcon name="info" />نمایش سوابق سفارش و سبد خرید هنوز فعال نشده است.</p>
            </section>
            <div className={styles.helpGrid}>
              <Link className={styles.helpCard} href="/installments"><span className={styles.helpIcon}><DashboardIcon name="wallet" /></span><span><strong>سفر دلخواه، پرداخت برنامه‌ریزی‌شده</strong><small>با شرایط و مراحل خرید اقساطی آشنا شوید.</small></span><DashboardIcon name="arrow" /></Link>
              <Link className={styles.helpCard} href="/guide"><span className={styles.helpIcon}><DashboardIcon name="compass" /></span><span><strong>از انتخاب تا آماده‌شدن برای سفر</strong><small>راهنمای یک شروع ساده و مطمئن.</small></span><DashboardIcon name="arrow" /></Link>
            </div>
            <p className={styles.signoff}><DashboardIcon name="plane" />سفرهای دنیا، قسطی مال شما.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

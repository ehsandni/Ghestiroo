"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import logo from "../logo.jpeg";

const phoneDisplay = "۰۲۱-۹۱۰۰-۰۰۰۰";
const phoneE164 = "+982191000000";

type DropdownProps = {
  label: string;
  children: React.ReactNode;
};

function Dropdown({ label, children }: DropdownProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className="nav-dropdown" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        className="nav-trigger"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {label}<span aria-hidden="true">⌄</span>
      </button>
      <div className={`dropdown-menu ${open ? "is-open" : ""}`}>
        {children}
      </div>
    </div>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [notice, setNotice] = useState("");

  async function copyPhoneAndOpenContact() {
    try {
      await navigator.clipboard.writeText(phoneE164);
      setNotice("شماره تماس کپی شد.");
    } catch {
      setNotice("شماره تماس در صفحه تماس قابل کپی است.");
    }
    router.push("/contact");
  }

  const isActive = (href: string) => pathname === href;

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link className="brand" href="/" aria-label="قسطی روو، صفحه خانه">
          <Image src={logo} alt="قسطی روو؛ سفرهای دنیا، قسطی مال شما" priority />
        </Link>

        <nav className="main-nav" aria-label="ناوبری اصلی">
          <Link className={isActive("/") ? "is-active" : ""} href="/">خانه</Link>
          <Dropdown label="تور ها">
            <span className="dropdown-label">تورهای محبوب</span>
            <Link href="/tours">تمام تور ها <span aria-hidden="true">←</span></Link>
            <div className="dropdown-divider" />
            <span className="dropdown-label accent-label">تور های ویژه</span>
            <Link href="/tours?featured=true">پیشنهادهای منتخب <span aria-hidden="true">←</span></Link>
          </Dropdown>
          <Link className={isActive("/guide") ? "is-active" : ""} href="/guide">راهنمای سفر</Link>
          <Dropdown label="درباره ما">
            <Link href="/about">درباره قسطی روو</Link>
            <Link href="/faq">سوالات متداول</Link>
            <Link href="/contact">تماس با ما</Link>
          </Dropdown>
        </nav>

        <div className="header-actions">
          <button className="phone-action" type="button" onClick={copyPhoneAndOpenContact} aria-label="کپی شماره تماس و رفتن به صفحه تماس">
            <span aria-hidden="true">☎</span><span>{phoneDisplay}</span>
          </button>
          <Link className="account-action" href="/account" aria-label="حساب و سبد خرید">
            <span aria-hidden="true">🛒</span><span>حساب و سبد خرید</span>
          </Link>
        </div>
      </div>
      {notice ? <p className="copy-notice" role="status">{notice}</p> : null}
    </header>
  );
}

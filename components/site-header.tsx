"use client";
import { DesktopSiteHeader } from "./desktop-site-header";
import { usePhoneLayout } from "./use-phone-layout";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  useEffect,
  Suspense,
  useRef,
  useState
} from "react";
import logo from "../brand-logo-header-transparent.png";
import { appConfig } from "@/lib/config";
import { AccountDialog } from "./account-dialog";
import styles from "./site-header.module.css";

type MenuId = "tours" | "tickets" | "guide";

type NavigationItem = {
  href: string;
  label: string;
};

type DropdownMenu = {
  id: MenuId;
  label: string;
  activePaths: string[];
  items: NavigationItem[];
};

const dropdownMenus: Record<MenuId, DropdownMenu> = {
  tours: {
    id: "tours",
    label: "تور ها",
    activePaths: ["/tours"],
    items: [
      { href: "/home?service=tour&scope=international", label: "تورهای خارجی" },
      { href: "/home?service=tour&scope=domestic", label: "تورهای داخلی" }
    ]
  },
  tickets: {
    id: "tickets",
    label: "نوع بلیط",
    activePaths: ["/flights", "/trains", "/buses"],
    items: [
      { href: "/home?service=flight", label: "هواپیما" },
      { href: "/home?service=train", label: "قطار" },
      { href: "/home?service=bus", label: "اتوبوس" }
    ]
  },
  guide: {
    id: "guide",
    label: "راهنمای سفر و خرید اقساطی",
    activePaths: ["/guide", "/installments", "/faq", "/about"],
    items: [
      { href: "/guide", label: "راهنمای انتخاب تور" },
      { href: "/installments", label: "شرایط خرید اقساطی" },
      { href: "/installments#installment-calculator", label: "محاسبه‌گر اقساط" },
      { href: "/faq", label: "پرسش‌های متداول" },
      { href: "/about", label: "درباره ما" }
    ]
  }
};

const directNavigation: NavigationItem[] = [
  { href: "/destinations", label: "مقصد ها" },
];

const [destinationsLink] = directNavigation;

function NavigationLocation({ onChange }: { onChange: (location: { search: string; hash: string }) => void }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    const update = () => onChange({ search, hash: window.location.hash });
    update();
    window.addEventListener("hashchange", update);
    window.addEventListener("popstate", update);
    return () => {
      window.removeEventListener("hashchange", update);
      window.removeEventListener("popstate", update);
    };
  }, [pathname, search, onChange]);

  return null;
}

function ChevronIcon({ open = false }: { open?: boolean }) {
  return (
    <svg aria-hidden="true" className={open ? styles.chevronOpen : undefined} viewBox="0 0 16 16">
      <path d="m3.5 6 4.5 4 4.5-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M7.7 4.8 5.9 6.1c-1 1-.8 3.4.5 6.1 1.5 3 3.9 5.3 6.7 6.6 2.7 1.3 5.2 1.5 6.2.5l1.2-1.8-3.1-2.3-1.6 1c-.4.2-1.5-.1-2.6-1.1-1.1-1-1.6-2-1.3-2.5l1-1.5-2.3-3.1Z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <circle cx="12" cy="8" fill="none" r="3.1" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5.8 19.2c.7-3 3-4.6 6.2-4.6s5.5 1.6 6.2 4.6" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="m6.5 6.5 11 11m0-11-11 11" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
    </svg>
  );
}

function PhoneSiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [accountUser, setAccountUser] = useState<{ name: string } | null | undefined>(undefined);
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);

  useEffect(() => setAccountDialogOpen(false), [pathname]);
  const [navigationLocation, setNavigationLocation] = useState({ search: "", hash: "" });
  const [isScrolled, setIsScrolled] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<MenuId | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<MenuId | null>(null);
  const desktopNavigationRef = useRef<HTMLElement>(null);
  const initialPath = useRef(pathname);
  const navigated = useRef(false);
  useEffect(() => { if (pathname !== initialPath.current) navigated.current = true; }, [pathname]);
  const drawerRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const pendingDropdownFocusRef = useRef<{ menuId: MenuId; index: number } | null>(null);
  const triggerRefs = useRef<Partial<Record<MenuId, HTMLButtonElement | null>>>({});
  const menuRefs = useRef<Partial<Record<MenuId, HTMLDivElement | null>>>({});

  useEffect(() => {
    let controller: AbortController | undefined;
    let timeout: number | undefined;
    let disposed = false;

    const refreshAccount = async () => {
      controller?.abort();
      window.clearTimeout(timeout);
      const request = new AbortController();
      controller = request;
      timeout = window.setTimeout(() => request.abort(), 8000);
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin", signal: request.signal });
        if (!response.ok) throw new Error("Account unavailable");
        const data: unknown = await response.json();
        const user = data && typeof data === "object" && "user" in data ? data.user : null;
        if (!disposed && controller === request && !request.signal.aborted) {
          setAccountUser(user && typeof user === "object" && "name" in user && typeof user.name === "string" ? { name: user.name } : null);
        }
      } catch {
        if (!disposed && controller === request) setAccountUser(null);
      } finally {
        if (controller === request) window.clearTimeout(timeout);
      }
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refreshAccount();
    };
    void refreshAccount();
    window.addEventListener("focus", refreshWhenVisible);
    window.addEventListener("pageshow", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("ghestiroo:auth-change", refreshWhenVisible);
    return () => {
      disposed = true;
      controller?.abort();
      window.clearTimeout(timeout);
      window.removeEventListener("focus", refreshWhenVisible);
      window.removeEventListener("pageshow", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("ghestiroo:auth-change", refreshWhenVisible);
    };
  }, [pathname]);

  useEffect(() => {
    const updateScrolledState = () => setIsScrolled(window.scrollY > 12);

    updateScrolledState();
    window.addEventListener("scroll", updateScrolledState, { passive: true });
    return () => window.removeEventListener("scroll", updateScrolledState);
  }, []);

  useEffect(() => {
    setOpenDropdown(null);
    setIsMobileMenuOpen(false);
    setMobileExpanded(null);
  }, [pathname]);

  useEffect(() => {
    const pendingFocus = pendingDropdownFocusRef.current;
    if (!pendingFocus || openDropdown !== pendingFocus.menuId) return;

    const items = menuRefs.current[pendingFocus.menuId]?.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]');
    items?.[pendingFocus.index]?.focus();
    pendingDropdownFocusRef.current = null;
  }, [openDropdown]);

  useEffect(() => {
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!desktopNavigationRef.current?.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, []);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;

      if (isMobileMenuOpen) {
        setIsMobileMenuOpen(false);
        return;
      }

      if (openDropdown) {
        const menuToClose = openDropdown;
        setOpenDropdown(null);
        window.setTimeout(() => triggerRefs.current[menuToClose]?.focus(), 0);
      }
    };

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [isMobileMenuOpen, openDropdown]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const drawer = drawerRef.current;
    const focusTimer = window.setTimeout(() => {
      drawer?.querySelector<HTMLElement>("[data-drawer-autofocus]")?.focus();
    }, 0);

    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !drawer) return;

      const focusableElements = Array.from(
        drawer.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );

      if (focusableElements.length === 0) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener("keydown", trapFocus);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", trapFocus);
      previousFocusRef.current?.focus();
    };
  }, [isMobileMenuOpen]);

  if (pathname === "/concept") return null;

  function renderAccountAction(mobile = false) {
    const className = mobile ? styles.mobileAccountAction : styles.accountAction;
    if (accountUser === undefined) {
      return <span aria-label="در حال بررسی حساب کاربری" role="status" className={`${className} ${styles.accountLoading}`}><UserIcon /><span className={styles.accountSkeleton} /></span>;
    }
    const label = accountUser ? accountUser.name.trim() || "حساب کاربری" : "ورود / ثبت‌نام";
    return (
      <Link className={className} href={accountUser ? "/dashboard" : "/login"} title={label}
        aria-label={accountUser ? `داشبورد ${label}` : label}
        aria-haspopup={!accountUser ? "dialog" : undefined}
        onNavigate={(event) => {
          if (mobile) setIsMobileMenuOpen(false);
          if (!accountUser) {
            event.preventDefault();
            setAccountDialogOpen(true);
          }
        }}>
        <UserIcon /><span className={styles.accountLabel} dir="auto">{label}</span>
      </Link>
    );
  }

  function isActive(href: string) {
    const targetPath = href.split(/[?#]/)[0];
    return pathname === targetPath || pathname.startsWith(`${targetPath}/`);
  }

  function isMenuActive(menu: DropdownMenu) {
    return menu.activePaths.some((path) => isActive(path)) || menu.items.some(isNavigationItemActive);
  }

  function getNavigationLinkClassName(item: NavigationItem) {
    return isNavigationItemActive(item) ? styles.active : undefined;
  }

  function isNavigationItemActive(item: NavigationItem) {
    if (!isActive(item.href)) return false;
    const target = new URL(item.href, "https://ghestiroo.local");
    const currentSearch = new URLSearchParams(navigationLocation.search);
    if (Array.from(target.searchParams).some(([key, value]) => currentSearch.get(key) !== value)) return false;
    if (target.hash) return navigationLocation.hash === target.hash;
    // Select the section link rather than its general page link when a section is open.
    const sectionLinks = [...directNavigation, ...dropdownMenus.guide.items];
    return !sectionLinks.some((link) => link.href === `${target.pathname}${navigationLocation.hash}` && navigationLocation.hash);
  }

  function openDropdownWithKeyboard(menuId: MenuId, index: number) {
    if (openDropdown === menuId) {
      const items = menuRefs.current[menuId]?.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]');
      items?.[index]?.focus();
      return;
    }

    pendingDropdownFocusRef.current = { menuId, index };
    setOpenDropdown(menuId);
  }

  function handleDesktopTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, menuId: MenuId) {
    const menu = dropdownMenus[menuId];
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openDropdownWithKeyboard(menuId, 0);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      openDropdownWithKeyboard(menuId, menu.items.length - 1);
    } else if (event.key === "Escape") {
      setOpenDropdown(null);
    }
  }

  function handleDesktopMenuKeyDown(event: ReactKeyboardEvent<HTMLAnchorElement>, menuId: MenuId) {
    const items = Array.from(menuRefs.current[menuId]?.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]') ?? []);
    const currentIndex = items.indexOf(event.currentTarget);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(currentIndex + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items.at(-1)?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpenDropdown(null);
      triggerRefs.current[menuId]?.focus();
    } else if (event.key === "Tab") {
      setOpenDropdown(null);
    }
  }

  function renderDesktopDropdown(menu: DropdownMenu) {
    const isOpen = openDropdown === menu.id;
    const MenuLink = menu.id === "guide" ? Link : "a";

    return (
      <div
        className={styles.desktopDropdown}
        key={menu.id}
        onMouseEnter={() => setOpenDropdown(menu.id)}
        onMouseLeave={() => setOpenDropdown(null)}
      >
        <button
          aria-controls={`desktop-${menu.id}-menu`}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          className={`${styles.navTrigger} ${isMenuActive(menu) ? styles.active : ""}`}
          onClick={() => setOpenDropdown((current) => current === menu.id ? null : menu.id)}
          onKeyDown={(event) => handleDesktopTriggerKeyDown(event, menu.id)}
          ref={(element) => {
            triggerRefs.current[menu.id] = element;
          }}
          type="button"
        >
          <span>{menu.label}</span>
          <ChevronIcon open={isOpen} />
        </button>
        {isOpen ? (
          <div
            aria-label={`${menu.label}، زیرمنو`}
            className={`${styles.desktopMenu} ${styles.desktopMenuOpen}`}
            id={`desktop-${menu.id}-menu`}
            ref={(element) => {
              menuRefs.current[menu.id] = element;
            }}
            role="menu"
          >
            {menu.items.map((item) => (
              <MenuLink aria-current={isNavigationItemActive(item) ? "page" : undefined} className={getNavigationLinkClassName(item)} href={item.href} key={item.label} onClick={() => setOpenDropdown(null)} onKeyDown={(event) => handleDesktopMenuKeyDown(event, menu.id)} role="menuitem">
                {item.label}
              </MenuLink>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  function renderMobileDropdown(menu: DropdownMenu) {
    const isOpen = mobileExpanded === menu.id;
    const MenuLink = menu.id === "guide" ? Link : "a";

    return (
      <div className={styles.mobileGroup} key={menu.id}>
        <button
          aria-controls={`mobile-${menu.id}-menu`}
          aria-expanded={isOpen}
          aria-haspopup="true"
          className={`${styles.mobileMenuButton} ${isMenuActive(menu) ? styles.active : ""}`}
          onClick={() => setMobileExpanded((current) => current === menu.id ? null : menu.id)}
          type="button"
        >
          <span>{menu.label}</span>
          <ChevronIcon open={isOpen} />
        </button>
        {isOpen ? (
          <div className={`${styles.mobileSubmenu} ${styles.mobileSubmenuOpen}`} id={`mobile-${menu.id}-menu`}>
            {menu.items.map((item) => (
              <MenuLink aria-current={isNavigationItemActive(item) ? "page" : undefined} className={getNavigationLinkClassName(item)} href={item.href} key={item.label} onClick={() => setIsMobileMenuOpen(false)}>
                {item.label}
              </MenuLink>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  function copyPhoneAndOpenContact(event: ReactMouseEvent<HTMLAnchorElement>) {
    event.preventDefault();

    let hasNavigated = false;
    const openContact = () => {
      if (hasNavigated) return;
      hasNavigated = true;
      router.push("/contact");
    };

    try {
      const clipboardWrite = navigator.clipboard?.writeText(appConfig.supportPhoneE164);
      if (clipboardWrite) {
        void clipboardWrite.catch(() => undefined).finally(openContact);
      } else {
        openContact();
      }
    } catch {
      openContact();
    }

    // Some embedded browsers leave clipboard requests pending. Do not make
    // access to the contact page depend on that browser permission.
    window.setTimeout(openContact, 350);
  }

  return (
    <header className={`${styles.header} ${isScrolled ? styles.scrolled : ""}`} onClickCapture={(event) => {
      if (event.target instanceof Element) {
        const link = event.target.closest<HTMLAnchorElement>("a[href]");
        if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
          setNavigationLocation({ search: link.search.slice(1), hash: link.hash });
        }
      }
    }}>
      <Suspense fallback={null}><NavigationLocation onChange={setNavigationLocation} /></Suspense>
      <div className={styles.inner}>
        {pathname !== "/home" && pathname !== "/" && <button className={styles.phoneBack} type="button" aria-label="بازگشت به صفحه قبل" onClick={() => {
          if (window.history.length > 1 && (document.referrer.startsWith(location.origin + "/") || navigated.current)) router.back();
          else router.push("/home");
        }}>
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7" /></svg>
        </button>}
        <Link className={styles.brand} href="/home" aria-label="قسطی رو، صفحه خانه">
          <Image loading="eager" alt="قسطی رو" sizes="(max-width: 420px) 146px, (max-width: 1280px) 160px, 176px" src={logo} />
        </Link>

        <nav className={styles.desktopNav} aria-label="ناوبری اصلی" ref={desktopNavigationRef}>
          {renderDesktopDropdown(dropdownMenus.tours)}
          {renderDesktopDropdown(dropdownMenus.tickets)}
          <a className={isActive("/hotels") || isNavigationItemActive({ href: "/home?service=hotel", label: "هتل" }) ? styles.active : undefined} href="/home?service=hotel">هتل</a>
          <Link className={getNavigationLinkClassName(destinationsLink)} href={destinationsLink.href}>{destinationsLink.label}</Link>
          {renderDesktopDropdown(dropdownMenus.guide)}
        </nav>

        <div className={styles.desktopActions}>
          <Link aria-label={`کپی شماره پشتیبانی ${appConfig.supportPhoneDisplay} و رفتن به صفحه تماس با ما`} className={styles.phoneAction} href="/contact" onClick={copyPhoneAndOpenContact}>
            <PhoneIcon />
            <span dir="ltr">{appConfig.supportPhoneDisplay}</span>
          </Link>
          {renderAccountAction()}
        </div>

        <div className={styles.mobileActions}>
          <Link aria-label={`کپی شماره پشتیبانی ${appConfig.supportPhoneDisplay} و رفتن به صفحه تماس با ما`} className={styles.mobilePhoneButton} href="/contact" onClick={copyPhoneAndOpenContact}>
            <PhoneIcon />
            <span dir="ltr">{appConfig.supportPhoneDisplay}</span>
          </Link>
          <button
            aria-controls="mobile-navigation"
            aria-expanded={isMobileMenuOpen}
            aria-label={isMobileMenuOpen ? "بستن منو" : "باز کردن منو"}
            className={styles.mobileMenuToggle}
            onClick={() => setIsMobileMenuOpen((open) => !open)}
            type="button"
          >
            <MenuIcon />
          </button>
        </div>
      </div>

      {isMobileMenuOpen ? (
        <>
          <button aria-label="بستن منو" className={styles.backdrop} onClick={() => setIsMobileMenuOpen(false)} type="button" />
          <aside aria-label="ناوبری موبایل" aria-modal="true" className={styles.mobileDrawer} id="mobile-navigation" ref={drawerRef} role="dialog">
            <div className={styles.drawerHeader}>
              <span>منوی سفر</span>
              <button aria-label="بستن منو" className={styles.drawerCloseButton} data-drawer-autofocus onClick={() => setIsMobileMenuOpen(false)} type="button">
                <CloseIcon />
              </button>
            </div>
            <nav className={styles.mobileNav} aria-label="لینک‌های اصلی موبایل">
              <Link aria-label={`کپی شماره پشتیبانی ${appConfig.supportPhoneDisplay} و رفتن به صفحه تماس با ما`} className={styles.mobilePhoneAction} href="/contact" onClick={copyPhoneAndOpenContact}>
                <PhoneIcon />
                <span dir="ltr">{appConfig.supportPhoneDisplay}</span>
              </Link>
              {renderMobileDropdown(dropdownMenus.tours)}
              {renderMobileDropdown(dropdownMenus.tickets)}
              <a className={isActive("/hotels") || isNavigationItemActive({ href: "/home?service=hotel", label: "هتل" }) ? styles.active : undefined} href="/home?service=hotel" onClick={() => setIsMobileMenuOpen(false)}>هتل</a>
              <Link className={getNavigationLinkClassName(destinationsLink)} href={destinationsLink.href} onClick={() => setIsMobileMenuOpen(false)}>{destinationsLink.label}</Link>
              {renderMobileDropdown(dropdownMenus.guide)}
              <Link className="phone-only" href="/visas" onClick={() => setIsMobileMenuOpen(false)}>ویزا</Link>
              <Link className="phone-only" href="/articles" onClick={() => setIsMobileMenuOpen(false)}>مجلهٔ سفر</Link>
              <Link className="phone-only" href="/services" onClick={() => setIsMobileMenuOpen(false)}>همهٔ خدمات</Link>
              {renderAccountAction(true)}
            </nav>
          </aside>
        </>
      ) : null}
      {accountDialogOpen ? <AccountDialog onClose={() => setAccountDialogOpen(false)} /> : null}
    </header>
  );
}

export function SiteHeader() {return usePhoneLayout() ? <PhoneSiteHeader /> : <DesktopSiteHeader />;}

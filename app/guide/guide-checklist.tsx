"use client";

import { useEffect, useState } from "react";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { GuideIcon } from "./guide-icon";
import styles from "./guide.module.css";

const groups = [
  {
    title: "پیش از تصمیم نهایی",
    items: [
      {
        id: "travel-plan",
        title: "برنامه و مسافران",
        description: "تاریخ‌ها، تعداد مسافران و سن کودکان مشخص است.",
      },
      {
        id: "package",
        title: "جزئیات خدمات",
        description:
          "پرواز، اقامت و خدمات شامل و خارج از قیمت را بررسی کرده‌ام.",
      },
      {
        id: "payment",
        title: "هزینه و پرداخت",
        description: "قیمت معتبر، کل تعهد و شرایط پرداخت را می‌دانم.",
      },
      {
        id: "cancellation",
        title: "شرایط تغییر و لغو",
        description: "مهلت‌ها، هزینه‌ها و شرایط بازپرداخت را دریافت کرده‌ام.",
      },
      {
        id: "entry",
        title: "مدارک و شرایط ورود",
        description: "الزامات مقصد و مدارک هر مسافر را بررسی کرده‌ام.",
      },
    ],
  },
  {
    title: "پیش از حرکت",
    items: [
      {
        id: "identity",
        title: "مدارک و نام مسافران",
        description: "مدارک لازم آماده‌اند و نام‌ها با بلیت‌ها تطابق دارند.",
      },
      {
        id: "confirmations",
        title: "بلیت و تأییدیهٔ اقامت",
        description: "نسخهٔ در دسترس از بلیت و تأییدیهٔ رزرو دارم.",
      },
      {
        id: "insurance",
        title: "بیمه و خدمات همراه",
        description: "پوشش بیمه و جزئیات خدمات تأییدشده را مرور کرده‌ام.",
      },
      {
        id: "departure",
        title: "بار و زمان حرکت",
        description: "بار مجاز، زمان حضور در فرودگاه و ترانسفر را می‌دانم.",
      },
      {
        id: "contacts",
        title: "اطلاعات ضروری",
        description: "نشانی اقامت و شماره‌های تماس خدمات سفر در دسترس است.",
      },
    ],
  },
];

const total = groups.reduce((count, group) => count + group.items.length, 0);
const storageKey = "ghestiroo-travel-checklist";
const knownIds = groups.flatMap(group => group.items.map(item => item.id));
const formatNumber = (value: number) => value.toLocaleString("fa-IR");

export function GuideChecklist() {
  const [checked, setChecked] = useState<string[]>([]);
  const phone = usePhoneLayout();
  const [canRemember, setCanRemember] = useState(false);
  useEffect(() => {
    if (!phone) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || "[]");
      if (Array.isArray(saved)) setChecked(knownIds.filter(id => saved.includes(id)));
      setCanRemember(true);
    } catch { setCanRemember(false); }
  }, [phone]);
  function update(next: string[]) {
    setChecked(next);
    if (!phone) return;
    try {
      if (next.length) sessionStorage.setItem(storageKey, JSON.stringify(next));
      else sessionStorage.removeItem(storageKey);
    } catch { setCanRemember(false); }
  }
  const count = checked.length;

  function toggle(id: string) {
    update(checked.includes(id) ? checked.filter(item => item !== id) : [...checked, id]);
  }

  return (
    <div className={styles.checklistPanel}>
      <div className={styles.checklistTop}>
        <h3>آمادگی شما، قدم‌به‌قدم</h3>
        <span className={styles.progressCount} role="status" aria-live="polite">
          {formatNumber(count)} از {formatNumber(total)} مورد بررسی شده
        </span>
      </div>
      <div
        className={styles.progressTrack}
        role="progressbar"
        aria-label="پیشرفت بررسی چک‌لیست سفر"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={count}
        aria-valuetext={`${formatNumber(count)} از ${formatNumber(total)} مورد بررسی شده`}
      >
        <div
          className={styles.progressFill}
          style={{ width: `${(count / total) * 100}%` }}
        />
      </div>
      <div className={styles.checklistGroups}>
        {groups.map((group) => (
          <fieldset className={styles.checklistGroup} key={group.title}>
            <legend>{group.title}</legend>
            {group.items.map((item) => (
              <label
                className={styles.checklistItem}
                data-checked={checked.includes(item.id)}
                key={item.id}
              >
                <input
                  type="checkbox"
                  checked={checked.includes(item.id)}
                  onChange={() => toggle(item.id)}
                />
                <span>
                  <strong>{item.title}</strong>
                  <small>{item.description}</small>
                </span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      {count === total && (
        <p className={styles.completeMessage} role="status">
          <GuideIcon name="check" />
          همهٔ موارد را مرور کردید. تأیید نهایی مدارک و خدمات را متناسب با سفر
          خودتان انجام دهید.
        </p>
      )}
      <div className={styles.checklistBottom}>
        <p>{phone && canRemember ? "تا وقتی این برگه باز است، علامت‌ها در همین مرورگر می‌مانند." : "علامت‌ها با خروج از این صفحه یا بارگذاری دوباره پاک می‌شوند."}</p>
        <button
          className={styles.resetButton}
          type="button"
          onClick={() => update([])}
          disabled={count === 0}
        >
          پاک‌کردن علامت‌ها
        </button>
      </div>
    </div>
  );
}

"use client";
import { MemberPanel, type MemberServices } from "./member-panel";
import { PhoneAuthForm } from "@/components/phone-auth-form";
import { DesktopAccountProfile } from "./desktop-account-profile";
import { usePhoneLayout } from "@/components/use-phone-layout";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { saveProfile } from "./actions";
import { BirthDatePicker } from "./birth-date-picker";
import { NameEditor } from "./name-editor";
import { EmailEditor } from "./email-editor";
import { purchaseAccountHref } from "@/lib/purchase-return";
import { EMPTY_PROFILE, getProfileCompletion, getProfileFieldErrors, normalizeDigits, PROFILE_FIELDS, validateProfile, type Profile, type ProfileField } from "./profile-model";
import styles from "./account-profile.module.css";

type IconName = "user" | "pin" | "shield" | "arrow" | "check" | "calendar" | "bag" | "help" | "lock" | "compass";
function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    user: <><circle cx="12" cy="8" r="3.5" /><path d="M5 21v-2a7 7 0 0 1 14 0v2" /></>,
    pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    shield: <><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>,
    arrow: <path d="M19 12H5m6-6-6 6 6 6" />,
    check: <path d="m5 12 4 4L19 6" />,
    calendar: <><rect x="4" y="5" width="16" height="16" rx="3" /><path d="M8 3v4m8-4v4M4 11h16m-11 5h2" /></>,
    bag: <><path d="M5 7h14l1 14H4L5 7Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>,
    help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-1 .4-1 1.2-1 2.2m0 3h.01" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" /></>,
    compass: <><circle cx="12" cy="12" r="9" /><path d="m16 8-2 6-6 2 2-6 6-2Z" /></>
  };
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
const fa = (value: number) => value.toLocaleString("fa-IR");

function PhoneAccountProfile({ user, initialProfile, loadError, returnTo, externalDashboard, today, services, embedded = false }: {
  user: { id: string; name: string; email: string; phone?: string; firstName?: string; lastName?: string } | null;
  initialProfile: Profile; loadError: boolean; returnTo: string | null; externalDashboard: string | null;
  today: string; services?: MemberServices; embedded?: boolean;
}) {
  const [draft, setDraft] = useState<Profile>(initialProfile);
  const [saved, setSaved] = useState<Profile>(initialProfile);
  const [errors, setErrors] = useState<Partial<Record<ProfileField, string>>>({});
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const [emailPending, setEmailPending] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const leavingForLogin = useRef(false);
  const router = useRouter();
  const completion = getProfileCompletion(saved);
  const dirty = PROFILE_FIELDS.some(({ key }) => draft[key] !== saved[key]);
  const blocked = !user || loadError || sessionExpired;
  const accountReturn = returnTo ? purchaseAccountHref(returnTo) : "/account";
  const authSuffix = `?next=${encodeURIComponent(accountReturn)}`;

  useEffect(() => {
    if (!dirty) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => { if (!leavingForLogin.current) event.preventDefault(); };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [dirty]);

  function update(field: ProfileField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setNotice(null);
  }
  function validateField(field: ProfileField) {
    const message = getProfileFieldErrors(draft, { allowPartial: true })[field];
    setErrors((current) => ({ ...current, [field]: message }));
  }
  function focusFirstError(fieldErrors: Partial<Record<ProfileField, string>>) {
    const first = PROFILE_FIELDS.find(({ key }) => fieldErrors[key]);
    if (first) requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>(`#profile-${first.key}`)?.focus());
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || emailPending || blocked || !user) return;
    const result = validateProfile(draft, { allowPartial: true });
    if (!result.success) {
      setErrors(result.errors);
      setNotice({ text: "چند مورد نیاز به اصلاح دارد. راهنمای کنار فیلدها را بررسی کنید.", error: true });
      focusFirstError(result.errors);
      return;
    }
    setNotice(null);
    startTransition(async () => {
      try {
        // FormData keeps field contents out of Next's development argument logs.
        const formData = new FormData();
        for (const { key } of PROFILE_FIELDS) formData.set(key, result.profile[key]);
        const response = await saveProfile(formData, user.id);
        if (response.status === "saved") {
          setSaved(response.profile); setDraft(response.profile); setErrors({});
          const progress = getProfileCompletion(response.profile);
          if (progress.isComplete && returnTo && window.matchMedia("(max-width: 639px)").matches) {
            router.replace(returnTo);
            return;
          }
          setNotice({ text: progress.isComplete ? "پروفایل شما تکمیل و ذخیره شد. حالا می‌توانید برای رزرو دوباره اقدام کنید." : `اطلاعات ذخیره شد. برای اقدام به رزرو، ${fa(progress.missing.length)} مورد دیگر را تکمیل کنید.`, error: false });
        } else if (response.status === "invalid") {
          setErrors(response.errors);
          setNotice({ text: "اطلاعات ذخیره نشد. موارد مشخص‌شده را اصلاح کنید.", error: true });
          focusFirstError(response.errors);
        } else {
          if (response.status === "unauthenticated") {
            setSessionExpired(true);
            setDraft({ ...EMPTY_PROFILE });
            setSaved({ ...EMPTY_PROFILE });
            router.refresh();
          }
          setNotice({ text: response.message, error: true });
        }
      } catch { setNotice({ text: "ارتباط برقرار نشد و تغییرات ذخیره نشده‌اند. دوباره تلاش کنید.", error: true }); }
    });
  }
  const fieldProps = (field: ProfileField) => ({ id: `profile-${field}`, "aria-invalid": Boolean(errors[field]), "aria-describedby": `${field}-hint${errors[field] ? ` ${field}-error` : ""}` });
  function fieldError(field: ProfileField) { return <span className={styles.fieldError} id={`${field}-error`}>{errors[field] || ""}</span>; }

  const mobile = usePhoneLayout();
  const member = mobile && user && !embedded;
  const phoneOnly = member && user.email.endsWith("@passenger.invalid");
  const emailForm = user && <EmailEditor user={phoneOnly ? { id: user.id, email: "" } : user} disabled={blocked || pending} hasUnsavedProfile={dirty} onPendingChange={setEmailPending} onSignedOut={() => { leavingForLogin.current = true; setSessionExpired(true); setDraft({ ...EMPTY_PROFILE }); setSaved({ ...EMPTY_PROFILE }); setErrors({}); setNotice(null); }} />;
  const profileContent = (
    <div className={styles.mainColumn} data-member={member || undefined}>
          <section className={`${styles.readiness} ${completion.isComplete ? styles.ready : ""}`} aria-label="آمادگی برای رزرو"><span className={styles.readinessIcon}><Icon name={completion.isComplete ? "check" : "bag"} /></span><div><strong>{completion.isComplete ? "یک قدم نزدیک‌تر به سفر بعدی" : "پیش از رزرو، کمی بیشتر از شما بدانیم"}</strong><p>{completion.isComplete ? "اطلاعات لازم ذخیره شده است. به انتخابتان برگردید و دوباره اقدام کنید." : "مشاهدهٔ سفرها و قیمت‌ها آزاد است؛ برای اقدام به رزرو، این ۵ مورد را تکمیل کنید."}</p></div><span className={styles.readinessCount}>{fa(completion.completed)}<span> / {fa(completion.total)}</span></span></section>
          <section className={styles.formCard} id={member ? "member-profile" : "profile"} aria-labelledby="profile-title">
            <div className={styles.formHeading}><div><span className={styles.eyebrow}>اطلاعات حساب</span><h2 id="profile-title">پروفایل کاربری</h2><p>اطلاعات هویتی را مطابق مدارک خود وارد کنید.</p></div><span className={`${styles.statusPill} ${completion.isComplete ? styles.completePill : ""}`}><span />{completion.isComplete ? "پروفایل تکمیل است" : "نیازمند تکمیل"}</span></div>
            {user ? <><NameEditor key={user.id} user={user} disabled={blocked || pending || emailPending} />{emailForm && (phoneOnly ? <details className={styles.addEmail}><summary>افزودن ایمیل به حساب</summary><p>برای ثبت ایمیل، رمز عبور حساب لازم است. اگر رمز ندارید، از بخش امنیت رمز تعیین کنید.</p>{emailForm}</details> : emailForm)}</> : <div className={styles.signInNotice}><Icon name="lock" /><p>برای ذخیرهٔ اطلاعات در پروفایل شخصی، ابتدا <Link href={`/login${authSuffix}`}>وارد حساب شوید</Link> یا <Link href={`/register${authSuffix}`}>ثبت‌نام کنید</Link>.</p></div>}
            {loadError ? <div className={styles.loadError} role="alert">دریافت اطلاعات ممکن نشد. برای جلوگیری از جایگزینی اطلاعات قبلی، فرم موقتاً غیرفعال است. <a href="/account">بارگذاری دوباره</a></div> : null}
            <form ref={formRef} onSubmit={submit} noValidate aria-busy={pending || emailPending}>
              <fieldset className={styles.formFields} disabled={blocked || pending || emailPending}><legend className={styles.srOnly}>اطلاعات لازم برای رزرو</legend>
                <div className={styles.sectionTitle}><span className={styles.sectionIcon}><Icon name="user" /></span><div><h3>اطلاعات هویتی</h3><p>برای ثبت درست مشخصات مسافر</p></div><span className={styles.sectionNumber}>۰۱</span></div>
                <div className={styles.fieldsGrid}>
                  <div className={styles.field}><label htmlFor="profile-nationalId">کد ملی <span>*</span></label><input {...fieldProps("nationalId")} name="nationalId" value={draft.nationalId} onChange={(e) => update("nationalId", normalizeDigits(e.target.value))} onBlur={() => validateField("nationalId")} placeholder="کد ملی ۱۰ رقمی" inputMode="numeric" maxLength={10} autoComplete="off" spellCheck={false} className={styles.numericInput} /><small id="nationalId-hint">۱۰ رقم، بدون خط تیره؛ صفر ابتدای کد را هم بنویسید.</small>{fieldError("nationalId")}</div>
                  <div className={styles.field}><span className={styles.fieldLabel} id="gender-label">جنسیت <span>*</span></span><div className={styles.genderGroup} role="radiogroup" aria-labelledby="gender-label" aria-describedby={`gender-hint${errors.gender ? " gender-error" : ""}`} aria-invalid={Boolean(errors.gender)}>{[{ value: "male", label: "مرد" }, { value: "female", label: "زن" }].map((option, index) => <label className={draft.gender === option.value ? styles.selectedGender : undefined} key={option.value}><input id={index === 0 ? "profile-gender" : undefined} type="radio" name="gender" value={option.value} checked={draft.gender === option.value} onChange={() => update("gender", option.value)} /><span className={styles.genderDot} aria-hidden="true">{draft.gender === option.value ? <Icon name="check" /> : null}</span><span>{option.label}</span></label>)}</div><small id="gender-hint">مطابق مشخصات شناسنامه انتخاب کنید.</small>{fieldError("gender")}</div>
                  <div className={`${styles.field} ${styles.birthField}`}><span className={styles.fieldLabel} id="birthdate-label">تاریخ تولد <span>*</span><span className={styles.calendarLabel}>شمسی / میلادی</span></span><BirthDatePicker value={draft.birthDate} onChange={(value) => update("birthDate", value)} today={today} disabled={blocked || pending || emailPending} invalid={Boolean(errors.birthDate)} describedBy={`birthDate-hint${errors.birthDate ? " birthDate-error" : ""}`} /><small id="birthDate-hint">از تقویم، سال و ماه تولد را انتخاب کنید و سپس روی روز بزنید.</small>{fieldError("birthDate")}</div>
                </div>
                <div className={`${styles.sectionTitle} ${styles.addressTitle}`}><span className={styles.sectionIcon}><Icon name="pin" /></span><div><h3>نشانی و کد پستی</h3><p>نشانی محل سکونت شما</p></div><span className={styles.sectionNumber}>۰۲</span></div>
                <div className={styles.fieldsGrid}>
                  <div className={`${styles.field} ${styles.fullWidth}`}><label htmlFor="profile-address">نشانی کامل <span>*</span></label><textarea {...fieldProps("address")} name="address" value={draft.address} onChange={(e) => update("address", e.target.value)} onBlur={() => validateField("address")} placeholder="استان، شهر، خیابان، کوچه، پلاک و واحد" rows={3} minLength={10} maxLength={500} autoComplete="street-address" /><div className={styles.addressHint}><small id="address-hint">نشانی را به فارسی و با جزئیات بنویسید.</small><span>{fa(draft.address.length)} / ۵۰۰</span></div>{fieldError("address")}</div>
                  <div className={styles.field}><label htmlFor="profile-postalCode">کد پستی <span>*</span></label><input {...fieldProps("postalCode")} name="postalCode" value={draft.postalCode} onChange={(e) => update("postalCode", normalizeDigits(e.target.value))} onBlur={() => validateField("postalCode")} placeholder="کد پستی ۱۰ رقمی" inputMode="numeric" maxLength={10} autoComplete="postal-code" spellCheck={false} className={styles.numericInput} /><small id="postalCode-hint">کد پستی مربوط به همین نشانی، بدون فاصله.</small>{fieldError("postalCode")}</div>
                  <div className={styles.addressNote}><Icon name="pin" /><p>ثبت نشانی دقیق به تکمیل مشخصات حساب و هماهنگی درخواست‌های شما کمک می‌کند.</p></div>
                </div>
              </fieldset>
              <div className={notice ? (notice.error ? styles.errorNotice : styles.successNotice) : styles.srOnly} role={notice?.error ? "alert" : "status"} aria-live="polite">{notice ? <><Icon name={notice.error ? "help" : "check"} /><span>{notice.text}{sessionExpired ? <> <Link href={`/login${authSuffix}`}>ورود دوباره به حساب</Link></> : null}</span></> : null}</div>
              <div className={styles.formFooter}><div><Icon name="lock" /><span>{dirty ? "تغییرات شما هنوز ذخیره نشده است." : "همهٔ ۵ مورد برای اقدام به رزرو الزامی‌اند."}</span></div>{user && !sessionExpired ? <button className={styles.saveButton} type="submit" aria-busy={pending} disabled={pending || emailPending || blocked || !dirty}>{pending ? "در حال ذخیره…" : "ذخیرهٔ اطلاعات"}<Icon name="check" /></button> : <Link className={styles.saveButton} href={`/login${authSuffix}`}>ورود و تکمیل پروفایل<Icon name="arrow" /></Link>}</div>
            </form>
          </section>
          <div className={styles.privacyNote}><Icon name="shield" /><p>اطلاعات پروفایل برای تکمیل مشخصات حساب و درخواست رزرو استفاده می‌شود. <Link href="/privacy">حریم خصوصی</Link></p></div>
          {returnTo ? <Link className={styles.returnLink} href={returnTo}><Icon name="arrow" />{completion.isComplete ? "بازگشت به انتخاب سفر و اقدام دوباره" : "بازگشت به انتخاب سفر"}</Link> : null}
        </div>
  );

  if (embedded) return profileContent;
  if (member) return (
    <MemberPanel user={user} services={services} completed={completion.completed} total={completion.total}
      loadError={loadError} externalDashboard={externalDashboard}>
      {profileContent}
    </MemberPanel>
  );
  if (mobile && !user) return (
    <div className={styles.access}>
      <section aria-labelledby="access-title">
        <header>
          <div className={styles.accessIcon}><Icon name="user" /></div>
          <h1 id="access-title">ورود یا ساخت حساب</h1>
          <p>برای پیگیری سفرها و اقساط خود وارد قسطی رو شوید.</p>
        </header>
        <PhoneAuthForm mode="login" passenger account returnTo={accountReturn} />
        <div className={styles.partner}>همکار آژانس هستید؟<Link href="/login?next=%2Fagency-registration">ورود همکاران <Icon name="arrow" /></Link></div>
      </section>
      <Link className={styles.track} href="/dashboard"><Icon name="bag" />پیگیری درخواست‌ها و رزروها<Icon name="arrow" /></Link>
    </div>
  );
  return (
    <div className={styles.page} data-guest={!user || undefined}><div className={styles.container}>
      <nav className={styles.breadcrumb} aria-label="مسیر صفحه"><Link href="/">خانه</Link><span aria-hidden="true">/</span><span aria-current="page">حساب کاربری</span></nav>
      <header className={styles.heading}><div><span className={styles.eyebrow}>همه‌چیز برای سفر بعدی شما</span><h1>حساب شما، <span>آمادهٔ سفر.</span></h1><p>اطلاعاتتان را یک‌بار کامل کنید؛ با خیال آسوده سفر بعدی را انتخاب کنید.</p></div><Link className={styles.explore} href="/tours"><Icon name="compass" />کشف سفرها<Icon name="arrow" /></Link></header>
      <div className={styles.layout}>
        <aside className={styles.sidebar} aria-label="حساب و وضعیت پروفایل">

          <div className={styles.identityCard}><div className={styles.avatar}>{user ? user.name.trim().slice(0, 1) : <Icon name="user" />}</div><strong>{user ? user.name : "به قسطی رو خوش آمدید"}</strong><span>{user ? "همراه سفرهای شما" : "شروع یک سفر به‌یادماندنی"}</span><div className={styles.memberDetail}><Icon name="shield" /><span>{user ? "حساب شخصی شما" : "برای تکمیل پروفایل وارد شوید"}</span></div></div>
          <nav className={styles.accountNav} aria-label="بخش‌های حساب"><a href="#profile" aria-current="page"><Icon name="user" />پروفایل کاربری<span className={styles.navDot} /></a><Link href="/dashboard"><Icon name="bag" />سفرها و درخواست‌ها<Icon name="arrow" /></Link><Link href="/dashboard/security"><Icon name="lock" />امنیت حساب<Icon name="arrow" /></Link></nav>
          <section className={styles.checklist} aria-labelledby="completion-title"><div className={styles.checklistTitle}><h2 id="completion-title">وضعیت پروفایل</h2><span>{fa(completion.completed)} از {fa(completion.total)}</span></div><progress className={styles.progress} value={completion.completed} max={completion.total} aria-label="اطلاعات معتبر ذخیره‌شده" /><ul>{PROFILE_FIELDS.map(({ key, label }) => { const complete = !completion.missing.includes(key); return <li key={key}><span className={complete ? styles.doneMarker : styles.emptyMarker}>{complete ? <Icon name="check" /> : null}</span><span>{label}</span><span className={complete ? styles.doneLabel : styles.pendingLabel}>{complete ? "تکمیل" : "باقی مانده"}</span></li>; })}</ul><p>این وضعیت بر اساس اطلاعات ذخیره‌شدهٔ شماست.</p></section>
          {externalDashboard ? <a className={styles.externalLink} href={externalDashboard} target="_blank" rel="noreferrer">ورود به پنل متصل <span aria-hidden="true">↗</span></a> : null}
        </aside>
        {profileContent}

      </div>
    </div></div>
  );
}

export function AccountProfile(props: Parameters<typeof PhoneAccountProfile>[0]) {return usePhoneLayout() ? <PhoneAccountProfile {...props} /> : <DesktopAccountProfile {...props} />;}

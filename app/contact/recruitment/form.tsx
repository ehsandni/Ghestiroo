"use client";

import { type FormEvent, useRef, useState } from "react";
import {
  abilities, computerSkills, cooperation, history, languages, military, personal,
  questionnaireLabels, selfScores, type Question,
} from "./recruitment-questions";
import { PassengerDateField } from "@/components/passenger-date-field";

import "./form.css";

const fieldClass = "mt-2 block w-full rounded-xl border border-border bg-white px-4 py-3 focus:border-brand";

function Questions({ fields, prefix = "" }: { fields: Question[]; prefix?: string }) {
  return fields.map(({ key, label, options, type, max }) => {
    const name = `question.${prefix}${key}`;
    if (key === "birthDate" || key === "start" || key === "end") {
      return <div key={name}>
        
        <PassengerDateField name={name} id={name} fieldLabel={label} required={false} />
      </div>;
    }
    return <label key={name} className={type === "textarea" ? "sm:col-span-2" : undefined}>
      {label}
      {options ? <select className={fieldClass} name={name}>
        <option value="">انتخاب کنید</option>
        {options.map(option => <option key={option}>{option}</option>)}
      </select> : type === "textarea" ?
        <textarea className={fieldClass} name={name} rows={3} maxLength={500} /> :
        <input className={fieldClass} name={name} type={type ?? "text"} min={type === "number" ? 0 : undefined} max={max} maxLength={220} />}
    </label>;
  });
}

function History({ group, title, max }: { group: keyof typeof history; title: string; max: number }) {
  const [count, setCount] = useState(1);
  return <section className="space-y-3">
    <h3 className="text-lg font-bold text-brand">{title}</h3>
    {Array.from({ length: count }, (_, row) => <fieldset key={row} className="grid gap-4 rounded-2xl border border-border p-4 sm:grid-cols-2">
      <legend className="px-2 text-sm">ردیف {(row + 1).toLocaleString("fa-IR")}</legend>
      <Questions fields={history[group]} prefix={`${group}.${row}.`} />
    </fieldset>)}
    {count < max && <button type="button" className="rounded-xl border border-border px-4 py-2 font-semibold text-brand" onClick={() => setCount(count + 1)}>افزودن ردیف</button>}
  </section>;
}

const steps = ["مشخصات فردی", "تحصیلات و سوابق", "مهارت‌ها", "شرایط همکاری", "رزومه و تأیید"];

export function RecruitmentForm({plans}: {plans: {id:string; title:string}[]}) {
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  function navigate(next: number) {
    setStep(next);
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start" });
    });
  }
  const requestId = useRef("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const panel = event.currentTarget.querySelector("[data-step]:not([hidden])");
    for (const control of Array.from(panel?.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea") ?? [])) {
      if (!control.reportValidity()) return;
    }
    if (step < steps.length - 1) {
      navigate(step + 1);
      return;
    }
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      requestId.current ||= crypto.randomUUID();
      const answers = Object.fromEntries(Object.keys(questionnaireLabels)
        .map(key => {
          const value = String(fields.get(`question.${key}`) ?? "").trim();
          return [key, value];
        })
        .filter(([, value]) => value));
      const computer = fields.getAll("computerSkills").join("، ");
      if (computer) answers.computerSkills = computer;
      const application = JSON.stringify({
        id: requestId.current,
        fullName: fields.get("fullName"), phone: fields.get("phone"),
        email: fields.get("email") || null, city: fields.get("city") || null,
        planId: fields.get("position"), position: plans.find(plan => plan.id === fields.get("position"))?.title, experience: fields.get("question.abilities") || "—", answers,
      });
      const resume = fields.get("resume");
      const photo = fields.get("photo");
      const hasResume = resume instanceof File && Boolean(resume.name);
      const hasPhoto = photo instanceof File && Boolean(photo.name);
      let body: BodyInit = application;
      let endpoint = "/recruitment";
      if (hasResume || hasPhoto) {
        if (hasResume && resume.size > 5 * 1024 * 1024) throw new Error("حجم رزومه باید حداکثر ۵ مگابایت باشد.");
        const upload = new FormData();
        upload.set("application", application);
        if (hasResume) upload.set("resume", resume);
        if (hasPhoto) {
          if (photo.size > 2 * 1024 * 1024) throw new Error("حجم عکس باید حداکثر ۲ مگابایت باشد.");
          upload.set("photo", photo);
        }
        body = upload;
        endpoint = "/recruitment/with-resume";
      }
      const response = await fetch("/api/contact" + endpoint, {
        method: "POST",
        headers: typeof body === "string" ? { "Content-Type": "application/json" } : undefined,
        body,
      });
      if (response.status === 413) throw new Error("اندازه فایل‌ها را بررسی کنید. رزومه تا ۵ و عکس تا ۲ مگابایت پذیرفته می‌شود.");
      if (response.status === 415) throw new Error("فرمت فایل را بررسی کنید. رزومه باید PDF و عکس باید JPG یا PNG باشد.");
      if (response.status === 422) throw new Error("نام، شماره تماس، ایمیل و اطلاعات شغلی را بررسی کنید.");
      if (response.status === 429) throw new Error("تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.");
      if (!response.ok) throw new Error("ثبت درخواست انجام نشد. دوباره تلاش کنید.");
      setSent(true);
    } catch (cause) {
      setError(cause instanceof TypeError ? "ارتباط با سایت برقرار نشد. دوباره تلاش کنید." : cause instanceof Error ? cause.message : "ثبت درخواست انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <p role="status" className="rounded-2xl bg-surface-muted p-6 font-bold text-brand">درخواست همکاری شما ثبت شد. در صورت دعوت به مصاحبه، با شما تماس می‌گیریم.</p>;

  return (
    <form data-recruitment noValidate onSubmit={submit} className="rounded-3xl border border-border bg-white p-5 shadow-sm sm:p-8">
      <header className="mb-6 rounded-2xl bg-surface-muted p-5 text-brand">
        <p className="text-sm">مرحله {(step + 1).toLocaleString("fa-IR")} از ۵</p>
        <h2 ref={heading} tabIndex={-1} className="mt-1 scroll-mt-28 text-2xl font-bold">{steps[step]}</h2>
        <ol aria-label="مراحل درخواست همکاری" className="mt-4 flex gap-1">
          {steps.map((label, index) => <li key={label} aria-current={index === step ? "step" : undefined} className={`h-1.5 flex-1 rounded-full ${index <= step ? "bg-brand" : "bg-white"}`}><span className="sr-only">{label}</span></li>)}
        </ol>
      </header>
      <fieldset disabled={busy}>
        <div data-step hidden={step !== 0} className="space-y-6">
        <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 text-lg font-bold text-brand">اطلاعات شخصی و تماس</legend>
        <label>نام و نام خانوادگی<input className={fieldClass} name="fullName" autoComplete="name" required maxLength={150} /></label>
        <label>شماره همراه<input className={fieldClass} name="phone" type="tel" dir="ltr" autoComplete="tel" required maxLength={32} placeholder="۰۹۱۲۱۲۳۴۵۶۷" /></label>
        <label>ایمیل (اختیاری)<input className={fieldClass} name="email" type="email" dir="ltr" autoComplete="email" maxLength={254} /></label>
        <label>شهر محل سکونت (اختیاری)<input className={fieldClass} name="city" autoComplete="address-level2" maxLength={100} /></label>
        <label className="sm:col-span-2">موقعیت شغلی موردنظر<select className={fieldClass} name="position" required><option value="">{plans.length ? "انتخاب کنید" : "فرصت شغلی فعالی در دسترس نیست"}</option>{plans.map(plan => <option key={plan.id} value={plan.id}>{plan.title}</option>)}</select></label>
        <Questions fields={personal} />
        <label>عکس پرسنلی (اختیاری)
          <input className={fieldClass} type="file" name="photo" accept=".jpg,.jpeg,.png,image/jpeg,image/png" />
          <span className="mt-1 block text-sm text-muted">JPG یا PNG، حداکثر ۲ مگابایت</span>
        </label>
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2"><legend className="mb-3 text-lg font-bold text-brand">خدمت نظام وظیفه</legend><Questions fields={military} /></fieldset>
        </div>
        <div data-step hidden={step !== 1} className="space-y-6">
        <History group="education" title="سوابق تحصیلی و آموزشی از آخرین مدرک" max={5} />
        <History group="employment" title="تجربیات شغلی از آخرین سابقه" max={5} />
        </div>
        <div data-step hidden={step !== 2} className="space-y-6">
        <fieldset className="grid gap-4"><legend className="mb-3 text-lg font-bold text-brand">تسلط به زبان‌های خارجی</legend>
          <fieldset className="grid gap-3 sm:grid-cols-3"><legend className="mb-2">انگلیسی</legend><Questions fields={languages.english} prefix="english." /></fieldset>
          <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="mb-2">زبان دیگر</legend><Questions fields={languages.otherLanguage} prefix="otherLanguage." /></fieldset>
        </fieldset>
        <fieldset className="grid gap-3"><legend className="mb-3 text-lg font-bold text-brand">آشنایی با کامپیوتر</legend>
          <div className="flex flex-wrap gap-4">{computerSkills.map(skill => <label key={skill} className="inline-flex items-center gap-2"><input type="checkbox" name="computerSkills" value={skill} />{skill}</label>)}</div>
          <Questions fields={[{ key: "computerOther", label: "سایر مهارت‌های کامپیوتری" }]} />
        </fieldset>
        <History group="training" title="دوره‌ها و گواهینامه‌های آموزشی" max={4} />
        <fieldset className="grid gap-4 sm:grid-cols-2"><legend className="mb-3 text-lg font-bold text-brand">مهارت‌ها و علایق</legend><Questions fields={abilities} /></fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2"><legend className="mb-3 text-lg font-bold text-brand">خودارزیابی متقاضی از ۰ تا ۱۰۰</legend><Questions fields={selfScores} /></fieldset>
        </div>
        <div data-step hidden={step !== 3} className="space-y-6">
        <fieldset className="grid gap-4 sm:grid-cols-2"><legend className="mb-3 text-lg font-bold text-brand">شرایط همکاری</legend><Questions fields={cooperation} /></fieldset>
        </div>
        <div data-step hidden={step !== 4} className="space-y-6">
        <fieldset className="grid gap-4"><legend className="mb-3 text-lg font-bold text-brand">تأیید و رزومه</legend>
        <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" name="question.declaration" value="تأیید شد" required />صحت اطلاعات واردشده را تأیید می‌کنم.</label>
        <label className="sm:col-span-2">فایل رزومه (اختیاری)
          <input className={fieldClass} type="file" name="resume" accept=".pdf,application/pdf" aria-describedby="resume-hint" />
          <span id="resume-hint" className="mt-1 block text-sm text-muted">فایل PDF، حداکثر ۵ مگابایت</span>
        </label>
        </fieldset>
        </div>
      </fieldset>
      {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
      <footer className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-5">
      {step > 0 && <button type="button" disabled={busy} onClick={() => { setError(""); navigate(step - 1); }} className="rounded-xl border border-border px-5 py-3 text-brand">مرحله قبل</button>}
      <button type="submit" aria-busy={busy} disabled={busy} className="ms-auto rounded-xl bg-brand px-6 py-3 font-bold text-white disabled:opacity-60">{busy ? "در حال ثبت…" : step === steps.length - 1 ? "ارسال درخواست همکاری" : "مرحله بعد"}</button>
      </footer>
    </form>
  );
}

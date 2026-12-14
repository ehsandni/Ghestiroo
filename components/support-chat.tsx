"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useContactDetails } from "./contact-details-provider";
import styles from "./support-chat.module.css";

const topics = [
  { id: "tour", title: "انتخاب تور", text: "مقصد، تاریخ و بودجه‌تان را مشخص کنید و گزینه‌ها را در راهنمای سفر مقایسه کنید.", href: "/guide", link: "راهنمای سفر" },
  { id: "payment", title: "خرید اقساطی", text: "پیش‌پرداخت و مبلغ قسط به شرایط همان سفر بستگی دارد. جزئیات را پیش از رزرو بررسی کنید.", href: "/installments", link: "شرایط اقساط" },
  { id: "account", title: "رزرو و حساب کاربری", text: "سفارش‌ها و اقساطتان را در داشبورد ببینید؛ برای پیگیری رزرو با پشتیبانی تماس بگیرید.", href: "/dashboard", link: "رفتن به داشبورد" }
] as const;

type IconName = "chat" | "headset" | "close" | "arrow" | "chevron" | "phone" | "mail" | "draft";
type Question = { kind: "guide"; topic: (typeof topics)[number] } | { kind: "draft"; text: string };
type Entry = Question & { id: number };
type Contact = { fullName: string; phone: string };

function mobileNumber(value: string) {
  return value.replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[\s-]/g, "").replace(/^(?:\+98|0098|98)(?=9)/, "0");
}

async function postSupport(action: "event" | "lead", data: Contact & { token?: string }, signal: AbortSignal) {
  const response = await fetch(`/api/support/${action}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data), signal,
  });
  if (!response.ok) throw new Error(response.status === 429 ? "RATE_LIMITED" : "SUPPORT_UNAVAILABLE");
  return response;
}

function SupportIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, React.ReactNode> = {
    headset: <><path d="M4 13v-2a8 8 0 0 1 16 0v6a4 4 0 0 1-4 4h-3" /><rect x="3" y="11" width="4" height="7" rx="2" /><rect x="17" y="11" width="4" height="7" rx="2" /><path d="M11 21h2" /></>,
    chat: <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H8l-5 3V8.5A5.5 5.5 0 0 1 8.5 3h4A7.5 7.5 0 0 1 20 10.5Z" /><path d="M7.5 9h8M7.5 13h5" /></>,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    arrow: <path d="M19 12H5m6-6-6 6 6 6" />,
    chevron: <path d="m6 9 6 6 6-6" />,
    phone: <path d="m8 3 3 5-3 2a15 15 0 0 0 6 6l2-3 5 3-1 4c-8 3-19-8-16-16Z" />,
    mail: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></>,
    draft: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></>
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export function SupportChat() {
  const contactDetails = useContactDetails();
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);
  const questionInputRef = useRef<HTMLTextAreaElement>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const pending = useRef<{ key: string; token?: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [contact, setContact] = useState<Contact | null>(null);
  const [contactError, setContactError] = useState("");
  const [questionError, setQuestionError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const raised = ["/login", "/register", "/forgot-password", "/reset-password"].includes(pathname);

  useEffect(() => {
    // Account switches clear both the transcript and its contact information.
    const clear = () => {
      activeRequest.current?.abort();
      activeRequest.current = null;
      pending.current = null;
      setContact(null);
      setFullName("");
      setPhone("");
      setContactError("");
      setQuestionError("");
      setSubmitting(false);
      setMessage("");
      setEntries([]);
    };
    let channel: BroadcastChannel | undefined;
    try {
      channel = new BroadcastChannel("ghestiroo:auth-change");
      channel.onmessage = (event: MessageEvent<unknown>) => { if (event.data === "auth-change") clear(); };
    } catch {
      // If cross-tab messaging is unavailable, do not retain drafts in a hidden tab.
    }
    const clearAndNotify = () => {
      clear();
      channel?.postMessage("auth-change");
    };
    const clearWhenHidden = () => { if (!channel && document.visibilityState === "hidden") clear(); };
    window.addEventListener("ghestiroo:auth-change", clearAndNotify);
    document.addEventListener("visibilitychange", clearWhenHidden);
    return () => {
      window.removeEventListener("ghestiroo:auth-change", clearAndNotify);
      document.removeEventListener("visibilitychange", clearWhenHidden);
      channel?.close();
      activeRequest.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (open && transcriptRef.current) transcriptRef.current.scrollTop = entries.length ? transcriptRef.current.scrollHeight : 0;
  }, [entries, open]);

  useEffect(() => {
    if (contact && open) questionInputRef.current?.focus({ preventScroll: true });
  }, [contact, open]);

  function show() {
    dialogRef.current?.showModal();
    setOpen(true);
    headingRef.current?.focus({ preventScroll: true });
  }

  function close() { dialogRef.current?.close(); }

  function confirmContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = fullName.trim();
    const normalized = mobileNumber(phone);
    if (!name || /[\x00-\x1f\x7f]/.test(name)) { setContactError("نام و نام خانوادگی را وارد کنید."); return; }
    if (!/^09[0-9]{9}$/.test(normalized)) { setContactError("شماره موبایل معتبر وارد کنید."); return; }
    setContactError("");
    setContact({ fullName: name, phone: normalized });
  }

  async function ask(question: Question) {
    if (!contact || activeRequest.current) return;
    const controller = new AbortController();
    const key = question.kind === "guide" ? `guide:${question.topic.id}` : `draft:${question.text}`;
    const event = pending.current?.key === key ? pending.current : { key };
    pending.current = event;
    activeRequest.current = controller;
    setSubmitting(true);
    setQuestionError("");
    try {
      if (!event.token) {
        const response = await postSupport("event", contact, controller.signal);
        const body = await response.json();
        if (typeof body.token !== "string") throw new Error("SUPPORT_UNAVAILABLE");
        event.token = body.token;
      }
      await postSupport("lead", { ...contact, token: event.token }, controller.signal);
      if (controller.signal.aborted) return;
      const entry = { ...question, id: ++sequence.current };
      setEntries(current => [...current, entry]);
      if (question.kind === "draft") setMessage("");
      pending.current = null;
    } catch (error) {
      if (!controller.signal.aborted) setQuestionError(error instanceof Error && error.message === "RATE_LIMITED"
        ? "تعداد درخواست‌ها زیاد شد. کمی بعد دوباره تلاش کنید."
        : "ثبت پیگیری انجام نشد. دوباره تلاش کنید.");
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setSubmitting(false);
      }
    }
  }

  function prepareMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (!text) return;
    void ask({ kind: "draft", text });
  }

  return (
    <>
      <button ref={launcherRef} type="button" className={`${styles.launcher} ${raised ? styles.raised : ""}`} aria-label="باز کردن گفت‌وگوی پشتیبانی" aria-haspopup="dialog" aria-expanded={open} aria-controls="support-chat" onClick={show}>
        <i className={styles.desktopIcon}><SupportIcon name="chat" /></i><i className={styles.mobileIcon}><SupportIcon name="headset" /></i><span>پشتیبانی</span>
      </button>

      <dialog ref={dialogRef} id="support-chat" className={styles.panel} aria-labelledby="support-title" aria-describedby="support-subtitle" onClose={() => { setOpen(false); launcherRef.current?.focus({ preventScroll: true }); }} onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled)'));
        const first = controls[0];
        const last = controls.at(-1);
        if (event.shiftKey && (document.activeElement === first || document.activeElement === headingRef.current)) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }} onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
      }}>
        <div className={styles.shell}>
          <div className={styles.header}>
            <span className={styles.avatar}><SupportIcon name="chat" /></span>
            <div className={styles.heading}>
              <h2 id="support-title" ref={headingRef} tabIndex={-1}>پشتیبانی قسطی رو</h2>
              <p id="support-subtitle">همراهِ انتخاب‌های سفرتان</p>
            </div>
            <button className={styles.close} type="button" onClick={close} aria-label="بستن گفت‌وگوی پشتیبانی"><SupportIcon name="close" /></button>
          </div>

          <div className={styles.transcript} ref={transcriptRef}>
            {contact ? <><div className={styles.welcome}>
              <span className={styles.eyebrow}>راهنمای خودکار</span>
              <h3>سلام، از کجا شروع کنیم؟</h3>
              <p>برای سفر و پرداخت اقساطی، سریع راهنمایی‌تان می‌کنیم.</p>
            </div>
            <div className={styles.topics} aria-label="موضوع‌های راهنمای فوری">
              {topics.map((topic) => <button type="button" key={topic.id} disabled={submitting} onClick={() => void ask({ kind: "guide", topic })}>
                <span>{topic.title}</span><SupportIcon name="chevron" />
              </button>)}
            </div>
            <div className={styles.messages} role="log" aria-label="گفتگو و پیش‌نویس‌های شما" aria-live="polite" aria-relevant="additions">
              {entries.map((entry) => entry.kind === "guide" ? <div className={styles.exchange} key={entry.id}>
                <p className={styles.question}>{entry.topic.title}</p>
                <div className={styles.answer}>
                  <span className={styles.messageLabel}>پاسخ راهنمای خودکار</span>
                  <p>{entry.topic.text}</p>
                  <Link href={entry.topic.href} onClick={close}>{entry.topic.link}<SupportIcon name="arrow" /></Link>
                </div>
              </div> : <div className={styles.draft} key={entry.id}>
                <span className={styles.messageLabel}><SupportIcon name="draft" />پیش‌نویس · ارسال نشده</span>
                <p dir="auto">{entry.text}</p>
                {contactDetails.email && <a href={`mailto:${encodeURIComponent(contactDetails.email)}?subject=${encodeURIComponent("درخواست راهنمایی از قسطی رو")}&body=${encodeURIComponent(entry.text)}`}><SupportIcon name="mail" />ادامه در ایمیل</a>}
                <small>متن در برنامهٔ ایمیل شما باز می‌شود؛ ارسال را آنجا تأیید کنید.</small>
              </div>)}
            </div></> : open && <form className={styles.intake} onSubmit={confirmContact}>
              <div className={styles.welcome}>
                <h3>شروع گفت‌وگو</h3>
                <p>نام و شماره همراه را برای پیگیری درخواستتان وارد کنید.</p>
              </div>
              <label htmlFor="support-name">نام و نام خانوادگی</label>
              <input id="support-name" name="name" autoComplete="name" maxLength={150} value={fullName} onChange={event => setFullName(event.target.value)} required />
              <label htmlFor="support-phone">شماره همراه</label>
              <input id="support-phone" name="phone" type="tel" dir="ltr" autoComplete="tel" maxLength={40} value={phone} onChange={event => setPhone(event.target.value)} required />
              {contactError && <p className={styles.error} role="alert">{contactError}</p>}
              <div className={styles.inputActions}><button type="submit">ادامه گفتگو<SupportIcon name="arrow" /></button></div>
            </form>}
          </div>

          {contact && <form className={styles.composer} onSubmit={prepareMessage}>
            <div className={styles.composerHeading}><label htmlFor="support-message">پیام شما</label></div>
            <div className={styles.inputBox}>
              <textarea ref={questionInputRef} id="support-message" value={message} onChange={(event) => setMessage(event.target.value)} rows={2} maxLength={1000} placeholder="برای چه چیزی راهنمایی می‌خواهید؟" aria-describedby="support-draft-note" disabled={submitting} />
              <div className={styles.inputActions}>
                <span dir="ltr" aria-label={`${message.length} از ۱۰۰۰ نویسه`}>{message.length.toLocaleString("fa-IR")} / ۱۰۰۰</span>
                <button type="submit" disabled={submitting || !message.trim()}>آماده‌کردن پیام<SupportIcon name="arrow" /></button>
              </div>
            </div>
            <p id="support-draft-note" className={styles.draftNote}>پیام در ایمیل باز می‌شود؛ ارسال با شماست.</p>
            {submitting && <p className={styles.draftNote} role="status">در حال ثبت پیگیری…</p>}
            {questionError && <p className={styles.error} role="alert">{questionError}</p>}
          </form>}
          <div className={styles.contactBar}>
            <a href={contactDetails.phoneHref} aria-label="تماس با پشتیبانی"><SupportIcon name="phone" /><span dir="ltr">{contactDetails.phoneDisplay}</span></a>
            <Link href="/contact" onClick={close}>صفحه تماس با ما<SupportIcon name="arrow" /></Link>
          </div>
        </div>
      </dialog>
    </>
  );
}

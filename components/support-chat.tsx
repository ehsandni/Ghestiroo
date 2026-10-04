"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { contactDetails } from "@/app/contact/contact-details";
import styles from "./support-chat.module.css";

const topics = [
  { id: "tour", title: "انتخاب تور", icon: "compass", text: "برای انتخاب سفر، مقصد، زمان سفر و بودجه‌تان را مشخص کنید. در راهنمای انتخاب تور می‌توانید خدمات و شرایط هر پیشنهاد را قدم‌به‌قدم مقایسه کنید.", href: "/guide", link: "راهنمای انتخاب تور" },
  { id: "payment", title: "خرید اقساطی", icon: "wallet", text: "خرید اقساطی شامل یک پیش‌پرداخت و چند قسط است. پیش از رزرو، مبلغ پیش‌پرداخت، تعداد اقساط و شرایط ضمانت همان سفر را بررسی کنید. مبلغ نهایی نیاز به تأیید دارد.", href: "/installments", link: "شرایط و محاسبه‌گر اقساط" },
  { id: "account", title: "رزرو و حساب کاربری", icon: "ticket", text: "از داشبورد، بخش‌های سفارش و اقساط حساب خود را ببینید. برای بررسی یک رزرو با پشتیبانی تماس بگیرید؛ در این راهنما امکان استعلام وضعیت رزرو وجود ندارد.", href: "/dashboard", link: "رفتن به داشبورد" }
] as const;

type IconName = "chat" | "close" | "arrow" | "phone" | "mail" | "draft" | "compass" | "wallet" | "ticket";
type Entry = { id: number; kind: "guide"; topic: (typeof topics)[number] } | { id: number; kind: "draft"; text: string };

function SupportIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, React.ReactNode> = {
    chat: <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H8l-5 3V8.5A5.5 5.5 0 0 1 8.5 3h4A7.5 7.5 0 0 1 20 10.5Z" /><path d="M7.5 9h8M7.5 13h5" /></>,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    arrow: <path d="M19 12H5m6-6-6 6 6 6" />,
    phone: <path d="m8 3 3 5-3 2a15 15 0 0 0 6 6l2-3 5 3-1 4c-8 3-19-8-16-16Z" />,
    mail: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></>,
    draft: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></>,
    compass: <><circle cx="12" cy="12" r="9" /><path d="m16 8-2.5 5.5L8 16l2.5-5.5Z" /></>,
    wallet: <><rect x="3" y="5" width="18" height="15" rx="3" /><path d="M17 5V3H6a3 3 0 0 0-3 3m18 5h-5v5h5" /><path d="M17 13.5h.01" /></>,
    ticket: <><path d="M4 5h16v5a2 2 0 0 0 0 4v5H4v-5a2 2 0 0 0 0-4Z" /><path d="M15 8v2m0 4v2" /></>
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export function SupportChat() {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const raised = ["/login", "/register", "/forgot-password", "/reset-password"].includes(pathname);

  useEffect(() => {
    // A different account must not inherit another person's in-memory draft.
    const clear = () => { setMessage(""); setEntries([]); };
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
    };
  }, []);

  useEffect(() => {
    if (open && transcriptRef.current) transcriptRef.current.scrollTop = entries.length ? transcriptRef.current.scrollHeight : 0;
  }, [entries, open]);

  function show() {
    dialogRef.current?.showModal();
    setOpen(true);
    headingRef.current?.focus({ preventScroll: true });
  }

  function close() { dialogRef.current?.close(); }

  function addEntry(entry: Entry) {
    // Nothing is sent or persisted to browser storage.
    setEntries((current) => [...current, entry]);
  }

  function prepareMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (!text) return;
    addEntry({ id: ++sequence.current, kind: "draft", text });
    setMessage("");
  }

  return (
    <>
      <button ref={launcherRef} type="button" className={`${styles.launcher} ${raised ? styles.raised : ""}`} aria-label="باز کردن گفت‌وگوی پشتیبانی" aria-haspopup="dialog" aria-expanded={open} aria-controls="support-chat" onClick={show}>
        <SupportIcon name="chat" /><span>پشتیبانی</span>
      </button>

      <dialog ref={dialogRef} id="support-chat" className={styles.panel} aria-labelledby="support-title" aria-describedby="support-subtitle" onClose={() => { setOpen(false); launcherRef.current?.focus({ preventScroll: true }); }} onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], textarea'));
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
              <h2 id="support-title" ref={headingRef} tabIndex={-1}>پشتیبانی قسطی روو</h2>
              <p id="support-subtitle">همراهِ انتخاب‌های سفرتان</p>
            </div>
            <button className={styles.close} type="button" onClick={close} aria-label="بستن گفت‌وگوی پشتیبانی"><SupportIcon name="close" /></button>
          </div>

          <div className={styles.transcript} ref={transcriptRef}>
            <div className={styles.welcome}>
              <span className={styles.eyebrow}>راهنمای خودکار</span>
              <h3>سلام، از کجا شروع کنیم؟</h3>
              <p>از انتخاب مقصد تا شرایط پرداخت، راهنمای قدم بعدی شما اینجاست.</p>
            </div>
            <div className={styles.topics} aria-label="موضوع‌های راهنمای فوری">
              {topics.map((topic) => <button type="button" key={topic.id} onClick={() => addEntry({ id: ++sequence.current, kind: "guide", topic })}>
                <span className={styles.topicIcon}><SupportIcon name={topic.icon} /></span><span>{topic.title}</span><SupportIcon name="arrow" />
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
                <a href={`mailto:${contactDetails.email}?subject=${encodeURIComponent("درخواست راهنمایی از قسطی روو")}&body=${encodeURIComponent(entry.text)}`}><SupportIcon name="mail" />ادامه در ایمیل</a>
                <small>متن در برنامهٔ ایمیل شما باز می‌شود؛ ارسال را آنجا تأیید کنید.</small>
              </div>)}
            </div>
          </div>

          <form className={styles.composer} onSubmit={prepareMessage}>
            <div className={styles.composerHeading}><label htmlFor="support-message">پیام شما</label><span>گفت‌وگوی زنده فعلاً فعال نیست</span></div>
            <div className={styles.inputBox}>
              <textarea id="support-message" value={message} onChange={(event) => setMessage(event.target.value)} rows={2} maxLength={1000} placeholder="برای چه چیزی راهنمایی می‌خواهید؟" aria-describedby="support-draft-note" />
              <div className={styles.inputActions}>
                <span dir="ltr" aria-label={`${message.length} از ۱۰۰۰ نویسه`}>{message.length.toLocaleString("fa-IR")} / ۱۰۰۰</span>
                <button type="submit" disabled={!message.trim()}>آماده‌کردن پیام<SupportIcon name="arrow" /></button>
              </div>
            </div>
            <p id="support-draft-note" className={styles.draftNote}>پیش‌نویس موقت است؛ پیام برای پشتیبانی ارسال نمی‌شود.</p>
          </form>
          <div className={styles.contactBar}>
            <a href={contactDetails.phoneHref} aria-label="تماس با پشتیبانی"><SupportIcon name="phone" /><span dir="ltr">{contactDetails.phoneDisplay}</span></a>
            <Link href="/contact" onClick={close}>صفحه تماس با ما<SupportIcon name="arrow" /></Link>
          </div>
        </div>
      </dialog>
    </>
  );
}

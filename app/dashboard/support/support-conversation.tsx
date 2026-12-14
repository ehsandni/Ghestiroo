"use client";

import { useEffect, useState, type FormEvent } from "react";
import styles from "../dashboard.module.css";

type Conversation = {
  trackingNumber: string;
  status: string;
  messages: { id: string; from: "customer" | "support"; text: string; occurredAt: string }[];
};

const serviceTopics = ["پکیج ترکیبی هتل","خدمات تکمیلی پرواز","قطار","اتوبوس","ترانسفر و خدمات زمینی","سفر گروهی یا سازمانی","مشاوره خرید"];

export function SupportConversation() {
  const [conversation, setConversation] = useState<Conversation | null>();
  const [text, setText] = useState("");
  const [topic, setTopic] = useState("");
  const [sendKey, setSendKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endpoint = "/api/support/avina";

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]) })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body?.detail || "دریافت گفت‌وگو انجام نشد.");
        if (!controller.signal.aborted) setConversation(body);
      }).catch((reason) => {
        if (!controller.signal.aborted) setError(reason instanceof Error && reason.name !== "TimeoutError" ? reason.message : "دریافت گفت‌وگو انجام نشد.");
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = sendKey || crypto.randomUUID();
    setSendKey(key);
    setError("");
    setBusy(true);
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, text: topic ? `${topic}\n${text.trim()}` : text }),
      });
      if (!response.ok) throw new Error();
      setConversation(await response.json());
      setText("");
      setTopic("");
      setSendKey("");
    } catch {
      setError("ارسال پیام انجام نشد. دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return <section>
    {loading && <p className="load-label" role="status">در حال دریافت گفت‌وگو…</p>}
    {error && <p role="alert">{error}</p>}
    {conversation && <p>
      کد پیگیری <bdi>{conversation.trackingNumber}</bdi> · {["CLOSED", "RESOLVED"].includes(conversation.status) ? "رسیدگی شده" : "در حال پیگیری"}
    </p>}
    {conversation?.messages.length ? <ol>{conversation.messages.map(item => <li key={item.id}>
      <strong>{item.from === "customer" ? "شما" : "پشتیبانی"}</strong>
      <p style={{ whiteSpace: "pre-wrap" }}>{item.text}</p>
    </li>)}</ol> : null}
    <form onSubmit={send}>
      <label>نوع درخواست
        <select value={topic} disabled={busy} onChange={event => { setTopic(event.target.value); setSendKey(""); }}>
          <option value="">پشتیبانی و پیگیری</option>
          {serviceTopics.map(item => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label>
        پیام شما
        <textarea required minLength={2} maxLength={1960} rows={4}
          disabled={busy} value={text} onChange={event => {setText(event.target.value); setSendKey("");}} />
      </label>
      <button className={styles.navItem} aria-busy={busy} disabled={busy || loading || text.trim().length < 2} type="submit">
        {busy ? "در حال ارسال…" : "ارسال پیام"}
      </button>
    </form>
  </section>;
}

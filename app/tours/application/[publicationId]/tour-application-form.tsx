"use client";

import { CouponEntry, type Coupon } from "@/components/coupon-entry";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { PassengerDateField } from "@/components/passenger-date-field";
import { createSubmissionKey } from "@/lib/submission-key";
import { maxTourRooms, maxTourTravelers, tourAmount, type TourApplication, type TourOffer, type TourQuote } from "@/lib/avina-tour-application";
import { persianDate } from "../../tour-model";
import styles from "@/app/flights/[id]/passengers/passengers.module.css";

const travelerFields = ["first_name", "last_name", "gender", "nationality", "birth_date", "document_type",
  "document_number", "latin_first_name", "latin_last_name", "expiry"];
const number = (value: number) => value.toLocaleString("fa-IR");

export function TourApplicationForm({ offer, buyer }: { offer: TourOffer; buyer: { name: string; phone: string; address: string; postalCode: string } }) {
  const router = useRouter();
  const [travelerCount, setTravelerCount] = useState(1);
  const [roomCount, setRoomCount] = useState(1);
  const [passports, setPassports] = useState<Record<number, boolean>>({});
  const [quote, setQuote] = useState<(TourQuote & { quoteToken: string; coupon?:Coupon }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const form=useRef<HTMLFormElement>(null);
  const pending = useRef(false);
  const keyRef = useRef("");
  const travelers = Array.from({ length: travelerCount }, (_, index) => index);
  const rooms = Array.from({ length: roomCount }, (_, index) => index);

  function selection(element:HTMLFormElement,code?:string) {
    const data = new FormData(element);
    const value = (key: string) => String(data.get(key) || "").trim();
    return { ...(code?{couponCode:code}:{}), publicationId: offer.publicationId,
      passengers: travelers.map(index => Object.fromEntries(travelerFields.map(field => {
        const entered = value(`${field}_${index}`);
        return [field, field.startsWith("latin_") ? entered.toUpperCase() : entered];
      }))),
      rooms: rooms.map(index => ({ roomId: value(`room_${index}`), passengerIndexes: travelers.filter(i => value(`room_choice_${i}`) === String(index)) })),
    };
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const payload = selection(event.currentTarget,quote?.coupon?.code);
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (quote) keyRef.current ||= createSubmissionKey();
      const response = await fetch(`/api/tours/avina-application/${quote ? "confirm" : "review"}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(quote ? { ...payload, key: keyRef.current, quoteToken: quote.quoteToken } : payload),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) setQuote(null);
        throw new Error(result.detail || "ثبت اطلاعات تور انجام نشد.");
      }
      if (!quote) setQuote(result);
      else router.push(`/dashboard/avina-tours/${(result as TourApplication).id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "پاسخ درخواست کامل نشد.");
    } finally { pending.current = false; setBusy(false); }
  }

  return <div className={styles.page}>
    <Link className={styles.back} href="/tours">بازگشت به تورها</Link>
    <header className={styles.heading}><h1>{offer.title}</h1>
      <p>{offer.origin} به {offer.destination} · {persianDate(offer.startsOn)} تا {persianDate(offer.endsOn)}</p></header>
    <section className={styles.person}><h2>اطلاعات خریدار</h2>
      <dl className={styles.grid}><div><dt>نام و نام خانوادگی</dt><dd>{buyer.name}</dd></div>
        <div><dt>شماره همراه</dt><dd><bdi>{buyer.phone}</bdi></dd></div><div><dt>نشانی</dt><dd>{buyer.address}</dd></div>
        <div><dt>کد پستی</dt><dd><bdi>{buyer.postalCode}</bdi></dd></div></dl><Link href="/account">ویرایش اطلاعات حساب</Link></section>
    <form ref={form} className={styles.form} onSubmit={submit} onChange={() => setQuote(null)}>
      <fieldset className={styles.formFields} disabled={busy}>
        <fieldset className={styles.person}>
          <legend>اتاق و تعداد مسافران</legend>
          <div className={styles.grid}>
            <label>مسافران<select value={travelerCount} onChange={event => {
              const count = Number(event.target.value);
              setTravelerCount(count);
              setRoomCount(value => Math.min(value, count));
            }}>{Array.from({ length: maxTourTravelers }, (_, i) => <option key={i + 1} value={i + 1}>{number(i + 1)}</option>)}</select></label>
            <label>اتاق‌ها<select value={roomCount} onChange={event => setRoomCount(Number(event.target.value))}>
              {Array.from({ length: Math.min(travelerCount, maxTourRooms) }, (_, i) => <option key={i + 1} value={i + 1}>{number(i + 1)}</option>)}</select></label>
            {rooms.map(index => <label key={index}>اتاق {number(index + 1)}<select name={`room_${index}`} defaultValue="" required>
              <option value="">انتخاب کنید</option>{offer.rooms.map(room => <option key={room.id} value={room.id}>{[room.hotel, room.room,
                `${number(room.adults)} بزرگسال`, ...room.childAges.map(([min, max]) => `کودک ${number(min)} تا کمتر از ${number(max)} سال`), room.board,
                room.prices.map(tourAmount).join(" + ")].filter(Boolean).join(" · ")}</option>)}</select></label>)}
          </div>
        </fieldset>
        {travelers.map(index => {
          const passport = offer.international || passports[index];
          return <fieldset className={styles.person} key={index}>
            <legend>مسافر {number(index + 1)}</legend>
            <div className={styles.grid}>
              <label>نام<input name={`first_name_${index}`} required maxLength={100} autoComplete="off" /></label>
              <label>نام خانوادگی<input name={`last_name_${index}`} required maxLength={100} autoComplete="off" /></label>
              <PassengerDateField name={`birth_date_${index}`} id={`tour-birth-${index}`} disabled={busy} />
              <label>جنسیت<select name={`gender_${index}`} defaultValue="" required><option value="">انتخاب کنید</option><option value="male">مرد</option><option value="female">زن</option></select></label>
              <label>ملیت (کد کشور)<input name={`nationality_${index}`} defaultValue="IR" pattern="[A-Za-z]{2}" maxLength={2} required dir="ltr"
                onChange={event => { if (event.target.value.toUpperCase() !== "IR") setPassports(before => ({ ...before, [index]: true })); }} /></label>
              <label>اتاق<select name={`room_choice_${index}`} required defaultValue="0">{rooms.map(room => <option key={room} value={room}>اتاق {number(room + 1)}</option>)}</select></label>
              <label>نوع مدرک<select name={`document_type_${index}`} value={passport ? "passport" : "national_id"}
                onChange={event => setPassports(before => ({ ...before, [index]: event.target.value === "passport" }))}>
                {!offer.international && <option value="national_id">کد ملی ایران</option>}<option value="passport">گذرنامه</option></select></label>
              <label>{passport ? "شماره گذرنامه" : "کد ملی"}<input key={String(passport)} name={`document_number_${index}`} dir="ltr" required maxLength={20} autoComplete="off" /></label>
              {passport && <>
                <label>نام لاتین مطابق گذرنامه<input name={`latin_first_name_${index}`} maxLength={100} dir="ltr" required style={{ textTransform: "uppercase" }} /></label>
                <label>نام خانوادگی لاتین مطابق گذرنامه<input name={`latin_last_name_${index}`} maxLength={100} dir="ltr" required style={{ textTransform: "uppercase" }} /></label>
                <PassengerDateField name={`expiry_${index}`} id={`tour-expiry-${index}`} expiry disabled={busy} />
              </>}
            </div>
          </fieldset>;
        })}
        {quote && <section className={styles.success} aria-label="مرور درخواست">
          <h2>مرور درخواست تور</h2><p>{number(quote.passengerCount)} مسافر · {number(quote.roomCount)} اتاق</p>
          <ul>{quote.rooms.map((room, index) => <li key={`${room.id}-${index}`}>{room.hotel} · {room.room} · {room.prices.map(tourAmount).join(" + ")}</li>)}</ul>
          <p><strong>مبلغ برآوردشده</strong> {quote.totals.map(tourAmount).join(" + ")}</p>
          {quote.totals.every(t=>t.currency==="IRR") && <CouponEntry applied={quote.coupon} busy={busy} change={async code=>{
            if(!form.current || pending.current)return;
            pending.current=true;setBusy(true);setError("");
            try {
              const res=await fetch("/api/tours/avina-application/review",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(selection(form.current,code))});
              const result=await res.json();
              if(!res.ok)throw Error(result.detail||"بررسی تخفیف انجام نشد.");
              keyRef.current="";setQuote(result);
            }finally{pending.current=false;setBusy(false)}
          }}/>}
          <p>هنگام ثبت پیش‌فاکتور، هویت مسافران در آوینا بررسی می‌شود.</p>
        </section>}
        {error && <p role="alert">{error}</p>}
        <button className={styles.primary} disabled={busy}>{busy ? "در حال بررسی…" : quote ? "تأیید و ثبت درخواست" : "مرور اطلاعات و نرخ تور"}</button>
        <Link href="/dashboard/avina-tours">پیگیری درخواست‌های تور</Link>
      </fieldset>
    </form>
  </div>;
}

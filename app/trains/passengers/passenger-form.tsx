"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PaymentModeChoice, type PaymentMode } from "@/components/payment-mode-choice";
import { checkoutPath } from "@/lib/checkout-path";
import { createSubmissionKey } from "@/lib/submission-key";
import { useRef, useState } from "react";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { BirthDatePicker } from "@/app/account/birth-date-picker";
import {
  calendarDate,
  dateString,
  storedBirthDate,
} from "@/app/account/birth-date-calendar";
import {
  countKeys,
  countLabels,
  countTotal,
  displayDate,
  fa,
  money,
  type Counts,
  type Journey,
  type Offer,
} from "../train-model";
import { TrainDetails, PriceSummary } from "../train-details";
import s from "../trains.module.css";
type Person = {
  first_name: string;
  last_name: string;
  birth_date: string;
  gender: string;
  nationality: string;
  document_type: string;
  document_number: string;
  expiry: string;
  latin_first_name: string;
  latin_last_name: string;
};
const emptyPerson = (): Person => ({
  first_name: "",
  last_name: "",
  birth_date: "",
  gender: "",
  nationality: "IR",
  document_type: "national_id",
  document_number: "",
  expiry: "",
  latin_first_name: "",
  latin_last_name: "",
});
export function TrainPassengerForm({
  offers,
  counts,
  privateCompartment,
  months,
  back,
  query,
  today,
  ready,
  signedIn,
}: {
  offers: Offer[];
  counts: Counts;
  privateCompartment: boolean;
  months: number;
  back: string;
  query: Record<string, string>;
  today: string;
  ready: boolean;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [paymentMode,setPaymentMode] = useState<PaymentMode>("installments");
  const cash = paymentMode === "cash";
  const { run, show, pending: checking } = usePurchaseGuard();
  const [people, setPeople] = useState(() =>
      Array.from({ length: countTotal(counts) }, emptyPerson),
    ),
    [extras, setExtras] = useState<Record<string, string[]>>({}),
    [journey, setJourney] = useState<Journey | null>(null),
    [detail, setDetail] = useState<Offer | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [success, setSuccess] = useState(false);
  const form = useRef<HTMLFormElement>(null),
    key = useRef("");
  const types = countKeys.flatMap((k) =>
    Array.from({ length: counts[k] }, () => k),
  );
  const ownUrl = `/trains/passengers?${new URLSearchParams(query)}`;
  const accountUrl = `/account?returnTo=${encodeURIComponent(ownUrl)}`;
  function update(index: number, patch: Partial<Person>) {
    setPeople((rows) =>
      rows.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    );
    setJourney(null);
  }
  function payload() {
    return {
      legs: offers.map((o) => o.id),
      counts,
      private: privateCompartment,
      months,
      extras,
      birth_dates: people.map((p) => p.birth_date),
    };
  }
  async function review() {
    if (!form.current?.reportValidity()) return;
    if (people.some((p) => !p.birth_date)) {
      setError("تاریخ تولد تمام مسافران را وارد کنید.");
      return;
    }
    await run(reviewEligible, { returnTo: ownUrl });
  }
  async function reviewEligible() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/trains/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload()),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.detail || "بررسی قیمت کامل نشد.");
      setJourney(result as Journey);
    } catch (e) {
      setJourney(null);
      setError(e instanceof Error ? e.message : "خطا در بررسی سفر");
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    await run(submitEligible, { returnTo: ownUrl });
  }
  async function submitEligible() {
    if (busy || !journey) return;
    setBusy(true);
    setError("");
    try {
      key.current ||= createSubmissionKey();
      const response = await fetch("/api/trains/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload(),
          passengers: people,
          accepted_fingerprint: journey.fingerprint,
          submission_key: key.current,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 401) show({ status: "unauthenticated" }, ownUrl);
        else if (result.code === "PROFILE_REQUIRED") show({ status: "incomplete", missing: [] }, ownUrl);
        if (response.status === 409) setJourney(null);
        throw new Error(result.detail || "ثبت درخواست کامل نشد.");
      }
      const next = checkoutPath(result.id, paymentMode);
      setSuccess(true);
      router.push(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در ثبت درخواست");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={`${s.page} ${s.passengerPage}`}>
      <div className={s.container}>
        <Link className={s.backLink} href={back}>
          → بازگشت به انتخاب قطار
        </Link>
        <span className={s.eyebrow}>۳ · مشخصات هم‌سفرها</span>
        <h1>یک قدم تا درخواست سفرت</h1>
        <p className={s.note}>
          اطلاعات را مطابق مدرک هویتی وارد کن. تاریخ تولد در هر دو مسیر بررسی
          می‌شود. دورهٔ انتخابی شما: {fa(months)} ماهه.
        </p>
        {success ? (
          <section className={s.success} role="status">
            <h2>درخواست سفر ثبت شد</h2>
            <p>
              کارشناس شرایط و ظرفیت را بررسی می‌کند. این مرحله رزرو یا صدور قطعی
              نیست.
            </p>
            <Link href="/dashboard/requests">مشاهده و پیگیری درخواست‌ها</Link>
          </section>
        ) : (
          <div className={s.passengerLayout}>
            <form
              ref={form}
              className={s.passengerForm}
              onSubmit={(e) => {
                e.preventDefault();
                void review();
              }}
            >
              {!ready && (
                <div className={s.notice}>
                  <p>
                    پیش از ثبت درخواست، وارد حساب شو و اطلاعات پروفایل را کامل
                    کن.
                  </p>
                  <Link
                    href={
                      signedIn
                        ? accountUrl
                        : `/login?next=${encodeURIComponent(accountUrl)}`
                    }
                  >
                    ورود و تکمیل اطلاعات حساب
                  </Link>
                  <p>انتخاب مسیر و مسافران در پیوند بازگشت حفظ می‌شود.</p>
                </div>
              )}
              {people.map((person, index) => (
                <fieldset key={index}>
                  <legend>
                    مسافر {fa(index + 1)} · {countLabels[types[index]]}
                  </legend>
                  <div className={s.passengerGrid}>
                    <label>
                      نام
                      <input
                        required
                        autoComplete="off"
                        maxLength={100}
                        value={person.first_name}
                        onChange={(e) =>
                          update(index, { first_name: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      نام خانوادگی
                      <input
                        required
                        autoComplete="off"
                        maxLength={100}
                        value={person.last_name}
                        onChange={(e) =>
                          update(index, { last_name: e.target.value })
                        }
                      />
                    </label>
                    <div>
                      <span className={s.note} id={`birth-${index}`}>
                        تاریخ تولد مسافر {fa(index + 1)}
                      </span>
                      <BirthDatePicker
                        id={`train-birth-${index}`}
                        labelId={`birth-${index}`}
                        value={
                          person.birth_date
                            ? dateString(
                                calendarDate(
                                  new Date(`${person.birth_date}T12:00:00Z`),
                                  "persian",
                                ),
                              )
                            : ""
                        }
                        onChange={(value) => {
                          const date = storedBirthDate(value);
                          update(index, {
                            birth_date: date
                              ? date.toISOString().slice(0, 10)
                              : "",
                          });
                        }}
                        today={today}
                        disabled={busy || checking}
                        invalid={false}
                        describedBy={`birth-${index}`}
                      />
                    </div>
                    <label>
                      جنسیت
                      <select
                        required
                        value={person.gender}
                        onChange={(e) =>
                          update(index, { gender: e.target.value })
                        }
                      >
                        <option value="">انتخاب کنید</option>
                        <option value="female">زن</option>
                        <option value="male">مرد</option>
                      </select>
                    </label>
                    <label>
                      ملیت (کد دوحرفی)
                      <input
                        required
                        pattern="[A-Za-z]{2}"
                        maxLength={2}
                        value={person.nationality}
                        onChange={(e) =>
                          update(index, {
                            nationality: e.target.value.toUpperCase(),
                            document_type:
                              e.target.value.toUpperCase() === "IR"
                                ? person.document_type
                                : "passport",
                          })
                        }
                      />
                      <small className={s.note}>
                        IR ایران، AF افغانستان، IQ عراق
                      </small>
                    </label>
                    <label>
                      نوع مدرک
                      <select
                        value={person.document_type}
                        onChange={(e) =>
                          update(index, { document_type: e.target.value })
                        }
                      >
                        {person.nationality === "IR" && (
                          <option value="national_id">کد ملی</option>
                        )}
                        <option value="passport">گذرنامه</option>
                      </select>
                    </label>
                    <label>
                      {person.document_type === "national_id"
                        ? "کد ملی"
                        : "شماره گذرنامه"}
                      <input
                        required
                        dir="ltr"
                        maxLength={20}
                        autoComplete="off"
                        value={person.document_number}
                        onChange={(e) =>
                          update(index, { document_number: e.target.value })
                        }
                      />
                    </label>
                    {person.document_type === "passport" && (
                      <>
                        <label>
                          نام لاتین
                          <input
                            required
                            dir="ltr"
                            maxLength={100}
                            value={person.latin_first_name}
                            onChange={(e) =>
                              update(index, {
                                latin_first_name: e.target.value,
                              })
                            }
                          />
                        </label>
                        <label>
                          نام خانوادگی لاتین
                          <input
                            required
                            dir="ltr"
                            maxLength={100}
                            value={person.latin_last_name}
                            onChange={(e) =>
                              update(index, { latin_last_name: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          انقضای گذرنامه
                          <input
                            required
                            type="date"
                            min={offers[offers.length - 1].arrival_date}
                            value={person.expiry}
                            onChange={(e) =>
                              update(index, { expiry: e.target.value })
                            }
                          />
                        </label>
                      </>
                    )}
                  </div>
                </fieldset>
              ))}
              {offers.some((o) => o.extras?.length) && (
                <fieldset>
                  <legend>خدمات جانبی اختیاری</legend>
                  {offers.map((o, i) => (
                    <div className={s.extras} key={o.id}>
                      {o.extras?.length > 0 && <h3>{i ? "برگشت" : "رفت"}</h3>}
                      {o.extras?.map((extra) => (
                        <label key={extra.code}>
                          <input
                            type="checkbox"
                            checked={
                              extras[o.id]?.includes(extra.code) || false
                            }
                            onChange={(e) => {
                              setExtras((old) => ({
                                ...old,
                                [o.id]: e.target.checked
                                  ? [...(old[o.id] || []), extra.code]
                                  : (old[o.id] || []).filter(
                                      (c) => c !== extra.code,
                                    ),
                              }));
                              setJourney(null);
                            }}
                          />
                          <span>
                            {extra.title} · {money(extra.amount)} برای کل
                            درخواست در این مسیر
                            <small className={s.note}>
                              {" "}
                              ·{" "}
                              {extra.payment === "installments"
                                ? "مشمول اقساط"
                                : "پرداخت کامل همراه پیش‌پرداخت"}
                              <br />
                              {extra.conditions}
                            </small>
                          </span>
                        </label>
                      ))}
                    </div>
                  ))}
                </fieldset>
              )}
              {error && (
                <p className={s.error} role="alert">
                  {error}
                </p>
              )}
              {journey && (
                <section aria-live="polite">
                  <h2>خلاصهٔ بررسی‌شده سفر</h2>
                  {journey.legs.map((leg, i) => (
                    <p className={s.note} key={leg.offer.id}>
                      {i ? "برگشت" : "رفت"}: {fa(leg.counts.adults)} بزرگسال،{" "}
                      {fa(leg.counts.children)} کودک،{" "}
                      {fa(leg.counts.infants + leg.counts.infant_seats)} نوزاد ·{" "}
                      {fa(leg.seats)} جایگاه
                      {privateCompartment
                        ? ` · ${fa(leg.compartments)} کوپه دربست`
                        : ""}
                    </p>
                  ))}
                  {journey.quote ? (cash ? <div className={s.notice}><strong>پرداخت نقدی: {money(journey.quote.principal + journey.quote.upfront_extras)}</strong><p>پرداخت کامل؛ بدون سود و چک</p></div> : <PriceSummary
                      quote={journey.quote} interestBps={journey.legs[0]?.offer.interest_bps}
                      label={`جمع کل ${fa(people.length)} مسافر، ${fa(offers.length)} مسیر و خدمات انتخاب‌شده`}
                    />
                  ) : (
                    <p className={s.notice}>
                      این سفر نیازمند استعلام قیمت یا قواعد است. درخواست بدون
                      قیمت قطعی برای بررسی ارسال می‌شود.
                    </p>
                  )}
                  <p className={s.note}>
                    ثبت درخواست به معنی پرداخت، تضمین هم‌کوپه بودن یا صدور بلیط
                    نیست.
                  </p>
                </section>
              )}
              <div className={s.submitActions}>
                <button type="submit" className={s.secondary} disabled={busy || checking}>
                  {busy ? "در حال بررسی…" : "بررسی قیمت و شرایط"}
                </button>
                {journey && (
                  <button
                    type="button"
                    className={s.primary}
                    disabled={busy || checking || !ready}
                    onClick={() => void submit()}
                  >
                    تأیید و ثبت درخواست سفر
                  </button>
                )}
              </div>
            </form>
            <aside className={s.passengerAside}><PaymentModeChoice value={paymentMode} onChange={setPaymentMode} disabled={busy || checking}/>
              <h2>انتخاب تو</h2>
              {offers.map((o, i) => (
                <section key={o.id}>
                  <h3>
                    {i ? "برگشت" : "رفت"} · {o.origin.city} ←{" "}
                    {o.destination.city}
                  </h3>
                  <p className={s.note}>
                    {o.vehicle.title} · {o.carrier.title}
                    <br />
                    {displayDate(o.departure)} · {o.time}
                    <br />
                    {privateCompartment ? "درخواست کوپه دربست" : "جایگاه مسافر"}
                  </p>
                  <button
                    className={s.textButton}
                    type="button"
                    onClick={() => setDetail(o)}
                  >
                    جزئیات و شرایط این قطار
                  </button>
                </section>
              ))}
              <p className={s.note}>
                {fa(people.length)} مسافر · {cash ? "پرداخت کامل نقدی" : `پیش‌پرداخت و ${fa(months)} قسط`}
                <br />
                قیمت و قواعد در لحظه ثبت دوباره بررسی می‌شوند.
              </p>
            </aside>
          </div>
        )}
      </div>
      {detail && (
        <TrainDetails offer={detail} onClose={() => setDetail(null)} />
      )}
    </div>
  );
}

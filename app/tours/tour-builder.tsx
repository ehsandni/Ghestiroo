"use client";
import { DesktopTourBuilder } from "./desktop-tour-builder";
import { RequestedTourRooms } from "./requested-tour-rooms";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { MobileHotelPackage } from "./mobile-hotel-package";
import { readTourRooms, roomPreferenceQuery } from "@/lib/tour-search-rooms";

import Link from "next/link";
import { HotelPaymentDialog } from "./hotel-payment-dialog";
import layout from "./hotel-packages.module.css";
import { DepositAmount } from "@/components/deposit-amount";
import { usePaymentChoice, useTourPaymentPeriod } from "@/components/payment-choice";
import { TomanEquivalent } from "@/components/toman-equivalent";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PaymentModeChoice, type PaymentMode } from "@/components/payment-mode-choice";
import { checkoutPath } from "@/lib/checkout-path";
import { createSubmissionKey } from "@/lib/submission-key";
import { PurchaseButton } from "@/app/account/purchase-button";
import type { TourConfiguration, TourQuote, TourSelection, TourRequestPayload } from "@/lib/tour-configuration";
import { boards, media, money, normalizePersian, persianDate, transports, type Query, type TourItem } from "./tour-model";
import { TourPhoto } from "./tour-interactions";
import { selectionFor, selectionQuery } from "./tour-selection";
import styles from "./tour-detail.module.css";

const place = (value: string, fallback: string) => (value || fallback).split(/[—(]/)[0].trim();
function availability(option: { availability: string; capacity: number | null }) {
  return option.availability === "on_request" || option.capacity === null ? "ظرفیت با استعلام" : `${option.capacity.toLocaleString("fa-IR")} نفر ظرفیت`;
}

function PhoneTourBuilder({ configuration: config, tour, initial }: { configuration: Extract<TourConfiguration, { mode: "configurable" }>; tour: TourItem; initial: Query }) {
  const [showPayment,setShowPayment]=useState(Boolean(initial.hotel));
  const phone = usePhoneLayout();
  const router = useRouter();
  const pathname = usePathname();
  const [paymentMode,setPaymentMode] = useState<PaymentMode>(initial.payment_mode === "cash" ? "cash" : "installments");
  const cash = paymentMode === "cash";
  const [,remember] = usePaymentChoice();
  const [amountValid,setAmountValid] = useState(true);
  const [selection, setSelection] = useState(() => selectionFor(config, initial));
  useTourPaymentPeriod(config.months, initial.months, months => setSelection(current => ({ ...current, months })));
  const [quote, setQuote] = useState<{ key: string; value: TourQuote } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [hotelSearch, setHotelSearch] = useState("");
  const [stars, setStars] = useState("");
  const [accepted, setAccepted] = useState("");
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState("");
  const submissionKey = useRef("");
  const query = selectionQuery(selection);
  const currentQuote = quote?.key === query ? quote.value : null;
  const requestedRooms = readTourRooms(initial.tour_rooms, Number(initial.travelers));
  const returnTo = `${pathname}?${query}&payment_mode=${paymentMode}${roomPreferenceQuery(requestedRooms,selection.travelers)}#choose-tour`;
  const availableFor = (option: { availability: string; capacity: number | null }) => option.capacity === null || option.capacity >= selection.travelers;
  const departures = config.departures.filter(availableFor);
  const travelOptions = config.transports.filter(t => t.departure_id === selection.departure && availableFor(t));
  const hotelOptions = config.hotels.filter(h => h.departure_id === selection.departure && (!h.transport_id || h.transport_id === selection.transport) && availableFor(h));
  const visibleHotels = hotelOptions.filter(h => (!stars || String(h.stars) === stars) && normalizePersian(`${h.title} ${h.room}`).includes(normalizePersian(hotelSearch)));
  const departure = config.departures.find(d => d.id === selection.departure);

  function change(values: Partial<TourSelection>) {
    const priceChanged = ["departure","transport","hotel","travelers"].some(key=>key in values);
    if(priceChanged) values={...values,deposit_amount:undefined};
    const next = selectionFor(config, Object.fromEntries(Object.entries({ ...selection, ...values }).map(([key, value]) => [key, String(value)])));
    setSelection(next); setRevision(value => value + 1); setAccepted(""); setError(""); if(priceChanged) setQuote(null); setAmountValid(true); setLoading(false); submissionKey.current = "";
    if (values.departure || values.transport) { setHotelSearch(""); setStars(""); }

    window.history.replaceState(null, "", `${pathname}?${selectionQuery(next)}&payment_mode=${paymentMode}#choose-tour`);
  }

  useEffect(() => {
    function restore() {
      const params = new URLSearchParams(window.location.search);
      setPaymentMode(params.get("payment_mode") === "cash" ? "cash" : "installments");
      setSelection(selectionFor(config, Object.fromEntries(params)));
      setQuote(null); setAccepted(""); setError(""); submissionKey.current = "";
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [config]);

  useEffect(() => {
    if (!selection.departure || !selection.transport || !selection.hotel || success) { setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true); setError(""); setAccepted("");
    fetch(`/api/tours/${encodeURIComponent(config.id)}/quote?${query}`, { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "قیمت این ترکیب در دسترس نیست.");
        if (data.version !== config.version || data.currency !== config.currency) throw new Error("اطلاعات این تور به‌روز شده است؛ آخرین گزینه‌ها را دریافت کن.");
        if (data.tour_id !== config.id || data.departure?.id !== selection.departure || data.transport?.id !== selection.transport || data.hotel?.id !== selection.hotel || data.travelers !== selection.travelers || data.installment_months !== selection.months || typeof data.fingerprint !== "string") throw new Error("پاسخ قیمت معتبر نیست؛ دوباره تلاش کن.");
        if (!controller.signal.aborted) setQuote({ key: query, value: data as TourQuote });
      }).catch(reason => { if (!controller.signal.aborted) { setQuote(null); setError(reason instanceof Error ? reason.message : "دریافت قیمت کامل نشد."); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [config.id, config.version, config.currency, query, selection.departure, selection.transport, selection.hotel, selection.months, selection.travelers, revision, success]);

  async function submit() {
    if (!currentQuote || accepted !== currentQuote.fingerprint || (!cash && !amountValid) || sending || success) return;
    setSending(true); setError("");
    try {
      submissionKey.current ||= createSubmissionKey();
      const payload: TourRequestPayload = { tour_id: config.id, departure_id: selection.departure, transport_id: selection.transport, hotel_option_id: selection.hotel,
        installment_months: selection.months, travelers: selection.travelers, deposit_percent: selection.deposit_percent, deposit_amount:selection.deposit_amount, accepted_fingerprint: currentQuote.fingerprint, submission_key: submissionKey.current };
      const response = await fetch("/api/tours/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) {
        if ([409, 410].includes(response.status)) { setQuote(null); setAccepted(""); submissionKey.current = ""; }
        throw new Error(typeof data.detail === "string" ? data.detail : "ثبت درخواست کامل نشد؛ دوباره تلاش کن.");
      }
      if (data.ok !== true || typeof data.id !== "string" || !data.id) throw new Error("تأیید ثبت دریافت نشد؛ دوباره تلاش کن.");
      remember({months:selection.months,amount:currentQuote.settlement?.down_payment,cash:currentQuote.settlement?.cash});
      const next = checkoutPath(data.id, paymentMode);
      setSuccess(data.id);
      router.push(next);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "ارتباط کامل نشد؛ انتخاب‌ها حفظ شده‌اند."); }
    finally { setSending(false); }
  }

  return <div className={layout.builder}>
    <div className={styles.choices}>
      <ol className={styles.journeySteps} aria-label="مسیر خرید تور">{["انتخاب سفر", "تأیید ظرفیت", "مسافران و پرداخت", "تأیید و صدور"].map((label, i) => <li key={label} data-active={i === 0}><span>{(i + 1).toLocaleString("fa-IR")}</span>{label}</li>)}</ol>
      <div className={styles.chooseHeading}><div><span className={styles.eyebrow}>سفر، به انتخاب تو</span><h2>سفرت را انتخاب کن</h2><p>تاریخ، پرواز و هتل را انتخاب کن. پس از بررسی ظرفیت، خریدت را تکمیل می‌کنی.</p></div>

      </div>
      <fieldset className={styles.panel} disabled={sending || !!success}>
        <legend>۱. تاریخ حرکت</legend><p className={styles.hint}>هر نوبت، رفت‌وبرگشت و اقامت مخصوص خود را دارد.</p>
        <div className={styles.dates}>{departures.map(d => <label className={styles.dateOption} key={d.id} data-selected={selection.departure === d.id}>
          <input type="radio" name="departure" value={d.id} checked={selection.departure === d.id} onChange={() => change({ departure: d.id, transport: "", hotel: "" })} />
          <strong>{persianDate(d.date)}</strong><span>تا {persianDate(d.return_date)}</span><small>{availability(d)}</small>
        </label>)}</div>
        {!departures.length && <p className={styles.notice}>نوبت قابل انتخاب برای این تعداد مسافر ثبت نشده است. برای بررسی زمان سفر با کارشناس در ارتباط باش.</p>}
      </fieldset>
      <fieldset className={styles.panel} disabled={sending || !!success || !selection.departure}>
        <legend>۲. رفت‌وبرگشت</legend><p className={styles.hint}>مبلغ هر گزینه برای رفت و برگشتِ یک نفر است.</p>
        <div className={styles.transportList}>{travelOptions.map(t => <label key={t.id} className={styles.transportOption} data-selected={selection.transport === t.id}>
          <div className={styles.optionHeading}><input type="radio" name="transport" value={t.id} checked={selection.transport === t.id} onChange={() => change({ transport: t.id, hotel: "" })} /><strong>{t.title}</strong><span className={styles.tag}>{transports[t.transport]}</span></div>
          <div className={styles.legs}><div><span className={styles.legBadge}>رفت</span><div><strong>{place(tour.origin, "مبدأ")} <span aria-hidden="true">←</span> {place(tour.destination, "مقصد")}</strong><small>{t.carrier}{t.outbound_number && ` · ${t.outbound_number}`}</small></div><div className={styles.time}><b>{t.outbound_time || "—"}</b><small>{t.outbound_arrival_time && `رسیدن ${t.outbound_arrival_time}`}</small></div></div>
            <div><span className={styles.legBadge}>برگشت</span><div><strong>{place(tour.destination, "مقصد")} <span aria-hidden="true">←</span> {place(tour.origin, "مبدأ")}</strong><small>{t.return_carrier || t.carrier}{t.return_number && ` · ${t.return_number}`}</small></div><div className={styles.time}><b>{t.return_time || "—"}</b><small>{t.return_arrival_time && `رسیدن ${t.return_arrival_time}`}</small></div></div></div>
          <div className={styles.optionFooter}><small>{availability(t)}</small><strong>{money(t.amount, config.currency)}<TomanEquivalent amount={t.amount} currency={config.currency} rate={currentQuote?.exchange?.rate} /></strong></div>
        </label>)}</div>
        {selection.departure && !travelOptions.length && <p className={styles.notice}>رفت‌وبرگشت قابل انتخاب برای این نوبت ثبت نشده است.</p>}
      </fieldset>
      <fieldset id="tour-hotels" className={styles.panel} disabled={sending || !!success || !selection.transport}>
        <legend>۳. هتل و اتاق</legend><p className={styles.hint}>{selection.transport ? "مبلغ اقامت برای هر نفر و تمام شب‌های درج‌شده است." : "ابتدا گزینهٔ رفت‌وبرگشت را انتخاب کن."}</p>
        {selection.transport && <div className={layout.columns}><aside className={layout.filters}><h3>فیلتر هتل‌ها</h3><label>جست‌وجوی هتل<input type="search" value={hotelSearch} onChange={e => setHotelSearch(e.target.value)} placeholder="نام هتل یا اتاق" /></label><label>درجه هتل<select value={stars} onChange={e => setStars(e.target.value)}><option value="">همه هتل‌ها</option>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n.toLocaleString("fa-IR")} ستاره</option>)}</select></label></aside><div>
          <div data-tour-hotel-list className={styles.hotelList}>{visibleHotels.map(h => phone ?
            <MobileHotelPackage key={h.id} stays={[h]} selected={selection.hotel === h.id} disabled={sending || !!success}
              onSelect={() => {change({hotel:h.id});setShowPayment(true);}}>
              <dl><div><dt>{availability(h)}</dt><dd>{money(h.amount, config.currency)}<TomanEquivalent amount={h.amount} currency={config.currency} rate={currentQuote?.exchange?.rate} /></dd></div></dl>
            </MobileHotelPackage> : <article key={h.id} className={styles.hotelOption} data-selected={selection.hotel === h.id}>
            <div className={styles.hotelPhoto}><TourPhoto src={media(h.image)} alt={h.title} /></div><div className={styles.hotelCopy}><div className={styles.optionHeading}><strong><bdi>{h.title}</bdi></strong></div>
              {h.stars > 0 && <span className={styles.hotelStars}>{h.stars.toLocaleString("fa-IR")} ستاره <span aria-hidden="true">✧</span></span>}<p>{h.room} · {boards[h.board] || h.board} · {h.nights.toLocaleString("fa-IR")} شب</p><div className={styles.optionFooter}><small>{availability(h)}</small><strong>{money(h.amount, config.currency)}<TomanEquivalent amount={h.amount} currency={config.currency} rate={currentQuote?.exchange?.rate} /></strong></div></div>
          <button className={layout.cta} type="button" onClick={()=>{change({hotel:h.id});setShowPayment(true);}}>خرید</button></article>)}</div>
          {!visibleHotels.length && <p className={styles.notice}>{hotelOptions.length ? "هتلی مطابق این فیلتر پیدا نشد." : "اقامت قابل انتخاب برای این رفت‌وبرگشت ثبت نشده است."}</p>}
        </div></div>}
      </fieldset>
      <noscript>برای انتخاب گزینه‌ها و محاسبه قیمت، جاوااسکریپت مرورگر را فعال کن یا با پشتیبانی در ارتباط باش.</noscript>
    </div>
    {showPayment && selection.hotel && <HotelPaymentDialog title={hotelOptions.find(h=>h.id===selection.hotel)?.title || "هتل تور"} onClose={()=>setShowPayment(false)} busy={sending}>
      <RequestedTourRooms rooms={requestedRooms} selected={selection.travelers}/>
      <div className={layout.counter}><span>تعداد مسافران</span><button type="button" aria-label="افزایش تعداد مسافران" disabled={sending || selection.travelers>=Math.min(9,departure?.capacity??9,travelOptions.find(t=>t.id===selection.transport)?.capacity??9,hotelOptions.find(h=>h.id===selection.hotel)?.capacity??9)} onClick={()=>change({travelers:selection.travelers+1})}>+</button><output>{selection.travelers.toLocaleString("fa-IR")}</output><button type="button" aria-label="کاهش تعداد مسافران" disabled={sending || selection.travelers<=1} onClick={()=>change({travelers:selection.travelers-1})}>−</button></div>
    <aside className={styles.summary} aria-label="خلاصه قیمت تور"><PaymentModeChoice value={paymentMode} onChange={mode=>{setPaymentMode(mode);setAccepted("");}} disabled={sending || !!success}/>
      {!cash&&<fieldset className={styles.installments} disabled={sending || !!success}><legend>۴. برنامه اقساط</legend><div className={styles.months}>{config.months.map(months => <label key={months} data-selected={selection.months === months}><input type="radio" name="months" value={months} checked={selection.months === months} onChange={() => change({ months })} /><b>{months.toLocaleString("fa-IR")}</b><span>ماه</span></label>)}</div>{quote?.value.settlement ? <DepositAmount cash={quote.value.settlement.cash} value={selection.deposit_amount ?? quote.value.settlement.down_payment} onValidityChange={setAmountValid} onChange={amount=>{remember({amount,cash:quote.value.settlement!.cash,months:selection.months});change({deposit_amount:amount});}}/> : <p>پس از انتخاب سفر و تعیین قیمت نقدی، مبلغ پیش‌پرداخت را وارد کنید.</p>}</fieldset>}
      <div className={styles.summaryBody}>
        <h3>خلاصهٔ انتخاب شما</h3><p className={styles.summaryDate}>{departure ? `${persianDate(departure.date)} · ${selection.travelers.toLocaleString("fa-IR")} مسافر` : "تاریخ سفر را انتخاب کن"}</p>
        <div aria-live="polite" aria-busy={loading}>
          {currentQuote ? <div data-testid="tour-quote"><p className={styles.selectedHotel}><bdi>{currentQuote.hotel.title}</bdi> · <bdi>{currentQuote.hotel.room}</bdi></p><p className={styles.hint}>{currentQuote.transport.title}</p>
            <details className={styles.priceDetails}><summary>ریز هزینه‌های سفر</summary><dl className={styles.breakdown}><div><dt>اقامت هر نفر</dt><dd>{money(currentQuote.breakdown.hotel, currentQuote.currency)}</dd></div><div><dt>رفت‌وبرگشت هر نفر</dt><dd>{money(currentQuote.breakdown.transport, currentQuote.currency)}</dd></div>{currentQuote.breakdown.services > 0 && <div><dt>سایر خدمات هر نفر</dt><dd>{money(currentQuote.breakdown.services, currentQuote.currency)}</dd></div>}
              {config.scope === "international" && <div><dt>هزینه ویزای هر نفر</dt><dd>{config.visa.mode === "not_required" ? "نیاز نیست" : config.visa.mode === "included" ? "در خدمات پکیج" : money(currentQuote.breakdown.visa, currentQuote.currency)}</dd></div>}
              <div className={styles.cashTotal}><dt>مبنای قیمت هر نفر</dt><dd>{money(currentQuote.per_person.cash_price, currentQuote.currency)}</dd></div></dl>
            <p className={styles.hint}>{currentQuote.price_basis}</p></details>
            {cash ? <div className={styles.payment}><span>پرداخت کامل نقدی · بدون سود و چک</span><strong>{money(currentQuote.per_person.cash_price * selection.travelers, currentQuote.currency)}</strong>{currentQuote.settlement&&currentQuote.currency!=="IRT"&&<p>{money(currentQuote.settlement.cash,"IRT")}</p>}</div> : <div className={styles.payment}><span>برنامه پرداخت برای {selection.travelers.toLocaleString("fa-IR")} نفر</span><dl><div><dt>پیش‌پرداخت</dt><dd>{money(currentQuote.settlement && currentQuote.exchange ? Math.round(currentQuote.settlement.down_payment / currentQuote.exchange.rate * 100) / 100 : currentQuote.total.down_payment, currentQuote.currency)}{currentQuote.settlement && currentQuote.currency !== "IRT" && <small>{money(currentQuote.settlement.down_payment, "IRT")}</small>}</dd></div><div><dt>هر یک از {selection.months.toLocaleString("fa-IR")} قسط</dt><dd>{money(currentQuote.settlement && currentQuote.exchange ? Math.round(currentQuote.settlement.monthly_installment / currentQuote.exchange.rate * 100) / 100 : currentQuote.total.monthly_installment, currentQuote.currency)}{currentQuote.settlement && currentQuote.currency !== "IRT" && <small>{money(currentQuote.settlement.monthly_installment, "IRT")}</small>}</dd></div></dl><div className={styles.finalTotal}><span>جمع کل اقساطی</span><strong>{money(currentQuote.settlement && currentQuote.exchange ? Math.round(currentQuote.settlement.total / currentQuote.exchange.rate * 100) / 100 : currentQuote.total.price, currentQuote.currency)}{currentQuote.settlement && currentQuote.currency !== "IRT" && <small>{money(currentQuote.settlement.total, "IRT")}</small>}</strong></div></div>}
            <p className={styles.validity}>{currentQuote.currency !== "IRT" && (currentQuote.exchange ? `هر ${currentQuote.currency} = ${money(currentQuote.exchange.rate, "IRT")}؛ نرخ نهایی در تأیید خرید ثبت می‌شود. ` : "نرخ تومانی هنوز ثبت نشده؛ پرداخت تا اعلام نرخ فعال نمی‌شود. ")}اعتبار قیمت تا {persianDate(currentQuote.valid_until)}{currentQuote.availability === "on_request" && " · ظرفیت نیازمند استعلام"}</p>
          </div> : <p className={styles.quoteEmpty}>{loading && selection.hotel ? "در حال محاسبهٔ قیمت این انتخاب…" : "با انتخاب تاریخ، رفت‌وبرگشت و هتل، ریزقیمت و مبلغ اقساط اینجا نمایش داده می‌شود."}</p>}
        </div>
        {error && <div className={styles.error} role="alert"><p>{error}</p><button type="button" onClick={() => { change({deposit_amount:undefined}); setQuote(null); setAccepted(""); setRevision(n => n + 1); router.refresh(); }}>دریافت آخرین قیمت و گزینه‌ها</button></div>}
        {success ? <div className={styles.success} role="status"><strong>درخواست تور ثبت شد</strong><p>انتخاب‌ها برای بررسی به کارشناس ارسال شدند.</p><Link href={`/dashboard/requests#request-${encodeURIComponent(success)}`}>پیگیری درخواست ←</Link></div> : <>
          <label className={styles.accept}><input type="checkbox" disabled={!currentQuote || sending} checked={!!currentQuote && accepted === currentQuote.fingerprint} onChange={e => setAccepted(e.target.checked && currentQuote ? currentQuote.fingerprint : "")} />انتخاب‌های سفر و برآورد پرداخت را بررسی کردم.</label>
          <PurchaseButton className={styles.primary} disabled={!currentQuote || accepted !== currentQuote.fingerprint || (!cash && !amountValid) || sending} returnTo={returnTo} onEligible={submit}>{sending ? "در حال ثبت درخواست…" : "بررسی ظرفیت و ادامه خرید"}</PurchaseButton>
          <p className={styles.hint}>ابتدا ظرفیت توسط مجموعه تأیید می‌شود؛ سپس مشخصات مسافران و پیش‌پرداخت را تکمیل می‌کنی.</p>
        </>}
        <Link className={styles.support} href="/contact">برای انتخاب نیاز به راهنمایی داری؟</Link>
      </div>
    </aside></HotelPaymentDialog>}
  </div>;
}

export function TourBuilder(props: Parameters<typeof PhoneTourBuilder>[0]) {
  const phone = usePhoneLayout();
  return phone ? <PhoneTourBuilder {...props} /> : <DesktopTourBuilder {...props} />;
}

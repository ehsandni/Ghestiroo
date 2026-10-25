import { componentSchema, mixedMoney } from "./dated-tour";
type ObjectValue = Record<string, unknown>;
export type PurchaseDetail = { label: string; value: string };
const object = (value: unknown): ObjectValue => value && typeof value === "object" && !Array.isArray(value) ? value as ObjectValue : {};
const list = (value: unknown) => Array.isArray(value) ? value : [];
const text = (value: unknown) => typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? value.toLocaleString("fa-IR") : "";
const place = (value: unknown) => typeof value === "string" ? value : [text(object(value).city), text(object(value).title)].filter((part, index, parts) => part && parts.indexOf(part) === index).join("، ");
const date = (value: unknown, timeZone = "Asia/Tehran") => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(value) || !Number.isFinite(Date.parse(value))) return "";
  try { return new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", ...(value.includes("T") ? { timeStyle: "short" as const } : {}), timeZone }).format(new Date(value)); }
  catch { return ""; }
};
const transportNames: Record<string, string> = { flight: "هواپیما", train: "قطار", bus: "اتوبوس" };

/** Whitelisted human-readable fields only: never expose raw snapshots or identity documents. */
export function purchaseDetails(value: unknown, request?: { travelers?: unknown; destination?: unknown; travel_date?: unknown }): PurchaseDetail[] {
  const snapshot = object(value), rows: PurchaseDetail[] = [];
  const add = (label: string, value: unknown) => { const result = text(value); if (result) rows.push({ label, value: result }); };
  add("مقصد", request?.destination);
  if (request?.travelers) add("تعداد مسافران", request.travelers);
  add("محدودهٔ سفر", snapshot.scope === "domestic" ? "داخلی" : snapshot.scope === "international" ? "خارجی" : "");
  const flight = object(snapshot.flight), train = object(snapshot.train), bus = object(snapshot.bus), tour = object(snapshot.tour), hotel = object(snapshot.hotel);
  const route = (offer: ObjectValue) => [place(offer.origin), place(offer.destination || offer.destination_text)].filter(Boolean).join(" ← ");
  const passengerNames = (passengers: unknown) => list(passengers).map(value => {
    const person = object(value); return [text(person.first_name), text(person.last_name)].filter(Boolean).join(" ");
  }).filter(Boolean).join("، ");
  if (Object.keys(flight).length) {
    add("مسیر پرواز", route(flight)); add("پرواز انتخابی", flight.title);
    add("رفت", [date(flight.departure), text(flight.time)].filter(Boolean).join(" · "));
    add("شمارهٔ پرواز رفت", flight.flight_number);
    add("برگشت", [date(flight.return_date), text(flight.return_time)].filter(Boolean).join(" · "));
    add("شمارهٔ پرواز برگشت", flight.return_flight_number);
    add("کلاس پرواز", ({ economy: "اقتصادی", business: "تجاری", first: "فرست کلاس" } as Record<string, string>)[text(flight.class)] || flight.class);
    add("بار مجاز", flight.luggage);
    add("مسافران", passengerNames(object(snapshot.flight_intake).passengers));
  }
  if (Object.keys(train).length) {
    list(train.legs).forEach((value, index) => {
      const leg = object(value), offer = object(leg.offer), label = index === 0 ? "رفت" : "برگشت";
      add(`مسیر قطار ${label}`, route(offer));
      add(`حرکت ${label}`, [date(offer.departure), text(offer.time)].filter(Boolean).join(" · "));
      add(`قطار ${label}`, [text(object(offer.carrier).title), text(object(offer.vehicle).title), text(object(offer.vehicle).number)].filter(Boolean).join(" · "));
      add(`جای رزروشوندهٔ ${label}`, leg.reserved_places ?? leg.seats);
      add(`خدمات جانبی ${label}`, list(leg.extras).map(extra => text(object(extra).title || object(extra).label)).filter(Boolean).join("، "));
    });
    add("کوپه", train.private === true ? "دربست" : "");
    add("مسافران", passengerNames(train.passengers));
  }
  if (Object.keys(bus).length) {
    [bus, ...(bus.return_leg ? [object(bus.return_leg)] : [])].forEach((leg, index) => {
      const offer = object(leg.offer), label = index === 0 ? "رفت" : "برگشت";
      add(`مسیر اتوبوس ${label}`, route(offer));
      add(`حرکت ${label}`, date(offer.departure, text(object(offer.origin).timezone) || "Asia/Tehran"));
      add(`شرکت و اتوبوس ${label}`, [text(object(offer.company).title), text(object(offer.vehicle).title)].filter(Boolean).join(" · "));
      add(`صندلی‌های انتخابی ${label}`, list(leg.passengers).map(person => text(object(person).seat)).filter(Boolean).join("، "));
      add(`محل سوارشدن ${label}`, place(offer.boarding));
      add(`خدمات جانبی ${label}`, list(object(leg.quote).extras).map(extra => text(object(extra).label)).filter(Boolean).join("، "));
    });
    add("مسافران", passengerNames(bus.passengers));
  }
  if (Object.keys(tour).length) {
    const departure = object(tour.departure), transport = object(tour.transport), room = object(tour.hotel);
    add("شروع تور", date(departure.date || departure.departure)); add("پایان تور", date(departure.return_date));
    add("رفت‌وبرگشت", [transportNames[text(transport.transport)], text(transport.title), text(transport.carrier)].filter(Boolean).join(" · "));
    add("ساعت رفت و برگشت", [text(transport.outbound_time), text(transport.return_time)].filter(Boolean).join(" / "));
    add("شمارهٔ سرویس رفت", transport.outbound_number); add("شرکت و شمارهٔ سرویس برگشت", [text(transport.return_carrier), text(transport.return_number)].filter(Boolean).join(" · "));
    add("هتل تور", room.title || room.hotel_title); add("اتاق", room.room); add("خدمات پذیرایی", room.board); add("تعداد شب", room.nights);
    list(room.stays).forEach((value,index)=>{const stay=object(value);add(`اقامت ${(index+1).toLocaleString("fa-IR")} پکیج`,[text(stay.title),text(stay.destination),`${text(stay.nights)} شب`,text(stay.room),text(stay.board)].filter(Boolean).join(" · "));});
    if(tour.mode==="dated") {
      const price=(v:unknown)=>{const parsed=componentSchema.array().safeParse(v);return parsed.success?mixedMoney(parsed.data):"";};
      add("قیمت اصلی پکیج",price(tour.components));
      list(tour.lines).forEach(v=>{const line=object(v);add(`${text(line.count)} × ${text(line.label)}`,price(line.total));});
      Object.values(object(tour.exchange_rates)).forEach(v=>{const rate=object(v);if(rate.currency!=="IRT"){add(`نرخ هر ${text(rate.currency)} به تومان`,rate.rate);add("زمان ثبت نرخ ارز",date(rate.updated_at));}});
      if(object(tour.settlement).cash)add("معادل پایه به تومان",object(tour.settlement).cash);
    }
  }
  if (Object.keys(hotel).length) {
    const room = object(hotel.room), stay = object(hotel.stay);
    add("هتل", hotel.title); add("اتاق", room.room || snapshot.room); add("خدمات پذیرایی", room.board || snapshot.board);
    add("ورود", date(stay.checkin)); add("خروج", date(stay.checkout)); add("تعداد شب", stay.nights); add("تعداد اتاق", stay.rooms); add("تعداد مهمان", stay.guests);
    add("شرایط اتاق", room.conditions); add("قوانین لغو", room.refund_rules || hotel.refund_rules); add("هزینه‌های جداگانهٔ اقامت", hotel.local_charges);
  }
  const product = object(snapshot.product);
  add("خدمت انتخابی", product.title);
  const productDetails = object(product.details);
  add("نوع ویزا", productDetails.visa_type); add("زمان بررسی ویزا", productDetails.processing);
  add("مدت خدمت یا اعتبار", productDetails.duration); add("مدارک لازم", productDetails.documents);
  if (!flight.departure && !list(train.legs).length && !bus.offer && !tour.departure && !hotel.stay) add("تاریخ سفر", date(request?.travel_date));
  return rows;
}
